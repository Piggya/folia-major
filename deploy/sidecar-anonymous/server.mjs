// Folia 匿名兜底音源 sidecar
//
// 对外只做两件事：
//   1) 在 /_folia/web.mjs 提供 Folia 外部网页音源模块（协议 v1，见 docs/folium/web-sources.md）
//   2) 提供模块要用的接口：/search /song /audio /lyric /cover /login/status
//
// 内部三家公开接口并联：酷狗移动端 → 酷我 → 咪咕（任一成功即停），每家独立超时与独立熔断；
// 三家都不可播时才试公共聚合 API（FALLBACK_AGG_ENABLED，默认开，可一键关停）。
// 公共聚合上游：网易云 API Enhanced 公共镜像 https://neteaseapi.gksm.store（适配见 lib/aggregate.mjs）；
// 取流兜底 https://api.qijieya.cn/meting/（仅网易云按 id 取流）。

import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { Breaker, TtlCache, createGate, fetchWithTimeout, normalizeTitle, sameArtist } from './lib/core.mjs';
import { PROVIDERS, PROVIDER_ORDER } from './lib/providers.mjs';
import { Aggregate, AGG_SOURCE, AGG_LABEL } from './lib/aggregate.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

const PORT = Number(process.env.PORT || 3000);
const RATE_RPS = Number(process.env.RATE_LIMIT_RPS || 2); // ≤ 2 req/s
const AUDIO_TTL_MS = Number(process.env.AUDIO_CACHE_TTL_MS || 240_000); // ≤ 5 分钟
const FAIL_TTL_MS = Number(process.env.FAIL_CACHE_TTL_MS || 60_000);
const PROVIDER_TIMEOUT_MS = Number(process.env.PROVIDER_TIMEOUT_MS || 6000);
const AGG_ENABLED = process.env.FALLBACK_AGG_ENABLED !== 'false';
const AGG_BASE = process.env.FALLBACK_AGG_BASE || 'https://neteaseapi.gksm.store';
const AGG_FALLBACK_BASE = process.env.FALLBACK_AGG_FALLBACK_BASE || 'https://api.qijieya.cn/meting/';

const gate = createGate(RATE_RPS);
const breakers = Object.fromEntries(PROVIDER_ORDER.map((id) => [id, new Breaker(id, { threshold: 3, cooldownMs: 60_000 })]));
const aggregate = new Aggregate({ base: AGG_BASE, enabled: AGG_ENABLED, fallbackBase: AGG_FALLBACK_BASE });
const audioCache = new TtlCache(400);
const failCache = new TtlCache(400);
const outcomes = [];

/* ------------------------------------------------------------ 歌曲 id */

/**
 * 歌曲 id 自带换家找同一首所需的全部信息：
 * kugou.<base64url> 之类，模块直接当不透明串用。
 */
const encodeId = (song) => {
  const payload = {
    p: song.provider,
    i: song.pid,
    x: song.extra || {},
    t: song.title || '',
    a: song.artist || '',
    d: song.durationMs || 0,
    r: song.restricted ? 1 : 0,
  };
  return `${song.provider}.${Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')}`;
};

const decodeId = (id) => {
  const text = String(id || '');
  const dot = text.indexOf('.');
  if (dot <= 0) return null;
  try {
    const payload = JSON.parse(Buffer.from(text.slice(dot + 1), 'base64url').toString('utf8'));
    if (!payload || !payload.p || !payload.i) return null;
    return {
      provider: payload.p,
      pid: String(payload.i),
      extra: payload.x || {},
      title: payload.t || '',
      artist: payload.a || '',
      durationMs: Number(payload.d) || 0,
      restricted: Boolean(payload.r),
      sourceLabel: payload.p === 'aggregate' ? AGG_LABEL : PROVIDERS[payload.p]?.label || '公开接口',
      attribution: payload.p === 'aggregate' ? AGG_SOURCE : undefined,
    };
  } catch {
    return null;
  }
};

const toSongJson = (song) => ({
  id: encodeId(song),
  title: song.title,
  artists: [{ id: `${song.provider}.artist.${Buffer.from(song.artist || '', 'utf8').toString('base64url')}`, name: song.artist }],
  album: song.album ? { id: `${song.provider}.album.${Buffer.from(song.album, 'utf8').toString('base64url')}`, name: song.album } : undefined,
  durationMs: song.durationMs || undefined,
  coverUrl: song.cover || undefined,
  provider: song.provider,
  restricted: Boolean(song.restricted),
  sourceLabel: song.sourceLabel,
  attribution: song.attribution,
});

/* --------------------------------------------------------------- 搜索 */

const record = (entry) => {
  outcomes.unshift(entry);
  if (outcomes.length > 40) outcomes.length = 40;
};

const searchOne = async (providerId, { keyword, limit, offset, page }) => {
  const breaker = breakers[providerId];
  if (!breaker.allow()) {
    record({ source: providerId, state: 'open', ms: 0, detail: '连续失败，暂停询问一会儿' });
    return [];
  }
  const started = Date.now();
  try {
    await gate();
    const items = await PROVIDERS[providerId].search({ keyword, limit, offset, page });
    breaker.success(items.length ? 'ok' : 'empty', Date.now() - started);
    record({ source: providerId, state: items.length ? 'ok' : 'empty', ms: Date.now() - started, detail: '' });
    return items;
  } catch (error) {
    const state = error.kind === 'timeout' ? 'timeout' : error.kind === 'limited' ? 'limited' : 'error';
    breaker.failure(state, Date.now() - started, error.message);
    record({ source: providerId, state, ms: Date.now() - started, detail: error.message });
    return [];
  }
};

const searchAnonymous = async (keyword, limit, offset) => {
  const page = Math.floor(offset / Math.max(1, limit));
  // 并联启动：先启动的先问；任一家有结果就停。
  const started = PROVIDER_ORDER.map((providerId) => {
    const promise = searchOne(providerId, { keyword, limit, offset, page });
    return { providerId, promise };
  });
  const settled = await Promise.allSettled(started.map((item) => item.promise));
  for (const item of settled) {
    if (item.status === 'fulfilled' && item.value.length) {
      return { items: item.value, provider: item.value[0].provider };
    }
  }
  return { items: [], provider: null };
};

/* ------------------------------------------------------------- 取流 */

const resolveAudio = async (song, quality) => {
  const cacheKey = `${song.provider}|${song.pid}|${quality}`;
  const cached = audioCache.get(cacheKey);
  if (cached) return cached;
  const failed = failCache.get(cacheKey);
  if (failed) {
    const error = new Error(failed.message);
    error.kind = failed.kind;
    throw error;
  }

  let firstError = null;
  try {
    await gate();
    const result =
      song.provider === 'aggregate' ? await aggregate.audio(song, quality) : await PROVIDERS[song.provider].audio(song, quality);
    return audioCache.set(cacheKey, { ...result, provider: song.provider }, AUDIO_TTL_MS);
  } catch (error) {
    firstError = error;
  }

  // 「公共聚合」这一行只代表聚合上游（neteaseapi.gksm.store，故障时由同 id 的 qijieya 取流兜底）：
  // 不拿酷狗/酷我/咪咕或同名翻唱顶替。VIP 曲如实抛 restricted（前端提示「需要会员才能播放」，不是通用报错）。
  if (song.provider === 'aggregate') {
    try {
      await gate();
      const result = await aggregate.audio(song, quality);
      return audioCache.set(
        cacheKey,
        { ...result, provider: 'aggregate', attribution: result.attribution || AGG_SOURCE },
        AUDIO_TTL_MS,
      );
    } catch (error) {
      const kind = error?.kind || 'no-audio';
      record({
        source: 'aggregate',
        state: kind === 'restricted' ? 'restricted' : kind === 'timeout' ? 'timeout' : 'error',
        ms: 0,
        detail: error?.message || '',
      });
      failCache.set(cacheKey, { kind, message: error?.message || 'no-audio' }, FAIL_TTL_MS);
      throw error;
    }
  }

  // 以下是匿名内部三家（酷狗/酷我/咪咕，仅作 sidecar 内部兜底）的换家与聚合兜底：
  // 本家不可播：换一家找同一首歌的免费版本。
  if (song.title) {
    for (const providerId of PROVIDER_ORDER.filter((id) => id !== song.provider)) {
      const found = await searchOne(providerId, { keyword: song.title, limit: 10, offset: 0, page: 0 });
      const match = found.find(
        (item) => normalizeTitle(item.title) === normalizeTitle(song.title) && sameArtist(item.artist, song.artist),
      );
      if (!match) continue;
      try {
        await gate();
        const result = await PROVIDERS[providerId].audio(match, quality);
        return audioCache.set(
          cacheKey,
          { ...result, provider: providerId, substituted: true, substitutedTitle: match.title },
          AUDIO_TTL_MS,
        );
      } catch {
        /* 换一家也不行就继续 */
      }
    }
  }

  // 三家都不可播：才试公共聚合 API。只认「标题+歌手都对得上」的同一首，不拿别人的翻唱顶替。
  if (AGG_ENABLED && song.title) {
    try {
      const found = await aggregate.search(song.title, 5);
      const match = found.items.find(
        (item) => normalizeTitle(item.title) === normalizeTitle(song.title) && sameArtist(item.artist, song.artist),
      );
      if (match) {
        await gate();
        const result = await aggregate.audio(match, quality);
        return audioCache.set(
          cacheKey,
          { ...result, provider: 'aggregate', substituted: true, attribution: AGG_SOURCE },
          AUDIO_TTL_MS,
        );
      }
    } catch {
      /* 聚合 API 也不可用 */
    }
  }

  const kind = firstError?.kind || 'no-audio';
  failCache.set(cacheKey, { kind, message: firstError?.message || 'no-audio' }, FAIL_TTL_MS);
  throw firstError || new Error('no-audio');
};

/* ------------------------------------------------------------- 歌词 */

const resolveLyric = async (song) => {
  const cacheKey = `lyric|${song.provider}|${song.pid}`;
  const cached = failCache.get(cacheKey);
  if (cached && cached.kind === 'lyric') return null;
  try {
    await gate();
    if (song.provider === 'aggregate') return await aggregate.lyric(song);
    return await PROVIDERS[song.provider].lyric(song);
  } catch (error) {
    record({ source: song.provider, state: 'lyric-error', ms: 0, detail: error.message });
    return null;
  }
};

/* ------------------------------------------------------------- 路由 */

const json = (res, body, status = 200) => {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(payload),
  });
  res.end(payload);
};

const fail = (res, code, message, status = 200) => json(res, { error: { code, message } }, status);

const readWebModule = async () => readFile(path.join(HERE, 'web.mjs'), 'utf8');

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const route = url.pathname.replace(/\/+$/, '') || '/';

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,OPTIONS',
      'Access-Control-Allow-Headers': '*',
    });
    res.end();
    return;
  }

  try {
    if (route === '/healthz') {
      return json(res, { ok: true, service: 'folia-anonymous-source' });
    }

    if (route === '/_folia/web.mjs') {
      const module = await readWebModule();
      res.writeHead(200, {
        'Content-Type': 'text/javascript; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store',
        'Content-Length': Buffer.byteLength(module),
      });
      return res.end(module);
    }

    if (route === '/stats') {
      return json(res, {
        providers: PROVIDER_ORDER.map((id) => breakers[id].status()),
        aggregate: { enabled: AGG_ENABLED, base: AGG_BASE, fallbackBase: AGG_FALLBACK_BASE, source: AGG_SOURCE },
        outcomes,
      });
    }

    if (route === '/search') {
      const keyword = (url.searchParams.get('keyword') || '').trim();
      const limit = Math.min(50, Math.max(1, Number(url.searchParams.get('limit')) || 20));
      const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0);
      if (!keyword) return json(res, { items: [], total: 0, hasMore: false });
      const prefer = url.searchParams.get('prefer') || '';
      if (prefer === 'aggregate' && !AGG_ENABLED) {
        // 聚合备选被一键关掉：这一行必须空着，不能拿匿名三家（酷狗/酷我/咪咕）的结果冒充聚合来源。
        return json(res, { items: [], total: 0, hasMore: false, provider: 'aggregate', attribution: AGG_SOURCE });
      }
      if (prefer === 'aggregate' && AGG_ENABLED) {
        // 「公共聚合 API」这一行：只问聚合接口。它不可用就空着，不要拿别家的结果冒充它。
        const started = Date.now();
        try {
          const found = await aggregate.search(keyword, limit, offset);
          if (found.items.length) {
            record({ source: 'aggregate', state: 'ok', ms: Date.now() - started, detail: '' });
            return json(res, {
              items: found.items.map(toSongJson),
              total: found.total,
              hasMore: found.hasMore,
              provider: 'aggregate',
              attribution: AGG_SOURCE,
            });
          }
          record({ source: 'aggregate', state: 'empty', ms: Date.now() - started, detail: '聚合接口没有结果' });
        } catch (error) {
          const state = error.kind === 'timeout' ? 'timeout' : 'error';
          record({ source: 'aggregate', state, ms: Date.now() - started, detail: error.message });
        }
        return json(res, { items: [], total: 0, hasMore: false, provider: 'aggregate', attribution: AGG_SOURCE });
      }
      const found = await searchAnonymous(keyword, limit, offset);
      if (!found.items.length && AGG_ENABLED) {
        try {
          const fallback = await aggregate.search(keyword, limit, offset);
          if (fallback.items.length) {
            return json(res, {
              items: fallback.items.map(toSongJson),
              total: fallback.total,
              hasMore: fallback.hasMore,
              provider: 'aggregate',
              attribution: AGG_SOURCE,
            });
          }
        } catch {
          /* 聚合 API 也不可用 */
        }
      }
      return json(res, {
        items: found.items.map(toSongJson),
        total: found.items.length,
        hasMore: found.items.length >= limit,
        provider: found.provider,
      });
    }

    if (route === '/song') {
      const song = decodeId(url.searchParams.get('id') || '');
      if (!song) return fail(res, 'invalid-response', 'bad song id');
      return json(res, toSongJson(song));
    }

    if (route === '/audio') {
      const song = decodeId(url.searchParams.get('id') || '');
      if (!song) return fail(res, 'invalid-response', 'bad song id');
      const quality = url.searchParams.get('quality') === 'high' ? 'high' : 'standard';
      try {
        const result = await resolveAudio(song, quality);
        const expiresAt = Date.now() + AUDIO_TTL_MS;
        return json(res, {
          url: result.url,
          mimeType: 'audio/mpeg',
          quality: result.quality || quality,
          expiresAt,
          provider: result.provider,
          substituted: Boolean(result.substituted),
          attribution: result.attribution || (result.provider === 'aggregate' ? AGG_SOURCE : undefined),
          via: result.via || '',
          fallbackFrom: result.fallbackFrom || '',
          preview: Boolean(result.preview),
          clipStartMs: result.clipStartMs,
        });
      } catch (error) {
        const kind = error.kind || 'no-audio';
        if (kind === 'restricted') return fail(res, 'subscription-required', '这首歌在公开接口上需要会员/付费');
        if (kind === 'preview') return fail(res, 'preview-only', '公开接口只给试听片段');
        if (kind === 'timeout') return fail(res, 'network', '公开接口超时');
        if (kind === 'http' || kind === 'parse') return fail(res, 'network', '公开接口暂时不可用');
        if (kind === 'disabled') return fail(res, 'unavailable', '公共聚合 API 已关闭');
        // 1A（2026-12-25）：公开接口没有这首歌的可播地址属于「无版权/不可播」（not-playable），
        // 不是用户未登录，绝不能报 auth-required 让上层提示「需要登录对应平台账号」。
        return fail(res, 'not-playable', '公开接口暂时没有这首歌的可播地址');
      }
    }

    if (route === '/lyric') {
      const song = decodeId(url.searchParams.get('id') || '');
      if (!song) return fail(res, 'invalid-response', 'bad song id');
      const lyric = await resolveLyric(song);
      if (!lyric) return json(res, { lrc: '', synced: false });
      return json(res, { lrc: lyric.text, format: lyric.format || 'lrc', synced: true });
    }

    if (route === '/cover') {
      const target = url.searchParams.get('u') || '';
      if (!/^https?:\/\//i.test(target)) return fail(res, 'invalid-response', 'bad cover url');
      try {
        let response = await fetchWithTimeout(target, { timeoutMs: 8000, raw: true });
        let contentType = response.headers.get('content-type') || 'image/jpeg';
        // 有些图床的 https 证书是坏的，退回 http（服务端取，不存在混合内容问题）
        if (!response.ok) response = await fetchWithTimeout(target.replace(/^https:/i, 'http:'), { timeoutMs: 8000, raw: true });
        if (!response.ok) return fail(res, 'not-playable', '封面取不到');
        const buffer = Buffer.from(await response.arrayBuffer());
        res.writeHead(200, {
          'Content-Type': contentType,
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'public, max-age=3600',
          'Content-Length': buffer.length,
        });
        return res.end(buffer);
      } catch {
        return fail(res, 'network', '封面取不到');
      }
    }

    if (route === '/login/status') {
      return json(res, { linked: false, name: null, vip: null });
    }

    return fail(res, 'unsupported', 'no such endpoint', 404);
  } catch (error) {
    return fail(res, 'unavailable', String(error?.message || error));
  }
});

server.listen(PORT, '0.0.0.0', () => {
  // eslint-disable-next-line no-console
  console.log(`[folia-anonymous-source] listening on ${PORT}, aggregate=${AGG_ENABLED ? 'on' : 'off'}`);
});
