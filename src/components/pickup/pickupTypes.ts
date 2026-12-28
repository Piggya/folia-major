// src/components/pickup/pickupTypes.ts
// PickUp 新壳的页面路由、平台、歌单与曲目视图模型（第二段：接真实数据）。

export type PlatformId = 'netease' | 'qq' | 'kugou' | 'bodian';

export type PickUpRoute =
    | { name: 'home' }
    | { name: 'explore'; cat?: string }
    | { name: 'charts' }
    | { name: 'playlist'; pid: string }
    | { name: 'library'; focusLiked?: boolean }
    | { name: 'search'; kw: string; tab?: SearchTab }
    | { name: 'artist'; nameStr: string; platform?: PlatformId | ''; album?: string }
    | { name: 'albumFilter'; title: string; albumId?: string; platform?: PlatformId | '' };

export type SearchTab = 'song' | 'playlist' | 'album' | 'artist';

/**
 * 播放来源结构化信息（决定播放页左上「正在播放 · 来自 xxx」的 xxx 点击后去哪）。
 * currentPlaylistName 仍只负责展示文案；playSource 只描述跳转目标。
 * kind='none' 表示无对应页面（首页新歌/热歌、默认「静听此刻」等），渲染为不可点的 <b>。
 */
export type PickUpPlaySource =
    | { kind: 'playlist'; pid: string; name: string }
    | { kind: 'album'; albumId?: string; title: string; platform?: PlatformId | '' }
    | { kind: 'artist'; name: string; platform?: PlatformId | ''; album?: string }
    | { kind: 'search'; kw: string; tab?: SearchTab }
    | { kind: 'liked' }
    | { kind: 'chart'; pid: string; name: string }
    | { kind: 'none' };

export type SongTag = 'vip' | 'try' | '';

/** 跨源候选信息（用于四段取流①②与歌词跟随实际播放源；不含任何凭据）。 */
export interface PickUpSongSource {
    platform: PlatformId;
    originSrc?: PlatformId;
    mediaId: string;
    albumId?: string;
    albumAudioId?: string;
    account?: boolean;
    restricted?: boolean;
}

export interface PickUpSong {
    /** 数字稳定 id（用于 React key 与喜欢列表兼容展示），由 stableNumericId(key) 生成。 */
    id: number;
    /** 稳定字符串键（形如 ne:123 / qq:abc / kg:HASH / bd:123 / 搜索结果去重键）。 */
    uid: string;
    title: string;
    artist: string;
    album: string;
    dur: string;
    sec: number;
    tag: SongTag;
    cover: number;
    coverUrl?: string;
    originSrc: PlatformId;
    playSrc?: PlatformId | '';
    pop?: boolean;
    baseTitle?: string;
    mediaId?: string;
    albumId?: string;
    albumAudioId?: string;
    restricted?: boolean;
    preview?: boolean;
    sources?: PickUpSongSource[];
    lyricRef?: { platform: string; mediaId: string; lxId?: string; anonId?: string } | null;
}

export interface PickUpPlaylist {
    id: string;
    name: string;
    author: string;
    count: string;
    plays: string;
    tags: string[];
    desc: string;
    cover: number;
    coverUrl?: string;
    isChart?: boolean;
    updateFrequency?: string;
    platform?: PlatformId;
    originSrc?: PlatformId;
    previewTracks?: PickUpSong[];
}

export interface PlatformInfo {
    id: PlatformId;
    name: string;
    short: string;
    mark: string;
    benefit: string;
    qrHint: string;
    qrAppHint: string;
    user: string;
    homeTag: string;
    dailyTitle: string;
    dailySub: string;
    recNames: string[];
    chartNames: string[];
}

export interface PickUpAccountSession {
    providerId: PlatformId;
    /** 平台昵称（非凭据，仅用于顶栏展示）。 */
    previewLabel: string;
    loggedAt: number;
    avatarUrl?: string;
}

export interface PickUpHomeData {
    source: PlatformId | string;
    recommend: PickUpPlaylist[];
    charts: PickUpPlaylist[];
    chartTracks: PickUpSong[][];
    newSongs: PickUpSong[];
    hotSongs: PickUpSong[];
    daily?: PickUpSong[];
    sectionSources?: Record<string, PlatformId>;
}

export interface PickUpLibraryData {
    platform: PlatformId | '';
    profile?: { id?: string; nickname?: string; avatarUrl?: string; likedCount?: number } | null;
    vip?: boolean;
    playlists: PickUpPlaylist[];
    likedSongs: PickUpSong[];
    dailySongs?: PickUpSong[];
    expired?: boolean;
    authCode?: string;
    authMessage?: string;
}

export interface QrSessionState {
    platform: PlatformId;
    key: string;
    qrImg: string;
    appHint: string;
    status: 'loading' | 'waiting' | 'scanned' | 'expired' | 'error' | 'confirmed';
    error?: string;
}

export interface VipNoticeData {
    song: PickUpSong;
    platform: PlatformId;
    title: string;
    message: string;
    detail?: string;
    /** 是否渲染「登录{平台}」入口：会员曲 / 登录失效 / 无音源为 true；超时与网络类错误为 false（与登录无关）。 */
    showLogin?: boolean;
}

export type LyricLoadStatus = 'idle' | 'loading' | 'ready' | 'empty' | 'error';

export interface PickUpSearchState {
    kw: string;
    tab: SearchTab;
    songs: PickUpSong[];
    playlists: PickUpPlaylist[];
    albums: PickUpPlaylist[];
    platforms: PlatformId[];
}
