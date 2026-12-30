// src/components/pickup/pickupDataService.ts
// PickUp 登录态与数据访问入口。
//
// 硬约束：
// 1. 凭据只读写浏览器 localStorage（CREDENTIAL_KEYS 固定键名表），不进 URL、不写 sessionStorage/IndexedDB、不打 console；
// 2. 跨域请求经同源 Folia backend `/api/pickup/*` 在内存中转发：浏览器通过自定义请求头 `X-Pickup-*` 传递凭据，
//    服务端仅在内存转发给内网 sidecar（转发即丢），服务端不落盘、不入库、不写日志；
// 3. IndexedDB（库 `pickup_local_cache`）只缓存账号歌单/收藏快照（键名 `online_provider_<id>_<uid>_...`），方便秒显；
// 4. 内容归属：未登录（或未选平台）只走网易云公共归属接口；登录后切该平台原生接口（由后端 catalog.mjs 保证整栏回退不混 id）。

import md5 from 'blueimp-md5';
import type { PickUpHomeData, PickUpLibraryData, PickUpPlaylist, PickUpSong, PickUpSongSource, PlatformId } from './pickupTypes';
import { PLATFORMS, fmtTime, stableNumericId } from './pickupMockData';

import { listStoredKeysStartingWith, readStoredString as lsGet, removeStoredKey, setStoredString } from '../../stores/storagePrimitives';

export { PLATFORMS };

// 退出、清除或重新扫码时使所有仍在等待网络和数据库的旧账号写入失效。
let credentialRevision = 0;
let verificationRevision = 0;
/** 平台凭据 localStorage 键名登记表（令牌只存本浏览器）。 */
export const CREDENTIAL_KEYS: Record<PlatformId, readonly string[]> = {
    netease: ['online_provider:netease:cookie'],
    qq: ['online_provider:qq:cookie'],
    kugou: ['online_provider:kugou:cookie', 'online_provider:kugou:token', 'online_provider:kugou:userid', 'online_provider:kugou:dfid'],
    bodian: ['online_provider:bodian:token', 'online_provider:bodian:uid', 'online_provider:bodian:session', 'bodian:client_id'],
};

export const EXTRA_LOCAL_KEYS = [
    'online_provider:kugou:vip_token',
    'online_provider:kugou:vip_type',
    'online_provider:kugou:mid',
    'online_provider:kugou:webgl',
    'online_provider:kugou:device',
    'online_provider:bodian:nickname',
    'bodian:device_id',
    'pickup_local_profiles',
];

// 只观察认证键，设备标识、主题、昵称的同步不会发起新一轮登录校验。
const sessionKeys = Object.values(CREDENTIAL_KEYS).flat().filter((key) => /:(cookie|token|userid|uid|session)$/.test(key));

export const accountGuard = () => {
    const revision = credentialRevision;
    const snapshot = sessionKeys.map(lsGet);
    return () => revision === credentialRevision && sessionKeys.every((key, i) => lsGet(key) === snapshot[i]);
};

export const watchAccountChanges = (invalidate: () => void, refresh: () => void) => {
    let timer = 0;
    const changed = (event: StorageEvent) => {
        if (event.key !== null && !sessionKeys.includes(event.key)) return;
        credentialRevision++;
        // 立即使本页待办任务失效。短时间的多次键写入只触发一次重新验证。
        invalidate();
        window.clearTimeout(timer);
        timer = window.setTimeout(refresh, 0);
    };
    window.addEventListener('storage', changed);
    return () => {
        window.removeEventListener('storage', changed);
        window.clearTimeout(timer);
    };
};

const lsSet = (k: string, v: string): void => { try { setStoredString(k, v); } catch { /* ignore */ } };
const lsRemove = (k: string): void => { try { removeStoredKey(k); } catch { /* ignore */ } };

export interface LocalAccountSnapshot {
    providerId: PlatformId;
    hasLocalCredential: boolean;
    activeProvider: boolean;
}

export interface ProfileInfo {
    id: string;
    nickname: string;
    avatarUrl?: string;
    vipType?: number;
}

interface QrCredential {
    cookie?: string;
    userid?: string;
    uid?: string;
    token?: string;
    dfid?: string;
    vipToken?: string;
    vipType?: string;
    session?: string;
}

interface QrCheck {
    state: string;
    profile?: ProfileInfo;
    credential?: QrCredential;
}

// 认证接口只接受标量字段。忽略意外对象，避免写入无效凭据或把对象渲染到界面。
const readQrCheck = (value: unknown): QrCheck => {
    if (!value || typeof value !== 'object' || !('state' in value) || typeof value.state !== 'string') {
        return { state: 'waiting' };
    }
    const result: QrCheck = { state: value.state };
    if (value.state !== 'confirmed') return result;
    const field = (record: object, key: string) => {
        const item: unknown = Reflect.get(record, key);
        return typeof item === 'string' || typeof item === 'number' ? String(item) : '';
    };
    if ('credential' in value && value.credential && typeof value.credential === 'object') {
        const raw = value.credential;
        const credential = {
            cookie: field(raw, 'cookie'), userid: field(raw, 'userid'), uid: field(raw, 'uid'),
            token: field(raw, 'token'), dfid: field(raw, 'dfid'), session: field(raw, 'session'),
            vipToken: field(raw, 'vipToken'), vipType: field(raw, 'vipType'),
        };
        if (credential.cookie || credential.token || credential.session) result.credential = credential;
    }
    if ('profile' in value && value.profile && typeof value.profile === 'object') {
        const raw = value.profile;
        result.profile = {
            id: field(raw, 'id'), nickname: field(raw, 'nickname'),
            avatarUrl: field(raw, 'avatarUrl'), vipType: Number(field(raw, 'vipType')) || 0,
        };
    }
    return result;
};

export const getStoredProfiles = (): Partial<Record<PlatformId, ProfileInfo>> => {
    try {
        const raw: unknown = JSON.parse(lsGet('pickup_local_profiles') || '{}');
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
        const profiles: Partial<Record<PlatformId, ProfileInfo>> = {};
        for (const platform of Object.keys(CREDENTIAL_KEYS) as PlatformId[]) {
            const item: unknown = Reflect.get(raw, platform);
            if (!item || typeof item !== 'object') continue;
            if (!('id' in item && typeof item.id === 'string' && 'nickname' in item && typeof item.nickname === 'string')) continue;
            profiles[platform] = {
                id: item.id, nickname: item.nickname,
                avatarUrl: 'avatarUrl' in item && typeof item.avatarUrl === 'string' ? item.avatarUrl : '',
                vipType: 'vipType' in item && typeof item.vipType === 'number' ? item.vipType : 0,
            };
        }
        return profiles;
    } catch { return {}; }
};

const saveProfile = (p: PlatformId, profile: ProfileInfo | null): void => {
    const all = getStoredProfiles();
    if (profile) all[p] = profile;
    else delete all[p];
    lsSet('pickup_local_profiles', JSON.stringify(all));
};

/* ---------------------------------------------------- 波点与酷狗凭据解析（统一存取） */

const randomHex = (bytes: number): string => {
    const arr = new Uint8Array(bytes);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(arr);
    else for (let i = 0; i < bytes; i++) arr[i] = Math.floor(Math.random() * 256);
    return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
};

export const getBodianClientId = (): string => {
    let c = lsGet('bodian:client_id') || '';
    if (!c) {
        c = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${randomHex(16)}`;
        lsSet('bodian:client_id', c);
    }
    return c;
};

export const getBodianDeviceId = (): string => {
    let d = lsGet('bodian:device_id') || '';
    if (!/^[a-f0-9]{32}$/.test(d)) {
        d = randomHex(16);
        lsSet('bodian:device_id', d);
    }
    return d;
};

/** 获取（或首次生成）酷狗设备标识：KUGOU_API_MID = md5(guid) 转十进制 BigInt；KUGOU_API_WEBGL 为 19 位数字。只存 localStorage。 */
export const ensureKugouDevice = (): { dfid: string; mid: string; webgl: string; header: string } => {
    let mid = lsGet('online_provider:kugou:mid') || '';
    let webgl = lsGet('online_provider:kugou:webgl') || '';
    let dfid = lsGet('online_provider:kugou:dfid') || '';
    if (!mid || !/^\d{30,42}$/.test(mid)) {
        const guid = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : randomHex(16);
        mid = BigInt('0x' + md5(guid)).toString(10);
        lsSet('online_provider:kugou:mid', mid);
    }
    if (!webgl || !/^\d{16,20}$/.test(webgl)) {
        webgl = String(1 + Math.floor(Math.random() * 9)) + Array.from({ length: 18 }, () => Math.floor(Math.random() * 10)).join('');
        lsSet('online_provider:kugou:webgl', webgl);
    }
    const parts = [];
    if (dfid) parts.push(`dfid=${dfid}`);
    parts.push(`KUGOU_API_MID=${mid}`, `KUGOU_API_WEBGL=${webgl}`);
    return { dfid, mid, webgl, header: parts.join('; ') };
};

export const getKugouCookieString = (): string => {
    const existing = lsGet('online_provider:kugou:cookie') || '';
    const map: Record<string, string> = {};
    existing.split(';').forEach((seg) => {
        const i = seg.indexOf('=');
        if (i > 0) {
            const k = seg.slice(0, i).trim();
            const v = seg.slice(i + 1).trim();
            if (k && v) map[k] = v;
        }
    });
    const token = lsGet('online_provider:kugou:token') || map.token || '';
    const userid = lsGet('online_provider:kugou:userid') || map.userid || '';
    const dfid = lsGet('online_provider:kugou:dfid') || map.dfid || '';
    const vipToken = lsGet('online_provider:kugou:vip_token') || '';
    const vipType = lsGet('online_provider:kugou:vip_type') || '';
    const out: string[] = [];
    if (dfid) out.push(`dfid=${dfid}`);
    if (token) out.push(`token=${token}`);
    if (userid) out.push(`userid=${userid}`);
    if (vipToken) out.push(`vip_token=${vipToken}`);
    if (vipType) out.push(`vip_type=${vipType}`);
    return out.join('; ');
};

export const hasLocalCredential = (providerId: PlatformId): boolean => {
    if (providerId === 'netease') return Boolean(lsGet('online_provider:netease:cookie'));
    if (providerId === 'qq') return Boolean(lsGet('online_provider:qq:cookie'));
    if (providerId === 'kugou') {
        const token = lsGet('online_provider:kugou:token');
        const uid = lsGet('online_provider:kugou:userid');
        const cookie = getKugouCookieString();
        return Boolean((token && uid) || (/token=[^;]+/.test(cookie) && /userid=[^;]+/.test(cookie)));
    }
    if (providerId === 'bodian') {
        const s = buildBodianSessionHeader();
        return Boolean(s);
    }
    return false;
};

export const buildBodianSessionHeader = (): string => {
    const session = lsGet('online_provider:bodian:session');
    if (session && session.includes('token=')) return session;
    let uid = lsGet('online_provider:bodian:uid') || '';
    const rawTok = lsGet('online_provider:bodian:token') || '';
    let token = rawTok;
    if (rawTok.startsWith('{')) {
        try {
            const j = JSON.parse(rawTok);
            uid = String(j.uid || uid);
            token = String(j.token || '');
        } catch { /* ignore */ }
    }
    return uid && token ? `uid=${uid}; token=${token}` : '';
};

/** 波点请求专用头：session/device/client/nickname 全部放自定义头，不进 URL query。 */
export const buildBodianDirectHeaders = (): Record<string, string> => {
    const h: Record<string, string> = { Accept: 'application/json' };
    const s = buildBodianSessionHeader();
    if (s) h['X-Bodian-Session'] = s;
    h['X-Bodian-Client-Id'] = getBodianClientId();
    h['X-Bodian-Device-Id'] = getBodianDeviceId();
    const nick = lsGet('online_provider:bodian:nickname') || getStoredProfiles().bodian?.nickname || '';
    if (nick) h['X-Bodian-Nickname'] = encodeURIComponent(nick);
    return h;
};

export class PickupSessionError extends Error {
    code: string;
    platform: PlatformId;
    constructor(code: string, message: string, platform: PlatformId) {
        super(message);
        this.name = 'PickupSessionError';
        this.code = code;
        this.platform = platform;
    }
}

const isBodianSessionExpiredPayload = (body: any): boolean => {
    const code = String(body?.code || body?.error?.code || '');
    const msg = String(body?.message || body?.error?.message || '');
    return code === 'session-expired' || code === 'auth-required' || /登录失效|code\s+-101/.test(msg);
};

/** 波点侧车歌曲 → 与后端 catalog.songFromBodian 完全一致的中间结构（供 mapBackendSong 消费）。 */
const bodianSongToBackendShape = (raw: any): any => {
    const id = String(raw?.id || '').replace(/^bd:/, '');
    const artists = Array.isArray(raw?.artists) ? raw.artists.map((a: any) => a?.name || a).join('/') : String(raw?.artist || '');
    const albumName = typeof raw?.album === 'string' ? raw.album : (raw?.album?.name || '');
    const albumIdRaw = typeof raw?.album === 'object' && raw?.album?.id ? String(raw.album.id) : '';
    const albumId = albumIdRaw && !albumIdRaw.startsWith('bodian.album.') ? albumIdRaw : '';
    const durMs = Number(raw?.durationMs || raw?.duration || 0);
    return {
        id: `bd:${id}`,
        idNum: stableNumericId(`bd:${id}`),
        platform: 'bodian',
        originSrc: 'bodian',
        playSrc: '',
        mediaId: id,
        title: String(raw?.title || raw?.name || ''),
        artist: artists,
        album: albumName,
        albumId,
        albumAudioId: '',
        coverUrl: raw?.coverUrl || raw?.cover || '',
        durationMs: durMs > 0 && durMs < 10000 ? durMs * 1000 : durMs,
        restricted: Boolean(raw?.restricted),
        preview: Boolean(raw?.preview),
        cover: 3,
    };
};

/** 本地候选登录平台（仅表示浏览器有凭据；内容归属「已验证登录」用 verified 列表，由 auth/status 实测校验后给出）。 */
export const getLocalLoggedPlatforms = (): PlatformId[] => (['netease', 'qq', 'kugou', 'bodian'] as PlatformId[]).filter(hasLocalCredential);

/**
 * 构造转发请求头：凭据只放自定义请求头 `X-Pickup-*`（encodeURIComponent 编码），
 * 绝不放 URL query（避免宝塔 site_total 日志记录完整 request_uri）。
 */
export const buildAllForwardHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = {};
    const ne = lsGet('online_provider:netease:cookie');
    if (ne) headers['X-Pickup-Netease'] = encodeURIComponent(ne.slice(0, 3500));
    const qq = lsGet('online_provider:qq:cookie');
    if (qq) headers['X-Pickup-QQ'] = encodeURIComponent(qq.slice(0, 1800));
    if (hasLocalCredential('kugou')) {
        const kg = getKugouCookieString();
        if (kg) headers['X-Pickup-Kugou'] = encodeURIComponent(kg.slice(0, 3500));
    }
    const kgDev = ensureKugouDevice();
    headers['X-Pickup-Kugou-Device'] = encodeURIComponent(kgDev.header);

    const bdSess = buildBodianSessionHeader();
    if (bdSess) headers['X-Pickup-Bodian'] = encodeURIComponent(bdSess);
    headers['X-Pickup-Bodian-Client'] = getBodianClientId();
    headers['X-Pickup-Bodian-Device'] = getBodianDeviceId();
    return headers;
};

/* ---------------------------------------------------- 后端视图模型 → 前端视图模型 */

const PLATFORM_IDS: PlatformId[] = ['netease', 'qq', 'kugou', 'bodian'];
const normPlatform = (v: unknown): PlatformId => {
    const s = String(v || '');
    return PLATFORM_IDS.includes(s as PlatformId) ? (s as PlatformId) : 'netease';
};

/** 封面清晰度归一（与后端 util.coverHd 同规则）：网易云 → ?param=500y500；QQ T002R300 → T002R500；其余原样。 */
export const hdCover = (url: unknown, size = 500): string | undefined => {
    const u = String(url || '').trim();
    if (!u) return undefined;
    try {
        const parsed = new URL(u);
        const host = parsed.hostname.toLowerCase();
        if (host.endsWith('music.126.net')) return `${parsed.origin}${parsed.pathname}?param=${size}y${size}`;
        if (host.endsWith('gtimg.cn') && /\/T002R300x300M000/.test(parsed.pathname)) {
            return `${parsed.origin}${parsed.pathname.replace(/\/T002R300x300M000/, '/T002R500x500M000')}`;
        }
        if (host.endsWith('kugou.com') && /\{size\}/.test(u)) return u.replace('{size}', String(size));
        return u;
    } catch {
        return u;
    }
};

export const mapBackendSong = (raw: any): PickUpSong => {
    const originSrc = normPlatform(raw.originSrc || raw.platform);
    const sec = Math.max(0, Math.round(Number(raw.durationMs || 0) / 1000));
    const uid = String(raw.id || `${originSrc}:${raw.mediaId || raw.title}`);
    const durMs = Number(raw.durationMs || 0);
    const tag = (raw.tag === 'try' || raw.preview ? 'try' : (raw.restricted ? 'vip' : '')) as PickUpSong['tag'];
    const sources: PickUpSongSource[] | undefined = Array.isArray(raw.sources)
        ? raw.sources.filter((s: any) => s && s.platform).map((s: any) => ({
            platform: normPlatform(s.platform),
            originSrc: normPlatform(s.originSrc || s.platform),
            mediaId: String(s.mediaId || ''),
            albumId: s.albumId ? String(s.albumId) : '',
            albumAudioId: s.albumAudioId ? String(s.albumAudioId) : '',
            account: Boolean(s.account),
            restricted: Boolean(s.restricted),
        }))
        : undefined;

    return {
        id: typeof raw.idNum === 'number' ? raw.idNum : stableNumericId(uid),
        uid,
        title: String(raw.title || '未命名'),
        artist: String(raw.artist || '未知歌手'),
        album: String(raw.album || ''),
        dur: sec > 0 ? fmtTime(sec) : (durMs > 0 ? fmtTime(durMs / 1000) : '--:--'),
        sec,
        tag,
        cover: typeof raw.cover === 'number' ? raw.cover : 0,
        coverUrl: hdCover(raw.coverUrl),
        originSrc,
        playSrc: raw.playSrc ? normPlatform(raw.playSrc) : '',
        pop: raw.pop !== false && raw.isOriginal !== false,
        mediaId: raw.mediaId ? String(raw.mediaId) : '',
        albumId: raw.albumId ? String(raw.albumId) : '',
        albumAudioId: raw.albumAudioId ? String(raw.albumAudioId) : '',
        restricted: Boolean(raw.restricted),
        preview: Boolean(raw.preview),
        sources,
        lyricRef: raw.lyricRef || null,
    };
};

const coverIndexFor = (id: string, hint?: number): number => {
    if (typeof hint === 'number' && hint >= 0 && hint < 12) return hint;
    return stableNumericId(id) % 12;
};

export const mapBackendPlaylist = (raw: any): PickUpPlaylist => {
    const id = String(raw.id || '');
    return {
        id,
        name: String(raw.name || '未命名歌单'),
        author: String(raw.author || ''),
        count: typeof raw.count === 'number' ? `${raw.count}首` : String(raw.count || ''),
        plays: String(raw.plays || ''),
        tags: Array.isArray(raw.tags) ? raw.tags.map(String).filter(Boolean) : [],
        desc: String(raw.desc || ''),
        cover: coverIndexFor(id, raw.cover),
        coverUrl: hdCover(raw.coverUrl),
        isChart: Boolean(raw.isChart || raw.kind === 'chart' || raw.kind === 'top'),
        updateFrequency: raw.updateFrequency ? String(raw.updateFrequency) : (raw.kind === 'chart' ? '每日更新' : ''),
        platform: raw.platform ? normPlatform(raw.platform) : undefined,
        originSrc: raw.originSrc ? normPlatform(raw.originSrc) : undefined,
        previewTracks: Array.isArray(raw.previewTracks) ? raw.previewTracks.map(mapBackendSong) : undefined,
    };
};

/* ---------------------------------------------------- IndexedDB 账号快照缓存（只存歌单/收藏快照，不存 token） */

const IDB_NAME = 'pickup_local_cache';
const IDB_STORE = 'snapshots';

const openIdb = (): Promise<IDBDatabase | null> => new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') { resolve(null); return; }
    try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
    } catch {
        resolve(null);
    }
});

export const idbCacheSet = async (key: string, value: unknown, isCurrent = accountGuard()): Promise<void> => {
    const db = await openIdb();
    if (!db) return;
    if (!isCurrent()) { db.close(); return; }
    await new Promise<void>((resolve) => {
        try {
            const tx = db.transaction(IDB_STORE, 'readwrite');
            tx.objectStore(IDB_STORE).put({ value, ts: Date.now() }, key);
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
        } catch { resolve(); }
    });
    db.close();
};

export const idbCacheGet = async <T,>(key: string): Promise<T | null> => {
    const db = await openIdb();
    if (!db) return null;
    const res = await new Promise<T | null>((resolve) => {
        try {
            const tx = db.transaction(IDB_STORE, 'readonly');
            const req = tx.objectStore(IDB_STORE).get(key);
            req.onsuccess = () => resolve(req.result ? (req.result.value as T) : null);
            req.onerror = () => resolve(null);
        } catch { resolve(null); }
    });
    db.close();
    return res;
};

export const idbClearAll = async (): Promise<void> => new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') { resolve(); return; }
    try {
        const req = indexedDB.deleteDatabase(IDB_NAME);
        req.onsuccess = () => resolve();
        req.onerror = () => resolve();
        req.onblocked = () => resolve();
    } catch { resolve(); }
});

/* ---------------------------------------------------- 请求封装 */

const fetchJson = async (path: string, options: RequestInit = {}, timeoutMs = 22000, withCreds = true): Promise<any> => {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), timeoutMs);
    try {
        const headers: Record<string, string> = {
            Accept: 'application/json',
            ...(options.body ? { 'Content-Type': 'application/json' } : {}),
            ...(withCreds ? buildAllForwardHeaders() : {}),
            ...((options.headers as Record<string, string>) || {}),
        };
        const res = await fetch(path, { ...options, headers, credentials: 'omit', cache: 'no-store', signal: ctrl.signal });
        const text = await res.text();
        let body: any = null;
        try { body = JSON.parse(text); } catch { /* ignore */ }
        if (!res.ok && !body) throw new Error(`HTTP ${res.status}`);
        return body || { ok: false, message: `请求失败（${res.status}）` };
    } finally {
        window.clearTimeout(timer);
    }
};

export interface ResolvePlaybackResult {
    ok: boolean;
    url?: string;
    originSrc?: PlatformId;
    playSrc?: PlatformId;
    quality?: string;
    tier?: 'account' | 'free';
    /** 实际来源通道：account（账号取流）| aggregate（公共聚合）| lx（洛雪）| free（其他免费通道） */
    via?: string;
    freeLane?: boolean;
    bitrateKbps?: number;
    audioFormat?: string;
    switched?: boolean;
    lyric?: { ok: boolean; source?: string; format?: string; lrc?: string; yrc?: string; tlyric?: string };
    lyricRef?: PickUpSong['lyricRef'];
    code?: string;
    message?: string;
    detail?: string;
    vip?: boolean;
}

export const pickupDataService = {
    listLocalAccounts(activeProvider: PlatformId | ''): LocalAccountSnapshot[] {
        return (['netease', 'qq', 'kugou', 'bodian'] as PlatformId[]).map((id) => ({
            providerId: id,
            hasLocalCredential: hasLocalCredential(id),
            activeProvider: activeProvider === id,
        }));
    },

    hasLocalCredential,
    getLocalLoggedPlatforms,
    getBodianClientId,
    getBodianDeviceId,
    ensureKugouDevice,
    getStoredProfiles,
    buildAllForwardHeaders,

    /* ---------------- 栏目与详情 ---------------- */

    async getHome(platform: PlatformId | '', verified: PlatformId[], uid = '', force = false): Promise<{ data: PickUpHomeData; fromCache: boolean }> {
        const isCurrent = accountGuard();
        const ns = platform || 'public';
        const cacheKey = `online_provider_${ns}_${uid || '0'}_home_v3`;
        if (!force && (!platform || uid)) {
            const cached = await idbCacheGet<PickUpHomeData>(cacheKey);
            if (isCurrent() && cached && Array.isArray(cached.recommend) && cached.recommend.length) {
                // 后台静默刷新，先返回秒显缓存
                void this.refreshHomeInBackground(platform, verified, uid, cacheKey);
                return { data: cached, fromCache: true };
            }
        }
        const data = await this.refreshHome(platform, verified, uid);
        if (data && isCurrent() && (!platform || uid)) await idbCacheSet(cacheKey, data, isCurrent);
        return { data, fromCache: false };
    },

    async refreshHome(platform: PlatformId | '', verified: PlatformId[], uid: string, cacheKey?: string): Promise<PickUpHomeData> {
        const isCurrent = accountGuard();
        const qs = new URLSearchParams();
        if (platform) qs.set('platform', platform);
        if (verified.length) qs.set('verified', verified.join(','));
        if (uid) qs.set('uid', uid);
        const r = await fetchJson(`/api/pickup/home?${qs.toString()}`, {}, 24000);
        if (!r || !r.ok) throw new Error(r?.message || '首页数据加载失败');
        const data: PickUpHomeData = {
            source: r.source || 'netease',
            recommend: (r.recommend || []).map(mapBackendPlaylist),
            charts: (r.charts || []).map(mapBackendPlaylist),
            chartTracks: Array.isArray(r.chartTracks) ? r.chartTracks.map((list: any[]) => (Array.isArray(list) ? list.map(mapBackendSong) : [])) : [],
            newSongs: (r.newSongs || []).map(mapBackendSong),
            hotSongs: (r.hotSongs || []).map(mapBackendSong),
            daily: (r.daily || []).map(mapBackendSong),
            sectionSources: r.sectionSources || undefined,
        };
        if (cacheKey && isCurrent() && (!platform || uid)) await idbCacheSet(cacheKey, data, isCurrent);
        return data;
    },

    async refreshHomeInBackground(platform: PlatformId | '', verified: PlatformId[], uid: string, _cacheKey: string): Promise<void> {
        // 由页面组件通过 refreshHome 主动刷新（保留接口以便扩展订阅）
        void platform; void verified; void uid;
    },

    async getExplore(cat: string, platform: PlatformId | '', verified: PlatformId[]): Promise<PickUpPlaylist[]> {
        const qs = new URLSearchParams({ cat: cat || '推荐' });
        if (platform) qs.set('platform', platform);
        if (verified.length) qs.set('verified', verified.join(','));
        const r = await fetchJson(`/api/pickup/explore?${qs.toString()}`, {}, 20000);
        return (r?.playlists || []).map(mapBackendPlaylist);
    },

    async getCharts(platform: PlatformId | '', verified: PlatformId[]): Promise<{ charts: PickUpPlaylist[]; previews: PickUpSong[][] }> {
        const qs = new URLSearchParams();
        if (platform) qs.set('platform', platform);
        if (verified.length) qs.set('verified', verified.join(','));
        const r = await fetchJson(`/api/pickup/charts?${qs.toString()}`, {}, 20000);
        return {
            charts: (r?.charts || []).map(mapBackendPlaylist),
            previews: Array.isArray(r?.previews) ? r.previews.map((l: any[]) => (Array.isArray(l) ? l.map(mapBackendSong) : [])) : [],
        };
    },

    async getPlaylistDetail(pid: string): Promise<{ meta: PickUpPlaylist; tracks: PickUpSong[] }> {
        const r = await fetchJson(`/api/pickup/playlist?id=${encodeURIComponent(pid)}`, {}, 24000);
        if (!r || !r.ok || !r.detail) throw new Error(r?.message || '歌单加载失败');
        const d = r.detail;
        return { meta: mapBackendPlaylist(d), tracks: (d.tracks || []).map(mapBackendSong) };
    },

    async getLibrary(platform: PlatformId): Promise<PickUpLibraryData & { profile: ProfileInfo | null }> {
        // 波点：直连同源网关 /bodian/*（透传至 bodian sidecar），读取侧车原始错误（session-expired / -101），
        // 不经过 backend 的 safe(..., []) 吞错层；波点登录已失效时抛 PickupSessionError('session-expired') 供 store 引导重扫。
        if (platform === 'bodian') {
            return this.getBodianLibraryDirect();
        }
        const r = await fetchJson(`/api/pickup/library?platform=${encodeURIComponent(platform)}`, {}, 24000);
        if (!r || !r.ok) throw new Error(r?.message || '我的歌单加载失败');
        return {
            platform: (r.platform || '') as PlatformId | '',
            profile: r.profile ? { id: String(r.profile.id || ''), nickname: String(r.profile.nickname || ''), avatarUrl: r.profile.avatarUrl || '', vipType: r.profile.vipType } : null,
            vip: Boolean(r.vip),
            playlists: (r.playlists || []).map(mapBackendPlaylist),
            likedSongs: (r.likedSongs || []).map(mapBackendSong),
            dailySongs: (r.dailySongs || []).map(mapBackendSong),
            expired: Boolean(r.expired),
        };
    },

    async getBodianLibraryDirect(): Promise<PickUpLibraryData & { profile: ProfileInfo | null }> {
        const isCurrent = accountGuard();
        const headers = buildBodianDirectHeaders();
        if (!headers['X-Bodian-Session']) {
            throw new PickupSessionError('auth-required', '波点未登录，请扫码登录', 'bodian');
        }
        const fetchBd = async (path: string): Promise<any> => {
            const ctrl = new AbortController();
            const timer = window.setTimeout(() => ctrl.abort(), 20000);
            try {
                const res = await fetch(`/bodian${path}`, { headers, credentials: 'omit', cache: 'no-store', signal: ctrl.signal });
                const body = await res.json().catch(() => null);
                if (isBodianSessionExpiredPayload(body)) {
                    throw new PickupSessionError('session-expired', '登录已失效，请重新扫码', 'bodian');
                }
                if (!res.ok || body?.error) {
                    throw new Error(String(body?.error?.message || body?.message || `波点服务请求失败（${res.status}）`));
                }
                return body;
            } finally {
                window.clearTimeout(timer);
            }
        };
        // 先真实探活（userCreate），通过后再拉歌单与红心；探活失败直接透传原因，绝不显示空歌单假正常
        const st = await fetchBd('/login/status');
        if (!st?.linked) {
            throw new PickupSessionError(st?.code === 'session-expired' ? 'session-expired' : 'auth-required', st?.message || '登录已失效，请重新扫码', 'bodian');
        }
        const [plRes, lkRes] = await Promise.all([
            fetchBd('/user/playlists').catch((e: unknown) => { if (e instanceof PickupSessionError) throw e; return { items: [] }; }),
            fetchBd('/user/liked-songs?limit=100').catch((e: unknown) => { if (e instanceof PickupSessionError) throw e; return { items: [] }; }),
        ]);
        const playlists = (plRes.items || []).map((p: any) => mapBackendPlaylist({
            id: `bd:${p.id}`,
            platform: 'bodian', originSrc: 'bodian', kind: 'playlist',
            name: String(p.name || ''), coverUrl: p.coverUrl || '', author: '波点音乐',
            count: Number(p.count || 0), plays: '', tags: [], desc: '', cover: 3,
        })).filter((p: PickUpPlaylist) => p.name);
        const likedSongs = (lkRes.items || []).map((s: any) => mapBackendSong(bodianSongToBackendShape(s))).filter((s: PickUpSong) => s.title && s.mediaId);
        const profile: ProfileInfo = {
            id: String(st.id || ''),
            nickname: String(st.name || getStoredProfiles().bodian?.nickname || '波点用户'),
            avatarUrl: st.avatarUrl || '',
            vipType: 0,
        };
        if (isCurrent()) lsSet('online_provider:bodian:nickname', profile.nickname);
        return {
            platform: 'bodian',
            profile,
            vip: false,
            playlists,
            likedSongs,
            dailySongs: [],
            expired: false,
        };
    },

    /* ---------------- 搜索 ---------------- */

    async searchSongs(keyword: string): Promise<{ items: PickUpSong[]; platforms: PlatformId[]; total: number }> {
        const r = await fetchJson('/api/pickup/search', { method: 'POST', body: JSON.stringify({ keyword }) }, 24000);
        if (!r || !r.ok) throw new Error(r?.message || '搜索失败');
        const items = (r.items || []).map(mapBackendSong);
        return { items, platforms: Array.isArray(r.platforms) ? r.platforms.map(normPlatform) : [], total: items.length };
    },

    async searchPlaylists(keyword: string): Promise<PickUpPlaylist[]> {
        const r = await fetchJson('/api/pickup/search-playlists', { method: 'POST', body: JSON.stringify({ keyword }) }, 18000);
        if (!r || !r.ok) throw new Error(r?.message || '歌单搜索失败');
        return (r.items || []).map(mapBackendPlaylist);
    },

    async searchAlbums(keyword: string): Promise<PickUpPlaylist[]> {
        const r = await fetchJson('/api/pickup/search-albums', { method: 'POST', body: JSON.stringify({ keyword }) }, 18000);
        if (!r || !r.ok) throw new Error(r?.message || '专辑搜索失败');
        return (r.items || []).map(mapBackendPlaylist);
    },

    /* ---------------- 四段取流与歌词 ---------------- */

    /** 探测该曲实际可用音质档位（后端按 high/lossless 重新取流并以真实码率比较）。 */
    async probeQualities(song: PickUpSong): Promise<{ ok: boolean; levels: Array<{ id: string; label: string; kbps: number; format?: string }> }> {
        const payload = {
            song: {
                id: song.uid,
                title: song.title,
                artist: song.artist,
                album: song.album,
                durationMs: Math.round((song.sec || 0) * 1000),
                platform: song.originSrc,
                originSrc: song.originSrc,
                mediaId: song.mediaId || song.uid.split(':').slice(1).join(':') || '',
                albumId: song.albumId || '',
                albumAudioId: song.albumAudioId || '',
                restricted: Boolean(song.restricted || song.tag === 'vip'),
                tag: song.tag,
                sources: song.sources || [],
            },
        };
        const body: unknown = await fetchJson('/api/pickup/playback/qualities', { method: 'POST', body: JSON.stringify(payload) }, 40000);
        const levels: Array<{ id: string; label: string; kbps: number; format?: string }> = [];
        if (!body || typeof body !== 'object' || !('levels' in body) || !Array.isArray(body.levels)) return { ok: false, levels };
        for (const item of body.levels as unknown[]) {
            if (!item || typeof item !== 'object' || !('id' in item) || typeof item.id !== 'string') continue;
            levels.push({
                id: item.id,
                label: 'label' in item && typeof item.label === 'string' ? item.label : '',
                kbps: 'kbps' in item && typeof item.kbps === 'number' && Number.isFinite(item.kbps) ? item.kbps : 0,
                format: 'format' in item && typeof item.format === 'string' ? item.format : '',
            });
        }
        return { ok: levels.length > 0, levels };
    },

    async resolvePlayback(song: PickUpSong, quality: string = 'standard'): Promise<ResolvePlaybackResult> {
        const payload = {
            song: {
                id: song.uid,
                title: song.title,
                artist: song.artist,
                album: song.album,
                durationMs: Math.round((song.sec || 0) * 1000),
                platform: song.originSrc,
                originSrc: song.originSrc,
                mediaId: song.mediaId || song.uid.split(':').slice(1).join(':') || '',
                albumId: song.albumId || '',
                albumAudioId: song.albumAudioId || '',
                restricted: Boolean(song.restricted || song.tag === 'vip'),
                tag: song.tag,
                sources: song.sources || [],
            },
            quality,
        };
        return fetchJson('/api/pickup/playback/resolve', { method: 'POST', body: JSON.stringify(payload) }, 28000);
    },

    async verifyAllLocalLogins(freshPlatform?: PlatformId | ''): Promise<{ verified: PlatformId[]; profiles: Partial<Record<PlatformId, ProfileInfo>> }> {
        const isCurrent = accountGuard();
        const request = ++verificationRevision;
        const candidates = getLocalLoggedPlatforms();
        if (!candidates.length) return { verified: [], profiles: {} };
        const others = candidates.filter((p) => p !== 'bodian');
        const verified: PlatformId[] = [];
        const profiles: Partial<Record<PlatformId, ProfileInfo>> = {};
        const tasks: Array<Promise<void>> = [];
        if (others.length) {
            tasks.push((async () => {
                try {
                    const r = await fetchJson('/api/pickup/auth/status', { method: 'POST', body: '{}' }, 15000, true);
                    for (const p of others) {
                        const acc = r?.accounts?.[p];
                        if (acc && (acc.nickname || acc.id)) {
                            verified.push(p);
                            profiles[p] = { id: String(acc.id || ''), nickname: String(acc.nickname || PLATFORMS[p].name), avatarUrl: acc.avatarUrl || '', vipType: Number(acc.vipType || 0) };
                        }
                    }
                } catch {
                    const cached = getStoredProfiles();
                    for (const p of others) {
                        if (p !== freshPlatform && cached[p]) {
                            verified.push(p);
                            profiles[p] = cached[p];
                        }
                    }
                }
            })());
        }
        if (candidates.includes('bodian')) {
            // 波点使用侧车真实登录态探活（userCreate），避免「fond 免登录返回 200 → 假阳性已登录」
            tasks.push((async () => {
                try {
                    const res = await fetch('/bodian/login/status', { headers: buildBodianDirectHeaders(), credentials: 'omit', cache: 'no-store' });
                    const st = await res.json().catch(() => null);
                    if (st && st.linked === true && st.id) {
                        verified.push('bodian');
                        profiles.bodian = { id: String(st.id), nickname: String(st.name || '波点用户'), avatarUrl: st.avatarUrl || '', vipType: 0 };
                    }
                } catch { /* 网络异常不冒充已验证 */ }
            })());
        }
        await Promise.all(tasks);
        if (!isCurrent() || request !== verificationRevision) return { verified: [], profiles: {} };
        if (profiles.bodian) lsSet('online_provider:bodian:nickname', profiles.bodian.nickname);
        const prev = getStoredProfiles();
        lsSet('pickup_local_profiles', JSON.stringify({ ...prev, ...profiles }));
        return { verified: candidates.filter((p) => verified.includes(p)), profiles };
    },

    async resolveLyric(song: PickUpSong, lyricRef?: PickUpSong['lyricRef']): Promise<ResolvePlaybackResult['lyric']> {
        return fetchJson('/api/pickup/lyric', {
            method: 'POST',
            body: JSON.stringify({
                song: {
                    title: song.title, artist: song.artist, durationMs: Math.round((song.sec || 0) * 1000),
                    platform: song.originSrc, originSrc: song.originSrc, mediaId: song.mediaId || '',
                },
                lyricRef: lyricRef || undefined,
            }),
        }, 16000).catch(() => ({ ok: false, format: 'lrc', lrc: '' }));
    },

    /* ---------------- 扫码登录与账号状态 ---------------- */

    async startQr(platform: PlatformId): Promise<{ ok: boolean; key?: string; qrImg?: string; message?: string; appHint?: string }> {
        return fetchJson('/api/pickup/auth/qr/start', {
            method: 'POST',
            body: JSON.stringify({ platform, clientId: getBodianClientId(), deviceId: getBodianDeviceId() }),
        }, 20000, false);
    },

    async checkQr(platform: PlatformId, key: string): Promise<QrCheck> {
        const response: unknown = await fetchJson('/api/pickup/auth/qr/check', {
            method: 'POST',
            body: JSON.stringify({ platform, key, clientId: getBodianClientId(), deviceId: getBodianDeviceId() }),
        }, 24000, false);
        return readQrCheck(response);
    },

    /** 扫码确认成功后写入本浏览器 localStorage（固定键名），绝不写服务端。 */
    persistCredential(platform: PlatformId, cred: QrCredential): boolean {
        const writes = new Map<string, string>();
        const fieldKey = (key: string) => `online_provider:${platform}:${key}`;
        if (platform === 'netease') {
            if (!cred.cookie) return false;
            writes.set(fieldKey('cookie'), cred.cookie);
        } else if (platform === 'qq') {
            if (!cred.cookie) return false;
            const val = cred.cookie.includes('qqmusic_session=') ? cred.cookie : `qqmusic_session=${cred.cookie}`;
            writes.set(fieldKey('cookie'), val);
        } else if (platform === 'kugou') {
            const fields = new Map<string, string>();
            for (const pair of (cred.cookie || '').split(';')) {
                const split = pair.indexOf('=');
                if (split > 0) fields.set(pair.slice(0, split).trim(), pair.slice(split + 1).trim());
            }
            const token = cred.token || fields.get('token');
            const user = cred.userid || fields.get('userid');
            if (!token || !user) return false;
            writes.set(fieldKey('token'), token);
            writes.set(fieldKey('userid'), user);
            writes.set(fieldKey('dfid'), cred.dfid || fields.get('dfid') || lsGet(fieldKey('dfid')) || '');
            writes.set(fieldKey('vip_token'), cred.vipToken || fields.get('vip_token') || '');
            writes.set(fieldKey('vip_type'), cred.vipType || fields.get('vip_type') || '');
            writes.set(fieldKey('cookie'), '');
        } else if (platform === 'bodian') {
            const session = cred.uid && cred.token ? `uid=${cred.uid}; token=${cred.token}` : cred.session;
            if (!session?.includes('token=')) return false;
            writes.set(fieldKey('uid'), cred.uid || '');
            writes.set(fieldKey('token'), cred.token || '');
            writes.set(fieldKey('session'), session);
            writes.set(fieldKey('nickname'), '');
        }

        // 同平台换账号不能拼接上次的凭据。部分写入失败时恢复原来的完整会话。
        const previous = new Map(Array.from(writes.keys(), (key) => [key, lsGet(key)]));
        try {
            for (const [key, value] of writes) {
                if (value) setStoredString(key, value);
                else removeStoredKey(key);
            }
            if (platform === 'kugou') {
                const key = fieldKey('cookie');
                const value = getKugouCookieString();
                setStoredString(key, value);
                writes.set(key, value);
            }
            for (const [key, value] of writes) {
                if (lsGet(key) !== (value || null)) throw new Error('storage');
            }
        } catch {
            for (const [key, value] of previous) {
                if (value === null) lsRemove(key);
                else lsSet(key, value);
            }
            return false;
        }
        credentialRevision++;
        saveProfile(platform, null);
        return true;
    },

    /** 查询某平台凭据在服务端上游是否仍有效（内存转发，服务端不存）；返回真实资料。 */
    async verifyPlatformLogin(platform: PlatformId): Promise<ProfileInfo | null> {
        const isCurrent = accountGuard();
        if (!hasLocalCredential(platform)) return null;
        if (platform === 'bodian') {
            try {
                const res = await fetch('/bodian/login/status', { headers: buildBodianDirectHeaders(), credentials: 'omit', cache: 'no-store' });
                const st = await res.json().catch(() => null);
                if (st && st.linked === true && st.id) {
                    const info: ProfileInfo = { id: String(st.id), nickname: String(st.name || '波点用户'), avatarUrl: st.avatarUrl || '', vipType: 0 };
                    if (!isCurrent()) return null;
                    saveProfile('bodian', info);
                    lsSet('online_provider:bodian:nickname', info.nickname);
                    return info;
                }
            } catch { /* fallthrough */ }
            return null;
        }
        try {
            const r = await fetchJson('/api/pickup/auth/status', { method: 'POST', body: '{}' }, 12000, true);
            const acc = r?.accounts?.[platform];
            if (acc && (acc.nickname || acc.id)) {
                const info: ProfileInfo = { id: String(acc.id || ''), nickname: String(acc.nickname || PLATFORMS[platform].name), avatarUrl: acc.avatarUrl || '', vipType: Number(acc.vipType || 0) };
                if (!isCurrent()) return null;
                saveProfile(platform, info);
                return info;
            }
            return null;
        } catch {
            // 网络超时时：已有缓存资料则沿用缓存（离线容错），不直接清用户凭据
            return getStoredProfiles()[platform] || null;
        }
    },

    async logoutPlatform(platform: PlatformId): Promise<void> {
        credentialRevision++;
        if (platform === 'qq') {
            void fetchJson('/api/pickup/auth/logout', { method: 'POST', body: JSON.stringify({ platform }) }, 5000, true).catch(() => {});
        }
        CREDENTIAL_KEYS[platform].forEach((k) => lsRemove(k));
        if (platform === 'kugou') {
            ['online_provider:kugou:vip_token', 'online_provider:kugou:vip_type', 'online_provider:kugou:cookie'].forEach(lsRemove);
            // 设备 dfid 保留浏览器维度设备号，不删 mid/webgl
        }
        if (platform === 'bodian') {
            ['online_provider:bodian:session', 'online_provider:bodian:nickname', 'online_provider:bodian:uid', 'online_provider:bodian:token'].forEach(lsRemove);
        }
        saveProfile(platform, null);
        lsSet('online_provider:' + platform + '_user_home_snapshot', '');

        // 清理该平台 IndexedDB 快照
        const db = await openIdb();
        if (db) {
            await new Promise<void>((resolve) => {
                try {
                    const tx = db.transaction(IDB_STORE, 'readwrite');
                    const store = tx.objectStore(IDB_STORE);
                    const req = store.getAllKeys();
                    req.onsuccess = () => {
                        const keys = (req.result || []) as string[];
                        keys.filter((k) => typeof k === 'string' && k.startsWith(`online_provider_${platform}_`)).forEach((k) => store.delete(k));
                    };
                    tx.oncomplete = () => resolve();
                    tx.onerror = () => resolve();
                } catch { resolve(); }
            });
            db.close();
        }
    },

    /** 一键清除所有登录态与缓存（保留主题偏好）。 */
    async clearAllLocalAuth(): Promise<void> {
        credentialRevision++;
        const keys = new Set([
            ...Object.values(CREDENTIAL_KEYS).flat(), ...EXTRA_LOCAL_KEYS, 'active_online_provider_id',
            ...Object.keys(CREDENTIAL_KEYS).map((platform) => `online_provider:${platform}_user_home_snapshot`),
        ]);
        try {
            for (const key of listStoredKeysStartingWith(['pickup_local_preview_session:'])) keys.add(key);
        } catch { /* 即使浏览器禁止枚举，也继续清除已知键。 */ }
        keys.forEach(lsRemove);
        await idbClearAll();
    },
};

export type PickUpDataService = typeof pickupDataService;
