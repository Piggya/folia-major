// src/components/pickup/pickupStore.ts
// PickUp 新壳真实状态与播放/登录控制器（第二段：全量替换第一段演示态）。
//
// 硬约束：
// 1. 凭据只写本浏览器 localStorage 的固定键名（由 pickupDataService.persistCredential 完成）；
//    歌单/收藏快照缓存写 IndexedDB（按 providerId+userId 命名空间）；本地喜欢与收藏歌单存 localStorage（浏览器本地）；
// 2. 播放时钟唯一来自当前活跃 deck（getPickupAudioEngine().getCurrentTime()/lyricTime，双 deck 下读 active deck），
//    由 pickupBridge 读取并同步到 MotionValue 与 activeLineIndex；
//    store 里的 positionSec 仅为低频 UI 显示（约 4Hz）与点击跳转反馈；
// 3. 取流只调 pickupDataService.resolvePlayback（服务端四段并发竞速）；VIP/无版权拿不到流时弹 vipNotice 琥珀金卡并停止播放，绝不静默换歌；
// 4. 内容归属：platform 为空（未登录）走网易云公共；登录并经 verifyAllLocalLogins 验证后 platform 为对应平台，切该平台原生接口；
//    active_online_provider_id 直接写 localStorage（不调 Folia store setter，避免触发 Folia 旧账户切换清理）。

import { create } from 'zustand';
import { PlayerState } from '../../types';
import type { LyricData } from '../../types';
import { usePlaybackStore } from '../../stores/usePlaybackStore';
import { useAudioSettingsStore } from '../../stores/useAudioSettingsStore';
import { useOnlineProviderAccountStore } from '../../stores/useOnlineProviderAccountStore';
import type {
    PickUpHomeData,
    PickUpLibraryData,
    PickUpPlaySource,
    PickUpPlaylist,
    PickUpRoute,
    PickUpSong,
    PlatformId,
    QrSessionState,
    SearchTab,
    VipNoticeData,
} from './pickupTypes';
import {
    PLATFORMS,
    fallbackPlaylistMeta,
} from './pickupMockData';
import { pickupDataService, getLocalLoggedPlatforms, PickupSessionError, type ProfileInfo, type ResolvePlaybackResult } from './pickupDataService';
import { getPickupAudioEngine } from './pickupAudioEngine';

export type PickupThemeMode = 'dark' | 'light';

export type QualityId = 'standard' | 'high' | 'lossless';
export interface QualityLevel { id: QualityId; label: string; kbps: number; format?: string; }
export type LyricAlign = 'auto' | 'left' | 'center' | 'right';

/** 沉浸层可调项：动效强度（auto = 跟随设备默认：窄屏 calm / 桌面 normal） */
export type ImmersiveAnimation = 'auto' | 'calm' | 'normal' | 'chaotic';
/** 沉浸层可调项：副字幕档位 */
export type ImmersiveSubtitleMode = 'translation' | 'translationNext' | 'off';
/** 沉浸层可调项：歌词字重 */
export type ImmersiveFontWeight = 500 | 600 | 700;
/** 沉浸层可调项：封面柔光浓度（映射 common.opacity，单位 %） */
export type ImmersiveGlow = 35 | 50 | 75;

export const STORAGE_KEYS = {
    theme: 'pickup_theme_mode',
    loginPromptSeen: 'folia_login_prompt_seen',
    activeProvider: 'active_online_provider_id',
    likedIds: 'pickup_liked_song_ids',
    likedSongs: 'pickup_liked_songs',
    collectedPlaylists: 'pickup_collected_playlists',
    collectedItems: 'pickup_collected_playlist_items',
    lyricAlign: 'pickup_lyric_align',
    lyricFontScale: 'pickup_lyric_font_scale',
    lyricFontStyle: 'pickup_lyric_font_style',
    classicTuning: 'pickup_classic_tuning',
    qualityPref: 'pickup_quality_pref',
    lyricOffsetMs: 'pickup_lyric_offset_ms',
    // 沉浸层扩展可调项的持久化键（本机 localStorage）
    immersiveFontWeight: 'pickup_immersive_font_weight',
    immersiveAnimation: 'pickup_immersive_animation',
    immersiveSubtitleMode: 'pickup_immersive_subtitle_mode',
    immersiveGlow: 'pickup_immersive_glow',
    immersiveBgAnim: 'pickup_immersive_bg_anim',
    immersiveHarmony: 'pickup_immersive_harmony',
    /** 播放页封面热评弹幕开关（本机 localStorage，'1' 开 / '0' 关；缺省 = 开） */
    commentBubbles: 'pickup_comment_bubbles',
} as const;

/** 切歌过渡内核时间参数（毫秒 / 秒） */
export const CROSSFADE_MS = 300;            // 交叉淡化时长（300ms）
export const SWITCH_HINT_DELAY_MS = 1500;   // 预取超过 1.5s 才出现「正在切换」提示，避免每次切歌都闪
export const PREFETCH_BEFORE_END_SEC = 12;  // 曲末前约 12s 自动预取下一首
export const PREFETCH_TTL_MS = 30000;       // 预取结果有效期（上游 CDN 直链保守 30s 内有效）

/** 待切换意图态（预取期间 currentQueueIndex/currentUid/durationSec/lyricData 一律不动，全站仍显示旧曲）。 */
export interface PendingSwitch {
    /** 目标曲目（下一首） */
    song: PickUpSong;
    /** 目标曲目在（已更新的）队列中的下标 */
    targetIndex: number;
    /** 本次切换的 token（与 playTokenSeq 对齐；连点时旧 token 失效） */
    token: number;
    /** 开始预取的时间戳（ms） */
    startedAt: number;
    /** 来源：用户点选/上一首/下一首/曲末自动续播（自动续播不产生可见「正在切换」提示） */
    reason: 'user' | 'auto';
    /** 换歌单点歌时旧曲不在新队列里：旧曲快照，selectCurrentSong 在 currentQueueIndex=-1 时用它兜底（标题/封面/进度仍显示旧曲） */
    keepSong?: PickUpSong;
}

/** 曲末预取缓存（后台已 resolve + preload 到 standby deck 的下一首）。 */
interface NextPrefetch {
    song: PickUpSong;
    url: string;
    targetIndex: number;
    /** 目标曲目所在队列（用于校验队列是否变化） */
    queueRef: PickUpSong[];
    /** 目标曲目所属歌单/来源名 */
    playlistName: string;
    at: number;
}

/** 歌词时间偏移：范围 ±5000ms，步进 100ms；正数 = 歌词更晚出现（与上游 Folia 语义一致）。 */
export const LYRIC_OFFSET_LIMIT_MS = 5000;
export const LYRIC_OFFSET_STEP_MS = 100;
const readLyricOffsetMs = (): number => {
    const n = Number(safeGet(STORAGE_KEYS.lyricOffsetMs) || 0);
    if (!Number.isFinite(n)) return 0;
    return Math.min(LYRIC_OFFSET_LIMIT_MS, Math.max(-LYRIC_OFFSET_LIMIT_MS, Math.round(n / LYRIC_OFFSET_STEP_MS) * LYRIC_OFFSET_STEP_MS));
};

const QUALITY_LABELS: Record<QualityId, string> = { standard: '标准', high: '高', lossless: '无损' };
const QUALITY_ORDER: QualityId[] = ['standard', 'high', 'lossless'];
const readClassicTuningLocal = () => {
    const d = { enableWordRotation: true, wordSpacing: 0.7, breathingFloatMultiplier: 1, useLegacyLayout: false, avoidOverlap: false };
    const raw = readJson<Partial<typeof d>>(STORAGE_KEYS.classicTuning, {});
    return {
        enableWordRotation: raw.enableWordRotation ?? d.enableWordRotation,
        wordSpacing: typeof raw.wordSpacing === 'number' ? Math.min(2, Math.max(0, raw.wordSpacing)) : d.wordSpacing,
        breathingFloatMultiplier: typeof raw.breathingFloatMultiplier === 'number' ? Math.min(2, Math.max(0, raw.breathingFloatMultiplier)) : d.breathingFloatMultiplier,
        useLegacyLayout: raw.useLegacyLayout ?? d.useLegacyLayout,
        avoidOverlap: raw.avoidOverlap ?? d.avoidOverlap,
    };
};
const readLyricAlign = (): LyricAlign => {
    const v = safeGet(STORAGE_KEYS.lyricAlign);
    return v === 'auto' || v === 'left' || v === 'right' ? v : 'center';
};
const readLyricFontScale = (): number => {
    const n = parseFloat(safeGet(STORAGE_KEYS.lyricFontScale) || '');
    return Number.isFinite(n) ? Math.min(1.3, Math.max(0.85, n)) : 1;
};
const readLyricFontStyle = (): 'sans' | 'serif' | 'mono' => {
    const v = safeGet(STORAGE_KEYS.lyricFontStyle);
    return v === 'serif' || v === 'mono' ? v : 'sans';
};

/* ── 沉浸层可调项的读取（值非法时回落到默认值，不写入坏值） ── */
const readImmersiveFontWeight = (): ImmersiveFontWeight => {
    const n = Number(safeGet(STORAGE_KEYS.immersiveFontWeight));
    return n === 500 || n === 600 ? n : 700;
};
const readImmersiveAnimation = (): ImmersiveAnimation => {
    const v = safeGet(STORAGE_KEYS.immersiveAnimation);
    return v === 'calm' || v === 'normal' || v === 'chaotic' ? v : 'auto';
};
const readImmersiveSubtitleMode = (): ImmersiveSubtitleMode => {
    const v = safeGet(STORAGE_KEYS.immersiveSubtitleMode);
    return v === 'translationNext' || v === 'off' ? v : 'translation';
};
const readImmersiveGlow = (): ImmersiveGlow => {
    const n = Number(safeGet(STORAGE_KEYS.immersiveGlow));
    return n === 35 || n === 75 ? n : 50;
};
const readImmersiveBool = (key: string, dflt: boolean): boolean => {
    const v = safeGet(key);
    if (v === '1') return true;
    if (v === '0') return false;
    return dflt;
};

const safeGet = (key: string): string | null => {
    try { return localStorage.getItem(key); } catch { return null; }
};
const safeSet = (key: string, value: string): void => {
    try { localStorage.setItem(key, value); } catch { /* ignore */ }
};
const safeRemove = (key: string): void => {
    try { localStorage.removeItem(key); } catch { /* ignore */ }
};
const readJson = <T,>(key: string, fallback: T): T => {
    try {
        const raw = safeGet(key);
        return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
        return fallback;
    }
};

const readInitialTheme = (): PickupThemeMode => {
    const q = new URLSearchParams(window.location.search).get('theme');
    if (q === 'light' || q === 'dark') return q;
    const saved = safeGet(STORAGE_KEYS.theme);
    return saved === 'light' ? 'light' : 'dark';
};

const readInitialPlatform = (): PlatformId | '' => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get('plat');
    if (q === 'netease' || q === 'qq' || q === 'kugou' || q === 'bodian') return q;
    if (params.get('loggedOut') === '1') return '';
    const saved = safeGet(STORAGE_KEYS.activeProvider) as PlatformId | '';
    if (saved === 'netease' || saved === 'qq' || saved === 'kugou' || saved === 'bodian') {
        return getLocalLoggedPlatforms().includes(saved) ? saved : '';
    }
    return '';
};

const writeActiveProviderLocal = (p: PlatformId | '') => {
    if (p) safeSet(STORAGE_KEYS.activeProvider, p);
    else safeRemove(STORAGE_KEYS.activeProvider);
    // 让 Folia 内存里的 activeProviderId 与本地一致但不触发 commitSwitch（用其 store 纯 setter 会写 localStorage 而已）
    try {
        const st = useOnlineProviderAccountStore.getState();
        if (p && st.activeProviderId !== p) st.setActiveProviderId(p);
    } catch { /* ignore */ }
};

const validPlatParam = (v: string | null): PlatformId | '' =>
    (v === 'netease' || v === 'qq' || v === 'kugou' || v === 'bodian') ? v : '';

export const initialRoute = (): PickUpRoute => {
    const params = new URLSearchParams(window.location.search);
    const page = params.get('page');
    if (page === 'playlist') return { name: 'playlist', pid: params.get('pid') || '' };
    if (page === 'search') {
        const t = params.get('tab');
        const tab: SearchTab = t === 'playlist' || t === 'album' || t === 'artist' ? t : 'song';
        return { name: 'search', kw: params.get('kw') || '周杰伦', tab };
    }
    if (page === 'explore') return { name: 'explore', cat: params.get('cat') || '推荐' };
    if (page === 'charts') return { name: 'charts' };
    if (page === 'library') return params.get('liked') === '1' ? { name: 'library', focusLiked: true } : { name: 'library' };
    if (page === 'artist') {
        return {
            name: 'artist',
            nameStr: params.get('name') || '',
            platform: validPlatParam(params.get('platform')),
            album: params.get('album') || undefined,
        };
    }
    if (page === 'album') {
        return {
            name: 'albumFilter',
            title: params.get('title') || '',
            albumId: params.get('albumId') || undefined,
            platform: validPlatParam(params.get('platform')) || undefined,
        };
    }
    return { name: 'home' };
};

/** 把当前路由写进 URL（replace/push），刷新或分享链接可精确还原页面与「我喜欢的音乐」焦点。 */
const writeRouteUrl = (r: PickUpRoute, mode: 'push' | 'replace'): void => {
    try {
        const url = new URL(window.location.href);
        const params = url.searchParams;
        ['page', 'pid', 'kw', 'tab', 'cat', 'liked', 'name', 'platform', 'album', 'title', 'albumId'].forEach((k) => params.delete(k));
        if (r.name === 'playlist' && r.pid) { params.set('page', 'playlist'); params.set('pid', r.pid); }
        else if (r.name === 'search' && r.kw) { params.set('page', 'search'); params.set('kw', r.kw); params.set('tab', r.tab || 'song'); }
        else if (r.name === 'explore') { params.set('page', 'explore'); if (r.cat) params.set('cat', r.cat); }
        else if (r.name === 'charts') { params.set('page', 'charts'); }
        else if (r.name === 'library') { params.set('page', 'library'); if (r.focusLiked) params.set('liked', '1'); }
        else if (r.name === 'artist' && r.nameStr) {
            params.set('page', 'artist');
            params.set('name', r.nameStr);
            if (r.platform) params.set('platform', r.platform);
            if (r.album) params.set('album', r.album);
        } else if (r.name === 'albumFilter' && r.title) {
            params.set('page', 'album');
            params.set('title', r.title);
            if (r.albumId) params.set('albumId', r.albumId);
            if (r.platform) params.set('platform', r.platform);
        }
        url.search = params.toString();
        if (mode === 'push') window.history.pushState(null, '', url.toString());
        else window.history.replaceState(null, '', url.toString());
    } catch { /* ignore history restrictions */ }
};

const shouldAutoOpenLogin = (): boolean => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('shot') === '1' || params.get('page') || params.get('overlay')) return false;
    if (params.get('login') === '1' || params.get('fresh') === '1') return true;
    return safeGet(STORAGE_KEYS.loginPromptSeen) !== '1';
};

/** 首屏登录引导延迟：进入站点后约 1 秒（1000ms）再首次弹出，避免首屏被遮罩盖住。 */
export const LOGIN_MODAL_DELAY_MS = 1000;

const EMPTY_SONG: PickUpSong = {
    id: 0,
    uid: 'empty:0',
    title: '点击任意歌曲开始播放',
    artist: '静听此刻',
    album: '',
    dur: '--:--',
    sec: 0,
    tag: '',
    cover: 0,
    originSrc: 'netease',
    playSrc: '',
};
/** 队列为空时的占位曲目：必须是稳定引用，否则 zustand selector 每次返回新对象会触发 React error #185（无限重渲染）。 */
const defaultEmptySong = (): PickUpSong => EMPTY_SONG;

export interface PickUpStoreState {
    theme: PickupThemeMode;
    route: PickUpRoute;
    history: PickUpRoute[];
    searchInput: string;
    exploreCat: string;
    platform: PlatformId | '';
    /** 本地存有凭据的平台 */
    loggedPlatforms: PlatformId[];
    /** 经服务端 auth/status 实测仍有效的平台（内容归属依据） */
    verifiedPlatforms: PlatformId[];
    profiles: Partial<Record<PlatformId, ProfileInfo>>;

    likedIds: number[];
    likedSongs: PickUpSong[];
    collectedPlaylists: Record<string, boolean>;
    collectedItems: Record<string, PickUpPlaylist>;

    playerOpen: boolean;
    immersiveOpen: boolean;
    queueOpen: boolean;
    loginOpen: boolean;
    /** 自然首访需在挂载后约 1 秒再弹出登录引导（overlay=login 直达时不走延迟） */
    shouldAutoLoginLater: boolean;
    loginStep: 1 | 2;
    loginPreferred: PlatformId | null;
    qrStatus: 'waiting' | 'scanned';
    qrSession: QrSessionState | null;
    qrChecking: boolean;
    shotMode: boolean;

    queue: PickUpSong[];
    currentSongId: number;
    currentQueueIndex: number;
    currentPlaylistName: string;
    /** 当前播放来源的结构化目标（歌单/专辑/歌手/搜索/喜欢/榜单/无），供播放页来源链接跳转 */
    playSource: PickUpPlaySource;
    currentUid: string;
    isPlaying: boolean;
    isLoadingTrack: boolean;
    /** 待切换意图态。非空 = 正在预取/等待交接目标曲目；此时 currentQueueIndex/currentUid/durationSec/lyricData 全部仍是旧曲。 */
    pendingSwitch: PendingSwitch | null;
    /** 预取超过 SWITCH_HINT_DELAY_MS 才置 true（由 1.5s 定时器驱动），交接完成/失败/取消即置 false。 */
    switchingHint: boolean;
    /** 「正在切换 →《下一首》」文案数据（显示于 Dock 歌手行 .pk-bb-artist 与播放页来源行 .pk-p-src-note，见 data-pk-switching-hint）。 */
    switchingTargetName: string;
    switchingText: string;
    positionSec: number;
    durationSec: number;
    quality: string;
    /** 当前曲目实际可用音质档位（由 /api/pickup/playback/qualities 探测；仅 1 档时界面不显示音质按钮） */
    qualityLevels: QualityLevel[];
    qualityProbing: boolean;
    /** 当前音质来源标注：account | aggregate | lx | free（免费通道如实标注） */
    playVia: string;
    playKbps: number;
    loopMode: 'all' | 'one' | 'off';
    volume: number;
    lyricsFontLarge: boolean;

    lyricData: LyricData | null;
    activeLineIndex: number;
    lyricStatus: 'idle' | 'loading' | 'ready' | 'empty' | 'error';

    homeData: PickUpHomeData | null;
    homeLoading: boolean;
    homeError: string;
    exploreData: PickUpPlaylist[];
    exploreLoading: boolean;
    chartsData: PickUpPlaylist[];
    chartsPreviews: PickUpSong[][];
    chartsLoading: boolean;
    playlistCache: Record<string, { meta: PickUpPlaylist; tracks: PickUpSong[] }>;
    playlistLoading: boolean;
    playlistError: string;
    libraryData: (PickUpLibraryData & { profile: ProfileInfo | null }) | null;
    libraryLoading: boolean;
    /** 波点等平台账号歌单同步失败/会话失效原因（不再被吞成「空歌单」） */
    libraryError: string;
    libraryErrorCode: string;
    /** 我喜欢的音乐锚点：每次点击侧栏「我喜欢的音乐」自增，驱动 LibraryPage 容器内高亮提示 */
    likedFocusSeq: number;
    /** 歌单卡「直接播放」状态：正在取详情的 pid 与错误提示 */
    playlistPlayPending: string;
    playlistPlayError: string;
    /** 沉浸层可调项（对齐 / 字号 / 字体风格 / classic 流光参数） */
    lyricAlign: LyricAlign;
    lyricFontScale: number;
    lyricFontStyle: 'sans' | 'serif' | 'mono';
    /** 歌词时间轴偏移（毫秒，正数 = 歌词更晚出现；只平移歌词时钟，不动音频时钟与行时间戳） */
    lyricOffsetMs: number;
    classicWordRotation: boolean;
    classicWordSpacing: number;
    classicBreathing: number;
    classicLegacyLayout: boolean;
    classicAvoidOverlap: boolean;

    /** 沉浸层可调项 */
    /** 歌词字重（500 清秀 / 600 适中 / 700 粗体，默认 700） */
    immersiveFontWeight: ImmersiveFontWeight;
    /** 动效强度（auto = 窄屏 calm / 桌面 normal；用户选过则固定） */
    immersiveAnimation: ImmersiveAnimation;
    /** 副字幕档位（仅译文 / 译文+下一句 / 关闭翻译） */
    immersiveSubtitleMode: ImmersiveSubtitleMode;
    /** 封面柔光浓度（35 清透 / 50 适中 / 75 经典，默认 50） */
    immersiveGlow: ImmersiveGlow;
    /** 背景动画开关（默认开；关掉时冻结背景动画，不影响歌词扫光） */
    immersiveBgAnim: boolean;
    /** 和声字幕开关（默认开） */
    immersiveHarmony: boolean;

    /** 封面热评弹幕总开关（默认开；关闭只停弹幕，「评论 N」计数与「全部评论」面板不受影响） */
    commentBubbles: boolean;

    searchResult: {
        kw: string;
        tab: SearchTab;
        songs: PickUpSong[];
        playlists: PickUpPlaylist[];
        albums: PickUpPlaylist[];
        platforms: PlatformId[];
    } | null;
    searchLoading: boolean;
    searchError: string;

    toasts: Array<{ id: number; text: string; icon?: string }>;
    vipNotice: VipNoticeData | null;

    setTheme: (t: PickupThemeMode, opts?: { silent?: boolean }) => void;
    cycleTheme: () => void;
    navigate: (r: PickUpRoute) => void;
    goBack: () => void;
    setSearchInput: (s: string) => void;
    setExploreCat: (cat: string) => void;
    doSearch: (kw?: string, tab?: SearchTab) => void;
    openPlaylist: (pid: string) => void;
    openLibraryLiked: () => void;
    /** 歌单卡「直接播放」：先取歌单详情拿到曲目再入队播放；区分「歌单为空」与「歌单加载失败」 */
    playPlaylist: (pid: string, shuffle?: boolean) => Promise<void>;

    openLogin: (prefer?: PlatformId | null) => void;
    closeLogin: (remember?: boolean) => void;
    choosePlatformForQr: (p: PlatformId) => void;
    backToPlatSelect: () => void;
    skipLogin: () => void;
    confirmPreviewLogin: (p: PlatformId) => void;
    previewPlatformContent: (p: PlatformId | '') => void;
    clearLocalAuthData: () => void;
    logoutOnePlatform: (p: PlatformId) => Promise<void>;
    refreshLoginVerification: (makeActive?: PlatformId | '') => Promise<void>;

    toggleLike: (id: number) => void;
    toggleCollectPlaylist: (pid: string) => void;
    isLikedSong: (song: PickUpSong) => boolean;

    loadHome: (force?: boolean) => Promise<void>;
    loadExplore: () => Promise<void>;
    loadCharts: () => Promise<void>;
    loadPlaylistDetail: (pid: string, force?: boolean) => Promise<void>;
    loadLibrary: () => Promise<void>;
    runSearch: (kw: string, tab: SearchTab) => Promise<void>;

    playSongAt: (song: PickUpSong, list: PickUpSong[], openPage?: boolean, playlistName?: string, source?: PickUpPlaySource) => void;
    playSongs: (list: PickUpSong[], shuffle?: boolean, source?: PickUpPlaySource) => void;
    togglePlay: () => void;
    nextSong: () => void;
    prevSong: () => void;
    seekTo: (sec: number) => void;
    setVolume: (v: number) => void;
    toggleMute: () => void;
    /** 选中某档音质：按该档重新取流并提示「已切换音质：XX」；不循环、不静默 */
    selectQuality: (id: QualityId) => Promise<void>;
    cycleLoopMode: () => void;
    setLyricAlign: (a: LyricAlign) => void;
    setLyricFontScale: (v: number) => void;
    setLyricFontStyle: (s: 'sans' | 'serif' | 'mono') => void;
    adjustLyricOffset: (deltaMs: number) => void;
    setLyricOffsetMs: (ms: number) => void;
    resetLyricOffset: () => void;
    openArtist: (name: string, platform?: PlatformId | '', album?: string) => void;
    openAlbumFromSong: (song: PickUpSong) => void;
    /** 跳转到当前播放来源（歌单/专辑/歌手/搜索/喜欢/榜单）；先收起播放页再切路由，结果页不被遮挡 */
    openPlaySource: (ps: PickUpPlaySource) => void;
    handlePopState: () => void;
    setClassicTuning: (patch: { enableWordRotation?: boolean; wordSpacing?: number; breathingFloatMultiplier?: number; useLegacyLayout?: boolean; avoidOverlap?: boolean }) => void;
    resetClassicTuning: () => void;
    /** 沉浸层可调项的 setter（全部本机持久化） */
    setImmersiveFontWeight: (w: ImmersiveFontWeight) => void;
    setImmersiveAnimation: (a: ImmersiveAnimation) => void;
    setImmersiveSubtitleMode: (m: ImmersiveSubtitleMode) => void;
    setImmersiveGlow: (g: ImmersiveGlow) => void;
    setImmersiveBgAnim: (on: boolean) => void;
    setImmersiveHarmony: (on: boolean) => void;
    setCommentBubbles: (on: boolean) => void;
    /** 恢复沉浸层 6 项可调项默认值（动效回到 auto = 跟随设备） */
    resetImmersivePrefs: () => void;

    openPlayer: () => void;
    closePlayer: () => void;
    openImmersive: () => void;
    closeImmersive: () => void;
    setQueueOpen: (open: boolean) => void;
    playFromQueue: (index: number) => void;
    shuffleQueue: () => void;
    clearQueue: () => void;
    toggleLyricFontSize: () => void;

    pushToast: (text: string) => void;
    dismissToast: (id: number) => void;
    dismissVipNotice: () => void;

    // 内部播放器回调绑定
    __bindAudioEngine: () => void;
    __setLyricsState: (data: LyricData | null, activeLineIndex: number, status: PickUpStoreState['lyricStatus']) => void;
    __setActiveLineIndex: (idx: number) => void;
}

let toastSeq = 1;
let playTokenSeq = 0;
let searchTokenSeq = 0;
let libraryTokenSeq = 0;
let homeTokenSeq = 0;
let engineBound = false;
let qrTimer: number | null = null;
let qrSessionSeq = 0;

const clearQrTimer = () => {
    if (qrTimer !== null) {
        window.clearInterval(qrTimer);
        window.clearTimeout(qrTimer);
        qrTimer = null;
    }
};

const localLikedSongs = (): PickUpSong[] => {
    const arr = readJson<PickUpSong[]>(STORAGE_KEYS.likedSongs, []);
    if (!Array.isArray(arr)) return [];
    return arr.filter((s) => s && typeof s.title === 'string' && Number.isFinite(s.id) && s.id > 0);
};
const localLikedIds = (songs: PickUpSong[]): number[] => {
    // 只保留本地确实存有完整曲目对象的喜欢 id，避免「角标计数 1、列表 0」不一致（旧版本在搜索结果页收藏时只写了 id）
    return Array.from(new Set(songs.map((s) => s.id)));
};

const syncFoliaPlayerState = (isPlaying: boolean) => {
    try {
        usePlaybackStore.getState().setPlayerState(isPlaying ? PlayerState.PLAYING : PlayerState.PAUSED);
    } catch { /* ignore */ }
};

const syncFoliaVolume = (percent: number) => {
    try {
        const st = useAudioSettingsStore.getState() as unknown as { setVolume?: (v: number) => void; volume?: number };
        if (st.setVolume) st.setVolume(percent / 100);
    } catch { /* ignore */ }
};

export const usePickUpStore = create<PickUpStoreState>((set, get) => {
    const params = new URLSearchParams(window.location.search);
    const overlay = params.get('overlay');
    const initialSongs = localLikedSongs();
    const initialPlat = readInitialPlatform();
    // overlay=login 是直达弹层（立即显示）；自然首访由 PickUpShell 在挂载后 setTimeout(1000) 调 openLogin 延迟弹出
    const flagsLogin = overlay === 'login' || overlay === 'loginStep2';
    const shouldAutoLoginLater = !flagsLogin && shouldAutoOpenLogin();

    const startQrPolling = (platform: PlatformId, key: string) => {
        clearQrTimer();
        const seq = ++qrSessionSeq;
        let stopped = false;
        const tick = async () => {
            if (stopped || seq !== qrSessionSeq) return;
            const cur = get();
            if (!cur.loginOpen || cur.loginStep !== 2 || cur.loginPreferred !== platform) {
                stopped = true;
                clearQrTimer();
                return;
            }
            const qr = cur.qrSession;
            if (!qr || qr.platform !== platform || qr.key !== key) {
                stopped = true;
                clearQrTimer();
                return;
            }
            if (qr.status === 'expired' || qr.status === 'confirmed') return;
            try {
                const r = await pickupDataService.checkQr(platform, key);
                if (seq !== qrSessionSeq) return;
                const state = String(r?.state || 'waiting');
                if (state === 'scanned') {
                    set((s) => ({
                        qrStatus: 'scanned',
                        qrSession: s.qrSession && s.qrSession.key === key ? { ...s.qrSession, status: 'scanned' } : s.qrSession,
                    }));
                } else if (state === 'expired') {
                    set((s) => ({
                        qrSession: s.qrSession && s.qrSession.key === key ? { ...s.qrSession, status: 'expired', error: '二维码已过期，请点击刷新' } : s.qrSession,
                    }));
                } else if (state === 'confirmed' && r.credential) {
                    clearQrTimer();
                    // 令牌只写本浏览器 localStorage（固定键名）
                    pickupDataService.persistCredential(platform, r.credential);
                    if (r.profile) {
                        const prev = pickupDataService.getStoredProfiles();
                        prev[platform] = {
                            id: String(r.profile.id || ''),
                            nickname: String(r.profile.nickname || PLATFORMS[platform].name),
                            avatarUrl: r.profile.avatarUrl || '',
                            vipType: Number(r.profile.vipType || 0),
                        };
                        try { localStorage.setItem('pickup_local_profiles', JSON.stringify(prev)); } catch { /* ignore */ }
                    }
                    set((s) => ({
                        qrSession: s.qrSession && s.qrSession.key === key ? { ...s.qrSession, status: 'confirmed' } : s.qrSession,
                    }));
                    safeSet(STORAGE_KEYS.loginPromptSeen, '1');
                    await get().refreshLoginVerification(platform);
                    if (seq === qrSessionSeq) {
                        set({ loginOpen: false, loginStep: 1, loginPreferred: null, qrStatus: 'waiting' });
                        get().pushToast(`已登录 ${PLATFORMS[platform].name}（凭据仅保存在本机浏览器）`);
                    }
                    // 扫码成功后重拉该平台歌单（会话失效重扫场景立即自愈）
                    void get().loadLibrary();
                    if (get().platform === platform) void get().loadHome(true);
                }
            } catch {
                // 单次轮询网络失败不中断状态机，等待下一轮
            }
        };
        void tick();
        qrTimer = window.setInterval(() => { void tick(); }, 2000);
    };

    const withTimeoutMs = <T,>(p: Promise<T>, ms: number, fallback: T): Promise<T> =>
    new Promise<T>((resolve) => {
        const t = window.setTimeout(() => resolve(fallback), ms);
        p.then((v) => { window.clearTimeout(t); resolve(v); }, () => { window.clearTimeout(t); resolve(fallback); });
    });

    /* ==========================================================================================
     * 切歌过渡内核：pendingSwitch 意图态 + 双 deck 预取 + 300ms 交叉淡化 + 曲末 12s 预取
     * 设计要点：
     *  - 点歌/切歌时只写 pendingSwitch（不动 currentQueueIndex/currentUid/durationSec/lyricData/positionSec），
     *    旧声不断、标题与进度条仍是旧曲；resolve → preloadOnStandby → crossfadeToStandby(300) 完成后一次性 commit；
     *  - 预取超过 SWITCH_HINT_DELAY_MS(1500ms) 才把 switchingHint 置 true，文案数据「正在切换 →《下一首》」；
     *  - 连点：token 递增，旧 token 的异步结果一律丢弃，并且旧请求回来时若 standby 已被它占用则 cancelStandby()；
     *  - 曲末前 PREFETCH_BEFORE_END_SEC(12s)：后台 resolve + preload 下一首到 standby deck 缓存（TTL 30s）；
     *    曲终 onEnded 命中缓存直接 crossfade（0 空窗），手动点下一首命中缓存也跳过 resolve；
     *  - loopMode==='one' 重播当前曲、prevSong 3 秒规则、首次起播/空队列、同曲换音质走老路径（不走过渡）。
     * ========================================================================================== */

    /** 1.5s「正在切换」提示定时器（仅一个；新的切换开始/交接/失败/取消都会清掉旧的） */
    let switchHintTimer = 0;
    const clearSwitchHintTimer = () => {
        if (switchHintTimer) {
            window.clearTimeout(switchHintTimer);
            switchHintTimer = 0;
        }
    };

    /** 曲末自动预取缓存（standby deck 已预载的下一首） */
    let nextPrefetch: NextPrefetch | null = null;
    let nextPrefetchToken = 0;
    /** 后台预取进行中（防止 onTimeUpdate 高频重复触发 resolve） */
    let nextPrefetchInFlight = false;

    const clearNextPrefetch = () => {
        nextPrefetch = null;
        nextPrefetchInFlight = false;
        nextPrefetchToken++;
    };

    /** 构造「正在切换 →《下一首》」提示文案数据。 */
    const switchingTextFor = (song: PickUpSong | null | undefined): string =>
        song && song.title ? `正在切换 →《${song.title}》` : '';

    /** 清理 pending 意图态 + 提示定时器（不触碰当前播放中的曲目与旧 deck）。 */
    const clearPending = () => {
        clearSwitchHintTimer();
        const cur = get();
        if (cur.pendingSwitch || cur.switchingHint || cur.switchingTargetName || cur.switchingText) {
            set({ pendingSwitch: null, switchingHint: false, switchingTargetName: '', switchingText: '' });
        }
    };

    /** 取当前偏好音质档位（用户 selectQuality 显式指定优先）。 */
    const wantedQuality = (qualityId?: QualityId): 'standard' | 'high' | 'lossless' => {
        const pref = qualityId || (safeGet(STORAGE_KEYS.qualityPref) as QualityId | null) || 'standard';
        return pref === 'high' || pref === 'lossless' ? pref : 'standard';
    };

    /** 当前队列里目标曲目下标（按 uid 定位，队列可能已更新为新的歌单列表）。 */
    const indexOfUid = (queue: PickUpSong[], uid: string): number => queue.findIndex((q) => q.uid === uid);

    /** 计算「下一首」下标（loopMode==='one' 时由调用方走重播，不经过这里）。 */
    const computeNextIndex = (s: PickUpStoreState): number => {
        if (!s.queue.length) return -1;
        if (s.loopMode === 'off') return Math.floor(Math.random() * s.queue.length);
        return (s.currentQueueIndex + 1) % s.queue.length;
    };

    /** 首次起播/空队列/重播等「不需要过渡」的路径：保持旧 doResolveAndPlay 的语义（直接换 src）。 */
    const legacyPlay = (song: PickUpSong, token: number, opts: { startPosSec?: number; qualityId?: QualityId; playlistName?: string; source?: PickUpPlaySource; queue?: PickUpSong[] } = {}) => {
        const patch: Partial<PickUpStoreState> = { pendingSwitch: null, switchingHint: false, switchingTargetName: '', switchingText: '' };
        clearSwitchHintTimer();
        if (opts.queue) patch.queue = opts.queue;
        if (opts.playlistName) patch.currentPlaylistName = opts.playlistName;
        if (opts.source !== undefined) patch.playSource = opts.source;
        set(patch);
        void doResolveAndPlay(song, token, opts.startPosSec || 0, opts.qualityId);
    };

    /**
     * 统一入口：从当前状态切到目标曲目。
     *  - hasSource() 为 false（首启/空队列/上次播放失败清空）：直接走老路径，无过渡；
     *  - 否则进入 pendingSwitch：预取期间旧曲继续播，状态字段不动，canplay 后交叉淡化并一次性提交。
     *  - prefetchedUrl 存在（曲末预取/连点命中）：跳过 resolve 直接预载该 URL。
     */
    const startSwitch = (
        song: PickUpSong,
        list: PickUpSong[],
        opts: { targetIndex?: number; openPage?: boolean; playlistName?: string; source?: PickUpPlaySource; reason?: 'user' | 'auto'; prefetchedUrl?: string; qualityId?: QualityId } = {},
    ) => {
        if (!song || !song.title) return;
        const s = get();
        const queue = (list && list.length ? list : [song]).map((x) => ({ ...x }));
        let idx = typeof opts.targetIndex === 'number' ? opts.targetIndex : indexOfUid(queue, song.uid);
        if (idx < 0 || !queue[idx] || queue[idx].uid !== song.uid) {
            // 目标不在队列里：插到队首（与旧 playSongAt 语义一致）
            const exist = indexOfUid(queue, song.uid);
            if (exist >= 0) idx = exist;
            else { queue.unshift({ ...song }); idx = 0; }
        }
        const token = ++playTokenSeq;
        // 新的切换开始：旧的曲末预取缓存与提示定时器作废
        clearNextPrefetch();
        clearSwitchHintTimer();
        const playlistName = opts.playlistName || s.currentPlaylistName || '正在播放';
        const source = opts.source === undefined ? s.playSource : opts.source;
        const engine = getPickupAudioEngine();
        // 连点：若上一次切换正在交叉淡化，立刻打断（旧 deck 恢复主音量继续播），再开始新的预取
        if (engine.isCrossfading()) engine.abortCrossfade();
        // 目标曲就是当前正在播的旧曲（队列内重复 uid / 连点回到旧曲）：旧 deck 还在响它，直接复用旧声，不走过渡。
        // 曲终（isEnded）不算「正在响」——交给下方过渡/续播路径处理。
        const isSameAsCurrent = Boolean(s.currentUid) && s.currentUid === song.uid && engine.hasSource() && !engine.isEnded();
        if (isSameAsCurrent) {
            // 旧 deck 正在播的就是目标曲：只更新队列/来源/打开播放页等轻状态，声音不断
            set({
                vipNotice: null,
                queue,
                currentQueueIndex: idx,
                currentPlaylistName: playlistName,
                playSource: source,
                pendingSwitch: null,
                switchingHint: false,
                switchingTargetName: '',
                switchingText: '',
                ...(opts.openPage ? { playerOpen: true, immersiveOpen: false } : {}),
            });
            return;
        }
        // 有活跃音源即可走过渡：曲终（isEnded）时旧声已结束，同样走「预载 → 淡化 → 一次性提交」，
        // 曲末预取命中时直接对已 canplay 的 standby deck 淡化交接（保持曲间无静音空窗）。
        const canTransition = engine.hasSource() && (!engine.isEnded() || opts.reason === 'auto' || Boolean(opts.prefetchedUrl));

        // 无活跃音源（首启/空队列）：不需要过渡，直接走老路径（此时仍一次性提交状态）
        if (!canTransition) {
            const patch: Partial<PickUpStoreState> = {
                vipNotice: null,
                queue,
                currentSongId: song.id,
                currentUid: song.uid,
                currentQueueIndex: idx,
                currentPlaylistName: playlistName,
                playSource: source,
                durationSec: song.sec || 0,
                positionSec: 0,
                isPlaying: true,
                lyricData: null,
                activeLineIndex: -1,
                qualityLevels: [],
                qualityProbing: false,
                playVia: '',
                playKbps: 0,
                pendingSwitch: null,
                switchingHint: false,
                switchingTargetName: '',
                switchingText: '',
                ...(opts.openPage ? { playerOpen: true, immersiveOpen: false } : {}),
            };
            set(patch);
            syncFoliaPlayerState(true);
            void doResolveAndPlay(song, token, 0, opts.qualityId);
            return;
        }

        // 过渡路径：只写 pendingSwitch（队列可以换新——pendingSwitch.targetIndex 指向新队列里的目标曲目；
        // currentQueueIndex 仍指旧曲在队列里的位置，若旧曲不在新队列里则 selectCurrentSong 按 currentUid 兜底找旧曲，
        // 找不到会回退到 EMPTY_SONG —— 为避免「换歌单点歌时标题瞬间变占位」，这里把旧曲保留在新队列首位? 不：
        // 旧曲不在新队列时 currentQueueIndex 指向的位置可能是别的歌，所以只在旧曲仍在新队列时保留其下标，否则令 currentQueueIndex=-1，
        // 同时把旧曲缓存到 pendingSwitch.keepSong，selectCurrentSong 在 -1 时优先用 keepSong）。
        const prevSong = selectCurrentSong(s);
        const prevUid = s.currentUid;
        // 旧曲若仍在新队列里：currentQueueIndex 指到它在「新队列」里的位置（标题/封面仍显示旧曲）；
        // 旧曲不在新队列里：currentQueueIndex = -1，由 pendingSwitch.keepSong 兜底显示旧曲。
        const keepPrevIdx = prevUid ? indexOfUid(queue, prevUid) : s.currentQueueIndex;
        set({
            vipNotice: null,
            queue,
            // 旧曲若仍在队列里，currentQueueIndex 跟着指到它的新位置；不在则 -1（selectCurrentSong 用 keepSong 兜底）
            currentQueueIndex: prevUid ? keepPrevIdx : s.currentQueueIndex,
            pendingSwitch: {
                song,
                targetIndex: idx,
                token,
                startedAt: Date.now(),
                reason: opts.reason || 'user',
                // 换歌单/换列表时旧曲不在新队列：把旧曲快照留给 selectCurrentSong（标题/封面/进度仍显示旧曲）
                keepSong: prevUid && keepPrevIdx < 0 ? prevSong : undefined,
            },
            switchingHint: false,
            switchingTargetName: song.title,
            switchingText: switchingTextFor(song),
            ...(opts.openPage ? { playerOpen: true, immersiveOpen: false } : {}),
        });

        // 1.5s 提示：仅用户手动切歌（reason==='user'）且预取仍未被交接/取消时才显示「正在切换」
        if ((opts.reason || 'user') === 'user') {
            switchHintTimer = window.setTimeout(() => {
                switchHintTimer = 0;
                const cur = get();
                if (cur.pendingSwitch && cur.pendingSwitch.token === token) {
                    set({ switchingHint: true });
                }
            }, SWITCH_HINT_DELAY_MS);
        }

        // 曲末预取命中（URL 已预载在 standby deck）：跳过 resolve 直接交叉淡化（0 空窗）。
        // 歌词：缓存里只有 URL 没有随流 lyric → commitSwitch 后 backfillLyricAsync 以新 token 异步补齐（歌词跟随实际播放源）。
        const prefHit = opts.prefetchedUrl && opts.prefetchedUrl === engine.peekStandbySrc();
        if (prefHit) {
            void finishSwitchWithPreloaded(song, idx, playlistName, source, token, opts.qualityId, null, opts.prefetchedUrl);
            return;
        }
        // 有 prefetchedUrl 但 standby 已被覆盖/清空：走正常 resolve 重新取流
        void resolveThenSwitch(song, idx, playlistName, source, token, opts.qualityId, undefined);
    };

    /** 取流（可复用曲末预取缓存的 resolve 结果）→ preloadOnStandby → crossfadeToStandby → commitSwitch。 */
    const resolveThenSwitch = async (
        song: PickUpSong,
        targetIndex: number,
        playlistName: string,
        source: PickUpPlaySource,
        token: number,
        qualityId: QualityId | undefined,
        prefetchedUrl?: string,
    ) => {
        let url = prefetchedUrl || '';
        let result: ResolvePlaybackResult | null = null;
        if (!url) {
            try {
                result = await pickupDataService.resolvePlayback(song, wantedQuality(qualityId));
            } catch (err) {
                if (token !== playTokenSeq) return;
                clearPending();
                // 预取/取流失败：旧曲继续播（不 stopAndClear），只提示
                get().pushToast('暂无可用音源');
                if (get().pendingSwitch === null) {
                    // 无旧曲可继续（极端：旧 deck 其实已不可播）才退回提示卡
                    const cur = get();
                    if (!cur.currentUid) {
                        set({
                            isLoadingTrack: false,
                            vipNotice: {
                                song,
                                platform: song.originSrc,
                                ...vipNoticeCopy(song.title, { code: 'network-error' }),
                            },
                        });
                    }
                }
                return;
            }
            if (token !== playTokenSeq) {
                // 连点：旧 token 的 resolve 迟到 → 若 standby 已被它占用（理论上未写入，但保证不占）则取消
                getPickupAudioEngine().cancelStandby();
                return;
            }
            if (!result || !result.ok || !result.url) {
                // 拿不到完整流：明确提示需会员/无版权，绝不静默换歌；旧曲继续播（若本来有旧曲）
                clearPending();
                const hadOld = getPickupAudioEngine().hasSource();
                if (hadOld) {
                    get().pushToast(result?.vip === true ? '需会员，未换歌' : '暂无可用音源');
                } else {
                    syncFoliaPlayerState(false);
                }
                if (!hadOld) {
                    set({
                        isPlaying: false,
                        isLoadingTrack: false,
                        positionSec: 0,
                        lyricStatus: 'empty',
                        qualityLevels: [],
                        qualityProbing: false,
                        playVia: '',
                    });
                }
                set({
                    vipNotice: {
                        song,
                        platform: song.originSrc,
                        ...vipNoticeCopy(song.title, result),
                    },
                });
                return;
            }
            url = result.url;
        }

        const engine = getPickupAudioEngine();
        // 预载到 standby deck（不发声、旧声不断）
        const pre = await engine.preloadOnStandby(url);
        if (token !== playTokenSeq) {
            // 连点：旧 token 的 preloadOnStandby 回来 → 必须 cancelStandby()，否则 standby 被旧 URL 占住。
            // 用 cancelStandbyIfSrc 只清自己那份 URL，避免误伤新 token 已写入的预载。
            engine.cancelStandbyIfSrc(url);
            return;
        }
        if (!pre.ok) {
            clearPending();
            engine.cancelStandbyIfSrc(url);
            get().pushToast('暂无可用音源');
            return;
        }
        // 歌词解析放在淡化前：淡化一结束即可一次性提交（含 lyricData），避免「交接后 lyricStatus 还停在旧曲」
        let lyricData: LyricData | null = null;
        try {
            const lyricMod = await import('./pickupLyrics');
            lyricData = lyricMod.parseLyricPayload(result?.lyric);
        } catch { /* ignore */ }
        if (token !== playTokenSeq) {
            engine.cancelStandbyIfSrc(url);
            return;
        }
        await finishSwitchWithPreloaded(song, targetIndex, playlistName, source, token, qualityId, result, url, lyricData);
    };

    /** standby deck 已 canplay：300ms 交叉淡化 → 交换 deck → 一次性提交状态。 */
    const finishSwitchWithPreloaded = async (
        song: PickUpSong,
        targetIndex: number,
        playlistName: string,
        source: PickUpPlaySource,
        token: number,
        qualityId?: QualityId,
        result?: ResolvePlaybackResult | null,
        url?: string,
        preParsedLyric?: LyricData | null,
    ) => {
        const engine = getPickupAudioEngine();
        if (token !== playTokenSeq) {
            engine.cancelStandbyIfSrc(url || '');
            return;
        }
        // 若目标 deck 的 src 与预期 URL 不一致（被其它预载覆盖），放弃过渡走重取
        if (url && engine.peekStandbySrc() !== url) {
            clearPending();
            engine.cancelStandby();
            return;
        }
        const ok = await engine.crossfadeToStandby(CROSSFADE_MS);
        if (token !== playTokenSeq) {
            // 淡化被新的切换打断（abortCrossfade 已让 crossfade resolve(false) 且旧 deck 恢复主音量）；不再提交旧目标
            return;
        }
        if (!ok) {
            clearPending();
            get().pushToast('暂无可用音源');
            return;
        }
        await commitSwitch(song, targetIndex, playlistName, source, token, qualityId, result || null, preParsedLyric);
    };

    /** 交接完成：一次性提交 index/title/duration/lyric/quality 等状态（歌词跟随实际播放源）。 */
    const commitSwitch = async (
        song: PickUpSong,
        targetIndex: number,
        playlistName: string,
        source: PickUpPlaySource,
        token: number,
        qualityId?: QualityId,
        result?: ResolvePlaybackResult | null,
        preParsedLyric?: LyricData | null,
    ) => {
        clearSwitchHintTimer();
        const engine = getPickupAudioEngine();
        engine.setLoop(get().loopMode === 'one');
        const updatedSong: PickUpSong = {
            ...song,
            playSrc: (result?.playSrc || song.playSrc || song.originSrc) as PickUpSong['playSrc'],
            coverUrl: song.coverUrl || undefined,
        };
        // 随流歌词（resolve 返回的 lyric）：优先用淡化前已解析好的，缺省时现解析（缓存命中路径 result 为空 → 走异步补歌词）
        let lyricData: LyricData | null = preParsedLyric ?? null;
        if (lyricData === null && result?.lyric) {
            try {
                const lyricMod = await import('./pickupLyrics');
                lyricData = lyricMod.parseLyricPayload(result.lyric);
            } catch { /* ignore */ }
        }
        if (token !== playTokenSeq) return;
        const st = get();
        const queue = st.queue.map((q) => (q.uid === song.uid ? updatedSong : q));
        const idx = indexOfUid(queue, song.uid);
        const qId: QualityId = result?.quality === 'lossless' ? 'lossless' : (result?.quality === 'high' ? 'high' : 'standard');
        const qLabel = st.qualityLevels.find((l) => l.id === qId)?.label || QUALITY_LABELS[qId];
        const haveLevels = st.qualityLevels.length > 0;
        const measuredDur = engine.getDuration();
        set({
            queue,
            currentUid: song.uid,
            currentSongId: updatedSong.id,
            currentQueueIndex: idx >= 0 ? idx : targetIndex,
            currentPlaylistName: playlistName,
            playSource: source,
            durationSec: measuredDur > 0 ? measuredDur : (song.sec || 0),
            positionSec: 0,
            isPlaying: true,
            isLoadingTrack: false,
            pendingSwitch: null,
            switchingHint: false,
            switchingTargetName: '',
            switchingText: '',
            lyricData,
            activeLineIndex: -1,
            lyricStatus: lyricData ? 'ready' : 'loading',
            ...(result ? {
                quality: qLabel,
                playVia: result.via || (result.tier === 'free' ? 'free' : 'account'),
                playKbps: Number(result.bitrateKbps || 0),
                qualityProbing: true,
                ...(haveLevels ? {} : { qualityLevels: [{ id: qId, label: qLabel, kbps: Number(result.bitrateKbps || 0), format: result.audioFormat || '' }] }),
            } : {}),
        });
        syncFoliaPlayerState(true);
        if (result?.switched && updatedSong.playSrc) {
            get().pushToast(`已切换至${PLATFORMS[updatedSong.playSrc]?.name || updatedSong.playSrc}`);
        }
        // 歌词跟随实际播放源：随流歌词缺失时异步补齐（backfillLyricAsync 以 token 校验，连点不串曲）
        if (!lyricData) {
            void backfillLyricAsync(song, token, result?.lyricRef);
        }
        // 后台探测该曲可用音质档位（同旧逻辑）
        if (result) {
            void (async () => {
                try {
                    const qr = await pickupDataService.probeQualities(song);
                    if (token !== playTokenSeq) return;
                    const rawLevels: any[] = Array.isArray(qr?.levels) ? qr.levels : [];
                    const levels: QualityLevel[] = rawLevels.map((l: any) => ({ id: l.id as QualityId, label: String(l.label || QUALITY_LABELS[l.id as QualityId] || l.id), kbps: Number(l.kbps || 0), format: String(l.format || '') }));
                    const uniq: QualityLevel[] = [];
                    for (const id of QUALITY_ORDER) { const hit = levels.find((l) => l.id === id); if (hit) uniq.push(hit); }
                    if (uniq.length) set({ qualityLevels: uniq, qualityProbing: false });
                    else set({ qualityProbing: false });
                } catch {
                    if (token === playTokenSeq) set({ qualityProbing: false });
                }
            })();
        }
    };

    /**
     * 曲末自动预取：当 durationSec - positionSec < 12s 且 loopMode!=='one' 且队列>1 且无 pendingSwitch 时，
     * 后台 resolve 下一首并 preload 到 standby deck 缓存（TTL 30s）。不触碰当前曲目状态。
     */
    const maybePrefetchNext = () => {
        const s = get();
        if (s.pendingSwitch || s.isLoadingTrack) return;
        if (s.loopMode === 'one') return;
        if (!s.queue.length || s.queue.length <= 1) return;
        if (!s.currentUid) return;
        if (nextPrefetchInFlight) return;
        if (nextPrefetch && nextPrefetch.queueRef === s.queue && Date.now() - nextPrefetch.at < PREFETCH_TTL_MS) return;
        const nextIdx = computeNextIndex(s);
        if (nextIdx < 0 || nextIdx === s.currentQueueIndex) return;
        const next = s.queue[nextIdx];
        if (!next) return;
        const engine = getPickupAudioEngine();
        if (!engine.hasSource() || engine.isCrossfading()) return;
        const token = ++nextPrefetchToken;
        nextPrefetchInFlight = true;
        const queueRef = s.queue;
        void (async () => {
            try {
                const r = await pickupDataService.resolvePlayback(next, wantedQuality());
                if (token !== nextPrefetchToken) return;
                if (!r || !r.ok || !r.url) return;
                if (get().pendingSwitch || get().queue !== queueRef) return;
                const pre = await engine.preloadOnStandby(r.url);
                if (token !== nextPrefetchToken) {
                    // 预取期间被取消/切歌：若 standby 被这次预取占用则清掉
                    engine.cancelStandby();
                    return;
                }
                if (!pre.ok) return;
                nextPrefetch = { song: next, url: r.url, targetIndex: nextIdx, queueRef, playlistName: get().currentPlaylistName, at: Date.now() };
            } catch { /* 预取失败静默，曲终回退到正常 resolve */ }
            finally {
                if (token === nextPrefetchToken) nextPrefetchInFlight = false;
            }
        })();
    };

    /** 曲终续播：优先用曲末预取缓存（standby 已 canplay）直接交叉淡化 0 空窗；否则走正常 startSwitch。 */
    const onTrackEnded = () => {
        const s = get();
        if (s.loopMode === 'one') {
            // 单曲循环重播当前曲：不走过渡
            const engine = getPickupAudioEngine();
            engine.seek(0);
            void engine.tryPlay();
            return;
        }
        if (s.queue.length <= 1) {
            set({ isPlaying: false, positionSec: 0 });
            syncFoliaPlayerState(false);
            return;
        }
        const nextIdx = computeNextIndex(s);
        const next = s.queue[nextIdx];
        if (!next) return;
        const hit = nextPrefetch && nextPrefetch.song.uid === next.uid && nextPrefetch.queueRef === s.queue && Date.now() - nextPrefetch.at < PREFETCH_TTL_MS;
        const prefUrl = hit ? nextPrefetch!.url : undefined;
        nextPrefetch = null;
        nextPrefetchInFlight = false;
        nextPrefetchToken++;
        // 曲终续播 reason='auto'：不显示「正在切换」提示（用户没在等），但仍走淡化交接
        startSwitch(next, s.queue, { targetIndex: nextIdx, reason: 'auto', prefetchedUrl: prefUrl });
    };


const backfillLyricAsync = async (song: PickUpSong, token: number, lyricRef: PickUpSong['lyricRef'] | undefined) => {
    try {
        const l = await withTimeoutMs(pickupDataService.resolveLyric(song, lyricRef), 6000, null);
        if (token !== playTokenSeq) return;
        const lyricMod = await import('./pickupLyrics');
        let lyricData = lyricMod.parseLyricPayload(l as Parameters<typeof lyricMod.parseLyricPayload>[0]);
        if (!lyricData && token === playTokenSeq) {
            lyricData = await withTimeoutMs(lyricMod.fetchCrossSourceFallbackLyric(song), 4500, null);
        }
        if (token !== playTokenSeq || !lyricData) {
            if (token === playTokenSeq) set({ lyricStatus: get().lyricData ? get().lyricStatus : 'empty' });
            return;
        }
        const curT = getPickupAudioEngine().getLyricTime();
        const lines = lyricData.lines || [];
        let idx = -1;
        for (let i = 0; i < lines.length; i++) { if (lines[i].startTime <= curT) idx = i; else break; }
        set({ lyricData, activeLineIndex: idx, lyricStatus: 'ready' });
    } catch { /* ignore lyric backfill failure */ }
};

// VIP / 无版权 / 取流失败提示采用「纯前端文案映射」——
// 后端 playback.mjs 返回的 message 带「不会自动换歌、也不会用翻唱或 Live 版本顶替」
// 「已尝试免费通道（含会员曲）…」这类解释长句；这里按 result.code / result.vip 归一成
// 短标题 + 一句话正文并令 detail 为空。后端一行不改、不重建容器、不重启任何服务。
const vipNoticeCopy = (
    songTitle: string,
    result: { code?: string; vip?: boolean } | null | undefined,
): { title: string; message: string; detail: string; showLogin: boolean } => {
    const code = result?.code || '';
    const t = songTitle || '这首歌';
    if (code === 'subscription-required' || result?.vip === true) {
        return { title: '需要会员', message: `《${t}》暂无法播放完整版`, detail: '', showLogin: true };
    }
    if (code === 'auth-required') {
        return { title: '需要登录', message: `登录后可播放《${t}》完整版`, detail: '', showLogin: true };
    }
    if (code === 'network-error') {
        // 取流超时 / 网络类失败与登录无关：不给「登录{平台}」入口，只提示可重试
        return { title: '暂时无法播放', message: '网络超时或繁忙，请稍后重试', detail: '', showLogin: false };
    }
    if (code === 'not-playable') {
        return { title: '暂无音源', message: `《${t}》暂未找到可播版本`, detail: '', showLogin: true };
    }
    return { title: '暂时无法播放', message: `《${t}》暂时无法播放`, detail: '', showLogin: true };
};

const doResolveAndPlay = async (song: PickUpSong, token: number, startPosSec = 0, qualityId?: QualityId) => {
        set({ isLoadingTrack: true, lyricStatus: 'loading' });
        let lyricData: LyricData | null = null;
        try {
            const pref = qualityId || (safeGet(STORAGE_KEYS.qualityPref) as QualityId | null) || 'standard';
            const wanted = pref === 'high' || pref === 'lossless' ? pref : 'standard';
            const result = await pickupDataService.resolvePlayback(song, wanted);
            // 用户已经切了别的歌，丢弃迟到结果
            if (token !== playTokenSeq) return;
            if (!result || !result.ok || !result.url) {
                // ④ 拿不到完整流：明确提示需会员/无版权，绝不静默换歌
                getPickupAudioEngine().stopAndClear();
                syncFoliaPlayerState(false);
                set({
                    isPlaying: false,
                    isLoadingTrack: false,
                    positionSec: 0,
                    lyricStatus: 'empty',
                    qualityLevels: [],
                    qualityProbing: false,
                    playVia: '',
                    vipNotice: {
                        song,
                        platform: song.originSrc,
                        ...vipNoticeCopy(song.title, result),
                    },
                });
                return;
            }

            // 起播优先：拿到同源流 URL 立即加载播放，不被歌词或跨源词库查询阻塞（歌词异步补齐后按真实 currentTime 自动高亮）
            const lyricMod = await import('./pickupLyrics');
            lyricData = lyricMod.parseLyricPayload(result.lyric);
            if (token !== playTokenSeq) return;
            const updatedSong: PickUpSong = {
                ...song,
                playSrc: result.playSrc || song.originSrc,
                coverUrl: song.coverUrl || undefined,
            };
            const queue = get().queue.map((q) => (q.uid === song.uid ? updatedSong : q));
            const curIdx = queue.findIndex((q) => q.uid === song.uid);
            set({
                queue,
                currentUid: song.uid,
                currentSongId: updatedSong.id,
                currentQueueIndex: curIdx >= 0 ? curIdx : get().currentQueueIndex,
                lyricData,
                lyricStatus: lyricData ? 'ready' : 'loading',
                isLoadingTrack: false,
            });
            if (result.switched && updatedSong.playSrc) {
                get().pushToast(`已切换至${PLATFORMS[updatedSong.playSrc]?.name || updatedSong.playSrc}`);
            }
            // 如实标注实际来源通道与音质（免费通道 = 公共聚合/洛雪等免费可用通道给出的可播直链）
            const qId: QualityId = result.quality === 'lossless' ? 'lossless' : (result.quality === 'high' ? 'high' : 'standard');
            // 若后端音质探测已按真实码率给出档位标签（如 high 档实测 1647kbps FLAC 标为「无损」），按钮与提示沿用同一标签，避免菜单当前项勾选丢失
            const qLabel = get().qualityLevels.find((l) => l.id === qId)?.label || QUALITY_LABELS[qId];
            const haveLevels = get().qualityLevels.length > 0;
            set({
                quality: qLabel,
                playVia: result.via || (result.tier === 'free' ? 'free' : 'account'),
                playKbps: Number(result.bitrateKbps || 0),
                qualityProbing: true,
                ...(haveLevels ? {} : { qualityLevels: [{ id: qId, label: qLabel, kbps: Number(result.bitrateKbps || 0), format: result.audioFormat || '' }] }),
            });
            // 异步探测该曲实际可用音质档位（后端按 standard/high/lossless 各取一次流，用真实码率比较；
            // 只有 1 档时不显示切换按钮；切档后重新探测结果不变，不会把菜单收掉）
            void (async () => {
                try {
                    const qr = await pickupDataService.probeQualities(song);
                    if (token !== playTokenSeq) return;
                    const rawLevels: any[] = Array.isArray(qr?.levels) ? qr.levels : [];
                    const levels: QualityLevel[] = rawLevels.map((l: any) => ({ id: l.id as QualityId, label: String(l.label || QUALITY_LABELS[l.id as QualityId] || l.id), kbps: Number(l.kbps || 0), format: String(l.format || '') }));
                    const uniq: QualityLevel[] = [];
                    for (const id of QUALITY_ORDER) { const hit = levels.find((l) => l.id === id); if (hit) uniq.push(hit); }
                    if (uniq.length) set({ qualityLevels: uniq, qualityProbing: false });
                    else set({ qualityProbing: false });
                } catch {
                    if (token === playTokenSeq) set({ qualityProbing: false });
                }
            })();

            const engine = getPickupAudioEngine();
            engine.setLoop(get().loopMode === 'one');
            engine.loadSource(result.url, true);
            if (startPosSec > 0) engine.seek(startPosSec);

            if (!lyricData) {
                void backfillLyricAsync(song, token, result.lyricRef);
            }
        } catch (err) {
            if (token !== playTokenSeq) return;
            getPickupAudioEngine().stopAndClear();
            syncFoliaPlayerState(false);
            set({
                isPlaying: false,
                isLoadingTrack: false,
                lyricStatus: 'error',
                vipNotice: {
                    song,
                    platform: song.originSrc,
                    ...vipNoticeCopy(song.title, { code: 'network-error' }),
                },
            });
        }
    };

    return {
        theme: readInitialTheme(),
        route: initialRoute(),
        history: [],
        searchInput: initialRoute().name === 'search' ? (initialRoute() as { kw: string }).kw : '',
        exploreCat: params.get('cat') || '推荐',
        platform: initialPlat,
        loggedPlatforms: getLocalLoggedPlatforms(),
        verifiedPlatforms: [],
        profiles: pickupDataService.getStoredProfiles(),

        likedIds: localLikedIds(initialSongs),
        likedSongs: initialSongs,
        collectedPlaylists: readJson<Record<string, boolean>>(STORAGE_KEYS.collectedPlaylists, {}),
        collectedItems: readJson<Record<string, PickUpPlaylist>>(STORAGE_KEYS.collectedItems, {}),

        playerOpen: overlay === 'player' || overlay === 'immersive',
        immersiveOpen: overlay === 'immersive',
        queueOpen: false,
        loginOpen: flagsLogin,
        loginStep: (overlay === 'loginStep2' ? 2 : 1) as 1 | 2,
        loginPreferred: (['netease', 'qq', 'kugou', 'bodian'].includes(String(params.get('plat'))) ? params.get('plat') : null) as PlatformId | null,
        qrStatus: 'waiting',
        qrSession: null,
        qrChecking: false,
        shotMode: params.get('shot') === '1',

        queue: [],
        currentSongId: 0,
        currentQueueIndex: -1,
        currentPlaylistName: '静听此刻',
        playSource: { kind: 'none' },
        currentUid: '',
        isPlaying: false,
        isLoadingTrack: false,
        pendingSwitch: null,
        switchingHint: false,
        switchingTargetName: '',
        switchingText: '',
        positionSec: 0,
        durationSec: 0,
        quality: '标准',
        qualityLevels: [],
        qualityProbing: false,
        playVia: '',
        playKbps: 0,
        loopMode: 'all',
        volume: 72,
        lyricsFontLarge: false,

        lyricData: null,
        activeLineIndex: -1,
        lyricStatus: 'idle',

        homeData: null,
        homeLoading: false,
        homeError: '',
        exploreData: [],
        exploreLoading: false,
        chartsData: [],
        chartsPreviews: [],
        chartsLoading: false,
        playlistCache: {},
        playlistLoading: false,
        playlistError: '',
        libraryData: null,
        libraryLoading: false,
        libraryError: '',
        libraryErrorCode: '',
        likedFocusSeq: 0,
        playlistPlayPending: '',
        playlistPlayError: '',
        lyricAlign: readLyricAlign(),
        lyricFontScale: readLyricFontScale(),
        lyricFontStyle: readLyricFontStyle(),
        lyricOffsetMs: readLyricOffsetMs(),
        classicWordRotation: readClassicTuningLocal().enableWordRotation,
        classicWordSpacing: readClassicTuningLocal().wordSpacing,
        classicBreathing: readClassicTuningLocal().breathingFloatMultiplier,
        classicLegacyLayout: readClassicTuningLocal().useLegacyLayout,
        classicAvoidOverlap: readClassicTuningLocal().avoidOverlap,
        immersiveFontWeight: readImmersiveFontWeight(),
        immersiveAnimation: readImmersiveAnimation(),
        immersiveSubtitleMode: readImmersiveSubtitleMode(),
        immersiveGlow: readImmersiveGlow(),
        immersiveBgAnim: readImmersiveBool(STORAGE_KEYS.immersiveBgAnim, true),
        immersiveHarmony: readImmersiveBool(STORAGE_KEYS.immersiveHarmony, true),
        commentBubbles: readImmersiveBool(STORAGE_KEYS.commentBubbles, true),

        searchResult: null,
        searchLoading: false,
        searchError: '',

        toasts: [],
        vipNotice: null,

        setTheme: (t, opts) => {
            set({ theme: t });
            if (!opts?.silent) {
                safeSet(STORAGE_KEYS.theme, t);
                if (!get().shotMode) get().pushToast(`已切换为${t === 'dark' ? '深色' : '浅色'}主题`);
            }
        },
        cycleTheme: () => get().setTheme(get().theme === 'dark' ? 'light' : 'dark'),

        navigate: (r) => {
            const s = get();
            set({ route: r, history: [...s.history.slice(-19), s.route] });
            writeRouteUrl(r, 'push');
            if (r.name === 'search') {
                set({ searchInput: r.kw });
                void get().runSearch(r.kw, r.tab || 'song');
            } else if (r.name === 'artist' || r.name === 'albumFilter') {
                set({ libraryError: '' });
            } else if (r.name === 'explore') {
                set({ exploreCat: r.cat || '推荐' });
                void get().loadExplore();
            } else if (r.name === 'charts') {
                void get().loadCharts();
            } else if (r.name === 'playlist') {
                void get().loadPlaylistDetail(r.pid);
            } else if (r.name === 'library') {
                void get().loadLibrary();
            } else if (r.name === 'home') {
                if (!s.homeData || s.homeData.source !== (s.platform || 'netease')) void get().loadHome();
            }
        },
        handlePopState: () => {
            const r = initialRoute();
            set({ route: r });
            if (r.name === 'search') { set({ searchInput: r.kw }); void get().runSearch(r.kw, r.tab || 'song'); }
            else if (r.name === 'playlist') void get().loadPlaylistDetail(r.pid);
            else if (r.name === 'library') void get().loadLibrary();
            else if (r.name === 'explore') void get().loadExplore();
            else if (r.name === 'charts') void get().loadCharts();
        },
        goBack: () => {
            const h = get().history;
            if (!h.length) {
                set({ route: { name: 'home' } });
                writeRouteUrl({ name: 'home' }, 'replace');
                return;
            }
            const prev = h[h.length - 1];
            set({ route: prev, history: h.slice(0, -1) });
            writeRouteUrl(prev, 'replace');
            if (prev.name === 'playlist') void get().loadPlaylistDetail(prev.pid);
            else if (prev.name === 'library') void get().loadLibrary();
        },
        setSearchInput: (s) => set({ searchInput: s }),
        setExploreCat: (cat) => {
            set({ exploreCat: cat, route: { name: 'explore', cat } });
            void get().loadExplore();
        },
        doSearch: (kw, tab) => {
            const s = get();
            const word = (typeof kw === 'string' ? kw : s.searchInput).trim();
            if (!word) return;
            const effTab = tab || (s.route.name === 'search' ? (s.route.tab || 'song') : 'song');
            const r: PickUpRoute = { name: 'search', kw: word, tab: effTab };
            set({ searchInput: word, route: r });
            writeRouteUrl(r, 'push');
            void get().runSearch(word, effTab);
        },
        openPlaylist: (pid) => get().navigate({ name: 'playlist', pid }),
        openLibraryLiked: () => {
            // 「我喜欢的音乐」进入专用 focusLiked 视图（只渲染我喜欢区块、不整页滚动、scrollTop=0），URL 写 ?page=library&liked=1 刷新可还原
            const s = get();
            const r: PickUpRoute = { name: 'library', focusLiked: true };
            const history = s.route.name === 'library' && s.route.focusLiked ? s.history : [...s.history.slice(-19), s.route];
            set({ route: r, history, likedFocusSeq: s.likedFocusSeq + 1 });
            writeRouteUrl(r, 'push');
            if (s.platform) void get().loadLibrary();
        },
        openArtist: (name, platform, album) => {
            const cleanName = String(name || '').trim();
            if (!cleanName) return;
            // 跳转前先收起播放页，让结果页（歌手页）不再被播放页浮层遮挡
            get().closePlayer();
            get().navigate({ name: 'artist', nameStr: cleanName, platform: platform || '', album: album || undefined });
        },
        openAlbumFromSong: (song) => {
            const title = String(song?.album || '').trim();
            if (!title) return;
            const platform: PlatformId | '' = song.originSrc === 'qq' || song.originSrc === 'netease' ? song.originSrc : (song.playSrc || '');
            // 专辑有可用 albumId（网易/QQ，后端 playlist?id=al-ne:... / al-qq:... 支持详情）→ 直接跳已有详情页；
            // 无可用 albumId（酷狗/波点等）→ 跳按专辑筛选的聚合歌曲列表页
            let albumId = '';
            if (song.albumId) {
                const raw = String(song.albumId);
                if (/^al-(ne|qq):/.test(raw)) albumId = raw;
                else if (platform === 'netease' && /^\d+$/.test(raw)) albumId = `al-ne:${raw}`;
                else if (platform === 'qq' && /^[a-zA-Z0-9]+$/.test(raw) && !/^\d+$/.test(raw)) albumId = `al-qq:${raw}`;
            }
            // 跳转前先收起播放页
            get().closePlayer();
            if (albumId) {
                get().navigate({ name: 'playlist', pid: albumId });
            } else {
                get().navigate({ name: 'albumFilter', title, platform: platform || undefined });
            }
        },
        openPlaySource: (ps) => {
            if (!ps || ps.kind === 'none') return;
            // 跳转来源前先收起播放页（closePlayer 同时清 immersiveOpen / queueOpen 并在全屏时退出全屏）
            get().closePlayer();
            switch (ps.kind) {
                case 'playlist':
                    if (ps.pid) get().navigate({ name: 'playlist', pid: ps.pid });
                    break;
                case 'chart':
                    if (ps.pid) get().navigate({ name: 'playlist', pid: ps.pid });
                    break;
                case 'album': {
                    const platform: PlatformId | '' = ps.platform || '';
                    let albumId = '';
                    if (ps.albumId) {
                        const raw = String(ps.albumId);
                        if (/^al-(ne|qq):/.test(raw)) albumId = raw;
                        else if (platform === 'netease' && /^\d+$/.test(raw)) albumId = `al-ne:${raw}`;
                        else if (platform === 'qq' && /^[a-zA-Z0-9]+$/.test(raw) && !/^\d+$/.test(raw)) albumId = `al-qq:${raw}`;
                    }
                    if (albumId) get().navigate({ name: 'playlist', pid: albumId });
                    else get().navigate({ name: 'albumFilter', title: ps.title, platform: platform || undefined });
                    break;
                }
                case 'artist': {
                    const cleanName = String(ps.name || '').trim();
                    if (cleanName) get().navigate({ name: 'artist', nameStr: cleanName, platform: ps.platform || '', album: ps.album || undefined });
                    break;
                }
                case 'search':
                    if (ps.kw) get().navigate({ name: 'search', kw: ps.kw, tab: ps.tab });
                    break;
                case 'liked':
                    get().openLibraryLiked();
                    break;
                default:
                    break;
            }
        },

        shouldAutoLoginLater,
        openLogin: (prefer = null) => {
            clearQrTimer();
            qrSessionSeq++;
            set({ loginOpen: true, loginStep: 1, loginPreferred: prefer, qrStatus: 'waiting', qrSession: null });
            if (prefer && params.get('overlay') === 'loginStep2') {
                get().choosePlatformForQr(prefer);
            }
        },
        closeLogin: (remember = true) => {
            clearQrTimer();
            qrSessionSeq++;
            if (remember) safeSet(STORAGE_KEYS.loginPromptSeen, '1');
            set({ loginOpen: false, loginStep: 1, loginPreferred: null, qrStatus: 'waiting', qrSession: null });
        },
        choosePlatformForQr: (p) => {
            clearQrTimer();
            const seq = ++qrSessionSeq;
            set({ loginStep: 2, loginPreferred: p, qrStatus: 'waiting', qrSession: { platform: p, key: '', qrImg: '', appHint: PLATFORMS[p].qrAppHint, status: 'loading' } });
            pickupDataService.startQr(p).then((r) => {
                if (seq !== qrSessionSeq || get().loginPreferred !== p) return;
                if (!r || !r.ok || !r.key || !r.qrImg) {
                    set((s) => ({ qrSession: s.qrSession ? { ...s.qrSession, status: 'error', error: r?.message || '获取二维码失败，请点重试' } : s.qrSession }));
                    return;
                }
                set((s) => ({ qrSession: s.qrSession && s.qrSession.platform === p ? { ...s.qrSession, key: r.key!, qrImg: r.qrImg!, status: 'waiting', appHint: r.appHint || PLATFORMS[p].qrAppHint } : s.qrSession }));
                startQrPolling(p, r.key);
            }).catch(() => {
                if (seq === qrSessionSeq) {
                    set((s) => ({ qrSession: s.qrSession ? { ...s.qrSession, status: 'error', error: '网络请求失败，请点击重试' } : s.qrSession }));
                }
            });
        },
        backToPlatSelect: () => {
            clearQrTimer();
            qrSessionSeq++;
            set({ loginStep: 1, qrStatus: 'waiting', qrSession: null });
        },
        skipLogin: () => {
            clearQrTimer();
            qrSessionSeq++;
            safeSet(STORAGE_KEYS.loginPromptSeen, '1');
            set({ loginOpen: false, loginStep: 1, loginPreferred: null, qrSession: null });
        },
        confirmPreviewLogin: (p) => {
            // 第二段禁用假登录：入口转到真实扫码第二步
            get().choosePlatformForQr(p);
        },
        previewPlatformContent: (p) => {
            // 切换首页内容归属（只允许切到本浏览器已登录的平台；切 '' 回未登录公共归属）
            const s = get();
            if (p && !s.verifiedPlatforms.includes(p) && !s.loggedPlatforms.includes(p)) {
                get().pushToast(`请先扫码登录 ${PLATFORMS[p].name}`);
                get().openLogin(p);
                return;
            }
            writeActiveProviderLocal(p);
            set({ platform: p });
            void get().loadHome(true);
            void get().loadLibrary();
            get().pushToast(p ? `首页已切换为${PLATFORMS[p].name}` : '已切回未登录');
        },
        logoutOnePlatform: async (p) => {
            await pickupDataService.logoutPlatform(p);
            const localLogged = getLocalLoggedPlatforms();
            const verified = get().verifiedPlatforms.filter((x) => x !== p);
            const nextPlatform: PlatformId | '' = get().platform === p ? '' : get().platform;
            if (get().platform === p) {
                const otherVerified = verified[0] || '';
                writeActiveProviderLocal(otherVerified);
                set({ platform: otherVerified });
            }
            set({ loggedPlatforms: localLogged, verifiedPlatforms: verified, libraryData: null });
            void get().loadHome(true);
            get().pushToast(`已退出 ${PLATFORMS[p].name}（本机凭据已清除）`);
        },
        clearLocalAuthData: () => {
            clearQrTimer();
            qrSessionSeq++;
            void pickupDataService.clearAllLocalAuth();
            writeActiveProviderLocal('');
            set({
                platform: '',
                loggedPlatforms: [],
                verifiedPlatforms: [],
                profiles: {},
                libraryData: null,
                likedIds: [],
                likedSongs: [],
                collectedPlaylists: {},
                collectedItems: {},
                qrSession: null,
            });
            safeRemove(STORAGE_KEYS.likedIds);
            safeRemove(STORAGE_KEYS.likedSongs);
            safeRemove(STORAGE_KEYS.collectedPlaylists);
            safeRemove(STORAGE_KEYS.collectedItems);
            void get().loadHome(true);
            get().pushToast('已清除本机浏览器中的登录凭据与账号缓存');
        },
        refreshLoginVerification: async (makeActive) => {
            const localLogged = getLocalLoggedPlatforms();
            set({ loggedPlatforms: localLogged });
            if (!localLogged.length) {
                writeActiveProviderLocal('');
                set({ platform: '', verifiedPlatforms: [], profiles: {} });
                void get().loadHome(true);
                return;
            }
            const { verified, profiles } = await pickupDataService.verifyAllLocalLogins();
            const currentPlatform = get().platform;
            const nextActive: PlatformId | '' = makeActive !== undefined
                ? makeActive
                : (currentPlatform && verified.includes(currentPlatform) ? currentPlatform : (verified[0] || ''));
            writeActiveProviderLocal(nextActive);
            set({ verifiedPlatforms: verified, loggedPlatforms: localLogged, profiles: { ...get().profiles, ...profiles }, platform: nextActive });
            void get().loadHome(true);
        },

        toggleLike: (id) => {
            const s = get();
            const has = s.likedIds.includes(id);
            let nextSongs = s.likedSongs;
            if (!has) {
                // 在当前已加载的所有曲源里找完整曲目对象（队列、搜索结果、首页新歌/热歌/日推/榜单、排行榜预览、歌单缓存、曲库、当前播放曲）
                const h = s.homeData;
                const lib = s.libraryData;
                const candidates: Array<PickUpSong | undefined> = [
                    s.queue.find((x) => x.id === id),
                    s.searchResult?.songs.find((x) => x.id === id),
                    ...Object.values(s.playlistCache).map((x) => x.tracks.find((t) => t.id === id)),
                    ...(h?.hotSongs || []), ...(h?.newSongs || []), ...(h?.daily || []),
                    ...((h?.chartTracks || []).flat()),
                    ...(s.chartsPreviews || []).flat(),
                    ...(lib?.likedSongs || []), ...(lib?.dailySongs || []),
                    selectCurrentSong(s),
                ];
                const found = candidates.find((x) => x && x.id === id);
                if (found && !nextSongs.some((x) => x.id === id)) nextSongs = [found, ...nextSongs];
            } else {
                nextSongs = nextSongs.filter((x) => x.id !== id);
            }
            // likedIds 始终以存有完整曲对象的 nextSongs 为准，保证角标数与列表数一致
            const nextIds = nextSongs.map((x) => x.id);
            safeSet(STORAGE_KEYS.likedIds, JSON.stringify(nextIds));
            safeSet(STORAGE_KEYS.likedSongs, JSON.stringify(nextSongs));
            set({ likedIds: nextIds, likedSongs: nextSongs });
            if (!s.shotMode) get().pushToast(has ? '已取消喜欢' : '已加入「我喜欢的音乐」');
        },
        toggleCollectPlaylist: (pid) => {
            const s = get();
            const next = { ...s.collectedPlaylists, [pid]: !s.collectedPlaylists[pid] };
            const items = { ...s.collectedItems };
            const meta = s.playlistCache[pid]?.meta
                || s.homeData?.recommend.find((p) => p.id === pid)
                || s.exploreData.find((p) => p.id === pid)
                || s.chartsData.find((p) => p.id === pid);
            if (next[pid]) {
                if (meta) items[pid] = meta;
            } else {
                delete items[pid];
            }
            safeSet(STORAGE_KEYS.collectedPlaylists, JSON.stringify(next));
            safeSet(STORAGE_KEYS.collectedItems, JSON.stringify(items));
            set({ collectedPlaylists: next, collectedItems: items });
            if (!s.shotMode) get().pushToast(next[pid] ? '已收藏歌单' : '已取消收藏歌单');
        },
        isLikedSong: (song) => get().likedIds.includes(song.id),

        loadHome: async (force = false) => {
            const seq = ++homeTokenSeq;
            const s = get();
            const plat = s.platform && s.verifiedPlatforms.includes(s.platform) ? s.platform : '';
            set({ homeLoading: true, homeError: '' });
            try {
                const uid = (plat && s.profiles[plat]?.id) || '';
                const { data } = await pickupDataService.getHome(plat, plat ? [plat] : [], uid, force);
                if (seq !== homeTokenSeq) return;
                set({ homeData: data, homeLoading: false });
            } catch (e) {
                if (seq !== homeTokenSeq) return;
                // 有旧缓存先留着展示，否则如实报加载失败
                set((st) => ({ homeLoading: false, homeError: st.homeData ? '' : (e instanceof Error ? e.message : '首页加载失败，请重试') }));
            }
        },
        loadExplore: async () => {
            const s = get();
            const plat = s.platform && s.verifiedPlatforms.includes(s.platform) ? s.platform : '';
            const cat = s.exploreCat || '推荐';
            set({ exploreLoading: true });
            try {
                const list = await pickupDataService.getExplore(cat, plat, plat ? [plat] : []);
                if (get().exploreCat === cat) set({ exploreData: list, exploreLoading: false });
            } catch {
                set({ exploreLoading: false });
            }
        },
        loadCharts: async () => {
            const s = get();
            const plat = s.platform && s.verifiedPlatforms.includes(s.platform) ? s.platform : '';
            set({ chartsLoading: true });
            try {
                const r = await pickupDataService.getCharts(plat, plat ? [plat] : []);
                set({ chartsData: r.charts, chartsPreviews: r.previews, chartsLoading: false });
            } catch {
                set({ chartsLoading: false });
            }
        },
        loadPlaylistDetail: async (pid, force = false) => {
            if (!pid) return;
            if (!force && get().playlistCache[pid]) {
                set({ playlistLoading: false, playlistError: '' });
                return;
            }
            set({ playlistLoading: true, playlistError: '' });
            try {
                const detail = await pickupDataService.getPlaylistDetail(pid);
                set((s) => ({
                    playlistCache: { ...s.playlistCache, [pid]: detail },
                    playlistLoading: false,
                }));
            } catch (e) {
                set({ playlistLoading: false, playlistError: e instanceof Error ? e.message : '歌单加载失败' });
            }
        },
        loadLibrary: async () => {
            const p = get().platform;
            const seq = ++libraryTokenSeq;
            if (!p || (!get().verifiedPlatforms.includes(p) && !get().loggedPlatforms.includes(p))) {
                set({ libraryData: null, libraryLoading: false, libraryError: '', libraryErrorCode: '' });
                return;
            }
            set({ libraryLoading: true, libraryError: '', libraryErrorCode: '' });
            try {
                const d = await pickupDataService.getLibrary(p);
                if (seq !== libraryTokenSeq) return;
                set({ libraryData: { ...d, profile: d.profile as ProfileInfo | null }, libraryLoading: false });
                if (d.profile) {
                    set((s) => ({ profiles: { ...s.profiles, [p]: d.profile as ProfileInfo } }));
                }
                if (d.expired) {
                    // 凭据失效：从 verified 移除；波点额外提示登录已失效并引导重新扫码
                    set((s) => ({
                        verifiedPlatforms: s.verifiedPlatforms.filter((x) => x !== p),
                        platform: s.platform === p ? '' : s.platform,
                        libraryError: p === 'bodian' ? '波点登录已失效，请重新扫码' : '',
                        libraryErrorCode: p === 'bodian' ? 'session-expired' : '',
                    }));
                    writeActiveProviderLocal(get().platform);
                    if (p === 'bodian') {
                        get().pushToast('波点登录已失效，请重新扫码');
                        get().openLogin('bodian');
                    }
                }
            } catch (e) {
                if (seq !== libraryTokenSeq) return;
                if (e instanceof PickupSessionError) {
                    // 会话失效（-101 等）：不再吞成空歌单，保留原因展示，并从已验证列表移除、弹扫码窗引导重扫
                    set((s) => ({
                        libraryLoading: false,
                        libraryData: null,
                        libraryError: e.code === 'session-expired' ? '登录已失效，请重新扫码' : e.message,
                        libraryErrorCode: e.code,
                        verifiedPlatforms: s.verifiedPlatforms.filter((x) => x !== e.platform),
                        platform: s.platform === e.platform ? '' : s.platform,
                    }));
                    writeActiveProviderLocal(get().platform);
                    get().pushToast(e.code === 'session-expired' ? '波点登录已失效，请重新扫码' : e.message);
                    if (!get().loginOpen) {
                        get().openLogin(e.platform);
                        if (e.platform) get().choosePlatformForQr(e.platform);
                    }
                } else {
                    const msg = e instanceof Error ? e.message : '我的歌单加载失败';
                    set({ libraryLoading: false, libraryError: msg, libraryErrorCode: 'upstream-error' });
                }
            }
        },
        runSearch: async (kw, tab) => {
            const word = String(kw || '').trim();
            if (!word) return;
            const seq = ++searchTokenSeq;
            set({ searchLoading: true, searchError: '' });
            try {
                if (tab === 'song' || tab === 'artist') {
                    // 歌手搜索：上游契约只有 keyword（无 artist 维度），用聚合搜索结果按歌手名归一聚合出歌手候选（含平台徽章消歧）
                    const r = await pickupDataService.searchSongs(word);
                    if (seq !== searchTokenSeq) return;
                    set({ searchResult: { kw: word, tab, songs: r.items, playlists: [], albums: [], platforms: r.platforms }, searchLoading: false });
                } else if (tab === 'playlist') {
                    const list = await pickupDataService.searchPlaylists(word);
                    if (seq !== searchTokenSeq) return;
                    set({ searchResult: { kw: word, tab, songs: [], playlists: list, albums: [], platforms: [] }, searchLoading: false });
                } else {
                    const list = await pickupDataService.searchAlbums(word);
                    if (seq !== searchTokenSeq) return;
                    set({ searchResult: { kw: word, tab, songs: [], playlists: [], albums: list, platforms: [] }, searchLoading: false });
                }
            } catch (e) {
                if (seq !== searchTokenSeq) return;
                set({ searchLoading: false, searchError: e instanceof Error ? e.message : '搜索失败' });
            }
        },

        playSongAt: (song, list, openPage = false, playlistName, source) => {
            if (!song || !song.title) return;
            const s = get();
            // 点歌即预取（旧声不断、状态栏仍显示旧曲），canplay 后 300ms 交叉淡化再一次性提交；
            // 无活跃音源（首启/空队列）时 startSwitch 内部自动走老路径。
            // 特别：若目标就是当前正在播的那首（同 uid）且无 pendingSwitch → 不重复取流，直接从头重播（避免过渡到同一首）。
            if (s.currentUid === song.uid && !s.pendingSwitch && getPickupAudioEngine().hasSource()) {
                getPickupAudioEngine().seek(0);
                void getPickupAudioEngine().tryPlay();
                if (openPage) set({ playerOpen: true, immersiveOpen: false });
                return;
            }
            startSwitch(song, list && list.length ? list : [song], {
                targetIndex: undefined,
                openPage,
                playlistName: playlistName || s.currentPlaylistName || '正在播放',
                source,
            });
        },
        playSongs: (list, shuffle = false, source?: PickUpPlaySource) => {
            if (!list || !list.length) {
                // 只有调用方明确拿到「空曲目列表」才提示空歌单；加载失败走 playPlaylist 的独立错误分支
                get().pushToast('这个歌单还没有曲目');
                return;
            }
            const arr = list.map((x) => ({ ...x }));
            if (shuffle) {
                for (let i = arr.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [arr[i], arr[j]] = [arr[j], arr[i]];
                }
            }
            get().playSongAt(arr[0], arr, false, undefined, source);
        },
        playPlaylist: async (pid, shuffle = false) => {
            const s = get();
            if (!pid) return;
            const cached = s.playlistCache[pid];
            if (cached && cached.tracks && cached.tracks.length) {
                const list = cached.tracks;
                get().playSongs(shuffle ? [...list] : list, shuffle, { kind: 'playlist', pid, name: cached.meta?.name || pid });
                return;
            }
            // 歌单卡只有摘要没有曲目：先取详情拿到 tracks 再入队播放（此前直接传空数组导致「无曲目」）
            set({ playlistPlayPending: pid, playlistPlayError: '' });
            try {
                const detail = await pickupDataService.getPlaylistDetail(pid);
                const tracks = detail?.tracks || [];
                set((st) => ({ playlistCache: { ...st.playlistCache, [pid]: detail }, playlistPlayPending: '' }));
                if (!tracks.length) {
                    set({ playlistPlayError: 'empty' });
                    get().pushToast('这个歌单里确实还没有曲目');
                    return;
                }
                get().playSongs(shuffle ? [...tracks] : tracks, shuffle, { kind: 'playlist', pid, name: detail?.meta?.name || pid });
            } catch (e) {
                const msg = e instanceof Error ? e.message : '网络错误';
                set({ playlistPlayPending: '', playlistPlayError: msg });
                get().pushToast('歌单曲目加载失败，请稍后重试');
            }
        },
        togglePlay: () => {
            const engine = getPickupAudioEngine();
            // 双 deck 架构下读取当前活跃 deck 的方法，不再依赖单一 engine.el
            if (!get().currentUid || !engine.hasSource()) {
                // 尚未播放任何歌：播放当前首页热歌第一首（来源不可定位，保持 none）
                const hot = get().homeData?.hotSongs || get().homeData?.newSongs || [];
                if (hot.length) get().playSongs(hot);
                else get().pushToast('请先点选一首歌曲');
                return;
            }
            if (engine.isPaused() || engine.isEnded()) {
                void engine.tryPlay().then((ok) => {
                    if (!ok && get().isLoadingTrack === false) {
                        const s = get();
                        const cur = s.queue[s.currentQueueIndex];
                        if (cur) legacyPlay(cur, ++playTokenSeq, { startPosSec: engine.getCurrentTime() });
                    }
                });
            } else {
                engine.pause();
            }
        },
        nextSong: () => {
            const s = get();
            if (!s.queue.length) return;
            // 单曲循环：重播当前曲，不走过渡动画
            if (s.loopMode === 'one') {
                const engine = getPickupAudioEngine();
                if (engine.hasSource()) {
                    engine.seek(0);
                    void engine.tryPlay();
                    return;
                }
                const cur = s.queue[s.currentQueueIndex];
                if (cur) get().playSongAt(cur, s.queue, false, s.currentPlaylistName);
                return;
            }
            const nextIdx = s.loopMode === 'off' ? Math.floor(Math.random() * s.queue.length) : (s.currentQueueIndex + 1) % s.queue.length;
            const next = s.queue[nextIdx];
            if (!next) return;
            // 曲末预取缓存命中（同一队列、同一首、未过期）→ 跳过 resolve 直接用已预载 URL 交叉淡化
            const hit = nextPrefetch && nextPrefetch.song.uid === next.uid && nextPrefetch.queueRef === s.queue && Date.now() - nextPrefetch.at < PREFETCH_TTL_MS;
            const prefUrl = hit ? nextPrefetch!.url : undefined;
            startSwitch(next, s.queue, { targetIndex: nextIdx, reason: 'user', prefetchedUrl: prefUrl });
        },
        prevSong: () => {
            const s = get();
            if (!s.queue.length) return;
            if (enginePos() > 3) {
                get().seekTo(0);
                return;
            }
            const prevIdx = s.loopMode === 'off' ? Math.floor(Math.random() * s.queue.length) : (s.currentQueueIndex - 1 + s.queue.length) % s.queue.length;
            const prev = s.queue[prevIdx];
            if (prev) startSwitch(prev, s.queue, { targetIndex: prevIdx, reason: 'user' });
        },
        seekTo: (sec) => {
            const clamped = Math.max(0, Math.min(get().durationSec || sec || 0, sec));
            getPickupAudioEngine().seek(clamped);
            set({ positionSec: clamped });
        },
        setVolume: (v) => {
            const val = Math.max(0, Math.min(100, Math.round(v)));
            getPickupAudioEngine().setVolumePercent(val);
            syncFoliaVolume(val);
            set({ volume: val });
        },
        toggleMute: () => get().setVolume(get().volume === 0 ? 72 : 0),
        selectQuality: async (id) => {
            const s = get();
            const level = s.qualityLevels.find((l) => l.id === id);
            if (!level) return;
            const cur = s.queue[s.currentQueueIndex];
            if (!cur) return;
            const label = level.label || QUALITY_LABELS[id] || id;
            set({ quality: label });
            try { safeSet(STORAGE_KEYS.qualityPref, id); } catch { /* ignore */ }
            get().pushToast(`已切换音质：${label}`);
            // 同曲换音质：直接切换音源重新加载，不触发交叉淡化过渡
            clearPending();
            getPickupAudioEngine().cancelStandby();
            const token = ++playTokenSeq;
            await doResolveAndPlay(cur, token, 0, id);
        },
        setLyricAlign: (a) => {
            safeSet(STORAGE_KEYS.lyricAlign, a);
            set({ lyricAlign: a });
        },
        setLyricFontScale: (v) => {
            const next = Math.min(1.3, Math.max(0.85, Math.round(v * 100) / 100));
            safeSet(STORAGE_KEYS.lyricFontScale, String(next));
            set({ lyricFontScale: next });
        },
        setLyricFontStyle: (st) => {
            safeSet(STORAGE_KEYS.lyricFontStyle, st);
            set({ lyricFontStyle: st });
        },
        setLyricOffsetMs: (ms) => {
            const clamped = Math.min(LYRIC_OFFSET_LIMIT_MS, Math.max(-LYRIC_OFFSET_LIMIT_MS, Math.round(ms / LYRIC_OFFSET_STEP_MS) * LYRIC_OFFSET_STEP_MS));
            safeSet(STORAGE_KEYS.lyricOffsetMs, String(clamped));
            set({ lyricOffsetMs: clamped });
            getPickupAudioEngine().setLyricOffsetMs(clamped);
        },
        adjustLyricOffset: (deltaMs) => {
            get().setLyricOffsetMs(get().lyricOffsetMs + deltaMs);
        },
        resetLyricOffset: () => get().setLyricOffsetMs(0),
        setClassicTuning: (patch) => {
            const cur = readClassicTuningLocal();
            const next = {
                enableWordRotation: patch.enableWordRotation ?? cur.enableWordRotation,
                wordSpacing: typeof patch.wordSpacing === 'number' ? Math.min(2, Math.max(0, patch.wordSpacing)) : cur.wordSpacing,
                breathingFloatMultiplier: typeof patch.breathingFloatMultiplier === 'number' ? Math.min(2, Math.max(0, patch.breathingFloatMultiplier)) : cur.breathingFloatMultiplier,
                useLegacyLayout: patch.useLegacyLayout ?? cur.useLegacyLayout,
                avoidOverlap: patch.avoidOverlap ?? cur.avoidOverlap,
            };
            safeSet(STORAGE_KEYS.classicTuning, JSON.stringify(next));
            set({
                classicWordRotation: next.enableWordRotation,
                classicWordSpacing: next.wordSpacing,
                classicBreathing: next.breathingFloatMultiplier,
                classicLegacyLayout: next.useLegacyLayout,
                classicAvoidOverlap: next.avoidOverlap,
            });
        },
        resetClassicTuning: () => {
            const d = { enableWordRotation: true, wordSpacing: 0.7, breathingFloatMultiplier: 1, useLegacyLayout: false, avoidOverlap: false };
            safeSet(STORAGE_KEYS.classicTuning, JSON.stringify(d));
            set({
                classicWordRotation: d.enableWordRotation,
                classicWordSpacing: d.wordSpacing,
                classicBreathing: d.breathingFloatMultiplier,
                classicLegacyLayout: d.useLegacyLayout,
                classicAvoidOverlap: d.avoidOverlap,
            });
        },
        /* ── 沉浸层可调项 setter 实现 ── */
        setImmersiveFontWeight: (w) => {
            const v: ImmersiveFontWeight = w === 500 || w === 600 ? w : 700;
            safeSet(STORAGE_KEYS.immersiveFontWeight, String(v));
            set({ immersiveFontWeight: v });
        },
        setImmersiveAnimation: (a) => {
            const v: ImmersiveAnimation = a === 'calm' || a === 'normal' || a === 'chaotic' ? a : 'auto';
            safeSet(STORAGE_KEYS.immersiveAnimation, v);
            set({ immersiveAnimation: v });
        },
        setImmersiveSubtitleMode: (m) => {
            const v: ImmersiveSubtitleMode = m === 'translationNext' || m === 'off' ? m : 'translation';
            safeSet(STORAGE_KEYS.immersiveSubtitleMode, v);
            set({ immersiveSubtitleMode: v });
        },
        setImmersiveGlow: (g) => {
            const v: ImmersiveGlow = g === 35 || g === 75 ? g : 50;
            safeSet(STORAGE_KEYS.immersiveGlow, String(v));
            set({ immersiveGlow: v });
        },
        setImmersiveBgAnim: (on) => {
            safeSet(STORAGE_KEYS.immersiveBgAnim, on ? '1' : '0');
            set({ immersiveBgAnim: on });
        },
        setImmersiveHarmony: (on) => {
            safeSet(STORAGE_KEYS.immersiveHarmony, on ? '1' : '0');
            set({ immersiveHarmony: on });
        },
        setCommentBubbles: (on) => {
            safeSet(STORAGE_KEYS.commentBubbles, on ? '1' : '0');
            set({ commentBubbles: on });
        },
        resetImmersivePrefs: () => {
            safeSet(STORAGE_KEYS.immersiveFontWeight, '700');
            safeSet(STORAGE_KEYS.immersiveAnimation, 'auto');
            safeSet(STORAGE_KEYS.immersiveSubtitleMode, 'translation');
            safeSet(STORAGE_KEYS.immersiveGlow, '50');
            safeSet(STORAGE_KEYS.immersiveBgAnim, '1');
            safeSet(STORAGE_KEYS.immersiveHarmony, '1');
            set({
                immersiveFontWeight: 700,
                immersiveAnimation: 'auto',
                immersiveSubtitleMode: 'translation',
                immersiveGlow: 50,
                immersiveBgAnim: true,
                immersiveHarmony: true,
            });
        },
        cycleLoopMode: () => {
            const order: Array<'all' | 'one' | 'off'> = ['all', 'one', 'off'];
            const next = order[(order.indexOf(get().loopMode) + 1) % order.length];
            getPickupAudioEngine().setLoop(next === 'one');
            set({ loopMode: next });
            const label = next === 'all' ? '列表循环' : next === 'one' ? '单曲循环' : '随机播放';
            if (!get().shotMode) get().pushToast(`播放模式：${label}`);
        },

        openPlayer: () => set({ playerOpen: true, immersiveOpen: false }),
        closePlayer: () => {
            if (typeof document !== 'undefined' && document.fullscreenElement && document.exitFullscreen) {
                void document.exitFullscreen().catch(() => {});
            }
            set({ playerOpen: false, immersiveOpen: false, queueOpen: false });
        },
        openImmersive: () => set({ playerOpen: true, immersiveOpen: true, queueOpen: false }),
        closeImmersive: () => {
            if (typeof document !== 'undefined' && document.fullscreenElement && document.exitFullscreen) {
                void document.exitFullscreen().catch(() => {});
            }
            set({ immersiveOpen: false });
        },
        setQueueOpen: (open) => set({ queueOpen: open }),
        playFromQueue: (index) => {
            const s = get();
            const song = s.queue[index];
            if (!song) return;
            if (s.currentUid === song.uid && !s.pendingSwitch && getPickupAudioEngine().hasSource()) {
                getPickupAudioEngine().seek(0);
                void getPickupAudioEngine().tryPlay();
                return;
            }
            startSwitch(song, s.queue, { targetIndex: index, reason: 'user' });
        },
        shuffleQueue: () => {
            const s = get();
            if (s.queue.length <= 1) return;
            const cur = s.queue[s.currentQueueIndex];
            const rest = s.queue.filter((_, i) => i !== s.currentQueueIndex);
            for (let i = rest.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [rest[i], rest[j]] = [rest[j], rest[i]];
            }
            set({ queue: cur ? [cur, ...rest] : rest, currentQueueIndex: cur ? 0 : -1 });
        },
        clearQueue: () => {
            const s = get();
            const cur = s.queue[s.currentQueueIndex];
            if (cur) set({ queue: [cur], currentQueueIndex: 0 });
        },
        toggleLyricFontSize: () => set({ lyricsFontLarge: !get().lyricsFontLarge }),

        pushToast: (text) => {
            if (get().shotMode || !text) return;
            const id = toastSeq++;
            set((s) => ({ toasts: [...s.toasts.filter((t) => t.text !== text).slice(-2), { id, text }] }));
            window.setTimeout(() => get().dismissToast(id), 2800);
        },
        dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
        dismissVipNotice: () => set({ vipNotice: null }),

        __bindAudioEngine: () => {
            const engine = getPickupAudioEngine();
            engine.setLyricOffsetMs(get().lyricOffsetMs);
            if (engineBound) return;
            engineBound = true;
            engine.setHandlers({
                onPlayStateChange: (playing) => {
                    if (get().isPlaying !== playing) set({ isPlaying: playing });
                    syncFoliaPlayerState(playing);
                },
                onLoadedMetadata: (dur) => {
                    if (dur > 0) set({ durationSec: dur });
                },
                onTimeUpdate: (pos, dur) => {
                    set((s) => ({
                        positionSec: pos,
                        durationSec: dur > 0 ? dur : s.durationSec,
                    }));
                    // 曲末前约 12s 自动预取下一首（后台 resolve + preload 到 standby deck，不触碰当前曲目状态）
                    const st = get();
                    if (!st.pendingSwitch && st.durationSec > 0 && st.durationSec - pos <= PREFETCH_BEFORE_END_SEC && st.durationSec - pos > 0.2) {
                        maybePrefetchNext();
                    }
                },
                onEnded: () => {
                    onTrackEnded();
                },
                onError: () => {
                    const s = get();
                    // 播放流中途失败：如实告知，不切别的歌顶替
                    const cur = s.queue[s.currentQueueIndex];
                    if (cur && s.currentUid) {
                        set({ isPlaying: false, isLoadingTrack: false });
                        get().pushToast('当前音频流加载失败，可点击播放重试');
                    }
                },
            });
        },
        __setLyricsState: (data, idx, status) => set({ lyricData: data, activeLineIndex: idx, lyricStatus: status }),
        __setActiveLineIndex: (idx) => {
            if (get().activeLineIndex !== idx) set({ activeLineIndex: idx });
        },
    };
});

function enginePos(): number {
    return getPickupAudioEngine().getCurrentTime();
}

export const selectCurrentSong = (s: PickUpStoreState): PickUpSong => {
    const idx = s.currentQueueIndex;
    if (idx >= 0 && idx < s.queue.length) {
        const inQueue = s.queue[idx];
        if (inQueue && (!s.currentUid || inQueue.uid === s.currentUid)) return inQueue;
    }
    if (s.currentUid) {
        const byUid = s.queue.find((x) => x.uid === s.currentUid);
        if (byUid) return byUid;
    }
    // 切换歌单点歌预取期间，旧曲已不在新队列里 → 用 pendingSwitch.keepSong 保持标题/封面/歌手仍是旧曲
    if (s.pendingSwitch?.keepSong) return s.pendingSwitch.keepSong;
    return defaultEmptySong();
};

export const getFallbackMeta = fallbackPlaylistMeta;
export { PLATFORMS };
