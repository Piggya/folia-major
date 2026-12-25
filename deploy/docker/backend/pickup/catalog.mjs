// deploy/docker/backend/pickup/catalog.mjs
// 内容归属：
// - 未登录：首页/广场/排行榜/新歌全部走网易云公共接口（自建 netease-api sidecar，不依赖第三方镜像域名）；
// - 登录：按当前生效平台（platform）走该平台原生接口；
// - 某栏平台不支持或返回为空时，以「整张歌单/整个榜单/整个栏目列表」为单位回退网易云公共——绝不把不同平台的曲目混进同一张列表；
// - 界面只展示平台名（originSrc: netease/qq/kugou/bodian），不暴露技术源名。

import { cleanText, artistText, httpsUrl, toInt, splitArtists, coverHd } from './util.mjs';
import * as up from './upstream.mjs';

const nid = (v) => `ne:${String(v)}`;
const kgId = (v) => `kg:${String(v)}`;
const qqId = (v) => `qq:${String(v)}`;
const bdId = (v) => `bd:${String(v)}`;

export const fmtCount = (n) => {
    if (typeof n === 'string' && /[万亿]/.test(n)) return n;
    const v = toInt(n);
    if (v >= 1e8) return `${(v / 1e8).toFixed(1)}亿`;
    if (v >= 1e4) return `${(v / 1e4).toFixed(1)}万`;
    return v > 0 ? String(v) : '';
};

const fmtPlayCount = (v) => {
    if (typeof v === 'string' && /[万亿]/.test(v)) return v;
    return fmtCount(v);
};

/* ---------------------------------------------------- 统一曲目视图模型 */

export const songFromNetease = (s, origin = 'netease') => {
    const obj = s?.song || s || {};
    const fee = toInt(obj.fee);
    const privFee = toInt(obj.privilege?.fee);
    const restricted = fee === 1 || fee === 4 || privFee === 1 || privFee === 4 || toInt(obj.privilege?.st) < 0;
    return {
        id: nid(obj.id),
        platform: 'netease',
        originSrc: origin,
        playSrc: '',
        mediaId: String(obj.id),
        title: cleanText(obj.name),
        artist: artistText(Array.isArray(obj.ar) ? obj.ar.map((a) => a.name) : (Array.isArray(obj.artists) ? obj.artists.map((a) => a.name || a) : (obj.artists || ''))),
        album: cleanText(obj.al?.name ?? obj.album?.name ?? ''),
        albumId: String(obj.al?.id ?? obj.album?.id ?? ''),
        albumAudioId: '',
        coverUrl: coverHd(obj.al?.picUrl ?? obj.album?.picUrl ?? obj.picUrl ?? ''),
        durationMs: toInt(obj.dt ?? obj.duration),
        restricted,
        preview: false,
        tag: restricted ? 'vip' : '',
        cover: 0,
        pop: !/\((Live|现场|翻唱)|（(Live|现场|翻唱)/i.test(String(obj.name || '')),
    };
};

/** 酷狗各端点字段差异很大（search / playlist/track/all / rank/audio / top/song / everyday/recommend），统一在这里兼容。 */
export const songFromKugouList = (s, origin = 'kugou') => {
    if (!s || typeof s !== 'object') return { id: kgId(''), platform: 'kugou', originSrc: 'kugou', mediaId: '', title: '' };
    const hash = String(s.FileHash || s.hash || s.audio_info?.hash_128 || s.hash_128 || s.mvdata?.[0]?.hash || '').toUpperCase();
    const authors = Array.isArray(s.authors) ? s.authors.map((a) => a.author_name || a.name || '').filter(Boolean)
        : (Array.isArray(s.author) ? s.author.map((a) => a.name || a).filter(Boolean) : []);
    let artist = artistText(s.SingerName || s.author_name || s.singername || (Array.isArray(s.singerinfo) ? s.singerinfo.map((x) => x.name || x) : '') || authors);
    let title = cleanText(s.OriSongName || s.songname || s.remark || s.name || s.FileName || '');
    const rawName = cleanText(s.name || s.filename || s.FileName || '');
    if (!s.OriSongName && !s.songname && rawName.includes(' - ')) {
        const parts = rawName.split(' - ');
        if (!artist) artist = cleanText(parts[0]);
        title = cleanText(parts.slice(1).join(' - ')) || title;
    } else if (s.OriSongName) {
        // 2A 关键修复（2026-12-25）：酷狗列表接口把「(3D环绕版)/(Live)/(网友改编)」等放在独立字段 Suffix，
        // OriSongName 只是基础歌名。之前丢掉 Suffix 导致 3D 环绕版顶着「原唱」标题进入搜索结果并误导后续匹配。
        const suffix = cleanText(s.Suffix || s.othername || s.trans_param?.songname_suffix || '');
        if (suffix && !title.includes(suffix)) title = `${title} ${suffix}`;
    }
    // duration 单位统一成 ms：timelen / timelength / duration_128 / audio_info.duration_128 是毫秒，Duration / interval 是秒
    let dur = toInt(s.timelen ?? s.timelength ?? s.durationMs ?? s.audio_info?.duration_128 ?? s.duration_128);
    if (!dur && s.Duration) dur = toInt(s.Duration) * 1000;
    if (!dur && s.duration) { const d = toInt(s.duration); dur = d < 10000 ? d * 1000 : d; }
    const payType = toInt(s.PayType ?? s.pay_type);
    const priv = toInt(s.privilege);
    const albumPriv = toInt(s.AlbumPrivilege);
    // 酷狗 privilege >= 8（8=付费下载/会员、10=会员专享等）或 pay_type===3 且专辑无版权时常标受限；
    // 注意 rank/audio 里大量歌曲 privilege=8 但免费可播：只有明确 VIP 付费标记（PayType===3 或 privilege 为 10/11/16 等会员专属且非试听）或 restricted 时标 vip，
    // 最终以取流结果为准（能免费播照样播，不预拦截）。
    const restricted = Boolean(s.restricted) || payType === 3 && albumPriv >= 10 || priv === 10 || priv === 11 || priv === 16;
    const coverRaw = s.cover || s.album_sizable_cover || s.trans_param?.union_cover || s.audio_info?.cover || s.album_info?.sizable_cover || s.albuminfo?.sizable_cover || s.album_img || '';
    const albumAudioId = String(s.albumAudioId || s.album_audio_id || s.mixsongid || s.MixSongID || s.audio_id || '');
    return {
        id: kgId(hash),
        platform: 'kugou',
        originSrc: 'kugou',
        playSrc: '',
        mediaId: hash,
        title,
        artist,
        album: cleanText(s.album_name || s.AlbumName || s.albuminfo?.name || s.album_info?.name || s.albumName || ''),
        albumId: String(s.album_id || s.AlbumID || s.albuminfo?.id || ''),
        albumAudioId: albumAudioId && albumAudioId !== '0' ? albumAudioId : '',
        coverUrl: coverHd(String(coverRaw).replace('{size}', '500')),
        durationMs: dur,
        restricted,
        preview: false,
        tag: restricted ? 'vip' : '',
        cover: 1,
        pop: !/\((Live|现场|翻唱)|（(Live|现场|翻唱)/i.test(title),
    };
};

export const songFromQQ = (s, origin = 'qq') => {
    const mid = s.mid || s.songmid || s.songMid || '';
    const interval = toInt(s.interval);
    const payPlay = toInt(s.pay?.pay_play);
    const payMonth = toInt(s.pay?.pay_month);
    const restricted = Boolean(s.restricted) || payPlay === 1 || payMonth === 1 || toInt(s.fee) === 1;
    const albMid = s.album?.mid || s.albummid || '';
    return {
        id: qqId(mid),
        platform: 'qq',
        originSrc: 'qq',
        playSrc: '',
        mediaId: String(mid),
        title: cleanText(s.name || s.title || s.songname || ''),
        artist: artistText(Array.isArray(s.singer) ? s.singer.map((x) => x.name || x) : (s.singername || s.artist || '')),
        album: cleanText(s.album?.name || s.albumname || s.album_name || ''),
        albumId: String(albMid),
        albumAudioId: '',
        coverUrl: coverHd(s.album?.picUrl || s.cover || (albMid ? `https://y.gtimg.cn/music/photo_new/T002R300x300M000${albMid}.jpg` : '')),
        durationMs: interval > 0 ? interval * 1000 : toInt(s.durationMs || (toInt(s.duration) < 10000 ? toInt(s.duration) * 1000 : s.duration)),
        restricted,
        preview: false,
        tag: restricted ? 'vip' : '',
        cover: 2,
        pop: !/\((Live|现场|翻唱)|（(Live|现场|翻唱)/i.test(String(s.name || s.title || '')),
    };
};

export const songFromBodian = (s, origin = 'bodian') => ({
    id: bdId(s.id),
    platform: 'bodian',
    originSrc: 'bodian',
    playSrc: '',
    mediaId: String(s.id),
    title: cleanText(s.title || s.name || ''),
    artist: artistText(Array.isArray(s.artists) ? s.artists.map((a) => a.name || a) : (s.artist || s.author || '')),
    album: cleanText(s.album?.name || (typeof s.album === 'string' ? s.album : '') || ''),
    albumId: String(s.album?.id || ''),
    albumAudioId: '',
    coverUrl: httpsUrl(s.coverUrl || s.cover || ''),
    durationMs: toInt(s.durationMs || s.duration),
    restricted: Boolean(s.restricted),
    preview: Boolean(s.preview),
    tag: s.preview ? 'try' : (s.restricted ? 'vip' : ''),
    cover: 3,
    pop: !/\((Live|现场|翻唱)|（(Live|现场|翻唱)/i.test(String(s.title || '')),
});

export const songFromAggregate = (s, origin = 'netease') => {
    const artists = Array.isArray(s.artists) ? s.artists.map((a) => a.name || a) : s.artist;
    const restricted = Boolean(s.restricted);
    return {
        id: nid(s.mediaId || String(s.id || '').split('.').pop()),
        platform: 'netease',
        originSrc: origin,
        playSrc: '',
        mediaId: String(s.mediaId || ''),
        coverMediaId: String(s.id || ''), // anonymous sidecar opaque id，可直接取流
        title: cleanText(s.title || s.name),
        artist: artistText(artists),
        album: cleanText(s.album?.name || s.album || ''),
        albumId: '',
        albumAudioId: '',
        coverUrl: httpsUrl(s.coverUrl || s.cover || ''),
        durationMs: toInt(s.durationMs),
        restricted,
        preview: Boolean(s.preview),
        tag: s.preview ? 'try' : (restricted ? 'vip' : ''),
        cover: 0,
        pop: !/\((Live|现场|翻唱)|（(Live|现场|翻唱)/i.test(String(s.title || '')),
    };
};

/* ---------------------------------------------------- 歌单 / 榜单视图模型 */

export const playlistFromNetease = (p) => ({
    id: nid(p.id),
    platform: 'netease',
    kind: 'playlist',
    name: cleanText(p.name),
    coverUrl: coverHd(p.coverImgUrl || p.picUrl || ''),
    author: cleanText(p.creator?.nickname || p.copywriter || p.author || '网易云音乐'),
    count: toInt(p.trackCount) ? `${toInt(p.trackCount)}首` : '',
    trackCount: toInt(p.trackCount),
    plays: fmtPlayCount(p.playCount ?? p.playcount),
    tags: Array.isArray(p.tags) ? p.tags.slice(0, 3) : [],
    desc: cleanText(p.description || p.copywriter || ''),
    updateFrequency: cleanText(p.updateFrequency || '每日更新'),
    cover: 0,
});

export const playlistFromKugou = (p) => {
    const gid = p.global_collection_id || p.specialid || p.id || '';
    const tc = toInt(p.songcount || p.count || p.percount || p.per_count);
    return {
        id: kgId(gid),
        platform: 'kugou',
        kind: 'playlist',
        name: cleanText(p.specialname || p.name || p.listname || ''),
        coverUrl: coverHd(String(p.flexible_cover || p.imgurl || p.pic || '').replace('{size}', '500')),
        author: cleanText(p.nickname || p.list_create_username || '酷狗音乐'),
        count: tc ? `${tc}首` : '',
        trackCount: tc,
        plays: fmtPlayCount(p.play_count ?? p.playcount ?? p.heat),
        tags: Array.isArray(p.tags) ? p.tags.map((t) => (typeof t === 'string' ? t : t.tag_name)).filter(Boolean).slice(0, 3) : (typeof p.tags === 'string' && p.tags ? p.tags.split(',').slice(0, 3) : []),
        desc: cleanText(p.intro || p.desc || ''),
        updateFrequency: '',
        cover: 1,
    };
};

export const playlistFromQQ = (p) => {
    const id = p.dissid || p.tid || p.dirid || p.content_id || '';
    const sn = toInt(p.songnum || p.songnum_total || p.total || (Array.isArray(p.songlist) ? p.songlist.length : 0));
    return {
        id: qqId(id),
        platform: 'qq',
        kind: 'playlist',
        name: cleanText(p.dissname || p.title || p.name || ''),
        coverUrl: httpsUrl(p.imgurl || p.logo || p.picurl || p.cover || ''),
        author: cleanText(p.nickname || p.creator?.nick || p.creator?.nickname || p.creator?.name || 'QQ音乐'),
        count: sn ? `${sn}首` : '',
        trackCount: sn,
        plays: fmtPlayCount(p.play_cnt || p.listennum || p.listen_num || p.playnum),
        tags: [],
        desc: cleanText(p.desc || p.description || ''),
        updateFrequency: '',
        cover: 2,
    };
};

export const chartFromNetease = (c) => ({
    ...playlistFromNetease(c),
    kind: 'chart',
    author: '官方榜单',
    tags: ['排行榜'],
    isChart: true,
});

export const chartFromQQ = (t) => ({
    id: qqId(t.id || t.tid),
    platform: 'qq',
    kind: 'chart',
    name: cleanText(t.title || t.name || ''),
    coverUrl: httpsUrl(t.cover || t.picUrl || ''),
    author: 'QQ音乐',
    count: t.total ? `${toInt(t.total)}首` : '',
    trackCount: toInt(t.total),
    plays: fmtPlayCount(t.listenNum || t.listen_num),
    tags: ['排行榜'],
    desc: cleanText(String(t.intro || '').replace(/<[^>]+>/g, '')),
    updateFrequency: cleanText(t.updateTime || '每日更新'),
    cover: 2,
    isChart: true,
    qqTop: true,
});

export const chartFromKugou = (r) => ({
    id: kgId(`rank:${r.rankid}`),
    platform: 'kugou',
    kind: 'chart',
    name: cleanText(r.rankname),
    coverUrl: httpsUrl(String(r.imgurl || r.banner_9 || '').replace('{size}', '480')),
    author: '酷狗音乐',
    count: '榜单',
    trackCount: 0,
    plays: fmtPlayCount(r.play_times),
    tags: ['排行榜'],
    desc: cleanText(String(r.intro || '').replace(/\r?\n/g, ' ')),
    updateFrequency: cleanText(r.update_frequency || '每日更新'),
    cover: 1,
    isChart: true,
    kgRankId: String(r.rankid),
});

/* ---------------------------------------------------- 栏目数据（首页/广场/榜单/新歌） */

const safe = async (fn, fallback) => { try { const v = await fn(); return v === undefined || v === null ? fallback : v; } catch { return fallback; } };

/** 网易云公共首页（未登录唯一数据源） */
export async function neteasePublicHome(signal, creds = '') {
    const [rec, hq, charts, newSongs, hotSongs] = await Promise.all([
        safe(() => up.netease.personalized(12, signal), []),
        safe(() => up.netease.highquality(12, signal), []),
        safe(() => up.netease.toplist(signal), []),
        safe(() => up.netease.newsong(12, signal), []),
        safe(() => up.netease.topSong(0, signal), []),
    ]);
    const seen = new Set();
    const merged = [];
    for (const p of [...rec.map(playlistFromNetease), ...hq.map(playlistFromNetease)]) {
        if (!p.id || p.id === 'ne:undefined' || seen.has(p.id) || !p.name) continue;
        seen.add(p.id);
        merged.push(p);
    }
    // 榜单预览曲目：取前 3 个榜单各取前 3 首（同一平台同一榜单内曲目，不跨平台混）
    const topCharts = charts.slice(0, 6).map(chartFromNetease);
    const chartTracks = await Promise.all(topCharts.slice(0, 3).map(async (c) => {
        const rawId = c.id.slice(3);
        const songs = await safe(() => up.netease.playlistTracks(rawId, 5, '', signal), []);
        return songs.map((s) => songFromNetease(s, 'netease')).filter((s) => s.title).slice(0, 3);
    }));
    const hotSongsMapped = hotSongs.map((s) => songFromNetease(s, 'netease')).filter((s) => s.title).slice(0, 12);
    const newSongsMapped = newSongs.map((s) => songFromNetease(s, 'netease')).filter((s) => s.title).slice(0, 12);
    return {
        source: 'netease',
        recommend: merged.slice(0, 12),
        charts: topCharts,
        chartTracks,
        newSongs: newSongsMapped,
        hotSongs: hotSongsMapped.length ? hotSongsMapped : newSongsMapped,
        personal: Boolean(creds),
    };
}

async function kugouHome(platformCreds, signal, kgDevice = '') {
    const opts = { auth: platformCreds || '', device: kgDevice || '' };
    const [pl, ranks, top] = await Promise.all([
        safe(() => up.kugou.topPlaylist(1, 12, opts, signal), []),
        safe(() => up.kugou.rankList(opts, signal), []),
        safe(() => up.kugou.topSong(opts, signal), []),
    ]);
    const recommend = pl.map(playlistFromKugou).filter((p) => p.name);
    const charts = ranks.slice(0, 6).map(chartFromKugou).filter((c) => c.name);
    const newSongs = top.slice(0, 12).map((s) => songFromKugouList(s, 'kugou')).filter((s) => s.title);
    const chartTracks = await Promise.all(charts.slice(0, 3).map(async (c) => {
        const rid = c.kgRankId;
        const songs = await safe(() => up.kugou.rankAudio(rid, 5, opts, signal), []);
        return songs.map((s) => songFromKugouList(s, 'kugou')).filter((s) => s.title).slice(0, 3);
    }));
    return { source: 'kugou', recommend, charts, chartTracks, newSongs, hotSongs: [], daily: [] };
}

async function qqHome(signal) {
    const [pl, groups, news] = await Promise.all([
        safe(() => up.qq.recommendPlaylists(signal), []),
        safe(() => up.qq.toplists(signal), []),
        safe(() => up.qq.newSongs(12, signal), []),
    ]);
    const charts = (groups.flatMap((g) => g.toplists || [])).slice(0, 6).map(chartFromQQ).filter((c) => c.name);
    const chartTracks = await Promise.all(charts.slice(0, 3).map(async (c) => {
        const rawId = c.id.slice(3);
        const songs = await safe(() => up.qq.toplist(rawId, 5, 0, signal), []);
        return songs.map((s) => songFromQQ(s, 'qq')).filter((s) => s.title).slice(0, 3);
    }));
    return {
        source: 'qq',
        recommend: pl.slice(0, 12).map(playlistFromQQ).filter((p) => p.name),
        charts,
        chartTracks,
        newSongs: news.map((s) => songFromQQ(s, 'qq')).filter((s) => s.title),
        hotSongs: [],
        daily: [],
    };
}

/** 首页：未登录（或登录状态未确认有效）走网易云公共；登录后走对应平台原生接口，空栏整栏回退网易云公共。 */
export async function homePayload(platform, creds, loggedVerified, uid = '', signal) {
    const kgDev = creds.kugouDevice || '';
    const effPlatform = loggedVerified ? platform : '';
    // 未登录：只查网易云公共（零跨平台混入）
    if (!effPlatform || effPlatform === 'netease') {
        const base = await neteasePublicHome(signal, effPlatform === 'netease' ? creds.netease : '');
        if (effPlatform === 'netease' && creds.netease) {
            const [rec, daily] = await Promise.all([
                safe(() => up.netease.recommendResource(creds.netease, signal), []),
                safe(() => up.netease.recommendSongs(creds.netease, signal), []),
            ]);
            if (rec.length) base.recommend = rec.map(playlistFromNetease);
            base.daily = daily.map((s) => songFromNetease(s, 'netease')).filter((s) => s.title);
        }
        return base;
    }
    const base = await neteasePublicHome(signal, '');
    let native = { source: effPlatform, recommend: [], charts: [], chartTracks: [], newSongs: [], hotSongs: [], daily: [] };
    if (effPlatform === 'qq') {
        native = await qqHome(signal);
        if (creds.qq) {
            const daily = await safe(() => up.qq.dailySongs(creds.qq, signal), []);
            native.daily = daily.map((s) => songFromQQ(s, 'qq')).filter((s) => s.title);
        }
    } else if (effPlatform === 'kugou') {
        native = await kugouHome(creds.kugou, signal, kgDev);
        if (creds.kugou) {
            const dev = up.kugouDeviceFromSeed('pickup');
            const opts = { auth: creds.kugou, device: creds.kugouDevice || `KUGOU_API_MID=${dev.KUGOU_API_MID}; KUGOU_API_WEBGL=${dev.KUGOU_API_WEBGL}` };
            const rec = await safe(() => up.kugou.everydayRecommend(opts, signal), []);
            native.daily = rec.map((s) => songFromKugouList(s, 'kugou')).filter((s) => s.title);
        }
    } else if (effPlatform === 'bodian') {
        const bOpts = { creds: creds.bodian || '', client: creds.bodianClient || '', device: creds.bodianDevice || '', signal };
        const [recR, fmR] = await Promise.all([
            safe(() => up.bodianGet('/recommendations', bOpts), { data: null }),
            safe(() => up.bodianGet('/personal/fm', bOpts), { data: null }),
        ]);
        const recItems = Array.isArray(recR?.data?.items) ? recR.data.items : [];
        const fmItems = Array.isArray(fmR?.data?.items) ? fmR.data.items : [];
        const bdRecommend = recItems.filter((x) => x && x.id && x.name).map((x) => ({
            id: `bd:${x.id}`, platform: 'bodian', originSrc: 'bodian', kind: 'playlist',
            name: cleanText(x.name), coverUrl: httpsUrl(x.coverUrl || ''), author: '波点音乐',
            count: toInt(x.count) ? `${toInt(x.count)}首` : '', trackCount: toInt(x.count),
            plays: '', tags: ['推荐'], desc: '', updateFrequency: '', cover: 3, isChart: false,
        }));
        native = {
            source: 'bodian',
            recommend: bdRecommend,
            charts: [], chartTracks: [], newSongs: [],
            hotSongs: fmItems.map((s) => songFromBodian(s, 'bodian')).filter((s) => s.title && s.mediaId),
            daily: fmItems.map((s) => songFromBodian(s, 'bodian')).filter((s) => s.title && s.mediaId),
        };
    }
    const pick = (list, fb) => (Array.isArray(list) && list.length ? list : fb);
    return {
        source: effPlatform,
        recommend: pick(native.recommend, base.recommend),
        charts: pick(native.charts, base.charts),
        chartTracks: pick(native.chartTracks, base.chartTracks),
        newSongs: pick(native.newSongs, base.newSongs),
        hotSongs: pick(native.hotSongs, base.hotSongs),
        daily: native.daily || [],
        // 逐栏标明实际内容归属平台（整栏单一平台，绝不混 id）
        sectionSources: {
            recommend: native.recommend?.length ? effPlatform : 'netease',
            charts: native.charts?.length ? effPlatform : 'netease',
            newSongs: native.newSongs?.length ? effPlatform : 'netease',
            hotSongs: native.hotSongs?.length ? effPlatform : 'netease',
        },
    };
}

export async function explorePayload(cat, platform, loggedVerified, signal) {
    const c = String(cat || '推荐').trim() || '推荐';
    const neCat = c === '推荐' ? '流行' : c;
    const neList = await safe(async () => (await up.netease.catPlaylists(neCat, 24, signal)).map(playlistFromNetease), []);
    if (!loggedVerified || !platform || platform === 'netease') {
        return { source: 'netease', cat: c, playlists: neList.filter((p) => p.name), sectionSource: 'netease' };
    }
    if (platform === 'qq') {
        const list = await safe(async () => {
            if (c === '推荐') return (await up.qq.recommendPlaylists(signal)).slice(0, 24).map(playlistFromQQ);
            const pl = await up.qq.searchPlaylists(`${c} 精选`, 24, '', signal);
            return pl.map(playlistFromQQ);
        }, []);
        const clean = list.filter((p) => p.name && p.id !== 'qq:');
        if (clean.length) return { source: 'qq', cat: c, playlists: clean, sectionSource: 'qq' };
    }
    if (platform === 'kugou') {
        const list = await safe(async () => (await up.kugou.topPlaylist(1, 24, {}, signal)).map(playlistFromKugou), []);
        if (list.length) return { source: 'kugou', cat: c, playlists: list, sectionSource: 'kugou' };
    }
    return { source: 'netease', cat: c, playlists: neList.filter((p) => p.name), sectionSource: 'netease' };
}

export async function chartsPayload(platform, loggedVerified, signal, creds = {}) {
    if (loggedVerified && platform === 'qq') {
        const groups = await safe(() => up.qq.toplists(signal), []);
        const charts = (groups.flatMap((g) => g.toplists || [])).map(chartFromQQ).filter((c) => c.name).slice(0, 12);
        if (charts.length) {
            const previews = await Promise.all(charts.slice(0, 6).map(async (c) => {
                const s = await safe(() => up.qq.toplist(c.id.slice(3), 5, 0, signal), []);
                return s.map((x) => songFromQQ(x, 'qq')).slice(0, 3);
            }));
            return { source: 'qq', charts, previews, sectionSource: 'qq' };
        }
    }
    if (loggedVerified && platform === 'kugou') {
        const ranks = await safe(() => up.kugou.rankList({ auth: creds.kugou || '', device: creds.kugouDevice || '' }, signal), []);
        const charts = ranks.map(chartFromKugou).filter((c) => c.name).slice(0, 12);
        if (charts.length) {
            const previews = await Promise.all(charts.slice(0, 6).map(async (c) => {
                const s = await safe(() => up.kugou.rankAudio(c.kgRankId, 5, { auth: creds.kugou || '', device: creds.kugouDevice || '' }, signal), []);
                return s.map((x) => songFromKugouList(x, 'kugou')).slice(0, 3);
            }));
            return { source: 'kugou', charts, previews, sectionSource: 'kugou' };
        }
    }
    const list = await safe(() => up.netease.toplist(signal), []);
    const charts = list.slice(0, 8).map(chartFromNetease);
    const previews = await Promise.all(charts.map(async (c) => {
        const s = await safe(() => up.netease.playlistTracks(c.id.slice(3), 5, '', signal), []);
        return s.map((x) => songFromNetease(x, 'netease')).slice(0, 3);
    }));
    return { source: 'netease', charts, previews, sectionSource: 'netease' };
}

/* ---------------------------------------------------- 歌单 / 榜单 / 专辑 详情（严格单平台） */

export function parseId(id) {
    const text = String(id || '');
    const i = text.indexOf(':');
    if (i <= 0) return { prefix: '', rawId: text };
    return { prefix: text.slice(0, i), rawId: text.slice(i + 1) };
}

/** 统一歌单返回结构 { id, platform, originSrc, kind, name, coverUrl, author, count, plays, tags, desc, updateFrequency, cover, tracks } */
export async function playlistDetailPayload(id, creds, signal) {
    const { prefix, rawId } = parseId(id);
    if (prefix === 'al-ne') return albumDetailPayload(`ne:${rawId}`, creds, signal);
    if (prefix === 'al-qq') return albumDetailPayload(`qq:${rawId}`, creds, signal);
    if (prefix === 'ne') {
        if (rawId === '__hot__') {
            const list = await safe(() => up.netease.topSong(0, signal), []);
            const tracks = list.map((s) => songFromNetease(s, 'netease')).filter((s) => s.title);
            return { id: 'ne:__hot__', platform: 'netease', originSrc: 'netease', kind: 'chart', name: '热歌速递', coverUrl: tracks[0]?.coverUrl || '', author: '网易云音乐', count: `${tracks.length}首`, plays: '', tags: ['热歌'], desc: '实时热门单曲榜', updateFrequency: '每日更新', cover: 0, tracks };
        }
        if (rawId === '__new__') {
            const list = await safe(() => up.netease.newsong(30, signal), []);
            const tracks = list.map((s) => songFromNetease(s, 'netease')).filter((s) => s.title);
            return { id: 'ne:__new__', platform: 'netease', originSrc: 'netease', kind: 'chart', name: '新歌首发', coverUrl: tracks[0]?.coverUrl || '', author: '网易云音乐', count: `${tracks.length}首`, plays: '', tags: ['新歌'], desc: '新歌速递', updateFrequency: '每日更新', cover: 0, tracks };
        }
        if (rawId.startsWith('daily')) {
            const list = await safe(() => up.netease.recommendSongs(creds.netease, signal), []);
            return { id, platform: 'netease', originSrc: 'netease', kind: 'playlist', name: '每日推荐', coverUrl: '', author: '网易云音乐', count: `${list.length}首`, plays: '', tags: ['日推'], desc: '', updateFrequency: '每日更新', cover: 0, tracks: list.map((s) => songFromNetease(s, 'netease')).filter((s) => s.title) };
        }
        const [pl, songs] = await Promise.all([
            safe(() => up.netease.playlistDetail(rawId, creds.netease, signal), null),
            safe(() => up.netease.playlistTracks(rawId, 100, creds.netease, signal), []),
        ]);
        const meta = pl ? playlistFromNetease(pl) : null;
        if (!meta && !songs.length) return null;
        return { ...(meta || { id, platform: 'netease', kind: 'playlist', name: '网易云歌单', coverUrl: '', author: '网易云音乐', count: `${songs.length}首`, plays: '', tags: [], desc: '', updateFrequency: '', cover: 0 }), originSrc: 'netease', tracks: songs.map((s) => songFromNetease(s, 'netease')).filter((s) => s.title) };
    }

    if (prefix === 'kg') {
        if (rawId.startsWith('__')) {
            const list = await safe(() => up.kugou.topSong({}, signal), []);
            const tracks = list.map((s) => songFromKugouList(s, 'kugou')).filter((s) => s.title && s.mediaId);
            return { id, platform: 'kugou', originSrc: 'kugou', kind: 'chart', name: rawId === '__hot__' ? '热歌榜' : '新歌首发', coverUrl: tracks[0]?.coverUrl || '', author: '酷狗音乐', count: `${tracks.length}首`, plays: '', tags: ['排行榜'], desc: '', updateFrequency: '每日更新', cover: 1, tracks };
        }
        const dev = up.kugouDeviceFromSeed('catalog');
        const device = `KUGOU_API_MID=${dev.KUGOU_API_MID}; KUGOU_API_WEBGL=${dev.KUGOU_API_WEBGL}`;
        const opts = { auth: creds.kugou, device };
        if (rawId.startsWith('rank:')) {
            const rankid = rawId.slice(5);
            const ranks = await safe(() => up.kugou.rankList(opts, signal), []);
            const hit = ranks.find((r) => String(r.rankid) === String(rankid));
            const songs = await safe(() => up.kugou.rankAudio(rankid, 100, opts, signal), []);
            const meta = hit ? chartFromKugou(hit) : { id, platform: 'kugou', kind: 'chart', name: '酷狗榜单', coverUrl: '', author: '酷狗音乐', count: `${songs.length}首`, plays: '', tags: ['排行榜'], desc: '', updateFrequency: '每日更新', cover: 1 };
            return { ...meta, id, originSrc: 'kugou', tracks: songs.map((s) => songFromKugouList(s, 'kugou')).filter((s) => s.title && s.mediaId) };
        }
        const [d, songs] = await Promise.all([
            safe(() => up.kugou.playlistDetail(rawId, opts, signal), null),
            safe(() => up.kugou.playlistTracks(rawId, 100, opts, signal), []),
        ]);
        if (!d && !songs.length) return null;
        const meta = d ? playlistFromKugou({ ...d, global_collection_id: rawId }) : { id, platform: 'kugou', kind: 'playlist', name: '酷狗歌单', coverUrl: '', author: '酷狗音乐', count: `${songs.length}首`, plays: '', tags: [], desc: '', updateFrequency: '', cover: 1 };
        return { ...meta, id, originSrc: 'kugou', tracks: songs.map((s) => songFromKugouList(s, 'kugou')).filter((s) => s.title && s.mediaId) };
    }

    if (prefix === 'qq') {
        const isNumeric = /^\d+$/.test(rawId);
        // 用 toplists 判断是否为官方榜单 id
        let topHit = null;
        if (isNumeric) {
            const groups = await safe(() => up.qq.toplists(signal), []);
            topHit = (groups.flatMap((g) => g.toplists || [])).find((t) => String(t.id) === rawId) || null;
        }
        if (topHit || id === 'qq:__hot__' || id === 'qq:__new__') {
            let meta;
            let tracks = [];
            if (id === 'qq:__hot__') {
                // QQ 热歌：取巅峰榜热歌榜（id 26）或第一组榜首
                const groups = await safe(() => up.qq.toplists(signal), []);
                const first = (groups.flatMap((g) => g.toplists || [])).find((t) => /热歌/.test(t.title || '')) || (groups.flatMap((g) => g.toplists || []))[0];
                const songs = first ? await safe(() => up.qq.toplist(first.id, 100, 0, signal), []) : [];
                tracks = songs.map((s) => songFromQQ(s, 'qq')).filter((s) => s.title && s.mediaId);
                meta = first ? chartFromQQ(first) : { id, name: '热歌榜', coverUrl: '', author: 'QQ音乐', count: `${tracks.length}首`, plays: '', tags: ['热歌'], desc: '', updateFrequency: '每日更新', cover: 2 };
            } else if (id === 'qq:__new__') {
                const news = await safe(() => up.qq.newSongs(30, signal), []);
                tracks = news.map((s) => songFromQQ(s, 'qq')).filter((s) => s.title && s.mediaId);
                meta = { id, name: '新歌首发', coverUrl: tracks[0]?.coverUrl || '', author: 'QQ音乐', count: `${tracks.length}首`, plays: '', tags: ['新歌'], desc: '', updateFrequency: '每日更新', cover: 2 };
            } else {
                const songs = await safe(() => up.qq.toplist(rawId, 100, 0, signal), []);
                tracks = songs.map((s) => songFromQQ(s, 'qq')).filter((s) => s.title && s.mediaId);
                meta = chartFromQQ(topHit);
            }
            return { ...meta, id, platform: 'qq', originSrc: 'qq', tracks };
        }
        const cd = await safe(() => up.qq.songListDetail(rawId, signal), null);
        if (!cd) return null;
        const meta = playlistFromQQ({ ...cd, dissid: rawId, logo: cd.logo || cd.coveradurl || cd.ifpicurl || '', nickname: cd.nickname || cd.nick || '' });
        return { ...meta, id: qqId(rawId), originSrc: 'qq', tracks: (cd.songlist || []).map((s) => songFromQQ(s, 'qq')).filter((s) => s.title && s.mediaId) };
    }

    if (prefix === 'bd') {
        const meta = await safe(async () => {
            const r = await up.bodianGet(`/playlist/detail?id=${encodeURIComponent(rawId)}`, { signal });
            return r?.data && r.data.id ? r.data : null;
        }, null);
        const songs = await safe(() => up.bodian.playlistTracks(rawId, 100, { signal }), []);
        if (!meta && !songs.length) return null;
        return {
            id, platform: 'bodian', originSrc: 'bodian', kind: 'playlist',
            name: cleanText(meta?.name || '波点歌单'), coverUrl: httpsUrl(meta?.coverUrl || ''), author: '波点音乐',
            count: `${toInt(meta?.trackCount) || songs.length}首`, plays: '', tags: [], desc: '', updateFrequency: '', cover: 3,
            tracks: songs.map((s) => songFromBodian(s, 'bodian')).filter((s) => s.title),
        };
    }
    return null;
}

export async function albumDetailPayload(id, creds, signal) {
    const { prefix, rawId } = parseId(id);
    if (prefix === 'ne') {
        const { album, songs } = await up.netease.albumDetail(rawId, creds.netease, signal);
        if (!album) return null;
        return {
            id, platform: 'netease', originSrc: 'netease', kind: 'album',
            name: cleanText(album.name), coverUrl: httpsUrl(album.picUrl || ''), author: artistText(album.artists || []),
            count: `${songs.length}首`, plays: '', tags: ['专辑'], desc: cleanText(album.description || ''), updateFrequency: cleanText(album.publishTime ? new Date(album.publishTime).toISOString().slice(0, 10) : ''), cover: 0,
            tracks: songs.map((s) => songFromNetease(s, 'netease')).filter((s) => s.title),
        };
    }
    // QQ 专辑曲目：用 getSongListDetail 不适用，QQ 通过 getAlbumInfo（若存在）或按专辑名搜歌单；这里通过 QQ /getAlbumInfo 尝试
    if (prefix === 'qq') {
        const r = await up.qqGet(`/getAlbumInfo?albummid=${encodeURIComponent(rawId)}`, { creds: creds.qq, signal }).catch(() => null);
        const cd = r?.data?.response || r?.data?.data || r?.data || {};
        const list = cd.songlist || cd.list || cd.songs || [];
        if (list.length) {
            return {
                id, platform: 'qq', originSrc: 'qq', kind: 'album',
                name: cleanText(cd.name || cd.albumname || '专辑'), coverUrl: coverHd(`https://y.gtimg.cn/music/photo_new/T002R300x300M000${rawId}.jpg`), author: artistText(cd.singer || cd.singername || ''),
                count: `${list.length}首`, plays: '', tags: ['专辑'], desc: '', updateFrequency: '', cover: 2,
                tracks: list.map((s) => songFromQQ({ ...s, album: s.album || { mid: rawId, name: cd.name } }, 'qq')).filter((s) => s.title),
            };
        }
    }
    return null;
}

/* ---------------------------------------------------- 搜歌单（严格只查网易云 + QQ，不查波点/酷狗） */

export async function searchPlaylistsPayload(keyword, creds, signal) {
    const kw = String(keyword || '').trim();
    if (!kw) return [];
    const [ne, qq] = await Promise.all([
        safe(() => up.netease.searchPlaylists(kw, 16, creds.netease, signal), []),
        safe(() => up.qq.searchPlaylists(kw, 16, creds.qq, signal), []),
    ]);
    const out = [];
    for (const p of ne) {
        const item = playlistFromNetease(p);
        if (item.name && item.id !== 'ne:undefined') out.push({ ...item, originSrc: 'netease' });
    }
    for (const p of qq) {
        const item = playlistFromQQ(p);
        if (item.name && item.id !== 'qq:') out.push({ ...item, originSrc: 'qq' });
    }
    return out;
}

/* ---------------------------------------------------- 专辑搜索（网易云 + QQ） */

export async function searchAlbumsPayload(keyword, signal) {
    const kw = String(keyword || '').trim();
    if (!kw) return [];
    const [ne, qq] = await Promise.all([
        safe(() => up.netease.searchAlbums(kw, 12, '', signal), []),
        safe(() => up.qq.searchAlbums(kw, 12, signal), []),
    ]);
    const out = [];
    for (const a of ne) {
        out.push({
            id: `al-ne:${a.id}`,
            platform: 'netease', originSrc: 'netease', kind: 'album',
            name: cleanText(a.name), coverUrl: httpsUrl(a.picUrl || a.blurPicUrl || ''),
            author: artistText(a.artists || a.artist || ''), count: `${toInt(a.size || a.songCount)}首`, plays: '', tags: ['专辑'], desc: '', cover: 0,
        });
    }
    for (const a of qq) {
        out.push({
            id: `al-qq:${a.albummid}`,
            platform: 'qq', originSrc: 'qq', kind: 'album',
            name: cleanText(a.name || a.albumname), coverUrl: a.albummid ? coverHd(`https://y.gtimg.cn/music/photo_new/T002R300x300M000${a.albummid}.jpg`) : httpsUrl(a.pic || ''),
            author: artistText(a.singer || ''), count: `${toInt(a.song_num || a.songnum)}首`, plays: '', tags: ['专辑'], desc: cleanText(a.description || ''), cover: 2,
        });
    }
    return out;
}

export async function albumRoutePayload(id, creds, signal) {
    if (id.startsWith('__album_ne__')) return albumDetailPayload(`ne:${id.slice(12)}`, creds, signal);
    return playlistDetailPayload(id, creds, signal);
}

/* ---------------------------------------------------- 我的：账号歌单 / 喜欢 / 日推（仅取数，不存服务端） */

export async function myPayload(platform, creds, uid, signal) {
    if (!platform) return { platform: '', playlists: [], likedSongs: [], dailySongs: [], profile: null, vip: false };
    if (platform === 'netease' && creds.netease) {
        const profile = await up.netease.loginStatus(creds.netease, signal);
        if (!profile) return { platform: '', expired: true, playlists: [], likedSongs: [], dailySongs: [], profile: null };
        const effUid = uid || profile.id;
        const [lists, likedIds, daily, fm] = await Promise.all([
            safe(() => up.netease.userPlaylist(effUid, creds.netease, signal), []),
            safe(() => up.netease.likedSongIds(effUid, creds.netease, signal), []),
            safe(() => up.netease.recommendSongs(creds.netease, signal), []),
            safe(() => up.netease.personalFm(creds.netease, signal), []),
        ]);
        const likeIdSet = new Set(likedIds);
        // 喜欢歌曲详情批量取前 50（仅内存）
        const first50 = likedIds.slice(0, 50);
        const likedDetail = first50.length ? await safe(() => up.netease.songDetails(first50, signal), []) : [];
        return {
            platform: 'netease',
            profile: { ...profile, likedCount: likedIds.length },
            vip: profile.vipType > 0,
            playlists: lists.map(playlistFromNetease).filter((p) => p.name),
            likedSongs: likedDetail.map((s) => songFromNetease(s, 'netease')),
            likedIds: [...likeIdSet],
            dailySongs: (daily.length ? daily : fm).map((s) => songFromNetease(s, 'netease')),
        };
    }
    if (platform === 'qq' && creds.qq) {
        const profile = await up.qq.loginStatus(creds.qq, signal);
        if (!profile) return { platform: '', expired: true, playlists: [], likedSongs: [], dailySongs: [], profile: null };
        const [upRes, liked, daily] = await Promise.all([
            safe(() => up.qq.userPlaylist(creds.qq, profile.id, signal), { list: [] }),
            safe(() => up.qq.userLikedSongs(creds.qq, signal), []),
            safe(() => up.qq.dailySongs(creds.qq, signal), []),
        ]);
        const lists = upRes.list || [];
        return {
            platform: 'qq',
            profile: { ...profile, likedCount: liked.length },
            vip: profile.vipType > 0,
            playlists: lists.map((p) => playlistFromQQ({ ...p, dissid: p.dissid || p.tid, dissname: p.dissname || p.name, logo: p.logo || p.imgurl || p.cover })).filter((p) => p.name && p.id !== 'qq:'),
            likedSongs: liked.map((s) => songFromQQ(s, 'qq')).filter((s) => s.title && s.mediaId),
            likedIds: [],
            dailySongs: daily.map((s) => songFromQQ(s, 'qq')).filter((s) => s.title && s.mediaId),
        };
    }
    if (platform === 'kugou' && creds.kugou) {
        const opts = { auth: creds.kugou, device: creds.kugouDevice || `KUGOU_API_MID=${up.kugouDeviceFromSeed('kugou').KUGOU_API_MID}; KUGOU_API_WEBGL=${up.kugouDeviceFromSeed('kugou').KUGOU_API_WEBGL}` };
        const profile = await up.kugou.userDetail(opts, signal);
        if (!profile) return { platform: '', expired: true, playlists: [], likedSongs: [], dailySongs: [], profile: null };
        const [lists, daily] = await Promise.all([
            safe(() => up.kugou.userPlaylist(opts, signal), []),
            safe(() => up.kugou.everydayRecommend(opts, signal), []),
        ]);
        return {
            platform: 'kugou',
            profile,
            vip: false,
            playlists: lists.map(playlistFromKugou).filter((p) => p.name),
            likedSongs: [],
            likedIds: [],
            dailySongs: daily.map((s) => songFromKugouList(s, 'kugou')).filter((s) => s.title && s.mediaId),
        };
    }
    if (platform === 'bodian' && creds.bodian) {
        const opts = { creds: creds.bodian, client: creds.bodianClient, device: creds.bodianDevice };
        const profile = await up.bodian.loginStatus(opts);
        if (!profile) return { platform: '', expired: true, playlists: [], likedSongs: [], dailySongs: [], profile: null };
        const [lists, liked] = await Promise.all([
            safe(() => up.bodian.userPlaylists(opts), []),
            safe(() => up.bodian.likedSongs(opts), []),
        ]);
        return {
            platform: 'bodian',
            profile,
            vip: false,
            playlists: lists.map((p) => ({
                id: bdId(p.id || p.pid || ''),
                platform: 'bodian', originSrc: 'bodian', kind: 'playlist', name: cleanText(p.title || p.name || ''),
                coverUrl: httpsUrl(p.coverUrl || p.cover || ''), author: '波点音乐', count: `${toInt(p.count || p.songnum)}首`, plays: '', tags: [], desc: '', updateFrequency: '', cover: 3,
            })).filter((p) => p.id !== 'bd:' && p.name),
            likedSongs: liked.map((s) => songFromBodian(s, 'bodian')).filter((s) => s.title),
            likedIds: [],
            dailySongs: [],
        };
    }
    return { platform: '', playlists: [], likedSongs: [], dailySongs: [], profile: null };
}

export { splitArtists };
