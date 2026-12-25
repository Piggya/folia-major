// Folia 波点音源 sidecar —— 无状态、按浏览器隔离版（2026-12-25 拾音第二段整改）
//
// 包装 npm 包 bodian-music-api（AGPL-3.0，Mintcolour 维护）。
//
// 硬约束落实（替代旧版「服务器全局单账号 session.json」）：
// 1. 绝不写任何文件/卷：不读写 session.json，不 import fs 写函数，不保存设备号或用户会话到磁盘；
// 2. 账号凭据（uid/token）只由浏览器在每次请求时通过请求头 X-Bodian-Session 携带（uid=..; token=..），
//    在单次请求内构造临时 sessions 对象传给 bodian-music-api，请求结束即释放，不做跨请求用户会话 Map 缓存；
// 3. 扫码二维码阶段：包内 qrSessions 闭包 Map 需要在取 key 与轮询 check 之间短暂存活，因此仅为「未确认二维码」
//    在内存 Map 中按浏览器 clientId 暂存「扫码专用实例」，TTL 10 分钟过期、容量上限 200（FIFO 淘汰）；
//    一旦扫码确认（confirmed）拿到 uid/token，立即把 uid/token 原样放进 HTTP 响应体返回给前端（写进该浏览器 localStorage），
//    内存回执最多保留 20 秒供断网重试轮询幂等读取，到期立即清空 uid/token 并删除整个上下文，服务端不留长期登录态；
// 4. /login/status 无 X-Bodian-Session 时直接返回 { linked: false }，绝不回退任何服务端账号；
// 5. /audio 短期直链缓存的 key 混入 sha256(uid+token)（未登录用 anon），杜绝 A 的会员直链被 B 命中；
// 6. 日志绝不打印 Cookie / token / uid / 请求头值。

import http from 'node:http';
import { readFile } from 'node:fs/promises';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createRequire } from 'node:module';

import { fetchWithTimeout, toHttps } from './lib/core.mjs';

const require = createRequire(import.meta.url);
const { createBodianApi } = require('bodian-music-api');

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const AUDIO_TTL_MS = Number(process.env.AUDIO_CACHE_TTL_MS || 120_000);
const RATE_RPS = Number(process.env.RATE_LIMIT_RPS || 2);

/* ------------------------------------------------------------ 纯内存限流 */

const minGap = Math.max(1, Math.round(1000 / Math.max(0.1, RATE_RPS)));
let next = 0;
let chain = Promise.resolve();
const gate = () => {
  const turn = chain.then(async () => {
    const wait = next - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    next = Date.now() + minGap;
  });
  chain = turn.then(() => undefined, () => undefined);
  return turn;
};

/* ------------------------------------------------------------ 请求级无状态会话 */

const QR_CONTEXT_TTL_MS = 10 * 60 * 1000;
const RECEIPT_TTL_MS = 20 * 1000;
const QR_CONTEXT_MAX = 200;
const qrContexts = new Map();
const fallbackDeviceId = crypto.randomBytes(16).toString('hex');

setInterval(() => {
  const now = Date.now();
  for (const [k, v] of qrContexts.entries()) {
    if (v.receipt) {
      if (now - v.receiptAt > RECEIPT_TTL_MS) qrContexts.delete(k);
    } else if (now - v.lastAt > QR_CONTEXT_TTL_MS) {
      qrContexts.delete(k);
    }
  }
}, 60_000).unref();

function parseCookiePairs(str) {
  const out = {};
  for (const part of String(str || '').split(';')) {
    const i = part.indexOf('=');
    if (i <= 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k && v) out[k] = v;
  }
  return out;
}

function sessionOf(req) {
  const raw = String(req.headers['x-bodian-session'] || '').trim();
  if (!raw) return null;
  if (raw.startsWith('{')) {
    try {
      const j = JSON.parse(raw);
      if (j && j.uid && j.token) return { uid: String(j.uid), token: String(j.token) };
    } catch { /* fallthrough */ }
  }
  const p = parseCookiePairs(raw);
  return p.uid && p.token ? { uid: String(p.uid), token: String(p.token) } : null;
}

function deviceIdOf(req) {
  const d = String(req.headers['x-bodian-device-id'] || '').trim();
  return /^[a-f0-9]{32}$/.test(d) ? d : fallbackDeviceId;
}

function clientIdOf(req, url) {
  const h = String(req.headers['x-bodian-client-id'] || '').trim();
  const q = String(url.searchParams.get('clientId') || '').trim();
  const raw = h || q;
  return raw ? raw.replace(/[^a-zA-Z0-9-]/g, '').slice(0, 64) : '';
}

function createStatelessApi(req) {
  const s = sessionOf(req);
  const sessObj = s ? { uid: s.uid, token: s.token, user: { id: s.uid, nickname: '波点用户' } } : null;
  const sessions = {
    get: () => sessObj,
    set: () => {},
    clear: () => {},
    revision: 0,
  };
  return createBodianApi({ deviceId: deviceIdOf(req), sessions });
}

function qrApiFor(clientId) {
  const cid = clientId || crypto.randomBytes(8).toString('hex');
  let ctx = qrContexts.get(cid);
  if (!ctx || ctx.receipt || (Date.now() - ctx.lastAt > QR_CONTEXT_TTL_MS)) {
    let captured = null;
    const sessions = {
      get: () => captured,
      set: (v) => { captured = v; },
      clear: () => { captured = null; },
      revision: 0,
    };
    ctx = {
      api: createBodianApi({ deviceId: crypto.randomBytes(16).toString('hex'), sessions }),
      lastAt: Date.now(),
      keys: new Set(),
      capturedRef: () => captured,
      receipt: null,
      receiptAt: 0,
    };
    qrContexts.set(cid, ctx);
    while (qrContexts.size > QR_CONTEXT_MAX) {
      const oldest = qrContexts.keys().next().value;
      qrContexts.delete(oldest);
    }
  }
  ctx.lastAt = Date.now();
  return { cid, ctx };
}

/* ------------------------------------------------------------ 数据形状 */

const clean = (text) => String(text ?? '').replace(/&amp;/g, '&').trim();

const artistOf = (value) => {
  if (Array.isArray(value)) return value.map((item) => clean(typeof item === 'object' ? item.name : item)).filter(Boolean).join('/');
  return clean(value).split(/[\/、,，]/).map((part) => part.trim()).filter(Boolean).join('/');
};

const toSong = (item) => {
  const artists = item.artists || item.singers || item.singer || item.artist;
  return {
    id: String(item.id ?? item.musicId ?? item.rid ?? ''),
    title: clean(item.name ?? item.title ?? item.songName ?? ''),
    artist: artistOf(artists),
    album: clean(typeof item.album === 'string' ? item.album : (item.album?.name || item.albumName || '')),
    durationMs: (() => {
      const d = Number(item.durationMs || item.duration || item.time || 0);
      return d > 0 ? (d < 10000 ? Math.round(d * 1000) : Math.round(d)) : undefined;
    })(),
    cover: clean(item.coverUrl || item.albumPic || item.img || item.pic || ''),
    restricted:
      String(item.payInfo?.feeType?.vip ?? '') === '1' ||
      String(item.payInfo?.feeType?.song ?? '') === '1' ||
      String(item.payInfo?.listen_fragment ?? '') === '1' ||
      Boolean(item.restricted),
    preview: String(item.payInfo?.listen_fragment ?? '') === '1' || Boolean(item.preview),
  };
};

const songJson = (song) => ({
  id: song.id,
  title: song.title,
  artists: [{ id: `bodian.artist.${Buffer.from(song.artist || '', 'utf8').toString('base64url')}`, name: song.artist }],
  album: song.album ? { id: `bodian.album.${song.id}`, name: song.album } : undefined,
  durationMs: song.durationMs,
  coverUrl: song.cover || undefined,
  restricted: Boolean(song.restricted),
  preview: Boolean(song.preview),
});

/* ------------------------------------------------------------ 酷我歌词 */

const KUWO_LYRIC = 'http://kuwo.cn/openapi/v1/www/lyric/getlyric';

const kuwoLyric = async (id) => {
  const url = new URL(KUWO_LYRIC);
  url.searchParams.set('musicId', id);
  const body = await fetchWithTimeout(url.toString(), { timeoutMs: 6000 });
  const lines = Array.isArray(body?.data?.lrclist) ? body.data.lrclist : [];
  if (!lines.length) return null;
  const text = lines
    .map((line) => {
      const seconds = Number(line.time);
      if (!Number.isFinite(seconds)) return null;
      const minutes = Math.floor(seconds / 60);
      const rest = seconds - minutes * 60;
      const content = clean(line.lineLyric);
      return content ? `[${String(minutes).padStart(2, '0')}:${rest.toFixed(2).padStart(5, '0')}]${content}` : null;
    })
    .filter(Boolean)
    .join('\n');
  return text ? { text } : null;
};

const json = (res, body, status = 200) => {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, X-Bodian-Session, X-Bodian-Client-Id, X-Bodian-Device-Id',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(payload),
  });
  res.end(payload);
};

const fail = (res, code, message, status = 200) => json(res, { error: { code, message } }, status);

const audioCache = new Map();
const audioKeyOf = (req, id, quality) => {
  const s = sessionOf(req);
  const tag = s ? crypto.createHash('sha256').update(`${s.uid}:${s.token}`).digest('hex').slice(0, 24) : 'anon';
  return `${tag}:${id}:${quality}`;
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const route = url.pathname.replace(/\/+$/, '') || '/';

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-Bodian-Session, X-Bodian-Client-Id, X-Bodian-Device-Id',
    });
    res.end();
    return;
  }

  try {
    if (route === '/healthz') return json(res, { ok: true, service: 'folia-bodian-source', stateless: true });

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

    if (route === '/search') {
      const query = (url.searchParams.get('keyword') || '').trim();
      const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 30));
      const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0);
      if (!query) return json(res, { items: [], total: 0, hasMore: false });
      await gate();
      const result = await createStatelessApi(req).request('search', { query, limit, offset });
      if (!result.ok) return fail(res, result.error.code, result.error.message);
      const list = Array.isArray(result.data?.resultList) ? result.data.resultList : [];
      const items = list.map(toSong).filter((song) => song.id);
      const pagination = result.data?.bodianPagination || {};
      return json(res, { items: items.map(songJson), total: Number(result.data?.total) || items.length, hasMore: Boolean(pagination.hasMore), nextOffset: pagination.nextOffset });
    }

    if (route === '/song') {
      const id = url.searchParams.get('id') || '';
      if (!/^\d+$/.test(id)) return fail(res, 'invalid-response', 'bad song id');
      await gate();
      const result = await createStatelessApi(req).request('song_detail', { id });
      if (!result.ok) return fail(res, result.error.code, result.error.message);
      const raw = result.data?.resultList?.[0] || result.data?.musicInfo || result.data;
      return json(res, songJson(toSong(raw || { id })));
    }

    if (route === '/audio') {
      const id = url.searchParams.get('id') || '';
      if (!/^\d+$/.test(id)) return fail(res, 'invalid-response', 'bad song id');
      const quality = url.searchParams.get('quality') === 'standard' ? 'standard' : 'high';
      const cacheKey = audioKeyOf(req, id, quality);
      const cached = audioCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) return json(res, cached.value);
      await gate();
      const result = await createStatelessApi(req).request('audio', { id, quality });
      if (!result.ok) {
        if (result.error.code === 'auth-required') return fail(res, 'auth-required', '波点需要登录才能播这首歌');
        if (result.error.code === 'not-playable') return fail(res, 'subscription-required', '波点：没有解锁付费歌曲');
        if (result.error.code === 'region-restricted') return fail(res, 'region-restricted', '波点只在中国大陆网络可用');
        return fail(res, result.error.code, result.error.message);
      }
      const preview = result.data?.preview;
      const value = {
        url: toHttps(result.data.url),
        mimeType: 'audio/mpeg',
        quality: result.data.quality || quality,
        expiresAt: Date.now() + AUDIO_TTL_MS,
        preview: Boolean(preview),
        clipStartMs: preview ? Number(preview.startTime || 0) * 1000 : undefined,
      };
      if (audioCache.size > 400) {
        const k0 = audioCache.keys().next().value;
        audioCache.delete(k0);
      }
      audioCache.set(cacheKey, { value, expiresAt: Date.now() + AUDIO_TTL_MS });
      return json(res, value);
    }

    if (route === '/lyric') {
      const id = url.searchParams.get('id') || '';
      if (!/^\d+$/.test(id)) return fail(res, 'invalid-response', 'bad song id');
      await gate();
      const result = await createStatelessApi(req).request('lyrics', { id });
      if (result.ok && result.data) {
        const main = result.data.mainText ? { text: result.data.mainText } : null;
        const word = result.data.wordByWordText ? { text: result.data.wordByWordText } : null;
        if (main || word) return json(res, { lrc: main?.text || '', format: main ? 'lrc' : 'awlrc', wordByWord: word?.text || '' });
      }
      try {
        const lyric = await kuwoLyric(id);
        if (lyric) return json(res, { lrc: lyric.text, format: 'lrc' });
      } catch { /* 无 */ }
      return json(res, { lrc: '', format: 'lrc' });
    }

    if (route === '/cover') {
      const target = url.searchParams.get('u') || '';
      if (!/^https?:\/\//i.test(target)) return fail(res, 'invalid-response', 'bad cover url');
      try {
        let response = await fetchWithTimeout(target, { timeoutMs: 8000, raw: true });
        if (!response.ok) response = await fetchWithTimeout(target.replace(/^https:/i, 'http:'), { timeoutMs: 8000, raw: true });
        if (!response.ok) return fail(res, 'not-playable', '封面取不到');
        const buffer = Buffer.from(await response.arrayBuffer());
        res.writeHead(200, {
          'Content-Type': response.headers.get('content-type') || 'image/jpeg',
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
      const s = sessionOf(req);
      if (!s) return json(res, { linked: false });
      await gate();
      const result = await createStatelessApi(req).request('liked_songs', { limit: 1, offset: 0 });
      if (!result.ok) {
        if (result.error.code === 'auth-required') return json(res, { linked: false });
        return fail(res, result.error.code, result.error.message);
      }
      const nick = clean(String(req.headers['x-bodian-nickname'] || '').trim() || '波点用户');
      return json(res, { linked: true, id: s.uid, name: nick, avatarUrl: null });
    }

    /* ---------------- 扫码登录：按 clientId 隔离内存句柄，confirmed 即把 uid/token 交给浏览器 ---------------- */

    if (route === '/login/qr') {
      const clientId = clientIdOf(req, url);
      const oldKey = url.searchParams.get('key') || '';
      if (oldKey) {
        for (const ctx of qrContexts.values()) {
          if (ctx.keys?.has(oldKey) && ctx.api) {
            await gate();
            const im = await ctx.api.request('login_qr_create', { key: oldKey });
            if (im.ok) return json(res, { key: oldKey, imageUrl: im.data.imageUrl });
          }
        }
        return fail(res, 'unavailable', 'the QR code expired');
      }
      await gate();
      const { ctx, cid } = qrApiFor(clientId);
      const keyRes = await ctx.api.request('login_qr_key', {});
      if (!keyRes.ok) return fail(res, keyRes.error.code, keyRes.error.message);
      const image = await ctx.api.request('login_qr_create', { key: keyRes.data.key });
      if (!image.ok) return fail(res, image.error.code, image.error.message);
      ctx.keys.add(keyRes.data.key);
      return json(res, { key: keyRes.data.key, imageUrl: image.data.imageUrl, clientId: cid });
    }

    if (route === '/login/qr/check') {
      const key = url.searchParams.get('key') || '';
      const clientId = clientIdOf(req, url);
      let foundCid = '';
      let foundCtx = null;
      // 按 key 在全部活跃内存上下文中定位（key 是上游随机 qrCode，全局唯一；配合 clientId 优先查找）
      if (clientId && qrContexts.get(clientId)?.keys?.has(key)) {
        foundCid = clientId;
        foundCtx = qrContexts.get(clientId);
      } else {
        for (const [cid, ctx] of qrContexts.entries()) {
          if (ctx.keys?.has(key)) { foundCid = cid; foundCtx = ctx; break; }
        }
      }
      if (!foundCtx) return json(res, { state: 'expired' });

      if (foundCtx.receipt) {
        return json(res, {
          state: foundCtx.receipt.state,
          ...(foundCtx.receipt.state === 'confirmed' && foundCtx.receipt.uid ? { uid: foundCtx.receipt.uid, token: foundCtx.receipt.token, user: foundCtx.receipt.user } : {}),
        });
      }
      await gate();
      if (!foundCtx.api) return json(res, { state: 'expired' });
      const result = await foundCtx.api.request('login_qr_check', { key });
      if (!result.ok) return fail(res, result.error.code, result.error.message);

      if (result.data.state === 'confirmed') {
        const cred = foundCtx.capturedRef();
        if (cred && cred.uid && cred.token) {
          const uid = String(cred.uid);
          const token = String(cred.token);
          const user = { id: uid, nickname: clean(cred.user?.nickname || '波点用户'), avatarUrl: String(cred.user?.avatarUrl || '') };
          foundCtx.receipt = { state: 'confirmed', uid, token, user };
          foundCtx.receiptAt = Date.now();
          foundCtx.api = null; // 断开扫码实例引用
          setTimeout(() => {
            if (foundCtx.receipt) {
              foundCtx.receipt.uid = '';
              foundCtx.receipt.token = '';
            }
            if (qrContexts.get(foundCid) === foundCtx) qrContexts.delete(foundCid);
          }, RECEIPT_TTL_MS).unref();
          return json(res, { state: 'confirmed', uid, token, user });
        }
        return json(res, { state: 'expired' });
      }
      if (result.data.state === 'expired') {
        qrContexts.delete(foundCid);
      }
      return json(res, { state: result.data.state });
    }

    if (route === '/login/qr/cancel') {
      const key = url.searchParams.get('key') || '';
      for (const [cid, ctx] of qrContexts.entries()) {
        if (!key || ctx.keys?.has(key)) {
          if (ctx.api) { await ctx.api.request('login_qr_cancel', { key }).catch(() => {}); }
          qrContexts.delete(cid);
          if (key) break;
        }
      }
      return json(res, { ok: true });
    }

    if (route === '/logout') {
      return json(res, { ok: true, stateless: true });
    }

    /* ---------------- 账号歌单 / 喜欢 / 推荐（全部使用当前请求携带的凭据） ---------------- */

    if (route === '/user/playlists') {
      if (!sessionOf(req)) return fail(res, 'auth-required', '波点未登录');
      await gate();
      const result = await createStatelessApi(req).request('user_playlists', { limit: 50 });
      if (!result.ok) return fail(res, result.error.code, result.error.message);
      const d = result.data || {};
      const rawLists = [];
      const pushList = (arr) => { if (Array.isArray(arr)) for (const x of arr) if (x && (x.id || x.pid) && (x.name || x.title)) rawLists.push(x); };
      pushList(d.owned); pushList(d.owned?.list); pushList(d.owned?.playLists);
      pushList(d.liked ? [d.liked] : null); pushList(d.liked?.list);
      pushList(d.collected?.playLists); pushList(d.collected?.list);
      const seen = new Set();
      const items = [];
      for (const x of rawLists) {
        const pid = String(x.id || x.pid);
        if (seen.has(pid)) continue;
        seen.add(pid);
        items.push({ id: pid, name: clean(x.name || x.title), coverUrl: clean(x.pic || x.img || x.coverUrl || ''), count: Number(x.musicNum || x.total || x.songnum || 0) || undefined });
      }
      return json(res, { items, total: items.length });
    }

    if (route === '/user/liked-songs') {
      if (!sessionOf(req)) return fail(res, 'auth-required', '波点未登录');
      const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 50));
      await gate();
      const result = await createStatelessApi(req).request('liked_songs', { limit, offset: 0 });
      if (!result.ok) return fail(res, result.error.code, result.error.message);
      const list = Array.isArray(result.data?.list) ? result.data.list : [];
      return json(res, { items: list.map(toSong).filter((s) => s.id).map(songJson) });
    }

    if (route === '/recommendations' || route === '/personal/fm') {
      await gate();
      const op = route === '/recommendations' ? 'recommendations' : 'personal_fm';
      const result = await createStatelessApi(req).request(op, {});
      if (!result.ok) return fail(res, result.error.code, result.error.message);
      const d = result.data || {};
      const rawList = d.resultList || d.list || d.playLists || d.musicList || (Array.isArray(d) ? d : []);
      const isSong = route === '/personal/fm';
      const items = (Array.isArray(rawList) ? rawList : []).map(isSong ? toSong : (x) => ({
        id: String(x.id || ''), name: clean(x.name || x.title || ''), coverUrl: clean(x.pic || x.img || x.coverUrl || ''), count: Number(x.musicNum || 0) || undefined,
      })).filter((x) => x.id);
      return json(res, { items });
    }

    if (route === '/playlist/tracks' || route === '/album/tracks' || route === '/artist/songs') {
      const id = url.searchParams.get('id') || '';
      if (!/^\d+$/.test(id)) return fail(res, 'invalid-response', 'bad id');
      const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 30));
      const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0);
      const operation = route === '/playlist/tracks' ? 'playlist_tracks' : route === '/album/tracks' ? 'album_tracks' : 'artist_songs';
      const params = { id, limit, offset };
      if (operation === 'playlist_tracks') params.source = 5;
      await gate();
      const result = await createStatelessApi(req).request(operation, params);
      if (!result.ok) return fail(res, result.error.code, result.error.message);
      const field = operation === 'playlist_tracks' ? 'list' : 'resultList';
      const list = Array.isArray(result.data?.[field]) ? result.data[field] : [];
      const pagination = result.data?.bodianPagination || {};
      return json(res, {
        items: list.map(toSong).filter((song) => song.id).map(songJson),
        total: Number(result.data?.total) || list.length,
        hasMore: Boolean(pagination.hasMore),
      });
    }

    if (route === '/playlist/detail' || route === '/album/detail' || route === '/artist/detail') {
      const id = url.searchParams.get('id') || '';
      if (!/^\d+$/.test(id)) return fail(res, 'invalid-response', 'bad id');
      const operation = route === '/playlist/detail' ? 'playlist_detail' : route === '/album/detail' ? 'album_detail' : 'artist_detail';
      const params = { id };
      if (operation === 'playlist_detail') params.source = 5;
      await gate();
      const result = await createStatelessApi(req).request(operation, params);
      if (!result.ok) return fail(res, result.error.code, result.error.message);
      const raw = result.data?.resultList?.[0] || result.data?.musicInfo || result.data;
      return json(res, {
        id: String(raw?.id ?? id),
        type: operation === 'playlist_detail' ? 'playlist' : operation === 'album_detail' ? 'album' : 'artist',
        name: clean(raw?.name ?? raw?.title ?? ''),
        coverUrl: clean(raw?.albumPic ?? raw?.img ?? '') || undefined,
        trackCount: Number(raw?.total ?? 0) || undefined,
      });
    }

    return fail(res, 'unsupported', 'no such endpoint');
  } catch (error) {
    return fail(res, 'unavailable', '波点服务暂时不可用，请稍后重试');
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[folia-bodian-source] stateless listening on ${PORT}`);
});
