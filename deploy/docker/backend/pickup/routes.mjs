// deploy/docker/backend/pickup/routes.mjs
// 拾音 PickUp 第二段服务端路由（挂在 Folia 自带 backend 的 /api/pickup/* 下，不新增常驻大内存服务）。
//
// 安全与凭据边界（规范 §12 硬约束）：
// - 凭据仅通过请求头传入（X-Pickup-Netease / X-Pickup-QQ / X-Pickup-Kugou / X-Pickup-Kugou-Device / X-Pickup-Bodian / X-Pickup-Bodian-Client / X-Pickup-Bodian-Device）；
// - 本模块不 require fs（除 import 内置模块外绝不写任何文件），不建数据库连接，不打带凭据的日志；
// - 所有响应 Cache-Control: no-store；
// - 音频播放统一返回同源流地址 `/api/pickup/stream?ticket=<AES-256-GCM密文>`：ticket 只封装上游音频 URL（不含用户凭据），
//   服务端用进程内随机密钥加解密、零持久化，解决第三方 CDN 无 CORS 头导致 `<audio crossOrigin="anonymous">` 失败的问题，并透传 Range。

import express from 'express';
import net from 'node:net';
import dns from 'node:dns/promises';
import { Readable } from 'node:stream';
import { readCredentials, parseCookiePairs, parseBodianSession, qqRawToken, netease, qq, kugou, bodian } from './upstream.mjs';
import { httpJson, sealStreamTicket, openStreamTicket, cleanText, UA, toInt } from './util.mjs';
import {
    homePayload, explorePayload, chartsPayload, playlistDetailPayload, albumRoutePayload,
    searchPlaylistsPayload, searchAlbumsPayload, myPayload,
} from './catalog.mjs';
import { searchSongs } from './search.mjs';
import { resolveAudio, resolveLyric, probeQualities } from './playback.mjs';

export const PICKUP_PLATFORMS = ['netease', 'qq', 'kugou', 'bodian'];

/** 根据请求头中是否带有对应凭据计算「本请求声明登录的平台」。 */
function declaredLoggedPlatforms(creds) {
    const out = [];
    if (creds.netease) out.push('netease');
    if (qqRawToken(creds.qq)) out.push('qq');
    const kg = parseCookiePairs(creds.kugou);
    if (kg.token && kg.userid) out.push('kugou');
    if (parseBodianSession(creds.bodian)) out.push('bodian');
    return out;
}

/** 内容归属用的有效登录判定：前端只把已通过 loginStatus 校验的平台放进 verified 参数。 */
function verifiedPlatforms(query) {
    const raw = String(query.verified || '');
    return raw.split(',').map((s) => s.trim()).filter((p) => PICKUP_PLATFORMS.includes(p));
}

const wrap = (fn) => async (req, res, next) => {
    try {
        await fn(req, res, next);
    } catch (err) {
        // 错误日志只打印平台错误类别名与消息前 80 字（不打印 req.headers / req.query / req.body）
        const msg = String(err?.message || err).slice(0, 80).replace(/[A-Za-z0-9+/=_-]{24,}/g, '<redacted>');
        console.error('[pickup-api] request error:', req.path, msg);
        if (!res.headersSent) res.status(500).json({ ok: false, code: 'internal-error', message: '服务端处理请求出现异常，请稍后重试' });
    }
};

const promiseTimeout = (promise, ms, fallback) => {
    let timer;
    return Promise.race([
        promise.finally(() => clearTimeout(timer)),
        new Promise((resolve) => { timer = setTimeout(() => resolve(fallback), ms); }),
    ]);
};

const withTimeout = (ms = 20000) => (req, res, next) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(new Error('pickup-timeout')), ms);
    req._pickupSignal = ctrl.signal;
    const cleanup = () => {
        clearTimeout(timer);
        req._pickupSignal = null;
    };
    res.on('close', cleanup);
    next();
};

/** 判断目标主机是否为内网/回环/元数据地址（防 SSRF，流代理只允许拉取公网 CDN 或本站 gateway 的 /lx/stream）。 */
async function isAllowedStreamUrl(targetUrl) {
    try {
        const u = new URL(targetUrl);
        if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
        if (u.username || u.password) return false;
        // LX 内部同源流（由 playback 拼成 http://gateway:8080/lx/stream?t=...）允许
        if (u.hostname === 'gateway' || u.hostname === 'lx-api') return u.pathname.startsWith('/lx/');
        if (u.hostname === '127.0.0.1' || u.hostname === 'localhost' || u.hostname === '0.0.0.0' || u.hostname === '::1') return false;
        const family = net.isIP(u.hostname);
        if (family === 4) {
            const parts = u.hostname.split('.').map(Number);
            if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0 || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) || (parts[0] === 192 && parts[1] === 168) || (parts[0] === 169 && parts[1] === 254)) return false;
            return true;
        }
        if (family === 6) return !u.hostname.startsWith('fc') && !u.hostname.startsWith('fd') && !u.hostname.startsWith('fe80');
        const addrs = await dns.lookup(u.hostname, { all: true });
        return addrs.every((a) => {
            if (a.family === 4) {
                const p = a.address.split('.').map(Number);
                return !(p[0] === 10 || p[0] === 127 || p[0] === 0 || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 192 && p[1] === 168) || (p[0] === 169 && p[1] === 254));
            }
            return !/^(fc|fd|fe80|::1)/i.test(a.address);
        });
    } catch {
        return false;
    }
}

/* ------------------------------------------------------------ 扫码与账号路由（纯内存转发） */

async function handleQrStart(platform, body) {
    const client = String(body.clientId || '').replace(/[^a-zA-Z0-9-]/g, '').slice(0, 64);
    const device = /^[a-f0-9]{32}$/.test(String(body.deviceId || '')) ? String(body.deviceId) : '';
    if (platform === 'netease') {
        const key = await netease.qrKey(undefined);
        if (!key) return { ok: false, message: '获取网易云二维码失败，请稍后重试' };
        const qrImg = await netease.qrCreate(key, undefined);
        return { ok: true, platform, key, qrImg, appHint: '打开「网易云音乐」App → 右上角扫一扫' };
    }
    if (platform === 'qq') {
        const key = await qq.qrKey(undefined);
        if (!key) return { ok: false, message: '获取 QQ 二维码失败，请稍后重试' };
        const qrImg = await qq.qrCreate(key, undefined);
        return { ok: true, platform, key, qrImg, appHint: '打开「QQ音乐」App → 我的 → 右上角扫一扫' };
    }
    if (platform === 'kugou') {
        const { key, image } = await kugou.loginQrKey(undefined);
        if (!key) return { ok: false, message: '获取酷狗二维码失败，请稍后重试' };
        const qrImg = image || await kugou.loginQrCreate(key, undefined);
        return { ok: true, platform, key, qrImg, appHint: '打开「酷狗音乐」App → 我的 → 左上角扫一扫' };
    }
    if (platform === 'bodian') {
        const d = await bodian.qrStart({ client, device });
        if (!d.key || !d.imageUrl) return { ok: false, message: d?.error?.message || '获取波点二维码失败，请稍后重试' };
        return { ok: true, platform, key: d.key, qrImg: d.imageUrl, appHint: '打开「波点音乐」App → 我的 → 扫一扫' };
    }
    return { ok: false, message: '不支持的平台' };
}

async function handleQrCheck(platform, body) {
    const key = String(body.key || '').trim();
    if (!key || key.length > 256) return { ok: false, state: 'expired' };
    const client = String(body.clientId || '').replace(/[^a-zA-Z0-9-]/g, '').slice(0, 64);
    const device = /^[a-f0-9]{32}$/.test(String(body.deviceId || '')) ? String(body.deviceId) : '';
    const signal = undefined;

    if (platform === 'netease') {
        const r = await netease.qrCheck(key, signal);
        if (r.code === 801) return { ok: true, state: 'waiting' };
        if (r.code === 802) return { ok: true, state: 'scanned' };
        if (r.code === 800) return { ok: true, state: 'expired' };
        if (r.code === 803) {
            const cookie = r.cookie || '';
            if (!cookie) return { ok: true, state: 'waiting', note: 'waiting-cookie' };
            const profile = await netease.loginStatus(cookie, signal);
            if (profile) {
                return { ok: true, state: 'confirmed', credential: { cookie }, profile };
            }
            // 有 cookie 但 loginStatus 暂未识别（偶发延迟），返回 cookie 让前端重试 status
            return { ok: true, state: 'confirmed', credential: { cookie }, profile: null };
        }
        return { ok: true, state: 'waiting' };
    }

    if (platform === 'qq') {
        const r = await qq.qrCheck(key, signal);
        if (r.state === 'confirmed' && r.cookie) {
            const cookie = r.cookie;
            const profile = await qq.loginStatus(cookie, signal);
            return { ok: true, state: 'confirmed', credential: { cookie }, profile };
        }
        return { ok: true, state: r.state || 'waiting' };
    }

    if (platform === 'kugou') {
        const r = await kugou.loginQrCheck(key, signal);
        if (r.state === 'confirmed' && r.token && r.userid) {
            const cookie = `token=${r.token}; userid=${r.userid}${r.dfid ? `; dfid=${r.dfid}` : ''}${r.vipToken ? `; vip_token=${r.vipToken}` : ''}${r.vipType ? `; vip_type=${r.vipType}` : ''}`;
            return {
                ok: true,
                state: 'confirmed',
                credential: {
                    cookie,
                    token: r.token,
                    userid: r.userid,
                    dfid: r.dfid || '',
                    vipToken: r.vipToken || '',
                    vipType: String(r.vipType || ''),
                },
                profile: null, // profile 前端随后用 auth/status 拉（带昵称头像）
            };
        }
        return { ok: true, state: r.state || 'waiting' };
    }

    if (platform === 'bodian') {
        const d = await bodian.qrCheck(key, { client, device, signal });
        const state = d.state || (d.error ? 'expired' : 'waiting');
        if (state === 'confirmed' && d.uid && d.token) {
            return {
                ok: true,
                state: 'confirmed',
                credential: { uid: String(d.uid), token: String(d.token) },
                profile: d.user ? { id: String(d.uid), nickname: cleanText(d.user.nickname || '波点用户'), avatarUrl: String(d.user.avatarUrl || '') } : { id: String(d.uid), nickname: cleanText(d.name || '波点用户'), avatarUrl: String(d.avatarUrl || '') },
            };
        }
        if (d.error) return { ok: false, state: state === 'expired' ? 'expired' : 'waiting', message: String(d.error.message || '').slice(0, 80) };
        return { ok: true, state };
    }
    return { ok: false, message: '不支持的平台' };
}

async function handleAuthStatus(creds, body) {
    const signal = undefined;
    const bodianOpts = { creds: creds.bodian, client: creds.bodianClient, device: creds.bodianDevice, signal };
    const [ne, qqP, kgP, bdP] = await Promise.allSettled([
        netease.loginStatus(creds.netease, signal),
        qq.loginStatus(creds.qq, signal),
        kugou.userDetail({ auth: creds.kugou, device: creds.kugouDevice }, signal),
        bodian.loginStatus(bodianOpts),
    ]);
    const val = (s) => (s.status === 'fulfilled' ? s.value : null);
    return {
        accounts: {
            netease: val(ne),
            qq: val(qqP),
            kugou: val(kgP),
            bodian: val(bdP),
        },
    };
}

/* ------------------------------------------------------------ 挂载 Express Router */

export function mountPickupRoutes(app, { jsonBody }) {
    const router = express.Router({ caseSensitive: true, strict: false });

    router.use('/api/pickup', (_req, res, next) => {
        res.set('Cache-Control', 'no-store');
        res.set('Pragma', 'no-cache');
        res.set('X-Content-Type-Options', 'nosniff');
        next();
    });

    router.get('/api/pickup/healthz', (_req, res) => {
        res.json({ ok: true, service: 'pickup-backend' });
    });

    router.get('/api/pickup/home', withTimeout(18000), wrap(async (req, res) => {
        const creds = readCredentials(req);
        const platform = String(req.query.platform || '');
        const vps = verifiedPlatforms(req.query);
        const loggedVerified = PICKUP_PLATFORMS.includes(platform) && vps.includes(platform) && declaredLoggedPlatforms(creds).includes(platform);
        const effPlatform = loggedVerified ? platform : '';
        const uid = String(req.query.uid || '');
        const data = await homePayload(effPlatform, creds, loggedVerified, uid, req._pickupSignal);
        res.json({ ok: true, ...data });
    }));

    router.get('/api/pickup/explore', withTimeout(15000), wrap(async (req, res) => {
        const creds = readCredentials(req);
        const platform = String(req.query.platform || '');
        const vps = verifiedPlatforms(req.query);
        const loggedVerified = PICKUP_PLATFORMS.includes(platform) && vps.includes(platform) && declaredLoggedPlatforms(creds).includes(platform);
        const data = await explorePayload(String(req.query.cat || '推荐'), platform, loggedVerified, req._pickupSignal);
        res.json({ ok: true, ...data });
    }));

    router.get('/api/pickup/charts', withTimeout(15000), wrap(async (req, res) => {
        const creds = readCredentials(req);
        const platform = String(req.query.platform || '');
        const vps = verifiedPlatforms(req.query);
        const loggedVerified = PICKUP_PLATFORMS.includes(platform) && vps.includes(platform) && declaredLoggedPlatforms(creds).includes(platform);
        const data = await chartsPayload(platform, loggedVerified, req._pickupSignal, creds);
        res.json({ ok: true, ...data });
    }));

    router.get('/api/pickup/playlist', withTimeout(18000), wrap(async (req, res) => {
        const creds = readCredentials(req);
        const id = String(req.query.id || '');
        if (!id) return res.status(400).json({ ok: false, message: '缺少歌单 id' });
        const data = await albumRoutePayload(id, creds, req._pickupSignal);
        if (!data) return res.status(404).json({ ok: false, message: '未找到该歌单或榜单' });
        res.json({ ok: true, detail: data });
    }));

    router.get('/api/pickup/library', withTimeout(20000), wrap(async (req, res) => {
        const creds = readCredentials(req);
        const platform = String(req.query.platform || '');
        const uid = String(req.query.uid || '');
        const data = await myPayload(platform, creds, uid, req._pickupSignal);
        res.json({ ok: true, ...data });
    }));

    router.post('/api/pickup/search', jsonBody, withTimeout(20000), wrap(async (req, res) => {
        const creds = readCredentials(req);
        const keyword = String(req.body?.keyword || '').trim().slice(0, 80);
        const loggedPlatforms = declaredLoggedPlatforms(creds);
        const result = await searchSongs({ keyword, creds, loggedPlatforms, signal: req._pickupSignal });
        res.json({ ok: true, ...result });
    }));

    router.post('/api/pickup/search-playlists', jsonBody, withTimeout(15000), wrap(async (req, res) => {
        const creds = readCredentials(req);
        const keyword = String(req.body?.keyword || '').trim().slice(0, 80);
        const items = await searchPlaylistsPayload(keyword, creds, req._pickupSignal);
        res.json({ ok: true, items, total: items.length });
    }));

    router.post('/api/pickup/search-albums', jsonBody, withTimeout(15000), wrap(async (req, res) => {
        const keyword = String(req.body?.keyword || '').trim().slice(0, 80);
        const items = await searchAlbumsPayload(keyword, req._pickupSignal);
        res.json({ ok: true, items, total: items.length });
    }));

    router.post('/api/pickup/playback/resolve', jsonBody, withTimeout(24000), wrap(async (req, res) => {
        const creds = readCredentials(req);
        const song = req.body?.song;
        if (!song || typeof song !== 'object' || !song.title) {
            return res.status(400).json({ ok: false, code: 'bad-request', message: '缺少歌曲信息' });
        }
        const quality = String(req.body?.quality || 'standard');
        const result = await resolveAudio({ song, creds, quality, signal: req._pickupSignal });
        if (!result.ok) {
            // ④ 明确提示需会员/无版权，绝不返回其他歌顶替
            return res.status(200).json(result);
        }
        // 统一封装为同源流地址（AES-GCM 不透明票据，不含任何账号 token）
        const ticket = sealStreamTicket(result.directUrl);
        const streamUrl = `/api/pickup/stream?ticket=${encodeURIComponent(ticket)}`;
        // 起播优先：歌词最多等待 2.2 秒，超时先返回空歌词让前端立即起播音频，前端随后异步补齐歌词
        const lyric = await promiseTimeout(
            resolveLyric({ song, lyricRef: result.lyricRef, creds }).catch(() => ({ ok: false, format: 'lrc', lrc: '', yrc: '', tlyric: '' })),
            2200,
            { ok: false, format: 'lrc', lrc: '', yrc: '', tlyric: '' },
        );
        res.json({
            ok: true,
            url: streamUrl,
            platform: result.platform,
            originSrc: song.originSrc || song.platform,
            playSrc: result.platform,
            tier: result.tier,
            branch: result.branch,
            quality: result.quality,
            bitrateKbps: result.bitrateKbps || 0,
            audioFormat: result.audioFormat || '',
            via: result.via || '',
            aggUpstreamVia: result.aggUpstreamVia || '',
            freeLane: Boolean(result.freeLane),
            preview: false,
            switched: result.switched,
            lyricRef: result.lyricRef,
            lyric,
        });
    }));

    // 音质档位探测：以同一首歌按 high/lossless 重新取流并以真实码率比较，返回实际可用档位（单档时前端不显示切换按钮）
    router.post('/api/pickup/playback/qualities', jsonBody, withTimeout(24000), wrap(async (req, res) => {
        const creds = readCredentials(req);
        const song = req.body?.song;
        if (!song || typeof song !== 'object' || !song.title) {
            return res.status(400).json({ ok: false, code: 'bad-request', message: '缺少歌曲信息' });
        }
        const result = await probeQualities({ song, creds, signal: req._pickupSignal });
        res.json(result);
    }));

    router.post('/api/pickup/lyric', jsonBody, withTimeout(15000), wrap(async (req, res) => {
        const creds = readCredentials(req);
        const song = req.body?.song || {};
        const lyricRef = req.body?.lyricRef || null;
        const result = await resolveLyric({ song, lyricRef, creds, signal: req._pickupSignal });
        res.json(result);
    }));

    // 同源音频流代理：透传 Range、带 CORS、无缓冲管道转发
    router.all('/api/pickup/stream', wrap(async (req, res) => {
        const ticket = String(req.query.ticket || '');
        if (!ticket) return res.status(400).end();
        const targetUrl = openStreamTicket(ticket);
        if (!targetUrl) return res.status(403).json({ error: 'invalid stream ticket' });
        if (!(await isAllowedStreamUrl(targetUrl))) return res.status(403).json({ error: 'target not allowed' });

        const headers = { 'User-Agent': UA, Accept: '*/*' };
        if (req.headers.range) headers.Range = req.headers.range;
        try {
            const upstream = await fetch(targetUrl, {
                method: req.method === 'HEAD' ? 'HEAD' : 'GET',
                headers,
                redirect: 'follow',
            });
            if (upstream.status !== 200 && upstream.status !== 206) {
                try { await upstream.body?.cancel(); } catch { /* ignore */ }
                return res.status(upstream.status === 404 ? 404 : 502).json({ error: 'upstream audio unavailable' });
            }
            const ct = String(upstream.headers.get('content-type') || 'audio/mpeg');
            if (ct.includes('text/html') || ct.includes('application/json')) {
                try { await upstream.body?.cancel(); } catch { /* ignore */ }
                return res.status(502).json({ error: 'non-audio upstream' });
            }
            const passHeaders = ['content-type', 'content-length', 'content-range', 'accept-ranges'];
            passHeaders.forEach((h) => {
                const v = upstream.headers.get(h);
                if (v) res.setHeader(h, v);
            });
            if (!upstream.headers.get('accept-ranges')) res.setHeader('Accept-Ranges', 'bytes');
            if (!upstream.headers.get('content-type')) res.setHeader('Content-Type', 'audio/mpeg');
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
            res.setHeader('Cache-Control', 'no-store');
            res.status(upstream.status);
            if (req.method === 'HEAD' || !upstream.body) {
                try { await upstream.body?.cancel(); } catch { /* ignore */ }
                return res.end();
            }
            const stream = Readable.fromWeb(upstream.body);
            const onClose = () => { try { stream.destroy(); } catch { /* ignore */ } };
            res.on('close', onClose);
            stream.on('error', () => { try { res.destroy(); } catch { /* ignore */ } });
            stream.pipe(res);
        } catch {
            if (!res.headersSent) res.status(502).json({ error: 'stream failed' });
            else { try { res.end(); } catch { /* ignore */ } }
        }
    }));

    router.post('/api/pickup/auth/qr/start', jsonBody, withTimeout(18000), wrap(async (req, res) => {
        const platform = String(req.body?.platform || '');
        const result = await handleQrStart(platform, req.body || {});
        res.status(result.ok ? 200 : 502).json(result);
    }));

    router.post('/api/pickup/auth/qr/check', jsonBody, withTimeout(22000), wrap(async (req, res) => {
        const platform = String(req.body?.platform || '');
        const result = await handleQrCheck(platform, req.body || {});
        res.status(result.ok || result.state ? 200 : 500).json(result);
    }));

    router.post('/api/pickup/auth/status', jsonBody, withTimeout(15000), wrap(async (req, res) => {
        const creds = readCredentials(req);
        const result = await handleAuthStatus(creds, req.body || {});
        res.json({ ok: true, ...result });
    }));

    router.post('/api/pickup/auth/logout', jsonBody, withTimeout(8000), wrap(async (req, res) => {
        // 服务端无持久化会话可清；仅对 QQ 尝试通知上游撤销该 token（失败也不影响前端清本地存储）
        const creds = readCredentials(req);
        const platform = String(req.body?.platform || '');
        if (platform === 'qq' && qqRawToken(creds.qq)) {
            await httpJson('http://qq-api:3000/logout', { headers: { 'X-QQ-Session': qqRawToken(creds.qq) }, timeoutMs: 5000 }).catch(() => null);
        }
        res.json({ ok: true });
    }));

    app.use(router);
}

export { pickLsrfGuardNote };
function pickLsrfGuardNote() { return true; }
