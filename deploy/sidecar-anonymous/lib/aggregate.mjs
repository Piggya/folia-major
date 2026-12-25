// Folia 匿名兜底音源 sidecar —— 公共聚合 API 备选（网易云 API Enhanced 公共镜像）
//
// 上游：https://neteaseapi.gksm.store（匿名、无 key、CORS *；只覆盖网易云一个平台）。
// 协议不是 Meting 的 ?types=&source=&id=，而是网易云 API Enhanced 的：
//   GET /cloudsearch?keywords=&limit=&offset=     → { code, result: { songs: [...], songCount } }
//   GET /song/url/v1?id=1,2,...&level=standard    → { code:200, data: [{ id, url, br, size, code, freeTrialInfo, freeTrialPrivilege }] }（支持逗号分隔批量）
//   GET /lyric?id=                               → { lrc: { lyric } }
// 取流/歌词兜底：https://api.qijieya.cn/meting/（APlayer Meting 协议，仅网易云按 id 取流稳定：302 到 CDN mp3；搜索间歇空，不作搜索源）。
// 说明：上游不绕过会员墙 —— VIP 原唱返回 url:null / code:404（freeTrialPrivilege.cannotListenReason=1），
// 本模块如实归为「需会员」（subscription-required）；带 freeTrialInfo 的曲目给的是 20–35 秒试听片段文件，标 preview 由宿主提示；
// 可在 .env 里用 FALLBACK_AGG_ENABLED=false 一键关停。AGPL-3.0（与 Folia 同许可）。

import { fetchWithTimeout } from './core.mjs';

const TEXT_TIMEOUT = 8000;
const PROBE_TIMEOUT = 4500;
const PROBE_MAX = 30;

/** 上游来源标签：页面标注、/search、/song 与 /audio 的 sourceLabel / attribution 都用它。 */
export const AGG_SOURCE = 'neteaseapi.gksm.store';
export const AGG_LABEL = `公共聚合 API（${AGG_SOURCE}）`;

const asInt = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : undefined;
};

const numericId = (value) => /^\d{1,20}$/.test(String(value ?? '').trim());

const httpsUrl = (value) => {
  const text = String(value ?? '').trim();
  if (!text) return '';
  if (text.startsWith('http://')) return `https://${text.slice(7)}`;
  if (text.startsWith('//')) return `https:${text}`;
  return text;
};

/** 把上游的一句失败变成带 kind 的 Error（server.mjs 按 kind 映射成前端错误码）。 */
const fail = (kind, message) => {
  const error = new Error(message || kind);
  error.kind = kind;
  return error;
};

export class Aggregate {
  constructor({ base, enabled, fallbackBase }) {
    this.base = String(base || 'https://neteaseapi.gksm.store').replace(/\/+$/, '');
    this.fallbackBase = String(fallbackBase || 'https://api.qijieya.cn/meting/');
    this.enabled = enabled;
    // url/v1 结果短缓存（上游返回 expi=1200s，这里最多缓存 120s，避免搜索后马上播放重复打上游）
    this.urlCache = new Map();
    this.urlCacheMax = 400;
  }

  /* ---------------------------------------------------------- URL 构造 */

  searchUrl(keyword, count, offset) {
    const url = new URL(`${this.base}/cloudsearch`);
    url.searchParams.set('keywords', keyword);
    url.searchParams.set('limit', String(count));
    if (offset > 0) url.searchParams.set('offset', String(offset));
    return url.toString();
  }

  audioUrl(ids, quality) {
    const list = Array.isArray(ids) ? ids : [ids];
    const url = new URL(`${this.base}/song/url/v1`);
    url.searchParams.set('id', list.map((x) => String(x)).join(','));
    url.searchParams.set('level', quality === 'high' ? 'exhigh' : 'standard');
    return url.toString();
  }

  lyricUrl(id) {
    const url = new URL(`${this.base}/lyric`);
    url.searchParams.set('id', String(id));
    return url.toString();
  }

  fallbackAudioUrl(id) {
    const url = new URL(this.fallbackBase);
    url.searchParams.set('server', 'netease');
    url.searchParams.set('type', 'url');
    url.searchParams.set('id', String(id));
    return url.toString();
  }

  fallbackLyricUrl(id) {
    const url = new URL(this.fallbackBase);
    url.searchParams.set('server', 'netease');
    url.searchParams.set('type', 'lrc');
    url.searchParams.set('id', String(id));
    return url.toString();
  }

  /* ------------------------------------------------------ 批量/单曲取流探测 */

  urlCacheGet(key) {
    const hit = this.urlCache.get(key);
    if (!hit) return undefined;
    if (hit.expiresAt <= Date.now()) {
      this.urlCache.delete(key);
      return undefined;
    }
    return hit.entry;
  }

  urlCacheSet(key, entry, ttlMs) {
    if (this.urlCache.size >= this.urlCacheMax) {
      const firstKey = this.urlCache.keys().next().value;
      if (firstKey !== undefined) this.urlCache.delete(firstKey);
    }
    this.urlCache.set(key, { entry, expiresAt: Date.now() + ttlMs });
  }

  /** 批量取 url/v1（一次请求最多 30 个 id）。返回 Map<pid, entry>；上游报错抛 kind='network'/'http'。 */
  async fetchAudioEntries(ids, quality = 'standard', timeoutMs = TEXT_TIMEOUT) {
    const level = quality === 'high' ? 'exhigh' : 'standard';
    const out = new Map();
    const missing = [];
    for (const rawId of ids) {
      const pid = String(rawId);
      const cached = this.urlCacheGet(`${level}|${pid}`);
      if (cached !== undefined) out.set(pid, cached);
      else if (!missing.includes(pid)) missing.push(pid);
    }
    for (let i = 0; i < missing.length; i += 30) {
      const chunk = missing.slice(i, i + 30);
      const body = await fetchWithTimeout(this.audioUrl(chunk, quality), { timeoutMs });
      const list = body && Number(body.code) === 200 && Array.isArray(body.data) ? body.data : null;
      if (!list) throw fail('network', `upstream song/url/v1 returned code=${body?.code ?? 'n/a'}`);
      for (const entry of list) {
        if (!entry || typeof entry !== 'object' || !numericId(entry.id)) continue;
        const key = String(entry.id);
        out.set(key, entry);
        // 拿到可播 url 缓存 120s；url 为空（VIP / 下架）缓存 30s
        this.urlCacheSet(`${level}|${key}`, entry, entry.url ? 120_000 : 30_000);
      }
    }
    return out;
  }

  /* ------------------------------------------------------------- 搜索 */

  async search(keyword, count, offset = 0) {
    if (!this.enabled) return { items: [], total: 0, hasMore: false };
    const text = String(keyword ?? '').trim();
    const limit = Math.min(100, Math.max(1, asInt(count) || 20));
    const from = Math.max(0, asInt(offset) || 0);
    // 空关键词不请求：实测上游对 keywords= 返回 {"code":400}，连发还可能触发 405「操作频繁」。
    if (!text) return { items: [], total: 0, hasMore: false };
    const body = await fetchWithTimeout(this.searchUrl(text, limit, from), { timeoutMs: TEXT_TIMEOUT });
    const result = body && typeof body === 'object' ? body.result : null;
    if (!body || typeof body !== 'object' || (body.code !== undefined && Number(body.code) !== 200 && !result)) {
      throw fail('network', `upstream cloudsearch code=${body?.code ?? 'n/a'}`);
    }
    const songs = result && Array.isArray(result.songs) ? result.songs : [];
    const items = songs
      .filter((song) => song && numericId(song.id))
      .map((song) => {
        const privilege = song.privilege && typeof song.privilege === 'object' ? song.privilege : {};
        const artists = Array.isArray(song.ar) ? song.ar : [];
        const album = song.al && typeof song.al === 'object' ? song.al : {};
        return {
          provider: 'aggregate',
          pid: String(song.id),
          extra: { source: 'netease' },
          title: String(song.name || ''),
          artist: artists.map((a) => String(a?.name || '').trim()).filter(Boolean).join('/'),
          album: String(album.name || ''),
          durationMs: asInt(song.dt) || asInt(song.duration),
          cover: httpsUrl(album.picUrl),
          // 初始启发式：匿名 cloudsearch 下 privilege.st 实测恒为 0，下面用一次批量 url/v1 校正
          restricted: Number(privilege.st) < 0,
          sourceLabel: AGG_LABEL,
          attribution: AGG_SOURCE,
        };
      });

    // 用一次批量 /song/url/v1 把真正取不到公开地址的 VIP 曲标为 restricted（行上「需会员」角标 + 点击短路提示）。
    // 探测失败不影响搜索结果本身（宁可不标角标，也不丢搜索结果）。
    if (items.length) {
      try {
        const entries = await this.fetchAudioEntries(
          items.slice(0, PROBE_MAX).map((item) => item.pid),
          'standard',
          PROBE_TIMEOUT,
        );
        for (const item of items) {
          if (!entries.has(item.pid)) continue;
          const entry = entries.get(item.pid);
          item.restricted = !entry.url && asInt(entry.code) === 404;
        }
      } catch {
        /* 探测失败：保留原搜索结果与启发式标记 */
      }
    }

    const songCount = asInt(result?.songCount);
    const total = songCount !== undefined ? songCount : items.length;
    return { items, total, hasMore: items.length > 0 && from + items.length < total };
  }

  /* ------------------------------------------------------------- 取流 */

  /** 备选 Meting 实例（api.qijieya.cn）按网易云 id 取流：302 → CDN mp3；VIP/无地址返回 200 空响应。 */
  async audioViaFallback(pid, quality) {
    const response = await fetchWithTimeout(this.fallbackAudioUrl(pid), {
      timeoutMs: TEXT_TIMEOUT,
      raw: true,
      redirect: 'manual',
    });
    const location = response.headers.get('location') || '';
    if (response.status >= 300 && response.status < 400 && /^https?:\/\//i.test(location)) {
      return { url: httpsUrl(location), quality: quality === 'high' ? 'high' : 'standard' };
    }
    return null;
  }

  async audio(song, quality) {
    if (!this.enabled) throw fail('disabled', 'the aggregate API is off');
    if (!numericId(song?.pid)) throw fail('no-audio', 'invalid song id');
    let primaryError = null;
    let previewResult = null;
    try {
      const entries = await this.fetchAudioEntries([song.pid], quality, TEXT_TIMEOUT);
      const entry = entries.get(String(song.pid));
      const url = httpsUrl(entry?.url);
      if (url) {
        const trial = entry?.freeTrialInfo;
        // 3A（2026-12-25）：freeTrialInfo 非空（或上游显式标记试听）时不能当作成功短路返回——
        // 先记下来作为兜底也失败时的预览退路，继续走 qijieya 尝试 320k 完整曲。
        if (trial && typeof trial === 'object') {
          previewResult = { url, quality: quality === 'high' ? 'high' : 'standard', preview: true, via: 'gksm-preview' };
        } else {
          return { url, quality: quality === 'high' ? 'high' : 'standard', via: 'gksm' };
        }
      }
      if (!previewResult) {
        if (entry && asInt(entry.code) === 404) {
          primaryError = fail('restricted', 'this song needs a membership on the upstream');
        } else {
          primaryError = fail('no-audio', `the upstream returned no audio url (code=${entry?.code ?? 'n/a'})`);
        }
      }
    } catch (error) {
      primaryError = error;
    }

    // 主上游无地址 / 只给试听片段 / 网络超时异常：统一用备选 Meting 实例（qijieya）按同一网易云 id 取流兜底。
    try {
      const fallback = await this.audioViaFallback(song.pid, quality);
      if (fallback) return { ...fallback, via: 'qijieya', fallbackFrom: previewResult ? 'preview' : 'no-url' };
    } catch {
      /* 备选也不可用：下方回退到试听或抛出主上游错误 */
    }

    // qijieya 也没拿到完整曲时：若主上游有试听片段，如实返回 preview（宿主仍按试听拦截，绝不冒充完整曲）；
    // 若主上游是 404 且 qijieya 也没给，按 preview（若存在）或 restricted 如实上报。
    if (previewResult) return previewResult;

    if (primaryError && !primaryError.kind) primaryError.kind = 'network';
    throw primaryError || fail('no-audio', 'no audio url');
  }

  /* ------------------------------------------------------------- 歌词 */

  async lyric(song) {
    if (!this.enabled) return null;
    if (!numericId(song?.pid)) return null;
    try {
      const body = await fetchWithTimeout(this.lyricUrl(song.pid), { timeoutMs: TEXT_TIMEOUT });
      const text = typeof body?.lrc?.lyric === 'string' ? body.lrc.lyric : '';
      // 上游对查无此曲的 id 会回占位词「[00:00.00]暂无歌词」：当没有歌词处理。
      if (text && text.includes('[') && !/^\[[^\]]*\]\s*暂无歌词\s*$/.test(text.trim())) {
        return { format: 'lrc', text };
      }
    } catch {
      /* 主上游歌词失败，试备选 */
    }
    try {
      const text = await fetchWithTimeout(this.fallbackLyricUrl(song.pid), { timeoutMs: TEXT_TIMEOUT, raw: true }).then((r) => r.text());
      if (text && text.includes('[') && !text.includes('暂无歌词')) return { format: 'lrc', text };
    } catch {
      /* 备选也失败则返回 null */
    }
    return null;
  }
}
