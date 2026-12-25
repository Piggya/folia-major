// deploy/docker/backend/pickup/search.mjs
// 全平台聚合搜索（服务端并发竞速 + 按「歌名+歌手+时长±2s」去重）：
// - 并发查：已登录平台账号搜索 + 网易云公共搜索（netease-api sidecar）+ 其他可用平台公共搜索（QQ/酷狗/波点）+ 免费可用曲目补充（匿名并联 sidecar 内酷狗/酷我/咪咕）；
// - 去重键：normTitle（保留 Live/现场/翻唱/伴奏等版本词）+ normArtist（主歌手）+ |durationA - durationB| <= 2000ms；
// - 同名不同版本（Live/现场/翻唱/伴奏，或时长差 > 2s）各自保留，绝不合并丢弃；
// - 排序：① 同一作品组内原唱/原版在前、衍生版本紧随；② 跨作品：已登录平台账号可播曲优先 → 原唱原版优先 → 相关度；
// - 每条带来源平台小标签 originSrc（netease/qq/kugou/bodian 四值之一，绝不暴露 gksm/聚合/匿名兜底等技术字样），
//   并保留 sources[]（各来源的 platform/mediaId/albumId/albumAudioId/anonId/account/restricted）供四段取流链路①②与歌词跟源使用。

import { normTitle, normArtist, toInt, cleanText, sameTrackVersion, versionTagsOf } from './util.mjs';
import * as up from './upstream.mjs';
import { songFromNetease, songFromQQ, songFromKugouList, songFromBodian } from './catalog.mjs';

const safe = async (fn) => { try { const v = await fn(); return Array.isArray(v) ? v : []; } catch { return []; } };

/** 来源标签归一化到四大平台（匿名并联中 kugou 标 kugou，kuwo/migu 条目以 netease/qq 曲库归属归到 netease 标签展示，内部 anonId 单独存）。 */
const normalizeTag = (platform) => {
    if (platform === 'netease') return 'netease';
    if (platform === 'qq') return 'qq';
    if (platform === 'kugou' || platform === 'kw' || platform === 'kuwo' || platform === 'mg' || platform === 'migu') return 'kugou';
    if (platform === 'bodian') return 'bodian';
    return 'netease';
};

/** 从搜索候选统一转成带完整取流字段的候选对象。 */
function candidateFrom(platformTag, mediaId, extra, meta) {
    const tag = normalizeTag(platformTag);
    return {
        platform: tag,          // 来源平台小标签（仅四大平台）
        originSrc: tag,
        mediaId: String(mediaId || ''),
        albumId: meta.albumId || '',
        albumAudioId: meta.albumAudioId || '',
        title: meta.title,
        artist: meta.artist,
        album: meta.album || '',
        coverUrl: meta.coverUrl || '',
        durationMs: toInt(meta.durationMs),
        restricted: Boolean(meta.restricted),
        preview: Boolean(meta.preview),
        tag: meta.preview ? 'try' : (meta.restricted ? 'vip' : ''),
        cover: tag === 'netease' ? 0 : tag === 'kugou' ? 1 : tag === 'qq' ? 2 : 3,
        account: Boolean(meta.account),
        anonId: meta.anonId || '', // anonymous sidecar 的不透明取流 id（仅内存传递，前端存于 song 对象）
        lxId: meta.lxId || '',
    };
}

async function queryNetease(kw, creds, logged, signal, limit = 20) {
    const list = await safe(() => up.netease.search(kw, limit, logged ? creds.netease : '', signal));
    return list.map((s) => {
        const m = songFromNetease(s, 'netease');
        return candidateFrom('netease', m.mediaId, m, { ...m, account: Boolean(logged && creds.netease) });
    }).filter((x) => x.title && x.mediaId);
}

async function queryQQ(kw, creds, logged, signal, limit = 15) {
    const list = await safe(() => up.qq.search(kw, limit, logged ? creds.qq : '', signal));
    return list.map((s) => {
        const m = songFromQQ(s, 'qq');
        return candidateFrom('qq', m.mediaId, m, { ...m, account: Boolean(logged && creds.qq) });
    }).filter((x) => x.title && x.mediaId);
}

async function queryKugou(kw, creds, device, logged, signal, limit = 15) {
    const opts = { auth: logged ? creds.kugou : '', device };
    const list = await safe(() => up.kugou.search(kw, limit, opts, signal));
    return list.map((s) => {
        const m = songFromKugouList(s, 'kugou');
        return candidateFrom('kugou', m.mediaId, m, { ...m, account: Boolean(logged && creds.kugou) });
    }).filter((x) => x.title && x.mediaId);
}

async function queryBodian(kw, signal, limit = 12) {
    // 搜索不携带波点 token（只读公共曲库，减少凭据暴露面）
    const list = await safe(() => up.bodian.search(kw, limit, {}));
    return list.map((s) => {
        const m = songFromBodian(s, 'bodian');
        return candidateFrom('bodian', m.mediaId, m, { ...m, account: false });
    }).filter((x) => x.title && x.mediaId);
}

/** anonymous sidecar 并联匿名源（酷狗移动端/酷我/咪咕）：提供能直接匿名出声的同版本候选（用于③直接命中与可播性补充）。 */
async function queryAnonymousFree(kw, signal, limit = 15) {
    const list = await safe(() => up.anonymousSearch(kw, limit, signal));
    const out = [];
    for (const s of list.slice(0, limit)) {
        const artists = Array.isArray(s.artists) ? s.artists.map((a) => a.name || a).join('/') : (s.artist || '');
        const title = cleanText(s.title || s.name || '');
        if (!title) continue;
        // 归属于标签：优先 netease（曲库通用归属），来源平台小标签展示为用户熟悉的四大平台
        const tag = normalizeTag(s.provider || '');
        out.push(candidateFrom(tag, '', {}, {
            title,
            artist: artists,
            album: s.album?.name || s.album || '',
            coverUrl: s.coverUrl || '',
            durationMs: toInt(s.durationMs),
            restricted: Boolean(s.restricted),
            preview: Boolean(s.preview),
            account: false,
            anonId: String(s.id || ''),
        }));
    }
    return out;
}

function buildEntries(candidates, loggedPlatforms) {
    const entries = [];
    // 先放有 mediaId 的原生平台候选，再放匿名补充（同曲合并时优先保留原生平台身份与 id）
    const ordered = [...candidates.filter((c) => c.mediaId), ...candidates.filter((c) => !c.mediaId)];
    for (const c of ordered) {
        if (!c.title) continue;
        const hit = entries.find((e) => sameTrackVersion(e, c, 2000));
        if (hit) {
            const srcObj = {
                platform: c.platform,
                originSrc: c.originSrc,
                mediaId: c.mediaId,
                albumId: c.albumId,
                albumAudioId: c.albumAudioId,
                anonId: c.anonId,
                account: Boolean(c.account && loggedPlatforms.includes(c.platform)),
                restricted: Boolean(c.restricted),
            };
            // 同一平台同一 id 不重复塞
            const dup = hit.sources.find((s) => (srcObj.mediaId && s.mediaId === srcObj.mediaId && s.platform === srcObj.platform) || (srcObj.anonId && s.anonId === srcObj.anonId));
            if (!dup) hit.sources.push(srcObj);
            // 若当前主条目无 mediaId（来自匿名补充）而合并来源有原生 mediaId，升级主条目身份
            if (!hit.mediaId && c.mediaId) {
                hit.platform = c.platform;
                hit.originSrc = c.originSrc;
                hit.mediaId = c.mediaId;
                hit.albumId = c.albumId;
                hit.albumAudioId = c.albumAudioId;
                hit.cover = c.cover;
                hit.tag = c.tag;
            }
            // 若合并来源是「已登录平台且不受限」而当前主条目不是，优先把主身份切到该登录平台（会员曲排前规则）
            if (srcObj.account && !srcObj.restricted && !(hit.account && !hit.restricted) && c.mediaId) {
                hit.platform = c.platform;
                hit.originSrc = c.originSrc;
                hit.mediaId = c.mediaId;
                hit.albumId = c.albumId;
                hit.albumAudioId = c.albumAudioId;
                hit.cover = c.cover;
                hit.account = true;
                hit.restricted = false;
                hit.tag = '';
            }
            if (c.coverUrl && !hit.coverUrl) hit.coverUrl = c.coverUrl;
            // 任一来源确认不受限即可播；但仅当存在不受限来源时清除 restricted
            if (!srcObj.restricted && (srcObj.mediaId || srcObj.anonId)) {
                // 若所有原生平台来源都 restricted 而只有匿名可用，保留 vip 提示但取流仍会走③尝试
                const anyNativeFree = hit.sources.some((s) => s.mediaId && !s.restricted);
                if (anyNativeFree) {
                    hit.restricted = false;
                    if (!hit.preview) hit.tag = '';
                }
            }
            hit.sourcesCount = hit.sources.length;
        } else {
            entries.push({
                ...c,
                account: Boolean(c.account && loggedPlatforms.includes(c.platform)),
                sources: [{
                    platform: c.platform,
                    originSrc: c.originSrc,
                    mediaId: c.mediaId,
                    albumId: c.albumId,
                    albumAudioId: c.albumAudioId,
                    anonId: c.anonId,
                    account: Boolean(c.account && loggedPlatforms.includes(c.platform)),
                    restricted: Boolean(c.restricted),
                }],
                sourcesCount: 1,
            });
        }
    }
    return entries;
}

/**
 * 排序（确定性稳定排序）：
 * 1) 同一作品组（同 normTitle + normArtist）内：原版/原唱（无版本词）排在该组所有 Live/翻唱/伴奏等版本之前；
 * 2) 不同作品之间：
 *    - 已登录平台可播曲（账号可播）优先；
 *    - 原唱原版优先于衍生版本；
 *    - 再按相关度（精确匹配关键词 > 包含关键词 > 其他）与平台匹配度；
 * 同时保证「同一歌手的原版与其 Live 相邻、不被别的歌插到 Live 前」的观感：
 * 先对原版排序得到作品顺序，再把同作品的衍生版本插到其原版紧后面。
 */
const normArtistStrictKey = (v) => String(v ?? '').toLowerCase().replace(/\s+/g, '').trim();

export function rankEntries(entries, kw, loggedPlatforms) {
    const kwNorm = normTitle(kw);
    const kwArtist = normArtist(kw);
    const workKey = (e) => `${normTitle(e.title.replace(/[\(\[（【][^\)\]）】]*(live|现场|演唱会|翻唱|cover|伴奏|纯音乐|instrumental|karaoke|acoustic|demo|remix|dj|环绕|治愈|变速|倍速|降调|升调)[^\)\]）】]*[\)\]）】]/gi, '').replace(/\s*(live|现场版|翻唱版|伴奏版|纯音乐版|DJ版|环绕版|治愈版)\s*$/gi, ''))}|${normArtist(e.artist)}`;

    const NON_ORIGINAL_RE = /(live|现场|演唱会|翻唱|cover|伴奏|纯音乐|instrumental|karaoke|试听|片段|acoustic|demo|remix|dj|钢琴|女声|男声|吉他|翻自|改编|串烧|铃声|剪辑|3d|环绕|治愈|变速|倍速|降调|升调|hip-?hop|beat|版\)|版）|原唱[:：\s])/i;
    const extractKeywordArtist = (rawKw) => String(rawKw || '').split(/[\s,，]+/).map((s) => s.trim()).filter(Boolean);
    const kwTokens = extractKeywordArtist(kw);
    const isOriginal = (e) => !versionTagsOf(e.title) && !NON_ORIGINAL_RE.test(e.title);
    // 歌名精确命中判定：关键词的任一非纯歌手词 token 与标题归一化相等（防《刀马旦》仅靠歌手「周杰伦」挤到「晴天」前面）
    const isExactTitleForKw = (e) => {
        const nt = normTitle(e.title);
        if (!nt) return false;
        if (nt === kwNorm) return true;
        return kwTokens.some((tok) => {
            const t = normTitle(tok);
            return t && t.length >= 2 && t === nt;
        });
    };
    // 纯主歌手：主条目 artist 拆分后的歌手集合与关键词中的歌手词精确重合（排除「周杰伦/林俊杰」合唱 Live 或「周杰伦.」）
    const isPureKeywordArtist = (e) => {
        const parts = String(e.artist || '').split(/[\/、,，&]/).map((s) => s.toLowerCase().replace(/\s+/g, '').trim()).filter(Boolean);
        if (!parts.length) return false;
        const hitTokens = kwTokens.map((t) => t.toLowerCase().replace(/\s+/g, '')).filter((t) => t.length >= 2);
        return parts.some((p) => hitTokens.some((t) => p === t)) && parts.every((p) => hitTokens.some((t) => p === t || (t.length >= 2 && !p.includes('.'))));
    };
    const nativePlatformCount = (e) => {
        const s = new Set();
        for (const x of (e.sources || [])) if (x.platform && (x.mediaId || x.anonId)) s.add(x.platform);
        if (e.platform && e.mediaId) s.add(e.platform);
        return s.size;
    };

    // 2B（2026-12-25）：计算每个作品组（同基础歌名）内主流曲长中位数（仅统计 >=150s 的版本，避免全组都是片段时拉低基准）
    // 以及同一基础歌名 + 主歌手集合下的主流曲长（跨平台短版识别，如 QQ 的 116s《晴天》对照 269s 原唱）。
    const durMedian = (arr) => {
        const v = arr.filter((x) => x >= 150000).sort((a, b) => a - b);
        if (!v.length) return 0;
        return v[Math.floor(v.length / 2)];
    };
    const byWork = new Map();
    const byTitleArtist = new Map();
    for (const e of entries) {
        const wk = workKey(e);
        if (!byWork.has(wk)) byWork.set(wk, []);
        byWork.get(wk).push(toInt(e.durationMs));
        const taKey = `${normTitle(String(e.title || '').split(/[（(\[【]/)[0])}|${normArtistStrictKey(e.artist)}`;
        if (!byTitleArtist.has(taKey)) byTitleArtist.set(taKey, []);
        byTitleArtist.get(taKey).push(toInt(e.durationMs));
    }
    const workMedian = new Map();
    for (const [k, v] of byWork) workMedian.set(k, durMedian(v));
    const taMedian = new Map();
    for (const [k, v] of byTitleArtist) taMedian.set(k, durMedian(v));

    const shortVersionPenalty = (e) => {
        const d = toInt(e.durationMs);
        if (d <= 0) return 0;
        let penalty = 0;
        // 原逻辑保留：明显片段 <55s 大幅降权
        if (d < 55000) penalty += 3500;
        // 同名同歌手主流版本时长基准（作品组中位数与同歌名主歌手中位数取较大者，防止单个平台整页短版拉低基准）
        const taKey = `${normTitle(String(e.title || '').split(/[（(\[【]/)[0])}|${normArtistStrictKey(e.artist)}`;
        const ref = Math.max(workMedian.get(workKey(e)) || 0, taMedian.get(taKey) || 0);
        if (ref >= 180000 && d < ref * 0.75) {
            // 时长远短于该作品主流原唱（<75%），例如 269s 原唱出现 116s/134s 短版：重度降权但不删结果
            penalty += 3200;
        } else if (ref >= 180000 && d < ref * 0.88) {
            penalty += 1200;
        }
        // 歌曲标题完全同名、时长异常短（<90s）的独立兜底降权
        if (d < 90000) penalty += 1500;
        return penalty;
    };

    const baseScore = (e) => {
        let s = 0;
        const loggedPlayable = e.sources.some((x) => x.account && loggedPlatforms.includes(x.platform) && !x.restricted) || (e.account && loggedPlatforms.includes(e.platform) && !e.restricted);
        if (loggedPlayable) s += 10000;
        const nt = normTitle(e.title);
        let artistHit = 0;
        for (const tok of kwTokens) {
            if (tok.length < 2) continue;
            const na = normArtist(e.artist);
            const nt2 = normArtist(tok);
            // 精确相等优先于子串包含，避免「周杰伦.」蹭「周杰伦」的歌手权重
            if (na === nt2) artistHit = Math.max(artistHit, tok.length >= 3 ? 3000 : 2000);
            else if (na.includes(nt2) || nt2.includes(na)) artistHit = Math.max(artistHit, 1400);
        }
        const realArtistName = String(e.artist || '').trim();
        if (/[♚♛★☆.…。·]{1,}$/.test(realArtistName)) {
            artistHit = 0;
            s -= 4000;
        }
        s -= shortVersionPenalty(e);
        if (/翻唱|剪辑|片段|串烧|铃声|改编|BGM/i.test(String(e.album || ''))) s -= 2500;
        s += artistHit;
        const exactTitle = isExactTitleForKw(e);
        if (exactTitle) s += 6500;
        // 原版权威度信号（2B 加强）：歌名与纯主歌手都精确匹配时，「被多个平台共同收录（sources 平台覆盖数）」
        // 是识别录音室原版最有效的特征（衍生加长/翻录短版通常只挂在 1–2 个平台）；会员标记不做惩罚，因为第③段免费通道照样能取流。
        if (exactTitle && isPureKeywordArtist(e)) {
            s += 4000;
            s += nativePlatformCount(e) * 850;
        }
        if (isOriginal(e) && artistHit > 0) s += 1200;
        else if (isOriginal(e)) s += 300;
        if (!exactTitle) {
            if (nt === kwNorm) s += 500;
            else if (nt.startsWith(kwNorm)) s += 300;
            else if (nt.includes(kwNorm)) s += 200;
        }
        if (kwArtist && normArtist(e.artist) === kwArtist) s += 150;
        return s;
    };

    const groups = new Map();
    entries.forEach((e, idx) => {
        e._idx = idx;
        e._orig = isOriginal(e);
        e._wk = workKey(e);
        e._shortPenalty = shortVersionPenalty(e);
        e._score = baseScore(e);
        if (!groups.has(e._wk)) groups.set(e._wk, []);
        groups.get(e._wk).push(e);
    });

    const sortedGroups = [];
    for (const items of groups.values()) {
        items.sort((a, b) => {
            // 组内：异常短版（penalty >= 3200）排在正常版本之后；其余按综合得分与原唱标记
            const aShort = a._shortPenalty >= 3200 ? 1 : 0;
            const bShort = b._shortPenalty >= 3200 ? 1 : 0;
            return (aShort - bShort) || (b._score - a._score) || ((a._orig === b._orig) ? (a._idx - b._idx) : (a._orig ? -1 : 1));
        });
        sortedGroups.push(items);
    }
    // 作品组之间：先比组代表是否为异常短版（避免 116s 短版因 exactTitle 加分压过同作品正常版本组），再按组最高得分
    const groupRankScore = (g) => {
        const bestNormal = g.filter((e) => e._shortPenalty < 3200).sort((a, b) => b._score - a._score)[0];
        return bestNormal ? bestNormal._score : g[0]._score - 6000;
    };
    sortedGroups.sort((g1, g2) => (groupRankScore(g2) - groupRankScore(g1)) || (g1[0]._idx - g2[0]._idx));
    return sortedGroups.flat();
}

export async function searchSongs({ keyword, creds, loggedPlatforms = [], signal }) {
    const kw = String(keyword || '').trim();
    if (!kw) return { items: [], total: 0, platforms: [], queried: [] };

    const tasks = [];
    const platforms = [];
    const add = (name, fn) => { platforms.push(name); tasks.push(Promise.resolve().then(fn).catch(() => [])); };

    const logged = {
        netease: loggedPlatforms.includes('netease') && Boolean(creds.netease),
        qq: loggedPlatforms.includes('qq') && Boolean(creds.qq),
        kugou: loggedPlatforms.includes('kugou') && Boolean(creds.kugou),
        bodian: loggedPlatforms.includes('bodian') && Boolean(creds.bodian),
    };
    const effLogged = Object.keys(logged).filter((k) => logged[k]);

    const devSeed = `dev-${kw.length}`;
    const kgDevObj = up.kugouDeviceFromSeed(devSeed);
    const kgDevice = `KUGOU_API_MID=${kgDevObj.KUGOU_API_MID}; KUGOU_API_WEBGL=${kgDevObj.KUGOU_API_WEBGL}`;

    // 已登录平台账号搜索
    for (const p of effLogged) {
        if (p === 'netease') add('netease', () => queryNetease(kw, creds, true, signal));
        if (p === 'qq') add('qq', () => queryQQ(kw, creds, true, signal));
        if (p === 'kugou') add('kugou', () => queryKugou(kw, creds, kgDevice, true, signal));
        if (p === 'bodian') add('bodian', () => queryBodian(kw, signal));
    }

    // 网易云公共搜索（未登录必查；已登录网易云也补充一份公共标记非 account）
    add('netease-public', () => queryNetease(kw, creds, false, signal, 25));
    // 其他可用平台公共搜索（QQ / 酷狗 / 波点）
    if (!logged.qq) add('qq-public', () => queryQQ(kw, creds, false, signal));
    if (!logged.kugou) add('kugou-public', () => queryKugou(kw, creds, kgDevice, false, signal));
    if (!logged.bodian) add('bodian-public', () => queryBodian(kw, signal));
    // 匿名免费通道补充（保证③能直接播的结果也在聚合列表里）
    add('free-anon', () => queryAnonymousFree(kw, signal));

    const settled = await Promise.allSettled(tasks);
    const candidates = [];
    for (const r of settled) {
        if (r.status === 'fulfilled' && Array.isArray(r.value)) candidates.push(...r.value);
    }

    const entries = buildEntries(candidates, effLogged);
    const ranked = rankEntries(entries, kw, effLogged);

    const dedupSources = (srcs) => {
        const list = Array.isArray(srcs) ? srcs : [];
        const sorted = [...list.filter((x) => !x.restricted), ...list.filter((x) => x.restricted)];
        const out = [];
        const seen = new Set();
        const perPlat = {};
        for (const s of sorted) {
            const key = `${s.platform}:${s.mediaId || s.anonId || ''}`;
            if (seen.has(key)) continue;
            seen.add(key);
            perPlat[s.platform] = (perPlat[s.platform] || 0) + 1;
            if (perPlat[s.platform] <= 3) out.push(s);
            if (out.length >= 8) break;
        }
        return out;
    };
    const items = ranked.slice(0, 60).map((e) => ({
        id: e.mediaId ? `${e.platform}:${e.mediaId}` : `anon:${Buffer.from(`${normTitle(e.title)}|${normArtist(e.artist)}|${toInt(e.durationMs)}`).toString('base64url')}`,
        platform: e.platform, // 前端主展示来源平台（或播放平台）
        originSrc: e.originSrc || e.platform, // 来源平台小标签（四大平台之一）
        playSrc: '',
        mediaId: e.mediaId,
        albumId: e.albumId || '',
        albumAudioId: e.albumAudioId || '',
        title: e.title,
        artist: e.artist,
        album: e.album || '',
        coverUrl: e.coverUrl || '',
        durationMs: toInt(e.durationMs),
        restricted: Boolean(e.restricted),
        preview: Boolean(e.preview),
        tag: e.tag || (e.restricted ? 'vip' : ''),
        cover: e.cover ?? 0,
        account: Boolean(e.account),
        anonId: e.anonId || '', // 若来自匿名并联直接命中则可直接取流
        sources: dedupSources(e.sources), // 完整跨源候选（含 mediaId）供四段取流①②与歌词跟源
        sourcesCount: (e.sources || []).length,
        isOriginal: e._orig !== false,
        pop: e._orig !== false, // 前端原唱徽章字段
        versionTag: versionTagsOf(e.title),
    }));

    const hitPlatforms = [...new Set(items.map((i) => i.originSrc))];
    return { items, total: items.length, platforms: hitPlatforms, queried: platforms };
}

export { normTitle, normArtist, versionTagsOf as hasVersionWord };
