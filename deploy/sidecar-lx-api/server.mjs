// Folia LX 音源聚合 sidecar（lx-api）
//
// 对外（仅容器网络内，经 gateway 的 /lx/ 反代）：
//   GET /_folia/web.mjs    Folia 外部网页音源模块（协议 v1）
//   GET /healthz           健康检查
//   GET /stats             运行状态（脚本、熔断、最近结果）
//   GET /search?keyword=&limit=&offset=   全平台匿名搜索（酷我 / 酷狗 / 咪咕 / 网易云，并发）
//   GET /song?id=          歌曲详情（id 为自包含 base64url）
//   GET /audio?id=&quality= 并发竞速取流：按 platformBestOrder 同时问多个 LX 脚本，先拿到可播直链者胜出
//   GET /lyric?id=         歌词（跟随实际播放源；LX 脚本无可用歌词，走公开歌词接口）
//   GET /cover?u=          封面同源中转
//
// 第三方 LX 脚本在 lib/runtime.mjs 的独立 vm 沙箱里运行，网络只能经 lib/guard.mjs 的受控请求（仅 80/443、禁内网/元数据）。
// 本服务为 Folia 自部署的一部分，AGPL-3.0。

import http from 'node:http';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { Breaker, TtlCache, createGate, fetchWithTimeout, normalizeTitle, sameArtist } from './lib/core.mjs';
import { LxRacer, verifyAudioUrl } from './lib/racer.mjs';
import { fetchWithTimeout as fetchText } from './lib/core.mjs';
import { installProcessGuards } from './lib/process-guard.mjs';

// 4A：先装进程级兜底，再初始化脚本沙箱与定时器（日志由 process-guard 脱敏限频，绝不因第三方脚本未捕获异常退出）
const processGuards = installProcessGuards({ logger: console });

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const RATE_RPS = Number(process.env.RATE_LIMIT_RPS || 2);
const AUDIO_TTL_MS = Number(process.env.LX_AUDIO_CACHE_TTL_MS || 240_000);
const LX_ENABLED = process.env.LX_ENABLED !== 'false';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

const SOURCE_LABEL = '免费通道';
// 浏览器看到的挂载前缀（gateway 的 FOLIA_EXTRA_SOURCES 生成 /lx/ 反代）；仅用于拼 /stream 同源地址
const PUBLIC_BASE = String(process.env.LX_PUBLIC_BASE || '/lx').replace(/\/+$/, '');
const apiBasePath = () => PUBLIC_BASE;
const gate = createGate(RATE_RPS);
const racer = new LxRacer({
  scriptsDir: path.join(HERE, 'scripts'),
  orderPath: path.join(HERE, 'platform-best-order.json'),
  log: (line) => console.log(line),
});
const searchBreakers = {
  kw: new Breaker('kw', { threshold: 4, cooldownMs: 60_000 }),
  kg: new Breaker('kg', { threshold: 4, cooldownMs: 60_000 }),
  mg: new Breaker('mg', { threshold: 4, cooldownMs: 60_000 }),
  wy: new Breaker('wy', { threshold: 4, cooldownMs: 60_000 }),
};
const searchCache = new TtlCache(200);
const lyricCache = new TtlCache(200);
const coverCache = new TtlCache(100);
// /stream 服务端流代理：部分平台 CDN（咪咕/酷我/酷狗）不返回 CORS 头，而 Folia 的 <audio crossorigin="anonymous"> 需要 CORS；
// 浏览器直连会被拦成 ERR_FAILED。这里只把「本服务刚签发的播放地址」做成短时令牌代理，透传 Range。
const streamTokens = new TtlCache(500);
const STREAM_TOKEN_TTL_MS = 15 * 60_000;

const signStream = (url, mime) => {
  const token = crypto.randomBytes(18).toString('base64url');
  streamTokens.set(token, { url, mime: mime || 'audio/mpeg' }, STREAM_TOKEN_TTL_MS);
  return token;
};

/* ------------------------------------------------------------ 歌曲 id 编解码 */

const encodeId = (song) => {
  const payload = { p: song.platform, m: song.nativeId || '', t: song.title, a: song.artist, al: song.album || '', d: song.durationMs || 0, r: song.restricted ? 1 : 0, c: song.cover || '' };
  return `lx.${Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')}`;
};

const decodeId = (id) => {
  const text = String(id || '');
  if (!text.startsWith('lx.')) return null;
  try {
    const p = JSON.parse(Buffer.from(text.slice(3), 'base64url').toString('utf8'));
    if (!p || !p.p || !p.t) return null;
    return { platform: String(p.p), nativeId: String(p.m || ''), title: String(p.t), artist: String(p.a || ''), album: String(p.al || ''), durationMs: Number(p.d) || 0, restricted: Boolean(p.r), cover: String(p.c || '') };
  } catch {
    return null;
  }
};

const toSongJson = (song) => ({
  id: encodeId(song),
  title: song.title,
  artists: [{ id: `${song.platform}.artist.${Buffer.from(song.artist || '', 'utf8').toString('base64url')}`, name: song.artist || '' }],
  album: song.album ? { id: `${song.platform}.album.${Buffer.from(song.album, 'utf8').toString('base64url')}`, name: song.album } : undefined,
  durationMs: song.durationMs || undefined,
  coverUrl: song.cover || undefined,
  provider: song.platform,
  // 平台搜索接口标的会员/付费标记：行上显示「需会员」角标；取流时 LX 脚本若仍能拿到原唱可播直链照常播放，
  // 全部脚本都拿不到时 /audio 按此标记如实返回 subscription-required（提示需会员，不拿翻唱/Live 顶替）。
  restricted: Boolean(song.restricted),
  sourceLabel: SOURCE_LABEL,
});

/* ------------------------------------------------------------ 搜索（各平台公开接口） */

const clean = (text) => String(text ?? '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/<[^>]+>/g, '').trim();

async function searchKw(keyword, limit) {
  const url = new URL('http://search.kuwo.cn/r.s');
  Object.entries({
    client: 'kt', all: keyword, pn: '0', rn: String(Math.min(30, limit)), ver: 'kwplayer_ar_9.2.2.1', vipver: '1', show_copyright_off: '1',
    newver: '1', ft: 'music', cluster: '0', strategy: '2012', encoding: 'utf8', rformat: 'json', vermerge: '1', mobi: '1', issubtitle: '1',
  }).forEach(([k, v]) => url.searchParams.set(k, v));
  const body = await fetchWithTimeout(url.toString(), { timeoutMs: 6000, headers: { 'User-Agent': UA } });
  const list = Array.isArray(body?.abslist) ? body.abslist : [];
  return list.filter((it) => it && it.DC_TARGETID).map((it) => {
    const fee = it.payInfo?.feeType || {};
    const short = String(it.web_albumpic_short || '');
    const cover = short ? `https://img1.kuwo.cn/star/albumcover/500/${short.includes('/') ? short.slice(short.indexOf('/') + 1) : short}` : '';
    return {
      platform: 'kw', nativeId: String(it.DC_TARGETID), title: clean(it.SONGNAME), artist: clean(it.ARTIST), album: clean(it.ALBUM),
      durationMs: Number(it.DURATION) > 0 ? Number(it.DURATION) * 1000 : 0,
      restricted: fee.song === '1' || fee.vip === '1' || it.payInfo?.listen_fragment === '1' || it.payInfo?.cannotOnlinePlay === '1',
      cover,
    };
  });
}

async function searchKg(keyword, limit) {
  const url = new URL('http://mobilecdn.kugou.com/api/v3/search/song');
  url.searchParams.set('format', 'json');
  url.searchParams.set('page', '1');
  url.searchParams.set('pagesize', String(Math.min(30, limit)));
  url.searchParams.set('showtype', '1');
  url.searchParams.set('keyword', keyword);
  const body = await fetchWithTimeout(url.toString(), { timeoutMs: 6000, headers: { 'User-Agent': UA } });
  const list = Array.isArray(body?.data?.info) ? body.data.info : [];
  return list.filter((it) => it && it.hash).map((it) => ({
    platform: 'kg', nativeId: String(it.hash),
    title: (() => {
      const base = clean(it.songname) || clean(String(it.filename || '').split(' - ').slice(1).join(' - '));
      const suffix = clean(String(it.trans_param?.songname_suffix || it.othername_original || '').trim());
      return suffix && base && !base.includes(suffix) ? `${base} ${suffix}` : (base || clean(it.filename));
    })(),
    artist: clean(it.singername), album: clean(it.album_name),
    durationMs: Number(it.duration) > 0 ? Number(it.duration) * 1000 : 0,
    restricted: Number(it.privilege) >= 10,
    cover: clean(String(it.trans_param?.union_cover || '').replace('{size}', '480')),
  }));
}

async function searchMg(keyword, limit) {
  const url = new URL('https://app.u.nf.migu.cn/pc/resource/song/item/search/v1.0');
  url.searchParams.set('text', keyword);
  url.searchParams.set('pageNo', '1');
  url.searchParams.set('pageSize', String(Math.min(30, limit)));
  const body = await fetchWithTimeout(url.toString(), { timeoutMs: 6000, headers: { 'User-Agent': UA, channel: '014000D' } });
  const list = Array.isArray(body) ? body : (Array.isArray(body?.data) ? body.data : []);
  return list.filter((it) => it && (it.songId || it.contentId || it.copyrightId)).map((it) => {
    const tags = Array.isArray(it.showTags) ? it.showTags : [];
    const img = it.img3 || it.img2 || it.img1 || '';
    const cover = String(img).startsWith('//') ? `https:${img}` : (String(img).startsWith('/') ? `https://d.musicapp.migu.cn${img}` : String(img || ''));
    return {
      platform: 'mg', nativeId: String(it.songId || it.contentId || it.copyrightId), title: clean(it.songName), artist: (Array.isArray(it.singerList) ? it.singerList : []).map((s) => clean(s.name)).filter(Boolean).join('/'),
      album: clean(it.album), durationMs: Number(it.duration) > 0 ? Number(it.duration) * 1000 : 0,
      restricted: tags.some((t) => String(t).toLowerCase().includes('vip')),
      cover,
    };
  });
}

async function searchWy(keyword, limit) {
  const base = process.env.LX_WY_SEARCH_BASE || 'https://neteaseapi.gksm.store';
  const url = new URL(`${base}/cloudsearch`);
  url.searchParams.set('keywords', keyword);
  url.searchParams.set('limit', String(Math.min(30, limit)));
  const body = await fetchWithTimeout(url.toString(), { timeoutMs: 7000, headers: { 'User-Agent': UA } });
  const list = Array.isArray(body?.result?.songs) ? body.result.songs : [];
  return list.filter((it) => it && it.id).map((it) => ({
    platform: 'wy', nativeId: String(it.id), title: clean(it.name), artist: (Array.isArray(it.ar) ? it.ar : []).map((a) => clean(a.name)).filter(Boolean).join('/'),
    album: clean(it.al?.name), durationMs: Number(it.dt) || 0,
    restricted: Number(it.fee) === 1 || Number(it.privilege?.st) < 0,
    cover: String(it.al?.picUrl || '').replace(/^http:/, 'https:'),
  }));
}

const SEARCHERS = { kw: searchKw, kg: searchKg, mg: searchMg, wy: searchWy };

async function searchAll(keyword, limit, offset) {
  const cacheKey = `${keyword}|${limit}|${offset}`;
  const hit = searchCache.get(cacheKey);
  if (hit) return hit;
  const perPlatform = Math.min(20, Math.max(6, limit));
  const started = Date.now();
  const tasks = Object.entries(SEARCHERS).map(async ([platform, fn]) => {
    const breaker = searchBreakers[platform];
    if (!breaker.allow()) return [];
    try {
      await gate();
      const items = await fn(keyword, perPlatform);
      breaker.success(items.length ? 'ok' : 'empty', Date.now() - started);
      return items;
    } catch (error) {
      breaker.failure(error?.kind === 'timeout' ? 'timeout' : 'error', Date.now() - started, error?.message || '');
      return [];
    }
  });
  const results = await Promise.all(tasks);
  // 交错合并：各平台轮流取，避免首屏被单一平台占满；去重键 歌名+歌手+时长±2s
  const merged = [];
  const seen = new Set();
  const maxLen = Math.max(0, ...results.map((r) => r.length));
  for (let i = 0; i < maxLen; i++) {
    for (const list of results) {
      const item = list[i];
      if (!item) continue;
      const key = `${normalizeTitle(item.title)}|${normalizeTitle(item.artist)}|${Math.round((item.durationMs || 0) / 2000)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
    }
  }
  const page = merged.slice(offset, offset + limit);
  const out = { items: page, total: merged.length, hasMore: offset + page.length < merged.length };
  searchCache.set(cacheKey, out, 60_000);
  return out;
}

/* ------------------------------------------------------------ 歌词（跟随播放源：先按网易云 id，再酷我/酷狗） */

async function lyricFor(song) {
  const key = `lyric|${song.title}|${song.artist}`;
  const hit = lyricCache.get(key);
  if (hit !== undefined) return hit;
  const tryWy = async () => {
    const base = process.env.LX_WY_SEARCH_BASE || 'https://neteaseapi.gksm.store';
    const s = new URL(`${base}/cloudsearch`);
    s.searchParams.set('keywords', `${song.title} ${song.artist || ''}`.trim());
    s.searchParams.set('limit', '5');
    const body = await fetchWithTimeout(s.toString(), { timeoutMs: 6000, headers: { 'User-Agent': UA } });
    const list = Array.isArray(body?.result?.songs) ? body.result.songs : [];
    const match = list.find((it) => normalizeTitle(it.name) === normalizeTitle(song.title) && (!song.artist || sameArtist((it.ar || []).map((a) => a.name).join('/'), song.artist)));
    if (!match) return null;
    const l = new URL(`${base}/lyric`);
    l.searchParams.set('id', String(match.id));
    const lb = await fetchWithTimeout(l.toString(), { timeoutMs: 6000, headers: { 'User-Agent': UA } });
    const text = typeof lb?.lrc?.lyric === 'string' ? lb.lrc.lyric : '';
    if (text && text.includes('[') && !/暂无歌词/.test(text)) return { format: 'lrc', text };
    return null;
  };
  const tryKw = async () => {
    const s = new URL('http://search.kuwo.cn/r.s');
    Object.entries({ client: 'kt', all: `${song.title} ${song.artist || ''}`.trim(), pn: '0', rn: '5', ver: 'kwplayer_ar_9.2.2.1', vipver: '1', newver: '1', ft: 'music', encoding: 'utf8', rformat: 'json', mobi: '1' }).forEach(([k, v]) => s.searchParams.set(k, v));
    const body = await fetchWithTimeout(s.toString(), { timeoutMs: 6000, headers: { 'User-Agent': UA } });
    const list = Array.isArray(body?.abslist) ? body.abslist : [];
    const match = list.find((it) => normalizeTitle(it.SONGNAME) === normalizeTitle(song.title) && (!song.artist || sameArtist(it.ARTIST, song.artist)));
    if (!match) return null;
    const l = new URL('http://kuwo.cn/openapi/v1/www/lyric/getlyric');
    l.searchParams.set('musicId', String(match.DC_TARGETID));
    const lb = await fetchWithTimeout(l.toString(), { timeoutMs: 6000, headers: { 'User-Agent': UA } });
    const lines = Array.isArray(lb?.data?.lrclist) ? lb.data.lrclist : [];
    if (!lines.length) return null;
    const text = lines.map((line) => {
      const sec = Number(line.time);
      if (!Number.isFinite(sec)) return null;
      const m = Math.floor(sec / 60);
      const rest = sec - m * 60;
      const stamp = `[${String(m).padStart(2, '0')}:${rest.toFixed(2).padStart(5, '0')}]`;
      return `${stamp}${clean(line.lineLyric)}`;
    }).filter(Boolean).join('\n');
    return text ? { format: 'lrc', text } : null;
  };
  let result = null;
  try { result = await tryWy(); } catch { /* next */ }
  if (!result) { try { result = await tryKw(); } catch { /* none */ } }
  lyricCache.set(key, result, result ? 30 * 60_000 : 120_000);
  return result;
}

/* ------------------------------------------------------------ HTTP */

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

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const route = url.pathname.replace(/\/+$/, '') || '/';

  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,OPTIONS', 'Access-Control-Allow-Headers': '*' });
    return res.end();
  }

  try {
    if (route === '/healthz') {
      return json(res, {
        ok: true,
        service: 'folia-lx-source',
        enabled: LX_ENABLED,
        scripts: racer.scripts.size,
        caughtAsyncErrors: {
          unhandledRejection: processGuards.state.unhandledRejection,
          uncaughtException: processGuards.state.uncaughtException,
        },
      });
    }

    if (route === '/_folia/web.mjs') {
      const module = await readFile(path.join(HERE, 'web.mjs'), 'utf8');
      res.writeHead(200, {
        'Content-Type': 'text/javascript; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store',
        'Content-Length': Buffer.byteLength(module),
      });
      return res.end(module);
    }

    if (route === '/stats') {
      return json(res, { enabled: LX_ENABLED, ...racer.stats() });
    }

    if (route === '/search') {
      const keyword = (url.searchParams.get('keyword') || '').trim();
      const limit = Math.min(50, Math.max(1, Number(url.searchParams.get('limit')) || 20));
      const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0);
      if (!keyword) return json(res, { items: [], total: 0, hasMore: false });
      if (!LX_ENABLED) return json(res, { items: [], total: 0, hasMore: false });
      const found = await searchAll(keyword, limit, offset);
      return json(res, { items: found.items.map(toSongJson), total: found.total, hasMore: found.hasMore, provider: 'lx' });
    }

    if (route === '/song') {
      const song = decodeId(url.searchParams.get('id') || '');
      if (!song) return fail(res, 'invalid-response', 'bad song id');
      return json(res, toSongJson(song));
    }

    if (route === '/audio') {
      const song = decodeId(url.searchParams.get('id') || '');
      if (!song) return fail(res, 'invalid-response', 'bad song id');
      if (!LX_ENABLED) return fail(res, 'unavailable', 'LX 通道已关闭');
      const quality = url.searchParams.get('quality') === 'high' ? 'high' : 'standard';
      try {
        const result = await racer.resolveAudio({ platform: song.platform, target: song, quality });
        const token = signStream(result.url, 'audio/mpeg');
        return json(res, {
          url: `${apiBasePath(req)}/stream?t=${token}`,
          upstreamUrl: result.url,
          mimeType: 'audio/mpeg',
          quality,
          expiresAt: Date.now() + AUDIO_TTL_MS,
          provider: result.platform,
          script: result.script,
          audioFormat: result.verify?.audioFormat,
          totalMs: result.totalMs,
          sourceLabel: SOURCE_LABEL,
        });
      } catch (error) {
        const kind = error?.kind || 'no-audio';
        if (kind === 'restricted') return fail(res, 'subscription-required', '这首歌在公开接口上需要会员/付费');
        if (kind === 'unmapped') return fail(res, 'not-playable', '免费通道没有找到这首歌在对应平台的可播版本');
        if (kind === 'timeout') return fail(res, 'network', '免费通道超时');
        return fail(res, 'not-playable', `免费通道暂时没有这首歌的可播地址（${String(error?.message || '').slice(0, 120)}）`);
      }
    }

    if (route === '/stream') {
      const token = url.searchParams.get('t') || '';
      const entry = streamTokens.get(token);
      if (!entry) return fail(res, 'invalid-response', 'stream token expired', 404);
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 20000);
        const upstream = await fetch(entry.url, {
          method: req.method === 'HEAD' ? 'HEAD' : 'GET',
          headers: {
            'User-Agent': UA,
            ...(req.headers.range ? { Range: String(req.headers.range) } : {}),
          },
          redirect: 'follow',
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (upstream.status !== 200 && upstream.status !== 206) {
          try { await upstream.body?.cancel(); } catch { /* ignore */ }
          return fail(res, 'not-playable', `upstream HTTP ${upstream.status}`, 502);
        }
        const headers = {
          'Content-Type': upstream.headers.get('content-type') || entry.mime || 'audio/mpeg',
          'Access-Control-Allow-Origin': '*',
          'Accept-Ranges': 'bytes',
          'Cache-Control': 'no-store',
        };
        for (const name of ['content-length', 'content-range']) {
          const v = upstream.headers.get(name);
          if (v) headers[name === 'content-length' ? 'Content-Length' : 'Content-Range'] = v;
        }
        res.writeHead(upstream.status, headers);
        if (req.method === 'HEAD' || !upstream.body) return res.end();
        Readable.fromWeb(upstream.body).on('error', () => { try { res.destroy(); } catch { /* ignore */ } }).pipe(res);
        return undefined;
      } catch (error) {
        return fail(res, 'network', `stream failed: ${String(error?.message || error).slice(0, 100)}`, 502);
      }
    }

    if (route === '/lyric') {
      const song = decodeId(url.searchParams.get('id') || '');
      if (!song) return fail(res, 'invalid-response', 'bad song id');
      const lyric = await lyricFor(song);
      if (!lyric) return json(res, { lrc: '', synced: false });
      return json(res, { lrc: lyric.text, format: lyric.format || 'lrc', synced: true });
    }

    if (route === '/cover') {
      const target = url.searchParams.get('u') || '';
      if (!/^https?:\/\//i.test(target)) return fail(res, 'invalid-response', 'bad cover url');
      const cached = coverCache.get(target);
      if (cached) {
        res.writeHead(200, { 'Content-Type': cached.type, 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=3600', 'Content-Length': cached.body.length });
        return res.end(cached.body);
      }
      try {
        let response = await fetchText(target, { timeoutMs: 7000, raw: true, headers: { 'User-Agent': UA } });
        if (!response.ok) response = await fetchText(target.replace(/^https:/i, 'http:'), { timeoutMs: 7000, raw: true, headers: { 'User-Agent': UA } });
        if (!response.ok) return fail(res, 'not-playable', '封面取不到');
        const body = Buffer.from(await response.arrayBuffer());
        const type = response.headers.get('content-type') || 'image/jpeg';
        coverCache.set(target, { body, type }, 3600_000);
        res.writeHead(200, { 'Content-Type': type, 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=3600', 'Content-Length': body.length });
        return res.end(body);
      } catch {
        return fail(res, 'network', '封面取不到');
      }
    }

    if (route === '/login/status') return json(res, { linked: false, name: null, vip: null });

    return fail(res, 'unsupported', 'no such endpoint', 404);
  } catch (error) {
    return fail(res, 'unavailable', String(error?.message || error));
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[folia-lx-source] listening on ${PORT}, enabled=${LX_ENABLED}`);
  racer.init().then(() => {
    if (LX_ENABLED) racer.warmup().catch((e) => console.log('[lx] warmup error', e?.message || e));
  }).catch((e) => console.log('[lx] init error', e?.message || e));
});
