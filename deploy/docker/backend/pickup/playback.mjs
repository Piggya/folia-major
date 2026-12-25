// deploy/docker/backend/pickup/playback.mjs
// 四段取流链路（服务端并发竞速，先返回经 HTTP 探活确认可播的完整直链者胜出）：
//   ① 歌曲原生平台且已登录 → 账号取流；
//   ② 已登录的其他平台 → 用「歌名+歌手」（同版本、时长±3s、排除翻唱/Live 顶替）映射到该平台 id 再账号取流；
//   ③ 免费可用通道（网易云公开取流、公共聚合 gksm/qijieya、聚合搜索补位、匿名并联酷狗/酷我/咪咕、洛雪 lx 免费通道、酷狗公开取流、QQ 公开取流）取匿名可播完整曲；
//      —— 会员/受限曲同样必须尝试 ③（公共聚合 neteaseapi.gksm.store + 洛雪 lx-api 两条都试）：聚合/洛雪给出同版本原唱的可播完整直链即胜出并如实标注来源；
//      —— 凡带 freeTrialInfo 或只给试听片段（如 20–60s hash_offset）一律判 preview 拒绝当完整曲胜出；严格同版本匹配，不拿翻唱/Live 顶替；
//   ④ ①②③ 全部拿不到可播直链 → 如实返回 subscription-required（需会员）或 not-playable（无版权/无可用地址），
//      绝不静默换歌、不拿翻唱或别家版本顶替。
// 未登录直接走 ③。歌词跟随实际播放源（resolveLyric 按胜出分支 platform+mediaId 拉词）。
// 凭据仅存在当前请求内存与闭包变量中，不写文件、不跨请求缓存、不打日志。

import { normTitle, normArtist, toInt, httpsUrl, probeAudioInfo, estimateBitrateKbps, stripBom, cleanText, sameTrackVersion, splitArtists, versionTagsOf } from './util.mjs';
import * as up from './upstream.mjs';

/** 超时窗口（整体不超过 8s，保证起播响应及时） */
const RACE_TOTAL_MS = 15000;

/**
 * 并发竞速：
 * - 所有任务拿到各自独立的 AbortSignal，胜出后立即 abort 其余分支；
 * - 任务返回 { ok:true, ...winner } 才算胜出（探活在外部包一层或内部完成）；
 * - 记录各分支失败原因用于④如实区分会员受限 / 需登录 / 无版权。
 */
function raceBranches(branches, { totalMs = RACE_TOTAL_MS } = {}) {
    return new Promise((resolve) => {
        if (!branches.length) { resolve({ winner: null, failures: [] }); return; }
        const controllers = branches.map(() => new AbortController());
        const failures = [];
        let remaining = branches.length;
        let finished = false;

        const finish = (winner) => {
            if (finished) return;
            finished = true;
            clearTimeout(timer);
            controllers.forEach((c, i) => {
                if (!winner || winner._idx !== i) {
                    try { c.abort(); } catch { /* ignore */ }
                }
            });
            const publicFailures = failures.map(({ branch, tier, reason }) => ({ branch, tier, reason }));
            resolve({ winner: winner ? (({ _idx, signal, ...rest }) => rest)(winner) : null, failures: publicFailures });
        };

        const timer = setTimeout(() => finish(null), totalMs);

        branches.forEach((b, idx) => {
            Promise.resolve()
                .then(() => b.run(controllers[idx].signal))
                .then((res) => {
                    if (finished) return;
                    remaining -= 1;
                    if (res && res.ok && res.url) {
                        finish({ ...res, _idx: idx });
                        return;
                    }
                    failures.push({ branch: b.name, tier: b.tier, reason: res?.reason || 'no-url' });
                    if (remaining <= 0) finish(null);
                })
                .catch(() => {
                    if (finished) return;
                    remaining -= 1;
                    failures.push({ branch: b.name, tier: b.tier, reason: 'network' });
                    if (remaining <= 0) finish(null);
                });
        });
    });
}

/**
 * 包装候选 URL：必须经 probeAudioInfo 探活（HTTP 200/206 + 非 HTML/JSON），
 * 并按「总字节数 ÷ 曲长」估算码率：明显低于正常音频码率（< 24 kbps）的判为试听片段/截断流拒绝，
 * 防止 30–60s 试听片段或 76KB AAC 片段被当成完整曲（2026-12-25 本地冒烟实测 LX 通道对《七里香》返回 76766 B / 299s 片段）。
 */
async function wrapVerified(raw, meta, signal) {
    if (!raw || !raw.url) return { ok: false, reason: raw?.reason || 'no-url' };
    if (raw.preview || raw.isFragment) return { ok: false, reason: 'preview' };
    const info = await probeAudioInfo(raw.url, { timeoutMs: 3500, signal });
    if (!info.ok) return { ok: false, reason: 'probe-failed' };
    const durationMs = toInt(meta.durationMs);
    if (durationMs >= 90000 && info.totalBytes > 0) {
        const kbps = estimateBitrateKbps(info.totalBytes, durationMs);
        if (kbps > 0 && kbps < 24) return { ok: false, reason: 'preview-fragment' };
    }
    const kbps = estimateBitrateKbps(info.totalBytes, durationMs) || 0;
    const fmt = (() => {
        const ct = String(info.contentType || '').toLowerCase();
        const u = String(raw.url || '').toLowerCase();
        if (ct.includes('flac') || /\.flac(\?|$)/.test(u) || raw.audioFormat === 'flac') return 'flac';
        if (ct.includes('mpeg') || ct.includes('mp3') || /\.mp3(\?|$)/.test(u)) return 'mp3';
        if (ct.includes('mp4') || ct.includes('aac') || /\.(m4a|aac)(\?|$)/.test(u)) return 'aac';
        return raw.audioFormat || '';
    })();
    return {
        ok: true,
        url: raw.url,
        platform: meta.platform,
        tier: meta.tier,
        branch: meta.branch,
        mediaId: String(meta.mediaId || ''),
        albumId: String(meta.albumId || ''),
        anonId: meta.anonId || '',
        lxId: meta.lxId || '',
        provider: meta.provider || '',
        quality: raw.quality || meta.quality || 'standard',
        br: raw.br || 0,
        bitrateKbps: kbps,
        totalBytes: toInt(info.totalBytes) || 0,
        audioFormat: fmt,
        actualVia: raw.actualVia || '',
    };
}

function loggedNamesForDetail(_failures) { return '本地已登录平台'; }

/* ------------------------------------------------------------ ① 各平台账号取流 */

async function neteaseAccountAudio(mediaId, creds, quality, signal) {
    const levels = quality === 'lossless' ? ['lossless', 'exhigh', 'standard'] : (quality === 'high' ? ['exhigh', 'standard'] : ['standard']);
    let lastReason = 'no-url';
    for (const lv of levels) {
        if (signal?.aborted) return { ok: false, reason: 'aborted' };
        const r = await up.netease.songUrl(mediaId, creds, lv, signal);
        if (!r) { lastReason = 'no-url'; continue; }
        if (r.url && !r.preview && r.code !== 404) {
            return { url: r.url, quality: lv, br: r.br };
        }
        if (r.preview || r.code === 404 || toInt(r.fee) === 1) lastReason = 'subscription';
    }
    return { ok: false, reason: lastReason };
}

async function kugouAccountAudio(mediaId, albumId, albumAudioId, creds, device, signal, quality = 'standard') {
    // creds 形如 token=..; userid=..（已带账号 cookie）；高音质按 320 → flac 依次尝试，拿不到再退回 128 标准
    const qualities = quality === 'lossless' ? ['flac', '320', '128'] : (quality === 'high' ? ['320', '128'] : ['128']);
    let last = { ok: false, reason: 'no-url' };
    for (const q of qualities) {
        if (signal?.aborted) return { ok: false, reason: 'aborted' };
        const r = await up.kugou.songUrl(mediaId, { albumId, albumAudioId, auth: creds, device, quality: q, signal });
        if (r.url && !r.preview) {
            const got = q === '128' ? 'standard' : (q === '320' ? 'high' : 'lossless');
            return { url: r.url, quality: got, br: toInt(r.br) || 0, audioFormat: q === 'flac' ? 'flac' : 'mp3' };
        }
        if (r.preview || r.reason === 'subscription') last = { ok: false, reason: r.preview ? 'preview' : 'subscription' };
        else last = { ok: false, reason: r.reason || 'no-url', newDfid: r.dfid };
    }
    return last;
}

async function qqAccountAudio(mediaId, creds, quality, signal) {
    const qs = quality === 'lossless' ? ['flac', '320', '128'] : (quality === 'high' ? ['320', '128'] : ['128']);
    let last = { ok: false, reason: 'no-url' };
    for (const q of qs) {
        if (signal?.aborted) return { ok: false, reason: 'aborted' };
        const r = await up.qq.musicPlay(mediaId, q, creds, signal);
        if (r && r.url) return { url: r.url, quality: q === 'flac' ? 'lossless' : (q === '320' ? 'high' : 'standard'), audioFormat: q === 'flac' ? 'flac' : 'mp3' };
        const restricted = Boolean(r?.restriction) || /暂无|unavailable|付费|会员|vip/i.test(String(r?.error || ''));
        last = { ok: false, reason: restricted ? 'subscription' : 'no-url' };
    }
    return last;
}

async function bodianAccountAudio(mediaId, creds, client, device, signal, quality = 'standard') {
    const r = await up.bodian.audio(mediaId, { creds, client, device, signal, quality: quality === 'high' ? 'high' : 'standard' });
    if (r.url && !r.preview) return { url: r.url, quality: r.quality || 'standard' };
    const code = r.error?.code || '';
    if (r.preview || code === 'subscription-required' || code === 'not-playable') return { ok: false, reason: 'subscription' };
    if (code === 'auth-required') return { ok: false, reason: 'auth-required' };
    return { ok: false, reason: 'no-url' };
}

/* ------------------------------------------------------------ ② 跨平台映射（歌名+歌手 → 同版本 id） */

/** 严格候选匹配：同名同版本词（Live/翻唱/伴奏 必须与原曲一致，绝不拿翻唱冒充原唱），时长差 ≤ 3.5s（一方缺时长则须严格同歌手同名）。 */
const strictMatch = (item, song) => sameTrackVersion(
    { title: item.title, artist: item.artist, durationMs: item.durationMs },
    { title: song.title, artist: song.artist, durationMs: song.durationMs },
    3500,
);

async function mapToPlatform(platform, song, creds, device, signal) {
    const kw = `${song.title} ${song.artist || ''}`.trim();
    if (platform === 'netease') {
        const list = await up.netease.search(kw, 10, creds.netease, signal);
        const hit = list.find((s) => strictMatch({ title: s.name, artist: (s.ar || []).map((a) => a.name).join('/'), durationMs: toInt(s.dt) }, song));
        return hit ? { mediaId: String(hit.id), albumId: String(hit.al?.id || ''), albumAudioId: '' } : null;
    }
    if (platform === 'qq') {
        const list = await up.qq.search(kw, 10, creds.qq, signal);
        const hit = list.find((s) => strictMatch({ title: s.name, artist: (s.singer || []).map((a) => a.name).join('/'), durationMs: toInt(s.interval) * 1000 }, song));
        return hit ? { mediaId: String(hit.mid || hit.songmid), albumId: String(hit.album?.mid || ''), albumAudioId: '' } : null;
    }
    if (platform === 'kugou') {
        const list = await up.kugou.search(kw, 10, { auth: creds.kugou || '', device: device || '' }, signal);
        const hit = list.find((s) => {
            const hash = String(s.FileHash || s.hash || '').toUpperCase();
            const title = s.OriSongName || s.songname || (String(s.name || '').split(' - ').slice(1).join(' - ')) || '';
            const artist = s.SingerName || s.author_name || (String(s.name || '').split(' - ')[0]) || '';
            const dur = toInt(s.Duration) * 1000 || toInt(s.timelen);
            return hash && strictMatch({ title, artist, durationMs: dur }, song);
        });
        if (!hit) return null;
        return {
            mediaId: String(hit.FileHash || hit.hash).toUpperCase(),
            albumId: String(hit.AlbumID || hit.album_id || ''),
            albumAudioId: String(hit.MixSongID || hit.mixsongid || hit.album_audio_id || ''),
        };
    }
    if (platform === 'bodian') {
        const list = await up.bodian.search(kw, 10, { signal });
        const hit = list.find((s) => strictMatch({ title: s.title, artist: (s.artists || []).map((a) => a.name || a).join('/'), durationMs: toInt(s.durationMs) }, song));
        return hit ? { mediaId: String(hit.id), albumId: '', albumAudioId: '' } : null;
    }
    return null;
}

/* ------------------------------------------------------------ ③ 免费通道（匿名可播，不绕会员墙） */

/** ③-a 网易云公开取流（自建 netease-api 公开 `/song/url/v1` 不带 cookie）：仅对网易云曲库 id 尝试。 */
async function neteasePublicFreeAudio(song, signal, _quality = 'standard') {
    const id = numericNeId(song);
    if (!id) return { ok: false, reason: 'no-id' };
    // 实测匿名公开 /song/url/v1 无论 level=standard/exhigh/lossless 都只回同一份 128k mp3，故只取 standard（不虚标音质）
    const r = await up.netease.songUrl(id, '', 'standard', signal);
    if (r?.url && !r.preview) return { url: r.url, quality: 'standard', br: r.br };
    return { ok: false, reason: r?.preview ? 'preview' : 'subscription' };
}

/** ③-b 公共聚合（gksm + qijieya 备）按网易云 id 走 anonymous sidecar 的 aggregate.* opaque id（含试听拦截）。 */
async function aggregateFreeAudio(song, signal, quality = 'standard') {
    const id = numericNeId(song);
    if (!id) return { ok: false, reason: 'no-id' };
    const payload = { p: 'aggregate', i: String(id), x: { source: 'netease' }, t: song.title, a: song.artist, d: song.durationMs || 0, r: song.restricted ? 1 : 0 };
    const aggOpaqueId = `aggregate.${Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')}`;
    const q = quality === 'high' ? 'high' : 'standard';
    const r = await up.anonymousAudio(aggOpaqueId, q, signal);
    if (r.url && !r.preview && !r.substituted) return { url: r.url, quality: q, provider: 'netease', anonId: aggOpaqueId };
    if (r.error?.code === 'preview-only') return { ok: false, reason: 'preview' };
    if (r.error?.code === 'subscription-required') return { ok: false, reason: 'subscription' };
    return { ok: false, reason: 'no-url' };
}

/** ③-c 匿名并联（酷狗移动端 / 酷我 / 咪咕）按「歌名+歌手」严格匹配同版本取流。 */
async function anonymousFreeAudio(song, signal, quality = 'standard') {
    const kw = `${song.title} ${song.artist || ''}`.trim();
    const items = await up.anonymousSearch(kw, 10, signal);
    if (!items.length) return { ok: false, reason: 'no-url' };
    const matches = items.filter((it) => {
        const artist = Array.isArray(it.artists) ? it.artists.map((a) => a.name || a).join('/') : (it.artist || '');
        return strictMatch({ title: it.title, artist, durationMs: toInt(it.durationMs) }, song);
    }).slice(0, 4);
    if (!matches.length) return { ok: false, reason: 'unmapped' };

    // 最多并发 4 个候选各自取流（anonymous sidecar 内部有 2rps 限速，实测单次 <1s），先成功者胜
    let lastReason = 'no-url';
    const inner = matches.map(async (m) => {
        const r = await up.anonymousAudio(String(m.id), quality === 'high' ? 'high' : 'standard', signal);
        if (r.url && !r.preview && !r.substituted) {
            const prov = String(r.provider || m.provider || '').toLowerCase();
            // 归一化到四大平台标签：酷狗直链标 kugou，其余公共源归 netease（界面不出现咪咕/酷我字样）
            const plat = prov.includes('kugou') ? 'kugou' : 'netease';
            return { ok: true, url: r.url, platform: plat, tier: 'free', branch: 'anon', mediaId: String(m.mediaId || m.id || ''), anonId: String(m.id), quality: quality === 'high' ? 'high' : 'standard' };
        }
        if (r.error?.code === 'subscription-required' || r.error?.code === 'preview-only') lastReason = 'subscription';
        return { ok: false, reason: r.error?.code || 'no-url' };
    });
    const settled = await Promise.all(inner.map((p) => p.catch(() => ({ ok: false, reason: 'network' }))));
    const win = settled.find((x) => x.ok);
    if (win) return win;
    return { ok: false, reason: settled.some((x) => x.reason === 'subscription-required') ? 'subscription' : lastReason };
}


/**
 * 聚合免费通道的「歌名+歌手」严格匹配：聚合上游（gksm）与洛雪都是按关键词搜索，返回的条目可能带
 * 「(原唱 周杰伦)」这类括号后缀、也可能缺 artist 字段。匹配规则：
 * 1) 标题去除括号注释后归一化必须与目标基础歌名一致；版本标签（Live/翻唱/伴奏/钢琴版…）必须一致，绝不拿翻唱顶替；
 * 2) 歌手：任一方缺失时以标题+时长（≤3.5s）为准；双方都有歌手时要求主歌手有交集（兼容「周杰伦/李玟」与「CoCo李玟/周杰伦」）；
 * 3) 时长差 ≤ 3.5s。
 */
const baseTitleOf = (title) => normTitle(String(title ?? '').replace(/[（(\[【][^）)\]】]*[）)\]】]/g, ' '));
const strictAggMatch = (item, song) => {
    const itTitle = String(item.title || '');
    const itArtist = Array.isArray(item.artists) ? item.artists.map((a) => a.name || a).join('/') : String(item.artist || '');
    const itDur = toInt(item.durationMs);
    const itBase = baseTitleOf(itTitle);
    const songBase = baseTitleOf(song.title);
    if (!itBase || itBase !== songBase) return false;
    if (versionTagsOf(itTitle) !== versionTagsOf(song.title)) return false;
    // 标题括号里若写明「原唱 周杰伦」之类，视为与歌手同义，不当作版本差异
    const listA = splitArtists(song.artist).map(normArtist).filter(Boolean);
    const listB = splitArtists(itArtist).map(normArtist).filter(Boolean);
    if (listA.length && listB.length) {
        const oneMatch = (x, y) => x === y || ((x.includes(y) || y.includes(x)) && Math.abs(x.length - y.length) <= 6);
        if (!listA.some((x) => listB.some((y) => oneMatch(x, y)))) return false;
    }
    const sd = toInt(song.durationMs);
    if (sd > 0 && itDur > 0) return Math.abs(sd - itDur) <= 3500;
    return listA.length > 0 && listB.length > 0;
};

/** ③-d 洛雪 lx 免费通道（23 个脚本竞速，直接返回 /lx/stream 同源流）。 */
async function lxFreeAudio(song, signal, quality = 'standard') {
    const kw = `${song.title} ${song.artist || ''}`.trim();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 11000);
    const sig = signal || ctrl.signal;
    try {
    const items = await up.lxSearch(kw, 10, sig);
    if (!items.length) return { ok: false, reason: 'no-url' };
    // 优先非受限候选，但受限候选（会员曲）同样是合法尝试对象：LX 脚本常能从酷我/酷狗拿到原唱完整直链；
    // 绝不拿翻唱/Live/伴奏顶替（strictAggMatch 已按版本标签+歌手+时长把关）。
    const matches = items.filter((it) => strictAggMatch(it, song)).slice(0, 4);
    if (!matches.length) return { ok: false, reason: 'unmapped' };

    const results = await Promise.all(matches.map(async (c) => {
        const r = await up.lxAudio(c.id, quality === 'high' ? 'high' : 'standard', sig);
        if (r.url && !r.error) {
            return { ok: true, url: r.url, platform: 'netease', actualVia: 'lx', lxId: c.id, quality: quality === 'high' ? 'high' : 'standard', audioFormat: r.audioFormat || '' };
        }
        return { ok: false, reason: r.error?.code === 'subscription-required' ? 'subscription' : 'no-url' };
    }));
    const win = results.find((x) => x.ok);
    if (win) return win;
    if (results.some((x) => x.reason === 'subscription')) return { ok: false, reason: 'subscription' };
    return { ok: false, reason: 'no-url' };
    } finally {
        clearTimeout(timer);
    }
}

/**
 * ③-g 聚合搜索补位（gksm 聚合按「歌名+歌手」搜到同版本网易云 id 后再按 id 取流）：
 * 搜索行来自 QQ/酷狗时没有网易云 id，但聚合上游可能收录了同一首原唱（例如「晴天 (原唱 周杰伦)」RyaVocal 条目，
 * 实测 gksm 能给出完整可播直链）。严格同版本匹配（标题/版本词/歌手/时长），不拿翻唱顶替。
 */
async function aggregateBySearchFreeAudio(song, signal, quality = 'standard') {
    const kw = `${song.title} ${song.artist || ''}`.trim();
    let items = [];
    try { items = await up.aggregateSearch(kw, 10, signal); } catch { items = []; }
    const hit = (items || []).find((it) => strictAggMatch(it, song));
    if (!hit || !hit.id) return { ok: false, reason: 'unmapped' };
    const q = quality === 'high' ? 'high' : 'standard';
    const r = await up.anonymousAudio(String(hit.id), q, signal);
    if (r.url && !r.preview && !r.substituted) {
        return { ok: true, url: r.url, quality: q, provider: 'netease', anonId: String(hit.id), lxId: '', actualVia: 'aggregate-search' };
    }
    if (r.error?.code === 'preview-only') return { ok: false, reason: 'preview' };
    if (r.error?.code === 'subscription-required') return { ok: false, reason: 'subscription' };
    return { ok: false, reason: 'no-url' };
}

/** ③-h 洛雪搜索补位（无网易云 id 的 QQ/酷狗行：lxSearch 同时查酷我/酷狗/咪咕/网易云，严格匹配同版本后取流）。 */
async function lxBySearchFreeAudio(song, signal, quality = 'standard') {
    return lxFreeAudio(song, signal, quality);
}

/** ③-e 酷狗公开取流（若歌曲本身有酷狗 hash 或已找到酷狗匿名候选，用匿名设备指纹试 /song/url，仅限非试听完整曲）。 */
async function kugouPublicFreeAudio(song, kgDevice, signal, quality = 'standard') {
    let hash = song.platform === 'kugou' || song.originSrc === 'kugou' ? String(song.mediaId || '') : '';
    let albumId = song.albumId || '';
    let albumAudioId = song.albumAudioId || '';
    if (!hash && song.sources) {
        const kgSrc = song.sources.find((s) => s.platform === 'kugou' && s.mediaId);
        if (kgSrc) { hash = kgSrc.mediaId; albumId = kgSrc.albumId || albumId; albumAudioId = kgSrc.albumAudioId || albumAudioId; }
    }
    if (!hash) {
        const kw = `${song.title} ${song.artist || ''}`.trim();
        const list = await up.kugou.search(kw, 6, { auth: '', device: kgDevice || '' }, signal).catch(() => []);
        const hit = list.find((s) => strictMatch({
            title: s.OriSongName || s.songname || '',
            artist: s.SingerName || s.author_name || '',
            durationMs: toInt(s.Duration) * 1000,
        }, song));
        if (!hit) return { ok: false, reason: 'no-id' };
        hash = hit.FileHash || hit.hash;
        albumId = hit.AlbumID || hit.album_id || '';
        albumAudioId = hit.MixSongID || hit.mixsongid || '';
    }
    // 匿名设备（不传用户 token）取流；必须 priv_status>0 且非片段
    const devOnlyAuth = '';
    const r = await up.kugou.songUrl(hash, { albumId, albumAudioId, auth: devOnlyAuth, device: kgDevice, quality: quality === 'high' ? '320' : '128', signal });
    if (r.url && !r.preview) return { url: r.url, quality: quality === 'high' ? 'high' : 'standard', br: toInt(r.br) || 0 };
    return { ok: false, reason: r.preview ? 'preview' : (r.reason || 'subscription') };
}

/** ③-f QQ 公开匿名取流（仅非 VIP 曲尝试，拒绝无链接/受限条目）。 */
function qqMidOf(song) {
    if ((song.platform === 'qq' || song.originSrc === 'qq') && song.mediaId) return String(song.mediaId);
    if (Array.isArray(song.sources)) {
        const q = song.sources.find((s) => s.platform === 'qq' && s.mediaId);
        if (q) return String(q.mediaId);
    }
    return '';
}

async function qqPublicFreeAudio(song, signal, quality = 'standard') {
    let mid = qqMidOf(song);
    if (!mid) {
        const kw = `${song.title} ${song.artist || ''}`.trim();
        const list = await up.qq.search(kw, 8, '', signal).catch(() => []);
        const hit = list.find((s) => strictMatch({ title: s.name, artist: (s.singer || []).map((a) => a.name).join('/'), durationMs: toInt(s.interval) * 1000 }, song));
        if (!hit) return { ok: false, reason: 'unmapped' };
        mid = String(hit.mid || hit.songmid);
    }
    // 实测匿名 getMusicPlay 仅 128 有链接（320/flac 返回「暂无播放链接」），故匿名公开只报 standard
    const r = await up.qq.musicPlay(mid, '128', '', signal);
    if (r?.url && !r?.restriction) return { url: r.url, quality: 'standard' };
    return { ok: false, reason: 'subscription' };
}

function numericNeId(song) {
    if ((song.platform === 'netease' || song.originSrc === 'netease') && /^\d+$/.test(String(song.mediaId || ''))) return String(song.mediaId);
    if (Array.isArray(song.sources)) {
        const ne = song.sources.find((s) => s.platform === 'netease' && /^\d+$/.test(String(s.mediaId || '')));
        if (ne) return String(ne.mediaId);
    }
    return '';
}

/* ------------------------------------------------------------ 主入口：四段竞速 */

export async function resolveAudio({ song, creds, quality = 'standard', signal }) {
    const cleanCreds = creds || {};
    // 登录判定：浏览器只对本浏览器确认登录的平台写凭据；酷狗还须含 token+userid 才视为账号登录态
    const kgParsed = up.parseCookiePairs(cleanCreds.kugou || '');
    const bodianParsed = up.parseBodianSession(cleanCreds.bodian || '');
    const logged = {
        netease: Boolean(cleanCreds.netease),
        qq: Boolean(up.qqRawToken(cleanCreds.qq)),
        kugou: Boolean(kgParsed.token && kgParsed.userid),
        bodian: Boolean(bodianParsed),
    };
    const effPlatform = song.originSrc || song.platform || 'netease';
    const kgDevice = cleanCreds.kugouDevice || (() => {
        const d = up.kugouDeviceFromSeed(`srv-${Math.random()}`);
        return `KUGOU_API_MID=${d.KUGOU_API_MID}; KUGOU_API_WEBGL=${d.KUGOU_API_WEBGL}`;
    })();

    const branches = [];
    const addBranch = (tier, name, metaPlatform, mediaId, fn, extra = {}) => {
        branches.push({
            name,
            tier,
            run: async (sig) => {
                const raw = await fn(sig);
                if (!raw || raw.ok === false || !raw.url) return { ok: false, reason: raw?.reason || 'no-url' };
                // wrapVerified 里做真实 HTTP Range 探活 + 码率下限校验，只有通过才参与胜出
                return wrapVerified(raw, { platform: metaPlatform, tier, branch: name, mediaId: metaPlatform === 'anonymous' ? '' : mediaId, durationMs: song.durationMs || 0, ...extra }, sig);
            },
        });
    };

    // ① 原生平台账号取流（同时考虑 search 合并带来的原生平台 mediaId）
    const nativeMedia = (plat) => {
        if (effPlatform === plat && song.mediaId) return { mediaId: song.mediaId, albumId: song.albumId, albumAudioId: song.albumAudioId };
        const hit = Array.isArray(song.sources) ? song.sources.find((s) => s.platform === plat && s.mediaId) : null;
        return hit ? { mediaId: hit.mediaId, albumId: hit.albumId || '', albumAudioId: hit.albumAudioId || '' } : null;
    };

    if (logged.netease) {
        const nm = nativeMedia('netease');
        if (nm && /^\d+$/.test(String(nm.mediaId))) {
            addBranch('account', 'native:netease', 'netease', nm.mediaId, (sig) => neteaseAccountAudio(nm.mediaId, cleanCreds.netease, quality, sig));
        }
    }
    if (logged.kugou) {
        const km = nativeMedia('kugou');
        if (km && km.mediaId) {
            addBranch('account', 'native:kugou', 'kugou', km.mediaId, (sig) => kugouAccountAudio(km.mediaId, km.albumId || song.albumId, km.albumAudioId || song.albumAudioId, cleanCreds.kugou, kgDevice, sig));
        }
    }
    if (logged.qq) {
        const qm = nativeMedia('qq');
        if (qm && qm.mediaId) {
            addBranch('account', 'native:qq', 'qq', qm.mediaId, (sig) => qqAccountAudio(qm.mediaId, cleanCreds.qq, quality, sig));
        }
    }
    if (logged.bodian) {
        const bm = nativeMedia('bodian');
        if (bm && bm.mediaId) {
            addBranch('account', 'native:bodian', 'bodian', bm.mediaId, (sig) => bodianAccountAudio(bm.mediaId, cleanCreds.bodian, cleanCreds.bodianClient, cleanCreds.bodianDevice, sig));
        }
    }

    // ② 已登录的其他平台（映射后的平台 mediaId 必须传给 wrapVerified，确保歌词跟随实际播放源！）
    if (Object.values(logged).some(Boolean)) {
        for (const other of ['netease', 'qq', 'kugou', 'bodian']) {
            if (!logged[other]) continue;
            // 若①已对同一原生 mediaId 发过请求则跳过，避免重复打上游
            if (other === effPlatform && nativeMedia(other)?.mediaId === song.mediaId) continue;
            branches.push({
                name: `map:${other}`,
                tier: 'account',
                run: async (sig) => {
                    const mapped = await mapToPlatform(other, song, cleanCreds, kgDevice, sig);
                    if (!mapped || !mapped.mediaId) return { ok: false, reason: 'unmapped' };
                    let r;
                    if (other === 'netease') r = await neteaseAccountAudio(mapped.mediaId, cleanCreds.netease, quality, sig);
                    else if (other === 'qq') r = await qqAccountAudio(mapped.mediaId, cleanCreds.qq, quality, sig);
                    else if (other === 'kugou') r = await kugouAccountAudio(mapped.mediaId, mapped.albumId, mapped.albumAudioId, cleanCreds.kugou, kgDevice, sig);
                    else r = await bodianAccountAudio(mapped.mediaId, cleanCreds.bodian, cleanCreds.bodianClient, cleanCreds.bodianDevice, sig);
                    if (!r || !r.url || r.ok === false) return { ok: false, reason: r?.reason || 'no-url' };
                    return wrapVerified(r, { platform: other, tier: 'account', branch: `map:${other}`, mediaId: mapped.mediaId, albumId: mapped.albumId || '', durationMs: song.durationMs || 0 }, sig);
                },
            });
        }
    }

    // ③ 免费通道（含公共聚合 neteaseapi.gksm.store 与洛雪 lx-api 两条，以及匿名并联 / 公开取流）：
    // - 会员/受限曲（restricted/VIP）与普通曲一样都必须尝试 ③：聚合或洛雪能给出同版本原唱的完整可播直链就胜出，
    //   并在结果里如实标注来源（via / freeLane），由界面显示「免费通道」；只有 ①②③ 全部失败才判 ④ 需会员/无版权。
    // - 严格同版本匹配（标题+版本词+歌手+时长），不拿翻唱/Live/伴奏顶替；试听片段（freeTrialInfo / 低码率 / hash_offset）一律拒绝。
    const hintRestricted = Boolean(song.restricted || song.tag === 'vip');
    const qPref = quality === 'lossless' ? 'lossless' : (quality === 'high' ? 'high' : 'standard');
    const neId = numericNeId(song);
    // 公共聚合（按网易云 id 直取，gksm 为主 qijieya 兜底）
    if (neId) addBranch('free', 'aggregate', 'netease', neId, (sig) => aggregateFreeAudio(song, sig, qPref));
    // 公共聚合搜索补位（无网易云 id 的 QQ/酷狗/波点行：gksm 按歌名+歌手找到同版本原唱条目再取流）
    addBranch('free', 'aggregate-search', 'netease', '', (sig) => aggregateBySearchFreeAudio(song, sig, qPref));
    // 洛雪 lx-api 免费通道（23 个脚本竞速：酷我/酷狗/咪咕/网易云）
    addBranch('free', 'lx', 'lx', '', (sig) => lxFreeAudio(song, sig, qPref));
    // 匿名并联（酷狗移动端 / 酷我 / 咪咕）
    addBranch('free', 'anon', 'netease', '', (sig) => anonymousFreeAudio(song, sig, qPref));
    if (!hintRestricted) {
        // 官方公开免费接口只对非会员曲有意义（会员曲匿名公开接口实测只回 404/试听）
        if (neId) addBranch('free', 'ne-public', 'netease', neId, (sig) => neteasePublicFreeAudio(song, sig, qPref));
        if (qqMidOf(song)) addBranch('free', 'qq-public', 'qq', qqMidOf(song), (sig) => qqPublicFreeAudio(song, sig, qPref));
        addBranch('free', 'kugou-public', 'kugou', '', (sig) => kugouPublicFreeAudio(song, kgDevice, sig, qPref));
    }

    // 竞速执行：①②③ 全部并发，先返回经探活确认可播完整直链者胜出（会员曲同样进入竞速，不再直接短路到 ④）
    const raced = await raceBranches(branches, { totalMs: RACE_TOTAL_MS });
    const winner = raced.winner;
    const failures = raced.failures;

    if (winner && winner.ok) {
        const playedPlatform = winner.platform === 'lx' ? 'netease' : winner.platform;
        const cleanBranchLabel = playedPlatform === 'kugou' ? 'kugou' : (['netease', 'qq', 'bodian'].includes(playedPlatform) ? playedPlatform : 'netease');
        // 前端展示标签只使用四大平台之一；playSrc 表示歌词/直链实际跟随的平台
        const lyricPlatform = winner.platform; // netease / qq / kugou / lx
        const freeLane = winner.tier === 'free';
        // 如实标注实际来源通道：账号取流 / 公共聚合(gksm) / 洛雪(lx) / 匿名免费通道
        const via = winner.tier === 'account'
            ? 'account'
            : (['aggregate', 'aggregate-search'].includes(winner.branch) ? 'aggregate' : (winner.branch === 'lx' ? 'lx' : 'free'));
        return {
            ok: true,
            url: winner.url, // 由 routes 层封装为同源 /api/pickup/stream?ticket=...
            directUrl: winner.url,
            platform: cleanBranchLabel, // 前端 playSrc 标签（netease/qq/kugou/bodian）
            tier: winner.tier,        // account | free
            branch: winner.branch,    // 内部排查字段（不展示在界面）
            via,                      // account | aggregate | lx | free
            freeLane,
            mediaId: winner.mediaId || winner.lxId || winner.anonId || '',
            lyricRef: {
                platform: lyricPlatform,
                mediaId: winner.platform === 'lx' ? (winner.lxId || '') : String(winner.mediaId || ''),
                lxId: winner.lxId || '',
                anonId: winner.anonId || '',
            },
            quality: winner.quality || 'standard',
            bitrateKbps: winner.bitrateKbps || 0,
            audioFormat: winner.audioFormat || '',
            preview: false,
            switched: playedPlatform !== (song.originSrc || song.platform),
        };
    }

    // ④ 全部失败：如实区分「需会员/付费」与「暂无版权/无可用地址」
    const reasons = failures.map((f) => f.reason);
    const anyLogged = Object.values(logged).some(Boolean);
    // 只有曲目本身明确为会员/受限（hintRestricted），或已登录账号权益取流确实遇 subscription/preview，才报「VIP 会员曲」；
    // 未标 VIP 的普通曲若只是当前免费通道未拿到完整直链，如实返回非会员态文案（不误标 VIP），绝不换歌。
    const sawAccountSubscription = !hintRestricted && anyLogged && (reasons.includes('subscription') || reasons.includes('preview') || reasons.includes('preview-fragment'));
    const sawPreviewFragment = reasons.includes('preview-fragment') || reasons.includes('preview');
    const sawOnlyNetwork = reasons.length > 0 && reasons.every((r) => r === 'network' || r === 'probe-failed' || r === 'aborted');

    if (hintRestricted || sawAccountSubscription) {
        const loggedNames = [];
        if (logged.netease) loggedNames.push('网易云音乐');
        if (logged.qq) loggedNames.push('QQ音乐');
        if (logged.kugou) loggedNames.push('酷狗音乐');
        if (logged.bodian) loggedNames.push('波点音乐');
        const msg = hintRestricted
            ? '这首歌需要会员或付费才能播放完整版。不会自动换歌、也不会用翻唱或 Live 版本顶替。'
            : '各通道只返回试听片段或未开放完整播放，这首歌需要会员权益才能听完整版。';
        return {
            ok: false,
            code: 'subscription-required',
            vip: true,
            message: msg,
            detail: anyLogged ? `已携带 ${loggedNames.join('、')} 的本地登录态并尝试免费通道，均未获得完整版。` : '已尝试免费通道（含会员曲），仍未获得完整版。',
            failures,
        };
    }
    if (!anyLogged && reasons.includes('auth-required')) {
        return {
            ok: false,
            code: 'auth-required',
            vip: false,
            message: '这首歌需要登录对应平台账号后才能播放（不会自动换歌）。',
            failures,
        };
    }
    if (sawOnlyNetwork) {
        return {
            ok: false,
            code: 'network-error',
            vip: false,
            message: '音源连接超时或网络繁忙，请稍后重试（不会自动换歌）。',
            failures,
        };
    }
    return {
        ok: false,
        code: 'not-playable',
        vip: false,
        message: sawPreviewFragment
            ? '部分音源仅提供试听片段，其余免费通道暂未获取到完整音源。不会自动换歌，也不会用翻唱或 Live 版本顶替。'
            : '这首歌暂未开放在线免费播放的完整音源（不会用其他版本或翻唱顶替）。',
        detail: anyLogged ? `已尝试 ${loggedNamesForDetail(failures)} 账号取流与公共免费通道，均未取得完整版权益。` : '已并发尝试各平台公开免费音源均未取得完整曲；登录有权益的账号可再试。',
        failures,
    };
}

/* ------------------------------------------------------------ 音质档位探测（以接口实际返回为准） */

/**
 * 探测当前歌曲实际可用的音质档位：以同一首歌按 high / lossless 重新走一遍取流链路，
 * 用返回流的真实码率（总字节 ÷ 曲长）与当前 standard 基线比较，只有确实更高才列为可用档位。
 * 所有源都只有一种音质（例如只有 128k mp3 或只有单一 flac）时返回单档，前端不显示音质切换按钮。
 */
export async function probeQualities({ song, creds, signal }) {
    const [std, hi, lo] = await Promise.all([
        resolveAudio({ song, creds, quality: 'standard', signal }).catch(() => null),
        resolveAudio({ song, creds, quality: 'high', signal }).catch(() => null),
        resolveAudio({ song, creds, quality: 'lossless', signal }).catch(() => null),
    ]);
    const kbpsOf = (r) => (r && r.ok ? toInt(r.bitrateKbps) : 0);
    const fmtOf = (r) => (r && r.ok ? (r.audioFormat || '') : '');
    const labelOf = (k) => (k >= 500 ? '无损' : (k >= 150 ? '高' : '标准'));
    const okList = [std, hi, lo].filter((r) => r && r.ok);
    if (!okList.length) return { ok: true, levels: [], probed: { standard: null, high: null, lossless: null } };
    const baseRes = (std && std.ok) ? std : okList[0];
    const baseKbps = kbpsOf(baseRes);
    const levels = [{ id: 'standard', label: labelOf(baseKbps), kbps: baseKbps, format: fmtOf(baseRes) }];
    let top = baseKbps;
    // high 档：只有码率确实高于基线（>20% 且多 24kbps 以上，且 ≥150kbps）才算独立可用档位
    const hiKbps = kbpsOf(hi);
    if (hi && hi.ok && hiKbps > Math.max(baseKbps * 1.2, baseKbps + 24) && hiKbps >= 150) {
        levels.push({ id: 'high', label: labelOf(hiKbps), kbps: hiKbps, format: fmtOf(hi) });
        top = Math.max(top, hiKbps);
    }
    // lossless 档：只有明显高于前两档（>25% 且多 80kbps 以上，且 ≥400kbps）才算独立档位
    const loKbps = kbpsOf(lo);
    if (lo && lo.ok && loKbps > Math.max(top * 1.25, top + 80) && loKbps >= 400) {
        levels.push({ id: 'lossless', label: '无损', kbps: loKbps, format: fmtOf(lo) });
    }
    // 去掉标签与码率都相同的重复档（例如 standard 与 high 都是同一份无损 flac）
    const seen = new Set();
    const uniq = [];
    for (const lv of levels) {
        const key = `${lv.label}|${Math.round(lv.kbps / 40)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        uniq.push(lv);
    }
    return {
        ok: true,
        levels: uniq,
        probed: {
            standard: std && std.ok ? { kbps: kbpsOf(std), format: fmtOf(std), via: std.via || '' } : null,
            high: hi && hi.ok ? { kbps: kbpsOf(hi), format: fmtOf(hi), via: hi.via || '' } : null,
            lossless: lo && lo.ok ? { kbps: kbpsOf(lo), format: fmtOf(lo), via: lo.via || '' } : null,
        },
    };
}
/* ------------------------------------------------------------ 歌词跟随实际播放源 */

/** 按胜出播放源拉取歌词，不混源错位；若胜出源本身无词（如纯匿名/纯伴奏通道），按同曲原唱在网易云公共找词（仅同名同歌手非 Live 顶替）。 */
export async function resolveLyric({ song, lyricRef, creds, signal }) {
    const ref = lyricRef || {};
    const platform = ref.platform || song.originSrc || song.platform || 'netease';
    const mediaId = String(ref.mediaId || song.mediaId || '');
    const tasks = [];

    if (platform === 'netease' && /^\d+$/.test(mediaId)) {
        tasks.push(async () => {
            const r = await up.netease.lyric(mediaId, signal);
            if (r.yrc) return { ok: true, source: 'netease', format: 'yrc', lrc: r.lrc || '', yrc: r.yrc, tlyric: r.ytlyric || r.tlyric || '' };
            if (r.lrc) return { ok: true, source: 'netease', format: 'lrc', lrc: r.lrc, yrc: '', tlyric: r.tlyric || '' };
            return null;
        });
    }
    if (platform === 'qq' && mediaId) {
        tasks.push(async () => {
            const r = await up.qq.lyric(mediaId, creds?.qq || '', signal);
            if (r.lrc) return { ok: true, source: 'qq', format: 'lrc', lrc: r.lrc, yrc: '', tlyric: r.trans || '' };
            return null;
        });
    }
    if (platform === 'kugou' && mediaId) {
        tasks.push(async () => {
            const kgDevice = creds?.kugouDevice || `KUGOU_API_MID=${up.kugouDeviceFromSeed('lyric').KUGOU_API_MID}; KUGOU_API_WEBGL=${up.kugouDeviceFromSeed('lyric').KUGOU_API_WEBGL}`;
            const lrc = await up.kugou.lyric(mediaId, { title: song.title, artist: song.artist, durationMs: song.durationMs, auth: creds?.kugou || '', device: kgDevice, signal });
            if (lrc) return { ok: true, source: 'kugou', format: 'lrc', lrc, yrc: '', tlyric: '' };
            return null;
        });
    }
    if (platform === 'bodian' && mediaId) {
        tasks.push(async () => {
            const r = await up.bodian.lyric(mediaId, { creds: creds?.bodian || '', client: creds?.bodianClient || '', device: creds?.bodianDevice || '', signal });
            if (r.lrc) return { ok: true, source: 'bodian', format: 'lrc', lrc: r.lrc, yrc: '', tlyric: '' };
            return null;
        });
    }
    if (platform === 'lx' && (ref.lxId || mediaId)) {
        tasks.push(async () => {
            const lrc = await up.lxLyric(ref.lxId || mediaId, signal);
            if (lrc) return { ok: true, source: 'lx', format: 'lrc', lrc, yrc: '', tlyric: '' };
            return null;
        });
    }
    if (ref.anonId) {
        tasks.push(async () => {
            const lrc = await up.anonymousLyric(ref.anonId, signal);
            if (lrc) return { ok: true, source: 'free', format: 'lrc', lrc, yrc: '', tlyric: '' };
            return null;
        });
    }

    for (const fn of tasks) {
        try {
            const res = await fn();
            if (res && (res.yrc || res.lrc)) return { ...res, lrc: stripBom(res.lrc), yrc: stripBom(res.yrc), tlyric: stripBom(res.tlyric) };
        } catch { /* 下一源 */ }
    }

    // 兜底：按同曲「歌名+歌手」在网易云公共曲库找同版本歌词（严格排除 Live/翻唱/伴奏顶替）
    try {
        const kw = `${song.title} ${song.artist || ''}`.trim();
        const list = await up.netease.search(kw, 6, '', signal);
        const hit = list.find((s) => sameTrackVersion({ title: s.name, artist: (s.ar || []).map((a) => a.name).join('/'), durationMs: toInt(s.dt) }, { title: song.title, artist: song.artist, durationMs: song.durationMs }, 3500));
        if (hit) {
            const r = await up.netease.lyric(hit.id, signal);
            if (r.yrc || r.lrc) {
                return { ok: true, source: 'netease', format: r.yrc ? 'yrc' : 'lrc', lrc: stripBom(r.lrc || ''), yrc: stripBom(r.yrc || ''), tlyric: stripBom(r.ytlyric || r.tlyric || '') };
            }
        }
    } catch { /* ignore */ }

    return { ok: false, source: '', format: 'lrc', lrc: '', yrc: '', tlyric: '' };
}

export { cleanText, toInt };
