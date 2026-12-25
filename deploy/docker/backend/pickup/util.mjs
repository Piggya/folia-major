// deploy/docker/backend/pickup/util.mjs
// PickUp 拾音第二段服务端工具：统一超时 fetch、文本归一化、歌词格式转换。
// 仅使用 Node 内置能力；不写任何文件、不打日志中的凭据。

export const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

/** 带超时与外部 AbortSignal 的 fetch；网络错误返回 { error }，不抛出。 */
export async function httpJson(url, { timeoutMs = 7000, headers = {}, method = 'GET', body, signal, redirect = 'follow' } = {}) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(new Error('timeout')), timeoutMs);
    const onAbort = () => ctrl.abort(new Error('aborted'));
    if (signal) {
        if (signal.aborted) { clearTimeout(timer); return { error: 'aborted' }; }
        signal.addEventListener('abort', onAbort, { once: true });
    }
    try {
        const res = await fetch(url, {
            method,
            headers: { 'User-Agent': UA, Accept: 'application/json, text/plain, */*', ...headers },
            body,
            redirect,
            signal: ctrl.signal,
        });
        const text = await res.text();
        let data = null;
        try { data = text ? JSON.parse(text) : null; } catch { data = null; }
        return { status: res.status, ok: res.ok, data, text, headers: res.headers };
    } catch (error) {
        return { error: String(error?.name === 'AbortError' || error?.message === 'timeout' ? 'timeout' : (error?.message || error)) };
    } finally {
        clearTimeout(timer);
        if (signal) signal.removeEventListener('abort', onAbort);
    }
}

/** 轻量探活：只取前 1KB，确认直链可访问（200/206 且非 HTML）。 */
export async function probeAudioUrl(url, { timeoutMs = 4000, signal } = {}) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(new Error('timeout')), timeoutMs);
    const onAbort = () => ctrl.abort(new Error('aborted'));
    if (signal) {
        if (signal.aborted) { clearTimeout(timer); return false; }
        signal.addEventListener('abort', onAbort, { once: true });
    }
    try {
        const res = await fetch(url, {
            method: 'GET',
            headers: { 'User-Agent': UA, Range: 'bytes=0-1023' },
            redirect: 'follow',
            signal: ctrl.signal,
        });
        const type = String(res.headers.get('content-type') || '').toLowerCase();
        try { await res.body?.cancel(); } catch { /* ignore */ }
        if (res.status !== 200 && res.status !== 206) return false;
        if (type.includes('text/html') || type.includes('application/json')) return false;
        return true;
    } catch {
        return false;
    } finally {
        clearTimeout(timer);
        if (signal) signal.removeEventListener('abort', onAbort);
    }
}

export const httpsUrl = (value) => {
    const text = String(value ?? '').trim();
    if (!text) return '';
    if (text.startsWith('//')) return `https:${text}`;
    if (text.startsWith('http://')) return `https://${text.slice(7)}`;
    return text;
};

/**
 * 封面清晰度归一（列表卡与详情共用同一张清晰封面）：
 * - 网易云 p*.music.126.net 封面统一改成 ?param=500y500（去掉接口附带的 thumbnail=140y140 / watermark / enlarge 参数，实测 140px 仅 52KB、500px 443KB）；
 * - QQ y.gtimg.cn T002R300x300M000 升为 T002R500x500M000；
 * - 其他 CDN 原样返回。空串原样返回。
 */
export const coverHd = (value, size = 500) => {
    const u = httpsUrl(value);
    if (!u) return '';
    try {
        const parsed = new URL(u);
        const host = parsed.hostname.toLowerCase();
        if (host.endsWith('music.126.net')) {
            const clean = `${parsed.origin}${parsed.pathname}`;
            return `${clean}?param=${size}y${size}`;
        }
        if (host.endsWith('gtimg.cn') && /\/T002R300x300M000/.test(parsed.pathname)) {
            return `${parsed.origin}${parsed.pathname.replace(/\/T002R300x300M000/, '/T002R500x500M000')}`;
        }
        if (host.endsWith('kugou.com') && /\{size\}/.test(u)) return u.replace('{size}', String(size));
        return u;
    } catch {
        return u;
    }
};

export const toInt = (value) => {
    const n = Number(value);
    return Number.isFinite(n) ? Math.trunc(n) : 0;
};

export const cleanText = (value) => String(value ?? '')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export const splitArtists = (value) => {
    if (Array.isArray(value)) return value.map((item) => cleanText(typeof item === 'object' ? (item?.name ?? '') : item)).filter(Boolean);
    return cleanText(value).split(/[\/、,，&]/).map((part) => cleanText(part)).filter(Boolean);
};

export const artistText = (value) => splitArtists(value).join('/');

const FULL_TO_HALF = (s) => s.replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0)).replace(/\u3000/g, ' ');

/** 版本标识词（保留在归一化标题中，用于区分同名不同版本，绝不合并）。 */
const VERSION_WORDS = /(live|现场|演唱会|翻唱|cover|remix|dj|伴奏|纯音乐|钢琴|instrumental|karaoke|试听|片段|acoustic|demo|mix|版)/i;

/** 归一化标题：全角转半角、小写、去书名号/引号/多余空白，但保留版本标识词。 */
export const normTitle = (title) => FULL_TO_HALF(String(title ?? ''))
    .toLowerCase()
    .replace(/[《》〈〉「」『』【】\[\]()（）"'"'`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** 归一化主歌手：取第一位歌手。 */
export const normArtist = (artist) => {
    const first = splitArtists(artist)[0] || '';
    return FULL_TO_HALF(first).toLowerCase().replace(/\s+/g, '');
};

export const hasVersionWord = (title) => VERSION_WORDS.test(String(title ?? ''));

/** 同曲判定：标题归一化相等 + 主歌手归一化相等（允许一方缺失）。 */
export const sameSong = (a, b) => {
    if (!a || !b) return false;
    if (normTitle(a.title) !== normTitle(b.title)) return false;
    const aa = normArtist(a.artist);
    const ba = normArtist(b.artist);
    if (!aa || !ba) return true;
    return aa === ba || aa.includes(ba) || ba.includes(aa);
};

/* ------------------------------------------------------------------ 歌词 */

/** 网易云 lyric/new 的 JSON 行格式（{t,c:[{tx}]}）转标准 LRC 文本；已是 LRC 时原样返回。 */
export const neteaseLyricToLrc = (raw) => {
    const text = String(raw ?? '').trim();
    if (!text) return '';
    if (/^\[[^\]]*\]/.test(text) && !text.startsWith('{')) return text;
    const out = [];
    for (const line of text.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        if (!trimmed.startsWith('{')) { out.push(trimmed); continue; }
        try {
            const obj = JSON.parse(trimmed);
            const t = Number(obj.t);
            const body = (Array.isArray(obj.c) ? obj.c : []).map((c) => String(c?.tx ?? '')).join('');
            if (!Number.isFinite(t) || !body.trim()) continue;
            const sec = t / 1000;
            const m = Math.floor(sec / 60);
            const s = (sec - m * 60).toFixed(2).padStart(5, '0');
            out.push(`[${String(m).padStart(2, '0')}:${s}]${body}`);
        } catch { /* 跳过无法解析的行 */ }
    }
    return out.join('\n');
};

/** 从一组歌词候选里选出最佳（非空、有方括号时间戳、非占位词）。 */
export const pickLyricText = (text) => {
    const value = String(text ?? '').replace(/\r\n/g, '\n').trim();
    if (!value) return '';
    if (!/\[\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?\]/.test(value)) return '';
    if (/^\[[^\]]*\]\s*暂无歌词\s*$/.test(value)) return '';
    return value;
};

/* ------------------------------------------------------------------ 第二段补充（真实链路） */

/** 剥离 UTF-8 BOM 与首尾空白，防止歌词解析器把首行时间戳当 BOM 粘附。 */
export const stripBom = (text) => String(text ?? '').replace(/^[\uFEFF\s]+/, '');

/** 提取标题中的版本标签（用于区分同名不同版本：Live/现场/翻唱/伴奏/Remix 等各自保留）。 */
const VERSION_TAG_LIST = [
    /(live|现场|演唱会)/i,
    /(翻唱|cover|翻自)/i,
    /(伴奏|纯音乐|钢琴曲|钢琴版|instrumental|karaoke|无人声|消音|ktv版)/i,
    /(remix|dj版|dj\s|dj$)/i,
    /(试听|片段|demo|剪辑版|铃声)/i,
    /(acoustic|不插电)/i,
    /(3d环绕|3d音效|环绕|8d环绕|全景声|空间音频|重低音|音效版)/i,
    /(治愈|抒情版|温柔版|emo版)/i,
    /(hip-?hop|嘻哈|说唱版|rap版)/i,
    /(\bbeats?\b|卡点|鼓点版)/i,
    /(变速|倍速|加速版|减速版|慢速版|快速版|慢放|降调|升调|变调|speed\s*up|sped\s*up|slowed|\d(?:\.\d+)?\s*(?:倍速|x(?![a-z])))/i,
    /(女声版|男声版|童声版|烟嗓版|戏腔版|方言版|粤语版|国语版)/i,
];
export const versionTagsOf = (title) => {
    const s = String(title ?? '');
    const tags = [];
    VERSION_TAG_LIST.forEach((re, idx) => { if (re.test(s)) tags.push(idx); });
    return tags.join(',');
};

/**
 * 同一版本判定（用于去重和跨源映射）：
 * 1) 归一化标题相同（保留版本词）；
 * 2) 或归一化基础歌名相同且版本标签完全相同（兼容一家写「晴天 (Live)」另一家写「晴天 Live」括号格式差异）；
 * 3) 主歌手相同（任一方缺歌手时不因歌手拒绝）；
 * 4) 时长差 ≤ toleranceMs（双方都有时长时；去重传 2000，跨源映射传 3500）。
 */
export const sameTrackVersion = (a, b, toleranceMs = 2000) => {
    if (!a || !b) return false;
    const ta = normTitle(a.title);
    const tb = normTitle(b.title);
    if (!ta || !tb) return false;
    // 严格保留版本词：标题归一化后必须相等（Live/现场/翻唱/伴奏/Remix 等版本词不同绝不合并）
    if (ta !== tb) return false;
    const va = versionTagsOf(a.title);
    const vb = versionTagsOf(b.title);
    if (va !== vb) return false;
    const listA = splitArtists(a.artist).map(normArtist).filter(Boolean);
    const listB = splitArtists(b.artist).map(normArtist).filter(Boolean);
    if (listA.length && listB.length) {
        // 合唱/对唱曲目各平台歌手排列顺序不同（如「周杰伦/李玟」vs「CoCo李玟/周杰伦」），只要歌手集合有交集（含常见别名子串）即视为同一组歌手；
        // 完全不同歌手（如翻唱者 vs 周杰伦）交集为空，绝不合并。
        const oneMatch = (x, y) => x === y || ((x.includes(y) || y.includes(x)) && Math.abs(x.length - y.length) <= 6);
        const overlap = listA.some((x) => listB.some((y) => oneMatch(x, y)));
        if (!overlap) return false;
    }
    const ad = toInt(a.durationMs);
    const bd = toInt(b.durationMs);
    if (ad > 0 && bd > 0) return Math.abs(ad - bd) <= toleranceMs;
    // 2026-12-25（2A）：双方时长须均有效才合并；修复原 aa/ba 未定义 ReferenceError，且不允许缺时长模糊合并
    return false;
};

/** 歌手名归一比较：去空白与大小写差异，不剥 '.' 等装饰字符（避免「周杰伦.」冒充「周杰伦」）。 */
const normArtistStrict = (v) => String(v ?? '').toLowerCase().replace(/\s+/g, '').trim();

/** 剥除「署名类括号」（如「(原唱 周杰伦)」「(周杰伦)」），保留含版本/改编词或版本标签的括号参与基础歌名比对。 */
const stripParenContent = (title) => {
    const raw = String(title ?? '');
    return raw.replace(/[（(\[【]([^）)\]】]*)[）)\]】]/g, (full, inner) => {
        const t = String(inner || '').trim();
        const noRole = t.replace(/^(原唱|原唱者|歌手|演唱|演唱者|原版)[:：\s]*/i, '').trim();
        const hasVerTag = Boolean(versionTagsOf(t)) || /(版|环绕|治愈|变速|倍速|降调|升调|消音|伴奏|live|dj|remix|beat)/i.test(t);
        if (!hasVerTag) {
            if (/^(原唱|原唱者)/.test(t)) return ' ';
            if (/^[\u4e00-\u9fa5A-Za-z0-9·.\s]{1,24}$/.test(noRole) && !/[版唱翻]/i.test(noRole)) return ' ';
        }
        return ` ${t} `;
    });
};
export const baseTitleOf = (title) => normTitle(stripParenContent(title));

/**
 * 严格聚合/LX 候选匹配（2A）：
 * 1) 基础歌名一致（署名括号已剥除，改编/音效括号保留）；versionTagsOf 完全一致；
 * 2) 双方都有歌手列表且存在精确一致歌手成员（忽略大小写/空格，拒绝「周杰伦.」模糊子串）；
 * 3) 双方 durationMs 均 >0 且差值 ≤ toleranceMs（默认 3500ms；durationMs<=0 一律不放行）。
 */
export const strictAggMatch = (item, song, toleranceMs = 3500) => {
    if (!item || !song) return false;
    const itTitle = String(item.title || '');
    const itArtist = Array.isArray(item.artists)
        ? item.artists.map((a) => (typeof a === 'object' ? (a?.name || '') : String(a))).join('/')
        : String(item.artist || item.artists || '');
    const itDur = toInt(item.durationMs);
    const sd = toInt(song.durationMs);
    if (sd <= 0 || itDur <= 0) return false;
    const itBase = baseTitleOf(itTitle);
    const songBase = baseTitleOf(song.title);
    if (!itBase || itBase !== songBase) return false;
    if (versionTagsOf(itTitle) !== versionTagsOf(song.title)) return false;
    const listA = splitArtists(song.artist).map(normArtistStrict).filter(Boolean);
    const listB = splitArtists(itArtist).map(normArtistStrict).filter(Boolean);
    if (!listA.length || !listB.length) return false;
    if (!listA.some((x) => listB.some((y) => x === y))) return false;
    return Math.abs(sd - itDur) <= toleranceMs;
};

/** 音频直链探活（Range 0-63），要求 200/206、非 HTML/JSON、非空内容；返回体积与类型供「片段 vs 完整曲」判断。 */
export async function probeAudioInfo(url, { timeoutMs = 3800, signal } = {}) {
    if (!url || typeof url !== 'string' || !/^https?:\/\//i.test(url)) return { ok: false, totalBytes: 0, contentType: '' };
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const onAbort = () => ctrl.abort();
    if (signal) {
        if (signal.aborted) { clearTimeout(timer); return { ok: false, totalBytes: 0, contentType: '' }; }
        signal.addEventListener('abort', onAbort, { once: true });
    }
    try {
        const res = await fetch(url, {
            method: 'GET',
            headers: { 'User-Agent': UA, Range: 'bytes=0-63' },
            redirect: 'follow',
            signal: ctrl.signal,
        });
        const type = String(res.headers.get('content-type') || '').toLowerCase();
        const cr = String(res.headers.get('content-range') || '');
        const cl = res.headers.get('content-length');
        let totalBytes = 0;
        const m = /\/(\d+)\s*$/.exec(cr);
        if (m) totalBytes = toInt(m[1]);
        else if (res.status === 200 && cl) totalBytes = toInt(cl);
        try { await res.body?.cancel(); } catch { /* ignore */ }
        if (res.status !== 200 && res.status !== 206) return { ok: false, totalBytes, contentType: type };
        if (type.includes('text/html') || type.includes('application/json') || type.includes('text/plain')) return { ok: false, totalBytes, contentType: type };
        if (res.status === 200 && !cr && type.startsWith('text/')) return { ok: false, totalBytes, contentType: type };
        return { ok: true, totalBytes, contentType: type };
    } catch {
        return { ok: false, totalBytes: 0, contentType: '' };
    } finally {
        clearTimeout(timer);
        if (signal) signal.removeEventListener('abort', onAbort);
    }
}

/** 兼容旧调用：只关心是否可探活。 */
export async function probeAudio(url, opts = {}) {
    return (await probeAudioInfo(url, opts)).ok;
}

/**
 * 按体积与曲长估算码率（kbps）：用于识别「试听片段/截断流」冒充完整曲。
 * 例如 299s 的整曲只有 76KB（约 2kbps）必为片段；正常 128kbps 整曲应 ≈ 4.7MB。
 * 返回 0 表示无法判断（缺总大小或曲长）。
 */
export const estimateBitrateKbps = (totalBytes, durationMs) => {
    const bytes = toInt(totalBytes);
    const ms = toInt(durationMs);
    if (bytes <= 0 || ms < 60000) return 0;
    return Math.round((bytes * 8) / (ms / 1000) / 1000 * 10) / 10;
};

/* ------------------------------------------------- 无状态流票据（AES-256-GCM，密钥只在进程内存） */
import crypto from 'node:crypto';

const STREAM_KEY = crypto.randomBytes(32);

/** 把上游真实音频 URL 加密成不透明票据：服务端零存储、不含用户 token、进程重启自动失效。 */
export const sealStreamTicket = (targetUrl) => {
    const u = String(targetUrl || '');
    if (!/^https?:\/\//i.test(u)) return '';
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', STREAM_KEY, iv);
    const enc = Buffer.concat([cipher.update(u, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return Buffer.concat([iv, tag, enc]).toString('base64url');
};

export const openStreamTicket = (ticket) => {
    try {
        const raw = Buffer.from(String(ticket || ''), 'base64url');
        if (raw.length < 32 || raw.length > 8192) return '';
        const iv = raw.subarray(0, 12);
        const tag = raw.subarray(12, 28);
        const data = raw.subarray(28);
        const decipher = crypto.createDecipheriv('aes-256-gcm', STREAM_KEY, iv);
        decipher.setAuthTag(tag);
        const url = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
        return /^https?:\/\//i.test(url) ? url : '';
    } catch {
        return '';
    }
};
