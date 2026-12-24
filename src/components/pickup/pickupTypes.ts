// src/components/pickup/pickupTypes.ts
// PickUp 新壳的页面路由、平台、歌单与曲目视图模型。

export type PlatformId = 'netease' | 'qq' | 'kugou' | 'bodian';

export type PickUpRoute =
    | { name: 'home' }
    | { name: 'explore'; cat?: string }
    | { name: 'charts' }
    | { name: 'playlist'; pid: string }
    | { name: 'library'; focusLiked?: boolean }
    | { name: 'search'; kw: string; tab?: SearchTab };

export type SearchTab = 'song' | 'playlist' | 'album';

export type SongTag = 'vip' | 'try' | '';

export interface PickUpSong {
    id: number;
    title: string;
    artist: string;
    album: string;
    dur: string;
    sec: number;
    tag: SongTag;
    cover: number;
    originSrc: PlatformId;
    playSrc?: PlatformId | '';
    pop?: boolean;
    baseTitle?: string;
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
    isChart?: boolean;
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
    /** 仅浏览器本地预览占位标记；真实扫码 token 由第二段写入规范 §12.2 对应键。 */
    previewLabel: string;
    loggedAt: number;
}
