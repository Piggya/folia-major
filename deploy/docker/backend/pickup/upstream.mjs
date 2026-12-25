// deploy/docker/backend/pickup/upstream.mjs
// 各音源 sidecar 的调用适配层（backend 在 folia-internal 网络内直连 sidecar，不经宝塔公网入口）。
// 硬约束：
// - 凭据只从浏览器自定义请求头读入（readCredentials），仅在本次请求内存中转发给上游 sidecar；
// - 不缓存、不写文件、不写日志；URL 中绝不拼接 cookie/token（防止落 sidecar stdout 或访问日志）；
// - 酷狗 cookie 走 Authorization 头（sidecar server.js 用 cookieToJson 合并到 query.cookie），URL 只放非敏感业务参数。

import crypto from 'node:crypto';
import { httpJson, cleanText, artistText, httpsUrl, toInt, pickLyricText, neteaseLyricToLrc, stripBom } from './util.mjs';

const NET = process.env.PICKUP_NETEASE_BASE || 'http://netease-api:3000';
const KG = process.env.PICKUP_KUGOU_BASE || 'http://kugou-api:3000';
const QQ = process.env.PICKUP_QQ_BASE || 'http://qq-api:3000';
const BODIAN = process.env.PICKUP_BODIAN_BASE || 'http://bodian-api:3000';
const ANON = process.env.PICKUP_ANONYMOUS_BASE || 'http://anonymous-api:3000';
const LX = process.env.PICKUP_LX_BASE || 'http://lx-api:3000';
const GATEWAY = process.env.PICKUP_GATEWAY_BASE || 'http://gateway:8080';

export const SIDE_CAR = { NET, KG, QQ, BODIAN, ANON, LX, GATEWAY };

/** 防缓存参数（仅用于非凭据 catalog 查询；sidecar 缓存键为完整 URL）。 */
const bust = () => `_pk=${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** 网易云 yrc 逐字歌词校验（格式 [ms,dur](...)，不能走只认冒号时间戳的 pickLyricText）。 */
export const pickYrcText = (raw) => {
    const text = stripBom(raw).trim();
    if (!text) return '';
    if (!/\[\d+,\d+\]/.test(text)) return '';
    return text;
};

/** 标准 LRC 校验（兼容去掉歌词制作信息等纯文本行、剥 BOM）。 */
export const pickLrcText = (raw) => {
    const cleaned = stripBom(raw).replace(/\r\n/g, '\n').trim();
    return pickLyricText(cleaned);
};

/**
 * 平台凭据对象：只在当前 HTTP 请求生命周期内存在。
 * - netease: 网易云 cookie 字符串（如 MUSIC_U=...; ）
 * - qq: 浏览器 localStorage['online_provider:qq:cookie']，形如 qqmusic_session=<token>（或纯 token）
 * - kugou: 酷狗账号 cookie 串（token=..; userid=..; vip_token=..; dfid=..）
 * - kugouDevice: 酷狗设备 cookie 串（dfid=..; KUGOU_API_MID=..; KUGOU_API_WEBGL=..，浏览器生成并存 localStorage）
 * - bodian: 波点会话头值（支持 JSON {uid,token} 或 uid=..; token=..）
 * - bodianClient / bodianDevice: 浏览器隔离 id（UUID / 32位 hex）
 */
export function readCredentials(req) {
    const header = (name) => {
        const v = req.headers[name];
        return Array.isArray(v) ? v.join('; ') : (typeof v === 'string' ? v : '');
    };
    const cleanRaw = (name, max = 4096) => {
        const v = header(name).replace(/[\r\n]/g, '').trim();
        if (!v) return '';
        try { return decodeURIComponent(v).slice(0, max); } catch { return v.slice(0, max); }
    };
    return {
        netease: cleanRaw('x-pickup-netease', 4096),
        qq: cleanRaw('x-pickup-qq', 2048),
        kugou: cleanRaw('x-pickup-kugou', 4096),
        kugouDevice: cleanRaw('x-pickup-kugou-device', 1024),
        bodian: cleanRaw('x-pickup-bodian', 4096),
        bodianClient: cleanRaw('x-pickup-bodian-client', 128),
        bodianDevice: cleanRaw('x-pickup-bodian-device', 64),
    };
}

/** 从 kugou cookie 字符串解析对象（安全：按第一个 = 分割，保留 value 里的 =）。 */
export function parseCookiePairs(str) {
    const out = {};
    for (const part of String(str || '').split(';')) {
        const i = part.indexOf('=');
        if (i <= 0) continue;
        const k = part.slice(0, i).trim();
        const v = part.slice(i + 1).trim();
        if (k && v && v !== 'undefined' && v !== 'null') out[k] = v;
    }
    return out;
}

export const pairsToCookie = (obj) => Object.entries(obj || {}).filter(([k, v]) => k && v).map(([k, v]) => `${k}=${v}`).join('; ');

export const parseKugouCookie = parseCookiePairs;

/** QQ X-QQ-Session 头必须传「裸 token」（Folia qqTransport.ts 明确：header 收裸 token，?cookie= 收整串）。 */
export const qqRawToken = (creds) => {
    const s = String(creds || '').trim();
    if (!s) return '';
    if (s.includes('=')) {
        for (const p of s.split(';')) {
            const i = p.indexOf('=');
            if (i > 0 && p.slice(0, i).trim().toLowerCase() === 'qqmusic_session') return p.slice(i + 1).trim();
        }
    }
    return s.replace(/^qqmusic_session=/i, '').trim();
};

/* ------------------------------------------------------------ 网易云 */

/** 极简内存并发闸门（限制 sidecar 并发，防止 96MiB 小 cgroup 容器被突发并发请求 OOM kill）。 */
function createLimiter(maxConcurrent) {
    let active = 0;
    const queue = [];
    const pump = () => {
        while (active < maxConcurrent && queue.length) {
            const job = queue.shift();
            active++;
            Promise.resolve()
                .then(job.fn)
                .then(job.resolve, job.reject)
                .finally(() => { active--; pump(); });
        }
    };
    return (fn) => new Promise((resolve, reject) => { queue.push({ fn, resolve, reject }); pump(); });
}
const neteaseLimit = createLimiter(4);
const kugouLimit = createLimiter(5);
const qqLimit = createLimiter(5);

export async function neteaseGet(path, { creds = '', timeoutMs = 8000, signal, cache = false } = {}) {
    return neteaseLimit(async () => {
        const sep = path.includes('?') ? '&' : '?';
        // 凭据请求不加缓存；公开只读接口允许 sidecar 内部缓存命中（降低上游与内存压力）
        const url = `${NET}${path}${cache || !creds ? '' : `${sep}${bust()}`}`;
        const headers = {};
        if (creds) headers.Cookie = creds; // 凭据走 Cookie 请求头，不进 URL
        return httpJson(url, { timeoutMs, signal, headers });
    });
}

export const netease = {
    async search(keyword, limit = 20, creds = '', signal) {
        const r = await neteaseGet(`/cloudsearch?keywords=${encodeURIComponent(keyword)}&limit=${limit}&type=1`, { creds, signal });
        return Array.isArray(r?.data?.result?.songs) ? r.data.result.songs : [];
    },
    async searchPlaylists(keyword, limit = 20, creds = '', signal) {
        const r = await neteaseGet(`/cloudsearch?keywords=${encodeURIComponent(keyword)}&limit=${limit}&type=1000`, { creds, signal });
        return Array.isArray(r?.data?.result?.playlists) ? r.data.result.playlists : [];
    },
    async searchAlbums(keyword, limit = 16, creds = '', signal) {
        const r = await neteaseGet(`/cloudsearch?keywords=${encodeURIComponent(keyword)}&limit=${limit}&type=10`, { creds, signal });
        return Array.isArray(r?.data?.result?.albums) ? r.data.result.albums : [];
    },
    async songUrl(id, creds = '', level = 'standard', signal) {
        const r = await neteaseGet(`/song/url/v1?id=${encodeURIComponent(id)}&level=${encodeURIComponent(level)}`, { creds, signal });
        const entry = Array.isArray(r?.data?.data) ? r.data.data[0] : null;
        if (!entry) return null;
        const hasUrl = Boolean(entry.url);
        const trial = Boolean(entry.freeTrialInfo);
        return {
            url: httpsUrl(entry.url),
            preview: trial,
            code: toInt(entry.code),
            br: toInt(entry.br),
            type: String(entry.type || ''),
            size: toInt(entry.size),
            fee: toInt(entry.fee),
        };
    },
    async songDetails(ids, signal) {
        if (!ids?.length) return [];
        const r = await neteaseGet(`/song/detail?ids=${ids.map(encodeURIComponent).join(',')}`, { signal });
        return Array.isArray(r?.data?.songs) ? r.data.songs : [];
    },
    async lyric(id, signal) {
        const r = await neteaseGet(`/lyric/new?id=${encodeURIComponent(id)}`, { signal });
        const d = r?.data || {};
        let lrc = typeof d?.lrc?.lyric === 'string' ? pickLrcText(neteaseLyricToLrc(d.lrc.lyric)) : '';
        if (!lrc) lrc = pickLrcText(d?.lrc?.lyric);
        const yrc = pickYrcText(d?.yrc?.lyric);
        const trans = pickLrcText(d?.tlyric?.lyric) || stripBom(d?.tlyric?.lyric || '');
        const ytlyric = pickLrcText(d?.ytlrc?.lyric) || stripBom(d?.ytlrc?.lyric || '');
        return { lrc, yrc, tlyric: trans, ytlyric: ytlyric || trans };
    },
    async personalized(limit = 12, signal) {
        const r = await neteaseGet(`/personalized?limit=${limit}`, { signal, cache: true });
        return Array.isArray(r?.data?.result) ? r.data.result : [];
    },
    async highquality(limit = 12, signal) {
        const r = await neteaseGet(`/top/playlist/highquality?limit=${limit}`, { signal, cache: true });
        return Array.isArray(r?.data?.playlists) ? r.data.playlists : [];
    },
    async catPlaylists(cat, limit = 24, signal) {
        const r = await neteaseGet(`/top/playlist?cat=${encodeURIComponent(cat)}&limit=${limit}&order=hot`, { signal, cache: true });
        return Array.isArray(r?.data?.playlists) ? r.data.playlists : [];
    },
    async toplist(signal) {
        const r = await neteaseGet('/toplist', { signal, cache: true });
        return Array.isArray(r?.data?.list) ? r.data.list : [];
    },
    async playlistDetail(id, creds = '', signal) {
        const r = await neteaseGet(`/playlist/detail?id=${encodeURIComponent(id)}`, { creds, signal });
        return r?.data?.playlist || null;
    },
    async playlistTracks(id, limit = 100, creds = '', signal) {
        const r = await neteaseGet(`/playlist/track/all?id=${encodeURIComponent(id)}&limit=${limit}`, { creds, signal });
        const songs = Array.isArray(r?.data?.songs) ? r.data.songs : [];
        if (songs.length || r?.data?.code === 200) return songs;
        const detail = await neteaseGet(`/playlist/detail?id=${encodeURIComponent(id)}`, { creds, signal });
        return Array.isArray(detail?.data?.playlist?.tracks) ? detail.data.playlist.tracks.slice(0, limit) : [];
    },
    async albumDetail(id, creds = '', signal) {
        const r = await neteaseGet(`/album?id=${encodeURIComponent(id)}`, { creds, signal });
        const al = r?.data?.album || null;
        const songs = Array.isArray(r?.data?.songs) ? r.data.songs : [];
        return { album: al, songs };
    },
    async albumFromQQFallback() { return null; },
    async newsong(limit = 12, signal) {
        const r = await neteaseGet(`/personalized/newsong?limit=${limit}`, { signal, cache: true });
        return Array.isArray(r?.data?.result) ? r.data.result : [];
    },
    async topSong(type = 0, signal) {
        const r = await neteaseGet(`/top/song?type=${type}`, { signal, cache: true });
        return Array.isArray(r?.data?.data?.summary) ? r.data.data.summary : (Array.isArray(r?.data?.data) ? r.data.data : []);
    },
    async recommendResource(creds = '', signal) {
        const r = await neteaseGet('/recommend/resource', { creds, signal });
        return Array.isArray(r?.data?.recommend) ? r.data.recommend : [];
    },
    async recommendSongs(creds = '', signal) {
        const r = await neteaseGet('/recommend/songs', { creds, signal });
        return Array.isArray(r?.data?.data?.dailySongs) ? r.data.data.dailySongs : [];
    },
    async personalFm(creds = '', signal) {
        const r = await neteaseGet('/personal/fm', { creds, signal });
        return Array.isArray(r?.data?.data) ? r.data.data : [];
    },
    async userPlaylist(uid, creds = '', signal) {
        const r = await neteaseGet(`/user/playlist?uid=${encodeURIComponent(uid)}&limit=60`, { creds, signal });
        return Array.isArray(r?.data?.playlist) ? r.data.playlist : [];
    },
    async likedSongIds(uid, creds = '', signal) {
        const r = await neteaseGet(`/likelist?uid=${encodeURIComponent(uid)}`, { creds, signal });
        return Array.isArray(r?.data?.ids) ? r.data.ids.map(String) : [];
    },
    async loginStatus(creds = '', signal) {
        if (!creds) return null;
        const r = await neteaseGet('/login/status', { creds, signal });
        const d = r?.data?.data || r?.data || {};
        const profile = d.profile || null;
        if (!profile) return null;
        return {
            id: String(profile.userId ?? profile.id ?? ''),
            nickname: cleanText(profile.nickname || '网易云用户'),
            avatarUrl: httpsUrl(profile.avatarUrl || ''),
            vipType: toInt(d.account?.vipType ?? profile.vipType),
        };
    },
    async qrKey(signal) {
        for (let attempt = 0; attempt < 2; attempt++) {
            const r = await neteaseGet('/login/qr/key', { signal, timeoutMs: 8000 });
            const k = r?.data?.data?.unikey || r?.data?.unikey || '';
            if (k) return k;
            await new Promise((res) => setTimeout(res, 300));
        }
        return '';
    },
    async qrCreate(key, signal) {
        for (let attempt = 0; attempt < 2; attempt++) {
            const r = await neteaseGet(`/login/qr/create?key=${encodeURIComponent(key)}&qrimg=true`, { signal, timeoutMs: 8000 });
            const img = r?.data?.data?.qrimg || r?.data?.qrimg || '';
            if (img) return img;
            await new Promise((res) => setTimeout(res, 300));
        }
        return '';
    },
    async qrCheck(key, signal) {
        const r = await neteaseGet(`/login/qr/check?key=${encodeURIComponent(key)}`, { signal });
        const d = r?.data || {};
        // 803 成功时从响应体 cookie 字段取（网关/sidecar Set-Cookie 已隐藏），绝不落 cookie jar
        return { code: toInt(d.code), message: cleanText(d.message || ''), cookie: typeof d.cookie === 'string' ? d.cookie : '' };
    },
};

/* ------------------------------------------------------------ 酷狗 */

/**
 * 酷狗请求：cookie 只放 Authorization 头，绝不进 URL（server.js 会打 originalUrl 到 stdout）。
 * device 里必须带合法 dfid（非 '-'）+ KUGOU_API_MID（md5 转十进制）+ KUGOU_API_WEBGL（纯数字），
 * 避免 20028 与触发 SSA 时的 generateWebGLHash is not defined。
 * 返回 { body, status, dfidUpdated, newDfid }。
 */
export async function kugouRequest(path, { auth = '', device = '', timeoutMs = 8000, signal, method = 'GET', body } = {}) {
    const devMap = parseCookiePairs(device);
    const authMap = parseCookiePairs(auth);
    const merged = { ...devMap, ...authMap };
    // 兜底设备指纹：缺合法 mid/webgl 时临时生成（仅请求内存，绝不落盘），避免 20028 与 generateWebGLHash 崩溃
    if (!merged.KUGOU_API_MID || !/^\d{30,42}$/.test(String(merged.KUGOU_API_MID))) {
        merged.KUGOU_API_MID = kugouDeviceFromSeed(crypto.randomUUID()).KUGOU_API_MID;
    }
    if (!merged.KUGOU_API_WEBGL || !/^\d{16,20}$/.test(String(merged.KUGOU_API_WEBGL))) {
        merged.KUGOU_API_WEBGL = kugouDeviceFromSeed(String(merged.KUGOU_API_MID)).KUGOU_API_WEBGL;
    }

    const buildHeader = (m) => {
        const obj = {};
        for (const k of ['dfid', 'token', 'userid', 'vip_token', 'vip_type', 't1', 'KUGOU_API_MID', 'KUGOU_API_WEBGL', 'KUGOU_API_GUID']) {
            if (m[k]) obj[k] = m[k];
        }
        // 浏览器本地存的 dfid 不允许被随机占位覆盖；若无 dfid 则由 registerDev 补齐
        return pairsToCookie(obj);
    };

    const doOnce = async (hdr, sig) => kugouLimit(async () => {
        const headers = {};
        if (hdr) headers.Authorization = hdr;
        let url = `${KG}${path}`;
        let bodyStr;
        if (method === 'POST') {
            headers['Content-Type'] = 'application/json';
            bodyStr = JSON.stringify(body || {});
        }
        return httpJson(url, { timeoutMs, signal: sig, headers, method, body: bodyStr });
    });

    let r = await doOnce(buildHeader(merged), signal);
    const getCode = (res) => toInt(res?.data?.errcode ?? res?.data?.error_code ?? (res?.data?.status === 2 ? 20028 : 0));
    const getStatus = (res) => toInt(res?.data?.status);
    let isVerify = getCode(r) === 20028 || (getStatus(r) === 2 && /验证/.test(String(r?.data?.error || '')));

    if (isVerify) {
        // 重新注册 dfid（匿名设备注册，不携带用户 token）并带上合法 mid/webgl 重试
        const regAuth = pairsToCookie({ KUGOU_API_MID: merged.KUGOU_API_MID, KUGOU_API_WEBGL: merged.KUGOU_API_WEBGL });
        const reg = await httpJson(`${KG}/register/dev`, { method: 'GET', headers: regAuth ? { Authorization: regAuth } : {}, timeoutMs: 6000, signal });
        const newDfid = reg?.data?.data?.dfid || reg?.data?.dfid || '';
        if (newDfid) {
            merged.dfid = newDfid;
            r = await doOnce(buildHeader(merged), signal);
            isVerify = getCode(r) === 20028 || (getStatus(r) === 2 && /验证/.test(String(r?.data?.error || '')));
            if (!isVerify || getCode(r) !== 20028) {
                return { body: r?.data || null, httpStatus: r?.status || 0, dfid: newDfid };
            }
        }
    }
    return { body: r?.data || null, httpStatus: r?.status || 0, dfid: merged.dfid || '' };
}

/** 兼容 kugoumusicapi 直接返回 data 体或 {data: ...} 包装。 */
export const kugouData = (body) => {
    if (!body || typeof body !== 'object') return {};
    if (body.data && typeof body.data === 'object') return body.data;
    return body;
};

export const kugou = {
    async registerDev(device = '', signal) {
        const devMap = parseCookiePairs(device);
        const hdr = pairsToCookie({ KUGOU_API_MID: devMap.KUGOU_API_MID, KUGOU_API_WEBGL: devMap.KUGOU_API_WEBGL });
        const r = await httpJson(`${KG}/register/dev`, { headers: hdr ? { Authorization: hdr } : {}, timeoutMs: 7000, signal });
        return { dfid: r?.data?.data?.dfid || r?.data?.dfid || '' };
    },
    async search(keyword, pagesize = 20, { auth = '', device = '' } = {}, signal) {
        const r = await kugouRequest(`/search?keywords=${encodeURIComponent(keyword)}&page=1&pagesize=${pagesize}`, { auth, device, signal });
        const d = kugouData(r.body);
        return Array.isArray(d.lists) ? d.lists : [];
    },
    /**
     * 酷狗取流：/song/url（支持匿名 dfid）→（有登录 token 时）/song/url/new VIP 权益端点。
     * 严格区分完整版与试听片段（hash_offset 在 60s/试听窗口内则判 preview，不当完整版播放）。
     */
    async songUrl(hash, { albumId = '', albumAudioId = '', auth = '', device = '', quality = '128', signal, isVipHint = false } = {}) {
        const cleanHash = String(hash || '').toLowerCase();
        const cleanAlbumId = albumId && /^\d+$/.test(String(albumId)) ? String(albumId) : '';
        const cleanMix = albumAudioId && /^\d+$/.test(String(albumAudioId)) ? String(albumAudioId) : '';
        const extra = `${cleanAlbumId ? `&album_id=${cleanAlbumId}` : ''}${cleanMix ? `&album_audio_id=${cleanMix}` : ''}`;
        const authMap = parseCookiePairs(auth);

        // 1. 有账号 token 时先试 /song/url/new（VIP 账号拿完整会员音质）
        if (authMap.token) {
            const rn = await kugouRequest(`/song/url/new?hash=${encodeURIComponent(cleanHash)}&quality=${quality}${extra}`, { auth, device, signal });
            const b = rn.body || {};
            const d = b?.data !== undefined ? b.data : kugouData(b);
            const entry = Array.isArray(d) ? (d[0] || {}) : (d && typeof d === 'object' ? d : {});
            const urls = entry?.url || entry?.play_url || [];
            const rawUrl = Array.isArray(urls) ? urls.find((u) => typeof u === 'string' && u) : urls;
            const urlStr = typeof rawUrl === 'string' ? httpsUrl(rawUrl) : '';
            const ho = entry?.hash_offset;
            const isFragment = Boolean(ho && toInt(ho.end_ms) > 0 && (toInt(ho.end_ms) - toInt(ho.start_ms)) < 150000 && toInt(ho.end_ms) < 200000);
            const priv = toInt(entry?.priv_status);
            const encrypted = /\.(kgm|kgma|vpr|ncm)(\?|$)/i.test(urlStr);
            if (urlStr && !encrypted && !isFragment && (priv > 0 || toInt(entry?.status) === 1 || toInt(entry?.status) === 0)) {
                return { url: urlStr, preview: false, privStatus: priv, vip: priv > 0, br: toInt(entry?.bitrate), newDfid: rn.dfid };
            }
        }

        // 2. 普通 /song/url
        const r = await kugouRequest(`/song/url?hash=${encodeURIComponent(cleanHash)}&quality=${quality}${extra}`, { auth, device, signal });
        const rawBody = r.body || {};
        // kugoumusicapi /song/url 可能返回 {status:1,data:{...entry}} 或直接 entry 字段
        const d = rawBody.data && typeof rawBody.data === 'object' && !Array.isArray(rawBody.data) && ('priv_status' in rawBody.data || 'url' in rawBody.data || 'hash_offset' in rawBody.data)
            ? rawBody.data
            : (Array.isArray(rawBody.data) ? (rawBody.data[0] || {}) : kugouData(rawBody));
        const entry = Array.isArray(d) ? (d[0] || {}) : (d && typeof d === 'object' ? d : {});
        const urls = entry?.url || entry?.play_url || '';
        const rawUrl = Array.isArray(urls) ? urls.find((u) => typeof u === 'string' && u) : urls;
        const urlStr = rawUrl ? httpsUrl(String(rawUrl)) : '';
        const errcode = toInt(rawBody?.errcode ?? rawBody?.error_code ?? entry?.errcode);
        const ho = entry?.hash_offset;
        // hash_offset 表明只是片段（如 end_ms=60000 的 60s 试听），不当完整曲
        const isFragment = Boolean(ho && toInt(ho.end_ms) > 0 && (toInt(ho.end_ms) - toInt(ho.start_ms)) < 150000 && toInt(ho.end_ms) < 200000);
        // priv_status: 0 表示无完整播放权限（不能放）；>0 表示有权限。若字段缺省（0 但 url 非试听片段）从严要求 priv_status>0 或 status===1。
        const priv = toInt(entry?.priv_status);
        const playablePrivilege = priv > 0 || (entry.priv_status === undefined && toInt(entry.status) !== 0);
        if (urlStr && !isFragment && playablePrivilege && priv !== 2) {
            return { url: urlStr, preview: false, privStatus: priv, vip: priv === 1, dfid: r.dfid };
        }
        if (urlStr && isFragment) {
            return { url: '', preview: true, urlPreview: urlStr, reason: 'preview', errcode, dfid: r.dfid };
        }
        return {
            url: '',
            preview: false,
            errcode,
            dfid: r.dfid,
            // 2026-12-25（1A，PK-P39）：酷狗 20028/验证拦截是上游对本机出口 IP 的风控（upstream-blocked），
            // 不是用户未登录，绝不能映射为 auth-required 诱导扫码。
            reason: isVerifyErr(r.body, errcode) ? 'upstream-blocked' : 'subscription',
        };
    },
    async lyric(hash, { title = '', artist = '', durationMs = 0, auth = '', device = '', signal } = {}) {
        // 注意：search/lyric 的 keywords 里不含 cookie，放心放 query
        const kw = `${title} ${artist}`.trim();
        const sr = await kugouRequest(`/search/lyric?keywords=${encodeURIComponent(kw)}&duration=${durationMs || 0}&hash=${encodeURIComponent(String(hash || '').toLowerCase())}`, { auth, device, signal });
        const cands = Array.isArray(sr.body?.candidates) ? sr.body.candidates : (Array.isArray(sr.body?.data?.candidates) ? sr.body.data.candidates : []);
        const targetArtist = artist.split(/[\/、]/)[0];
        const hit = cands.find((c) => !targetArtist || String(c.singer || '').includes(targetArtist) || String(c.song || '').includes(title)) || cands[0];
        if (!hit?.id || !hit?.accesskey) return '';
        const lr = await kugouRequest(`/lyric?id=${encodeURIComponent(hit.id)}&accesskey=${encodeURIComponent(hit.accesskey)}&fmt=lrc&decode=true`, { auth, device, signal });
        return pickLrcText(lr.body?.decodeContent || lr.body?.data?.decodeContent || lr.body?.content || '');
    },
    async topPlaylist(page = 1, pagesize = 24, { auth = '', device = '' } = {}, signal) {
        const r = await kugouRequest(`/top/playlist?page=${page}&pagesize=${pagesize}`, { auth, device, signal });
        return Array.isArray(r.body?.data?.special_list) ? r.body.data.special_list : (Array.isArray(r.body?.data) ? r.body.data : []);
    },
    async playlistDetail(gid, { auth = '', device = '' } = {}, signal) {
        const r = await kugouRequest(`/playlist/detail?ids=${encodeURIComponent(gid)}`, { auth, device, signal });
        const d = kugouData(r.body);
        return Array.isArray(d) ? (d[0] || null) : (d && typeof d === 'object' ? d : null);
    },
    async playlistTracks(gid, pagesize = 100, { auth = '', device = '' } = {}, signal) {
        const r = await kugouRequest(`/playlist/track/all?id=${encodeURIComponent(gid)}&page=1&pagesize=${pagesize}`, { auth, device, signal });
        const d = kugouData(r.body);
        return Array.isArray(d.songs) ? d.songs : (Array.isArray(d.info) ? d.info : (Array.isArray(d) ? d : []));
    },
    async rankList({ auth = '', device = '' } = {}, signal) {
        const r = await kugouRequest('/rank/list', { auth, device, signal });
        return Array.isArray(r.body?.data?.info) ? r.body.data.info : (Array.isArray(r.body?.data) ? r.body.data : []);
    },
    async rankAudio(rankid, pagesize = 100, { auth = '', device = '' } = {}, signal) {
        const r = await kugouRequest(`/rank/audio?rankid=${encodeURIComponent(rankid)}&page=1&pagesize=${pagesize}`, { auth, device, signal });
        return Array.isArray(r.body?.data?.songlist) ? r.body.data.songlist : [];
    },
    async topSong({ auth = '', device = '' } = {}, signal) {
        const r = await kugouRequest('/top/song?pagesize=30', { auth, device, signal });
        const d = r.body?.data;
        // 实测 /top/song 的 data 直接是数组
        return Array.isArray(d) ? d : (Array.isArray(d?.songlist) ? d.songlist : (Array.isArray(d?.info) ? d.info : []));
    },
    async everydayRecommend({ auth = '', device = '' } = {}, signal) {
        const r = await kugouRequest('/everyday/recommend', { auth, device, signal });
        const d = kugouData(r.body);
        return Array.isArray(d.song_list) ? d.song_list : (Array.isArray(d.info) ? d.info : (Array.isArray(r.body?.data) ? r.body.data : []));
    },
    async userPlaylist({ auth = '', device = '' } = {}, signal) {
        const r = await kugouRequest('/user/playlist', { auth, device, signal });
        const d = kugouData(r.body);
        return Array.isArray(d.info) ? d.info : (Array.isArray(d.list) ? d.list : []);
    },
    async userDetail({ auth = '', device = '' } = {}, signal) {
        if (!parseCookiePairs(auth).token) return null;
        const r = await kugouRequest('/user/detail', { auth, device, signal });
        const d = kugouData(r.body) || {};
        if (!d.userid) return null;
        return { id: String(d.userid), nickname: cleanText(d.nickname || d.username || '酷狗用户'), avatarUrl: httpsUrl(String(d.pic || d.avatar || '').replace('{size}', '400')) };
    },
    async loginQrKey(signal) {
        const r = await kugouRequest('/login/qr/key', { signal });
        const d = r.body?.data || {};
        return { key: d.qrcode || '', image: d.qrcode_img || '' };
    },
    async loginQrCreate(key, signal) {
        const r = await kugouRequest(`/login/qr/create?key=${encodeURIComponent(key)}&qrimg=true`, { signal });
        return r.body?.data?.base64 || '';
    },
    async loginQrCheck(key, signal) {
        // 直接请求 /login/qr/check（无 cookie），status: 0 过期 / 1 待扫 / 2 已扫待确认 / 4 成功
        const r = await httpJson(`${KG}/login/qr/check?key=${encodeURIComponent(key)}&_pk=${bust()}`, { signal, timeoutMs: 9000 });
        const data = r?.data?.data || r?.data || {};
        const status = toInt(data.status);
        const cookies = Array.isArray(r?.data?.cookie) ? r.data.cookie : [];
        const cookieObj = {};
        for (const c of cookies) {
            const i = String(c).indexOf('=');
            if (i > 0) cookieObj[String(c).slice(0, i).trim()] = String(c).slice(i + 1).split(';')[0].trim();
        }
        if (status === 4) {
            const token = data.token || cookieObj.token || '';
            const userid = String(data.userid ?? cookieObj.userid ?? '');
            if (token && userid) {
                return { state: 'confirmed', token, userid, dfid: data.dfid || cookieObj.dfid || '', vipToken: data.vip_token || cookieObj.vip_token || '', vipType: data.vip_type || '' };
            }
        }
        if (status === 2) return { state: 'scanned' };
        if (status === 0) return { state: 'expired' };
        return { state: 'waiting' };
    },
};

function isVerifyErr(body, errcode) {
    if (errcode === 20028) return true;
    return Boolean(body && (body.status === 2 && /验证/.test(String(body.error || ''))));
}

/* ------------------------------------------------------------ QQ */

export async function qqGet(path, { creds = '', timeoutMs = 8000, signal } = {}) {
    return qqLimit(async () => {
        const headers = {};
        const rawToken = qqRawToken(creds);
        if (rawToken) headers['X-QQ-Session'] = rawToken; // 裸 token 放头里，不进 URL
        return httpJson(`${QQ}${path}`, { timeoutMs, signal, headers });
    });
}

export const qq = {
    async search(keyword, pageSize = 20, creds = '', signal) {
        const r = await qqGet(`/search?keyword=${encodeURIComponent(keyword)}&page=1&pageSize=${pageSize}&type=song`, { creds, signal });
        return Array.isArray(r?.data?.items) ? r.data.items.slice(0, pageSize) : [];
    },
    async searchPlaylists(keyword, pageSize = 16, creds = '', signal) {
        const r = await qqGet(`/search?keyword=${encodeURIComponent(keyword)}&page=1&pageSize=${pageSize}&type=playlist`, { creds, signal });
        return Array.isArray(r?.data?.items) ? r.data.items.slice(0, pageSize) : [];
    },
    async searchAlbums(keyword, pageSize = 12, signal) {
        const r = await qqGet(`/search?keyword=${encodeURIComponent(keyword)}&page=1&pageSize=${pageSize}&type=album`, { signal });
        return Array.isArray(r?.data?.items) ? r.data.items.slice(0, pageSize) : [];
    },
    async musicPlay(songmid, quality = '128', creds = '', signal) {
        const r = await qqGet(`/getMusicPlay?songmid=${encodeURIComponent(songmid)}&quality=${encodeURIComponent(quality)}`, { creds, signal });
        const entry = r?.data?.data?.playUrl?.[songmid] || null;
        if (!entry) return null;
        return { url: entry.url ? httpsUrl(String(entry.url)) : '', error: entry.error || '', restriction: entry.restriction || null };
    },
    async lyric(songmid, creds = '', signal) {
        const r = await qqGet(`/getLyric?songmid=${encodeURIComponent(songmid)}&format=lrc`, { creds, signal });
        const d = r?.data?.response || r?.data || {};
        return { lrc: pickLrcText(d.lyric || ''), trans: pickLrcText(d.trans || '') };
    },
    async songListDetail(disstid, signal) {
        const r = await qqGet(`/getSongListDetail?disstid=${encodeURIComponent(disstid)}`, { signal });
        return r?.data?.response?.cdlist?.[0] || null;
    },
    async recommendPlaylists(signal) {
        const r = await qqGet('/recommend/playlists', { signal, cache: true });
        return Array.isArray(r?.data?.playlists) ? r.data.playlists : [];
    },
    async categoryPlaylists(id = 10000000, signal) {
        const r = await qqGet(`/recommend/category-playlists/sorted?id=${id}`, { signal });
        return Array.isArray(r?.data?.playlists) ? r.data.playlists : [];
    },
    async toplists(signal) {
        const r = await qqGet('/recommend/toplists', { signal, cache: true });
        return Array.isArray(r?.data?.groups) ? r.data.groups : [];
    },
    async toplist(id, limit = 100, offset = 0, signal) {
        const r = await qqGet(`/recommend/toplist?id=${encodeURIComponent(id)}&offset=${offset}&limit=${limit}`, { signal });
        return Array.isArray(r?.data?.songs) ? r.data.songs : [];
    },
    async newSongs(num = 20, signal) {
        const r = await qqGet(`/recommend/new-songs?page=1&num=${num}`, { signal });
        return Array.isArray(r?.data?.songs) ? r.data.songs : [];
    },
    async dailySongs(creds = '', signal) {
        const r = await qqGet('/user/daily-songs', { creds, signal });
        const d = r?.data?.data || r?.data || {};
        return Array.isArray(d.songs) ? d.songs : (Array.isArray(d.list) ? d.list : []);
    },
    async userPlaylist(creds = '', uid = '', signal) {
        const r = await qqGet(`/user/playlist${uid ? `?uid=${encodeURIComponent(uid)}` : ''}`, { creds, signal });
        const d = r?.data || {};
        // 实测 toUserPlaylistBody 返回 { code, playlist: v_playlist }
        const list = Array.isArray(d.playlist) ? d.playlist : (Array.isArray(d.data?.playlist) ? d.data.playlist : (Array.isArray(d.data?.v_playlist) ? d.data.v_playlist : (Array.isArray(d.data?.playlists) ? d.data.playlists : [])));
        return { status: r?.status || 0, list };
    },
    async userLikedSongs(creds = '', signal) {
        const r = await qqGet('/user/liked-songs?offset=0&limit=100', { creds, signal });
        return Array.isArray(r?.data?.songs) ? r.data.songs : (Array.isArray(r?.data?.data?.songs) ? r.data.data.songs : []);
    },
    async loginStatus(creds = '', signal) {
        if (!qqRawToken(creds)) return null;
        const r = await qqGet('/login/status', { creds, signal });
        const p = r?.data?.data?.profile || null;
        if (!p) return null;
        return { id: String(p.uin ?? p.userId ?? p.id ?? ''), nickname: cleanText(p.nickname || p.nick || p.name || 'QQ音乐用户'), avatarUrl: httpsUrl(p.avatar || p.avatarUrl || p.headurl || ''), vipType: toInt(p.vipType ?? p.vip_type ?? p.isVip) };
    },
    async qrKey(signal) {
        for (let attempt = 0; attempt < 2; attempt++) {
            const r = await qqGet('/login/qr/key', { signal, timeoutMs: 8000 });
            const k = r?.data?.data?.unikey || r?.data?.unikey || '';
            if (k) return k;
            await new Promise((res) => setTimeout(res, 300));
        }
        return '';
    },
    async qrCreate(key, signal) {
        for (let attempt = 0; attempt < 2; attempt++) {
            const r = await qqGet(`/login/qr/create?key=${encodeURIComponent(key)}&qrimg=true`, { signal, timeoutMs: 8000 });
            const img = r?.data?.data?.qrimg || r?.data?.qrimg || '';
            if (img) return img;
            await new Promise((res) => setTimeout(res, 300));
        }
        return '';
    },
    async qrCheck(key, signal) {
        const r = await qqGet(`/login/qr/check?key=${encodeURIComponent(key)}`, { signal, timeoutMs: 12000 });
        const d = r?.data || {};
        // qrCheck 成功返回 { code: 803, cookie: 'qqmusic_session=<token>' }（Node 运行时 body 里直接带 cookie）
        if (toInt(d.code) === 803 && typeof d.cookie === 'string' && d.cookie.includes('qqmusic_session=')) {
            return { state: 'confirmed', cookie: `qqmusic_session=${qqRawToken(d.cookie)}` };
        }
        if (toInt(d.code) === 802) return { state: 'scanned' };
        if (toInt(d.code) === 800 || toInt(d.code) === 804) return { state: 'expired' };
        return { state: 'waiting' };
    },
};

/* ------------------------------------------------------------ 波点（按浏览器凭据转发，无服务端全局 session） */

export function parseBodianSession(creds) {
    const s = String(creds || '').trim();
    if (!s) return null;
    try {
        if (s.startsWith('{')) {
            const o = JSON.parse(s);
            if (o && o.uid && o.token) return { uid: String(o.uid), token: String(o.token) };
        }
    } catch { /* not JSON */ }
    const pairs = parseCookiePairs(s);
    if (pairs.uid && pairs.token) return { uid: String(pairs.uid), token: String(pairs.token) };
    return null;
}

export async function bodianGet(path, { creds = '', client = '', device = '', timeoutMs = 8000, signal } = {}) {
    const headers = {};
    // X-Bodian-Session 携带 uid=..; token=..（非 URL，不进任何 access log）
    const s = parseBodianSession(creds);
    if (s) headers['X-Bodian-Session'] = `uid=${s.uid}; token=${s.token}`;
    if (client) headers['X-Bodian-Client-Id'] = client.replace(/[^a-zA-Z0-9\-]/g, '').slice(0, 64);
    if (device && /^[a-f0-9]{32}$/.test(device)) headers['X-Bodian-Device-Id'] = device;
    return httpJson(`${BODIAN}${path}`, { timeoutMs, signal, headers });
}

export const bodian = {
    async search(keyword, limit = 20, opts = {}) {
        const r = await bodianGet(`/search?keyword=${encodeURIComponent(keyword)}&limit=${limit}`, { ...opts, creds: '' }); // 搜索匿名即可，避免无意义外泄凭据
        return Array.isArray(r?.data?.items) ? r.data.items : [];
    },
    async audio(id, opts = {}) {
        const r = await bodianGet(`/audio?id=${encodeURIComponent(id)}&quality=standard`, opts);
        if (r?.data?.url) {
            return { url: httpsUrl(r.data.url), preview: Boolean(r.data.preview), quality: r.data.quality || 'standard' };
        }
        const err = r?.data?.error || {};
        return { url: '', preview: Boolean(r?.data?.preview), error: err };
    },
    async lyric(id, opts = {}) {
        const r = await bodianGet(`/lyric?id=${encodeURIComponent(id)}`, { ...opts, creds: '' });
        const main = pickLrcText(r?.data?.lrc || '');
        const word = pickLrcText(r?.data?.wordByWord || '');
        return { lrc: word || main, mainLrc: main, wordByWord: r?.data?.wordByWord || '' };
    },
    async loginStatus(opts = {}) {
        if (!parseBodianSession(opts.creds)) return null;
        const r = await bodianGet('/login/status', opts);
        const d = r?.data || {};
        return d.linked ? { id: String(d.id || d.name || ''), nickname: cleanText(d.name || '波点用户'), avatarUrl: httpsUrl(d.avatarUrl || '') } : null;
    },
    async qrStart(opts = {}) {
        const r = await bodianGet('/login/qr', opts);
        return r?.data || {};
    },
    async qrCheck(key, opts = {}) {
        const r = await bodianGet(`/login/qr/check?key=${encodeURIComponent(key)}`, opts);
        return r?.data || {};
    },
    async qrCancel(key, opts = {}) {
        await bodianGet(`/login/qr/cancel?key=${encodeURIComponent(key)}`, opts);
    },
    async playlistTracks(id, limit = 100, opts = {}) {
        const r = await bodianGet(`/playlist/tracks?id=${encodeURIComponent(id)}&limit=${limit}`, { ...opts, creds: '' });
        return Array.isArray(r?.data?.items) ? r.data.items : [];
    },
    async userPlaylists(opts = {}) {
        if (!parseBodianSession(opts.creds)) return [];
        const r = await bodianGet('/user/playlists', opts);
        return Array.isArray(r?.data?.items) ? r.data.items : [];
    },
    async likedSongs(opts = {}) {
        if (!parseBodianSession(opts.creds)) return [];
        const r = await bodianGet('/user/liked-songs?limit=100', opts);
        return Array.isArray(r?.data?.items) ? r.data.items : [];
    },
};

/* ------------------------------------------------------------ 匿名 / 免费通道（anonymous sidecar + lx sidecar） */

export async function anonymousGet(path, { timeoutMs = 8000, signal } = {}) {
    return httpJson(`${ANON}${path}`, { timeoutMs, signal });
}

export async function aggregateSearch(keyword, limit = 20, signal) {
    const r = await anonymousGet(`/search?keyword=${encodeURIComponent(keyword)}&limit=${limit}&prefer=aggregate`, { timeoutMs: 9000, signal });
    const d = r?.data;
    if (!d || d.error) return [];
    return Array.isArray(d.items) ? d.items : [];
}

/** anonymous sidecar 的 opaque id（aggregate.xxx / kugou.xxx / kuwo.xxx / migu.xxx）必须原样传回 /audio。 */
export async function anonymousAudio(opaqueId, quality = 'standard', signal) {
    const r = await anonymousGet(`/audio?id=${encodeURIComponent(opaqueId)}&quality=${quality}`, { timeoutMs: 12000, signal });
    const d = r?.data;
    if (!d || d.error || !d.url) return { url: '', error: d?.error || { code: 'no-audio' } };
    return { url: httpsUrl(d.url), preview: Boolean(d.preview), provider: d.provider || '', substituted: Boolean(d.substituted), via: d.via || '', attribution: d.attribution || '' };
}

export async function anonymousLyric(opaqueId, signal) {
    const r = await anonymousGet(`/lyric?id=${encodeURIComponent(opaqueId)}`, { timeoutMs: 9000, signal });
    return pickLrcText(r?.data?.lrc || '');
}

export async function anonymousSearch(keyword, limit = 20, signal) {
    const r = await anonymousGet(`/search?keyword=${encodeURIComponent(keyword)}&limit=${limit}`, { timeoutMs: 10000, signal });
    const d = r?.data;
    if (!d || d.error) return [];
    return Array.isArray(d.items) ? d.items : [];
}

export async function lxGet(path, { timeoutMs = 12000, signal } = {}) {
    return httpJson(`${LX}${path}`, { timeoutMs, signal });
}

export async function lxSearch(keyword, limit = 20, signal) {
    const r = await lxGet(`/search?keyword=${encodeURIComponent(keyword)}&limit=${limit}`, { timeoutMs: 10000, signal });
    return Array.isArray(r?.data?.items) ? r.data.items : [];
}

/** lx /audio 返回的 url 是 /lx/stream?t=...（同源流代理，自带 CORS 和 Range）；这里透传给前端绝对路径。 */
export async function lxAudio(id, quality = 'standard', signal) {
    const r = await lxGet(`/audio?id=${encodeURIComponent(id)}&quality=${quality}`, { timeoutMs: 14000, signal });
    const d = r?.data;
    if (!d || d.error) return { url: '', error: d?.error || { code: 'network' } };
    const u = String(d.url || '');
    return {
        url: u.startsWith('/') ? `${GATEWAY}${u}` : httpsUrl(u),
        relativeUrl: u,
        provider: d.provider || '',
        script: d.script || '',
        error: null,
    };
}

export async function lxLyric(id, signal) {
    const r = await lxGet(`/lyric?id=${encodeURIComponent(id)}`, { timeoutMs: 9000, signal });
    return pickLrcText(r?.data?.lrc || '');
}

/** 本地生成合法酷狗 mid / webgl（只在没有由浏览器提供时使用；不持久化）。 */
export const kugouDeviceFromSeed = (seed) => {
    const guid = seed && seed.length >= 8 ? seed : crypto.randomUUID();
    const mid = BigInt(`0x${crypto.createHash('md5').update(String(guid)).digest('hex')}`).toString(10);
    const webgl = String(BigInt('0x' + crypto.createHash('sha256').update(String(guid) + 'webgl').digest('hex').slice(0, 15)) % (9n * 10n ** 16n) + 10n ** 15n);
    return { KUGOU_API_MID: mid, KUGOU_API_WEBGL: webgl };
};

export { GATEWAY, artistText };
