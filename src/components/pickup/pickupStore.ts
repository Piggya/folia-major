// src/components/pickup/pickupStore.ts
// PickUp 新壳的界面状态与本机偏好存储。
// 存储边界遵循规范 §12：
// - localStorage 只保存主题、首访弹窗记忆、本机喜欢/收藏歌单、当前预览归属平台；
// - 账号令牌键名预留为 online_provider:<id>:cookie 等（§12.2），第二段扫码确认后只写浏览器 localStorage；
// - 不在前端或服务端做任何落盘以外的持久化；不写 demo 专用前缀污染正式键名（正式键：folia_login_prompt_seen、active_online_provider_id、pickup_liked_song_ids、pickup_collected_playlists、pickup_theme_mode）。

import { create } from 'zustand';
import type { PickUpRoute, PickUpSong, PlatformId, SearchTab } from './pickupTypes';
import { getPlaylistSongs, SONG_POOL } from './pickupMockData';

export type PickupThemeMode = 'dark' | 'light';

export const STORAGE_KEYS = {
    theme: 'pickup_theme_mode',
    loginPromptSeen: 'folia_login_prompt_seen',
    activeProvider: 'active_online_provider_id',
    likedIds: 'pickup_liked_song_ids',
    collectedPlaylists: 'pickup_collected_playlists',
    previewSessionPrefix: 'pickup_local_preview_session:',
} as const;

const safeGet = (key: string): string | null => {
    try { return localStorage.getItem(key); } catch { return null; }
};
const safeSet = (key: string, value: string): void => {
    try { localStorage.setItem(key, value); } catch { /* private mode: memory only */ }
};
const safeRemove = (key: string): void => {
    try { localStorage.removeItem(key); } catch { /* ignore */ }
};

const readInitialTheme = (): PickupThemeMode => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get('theme');
    if (q === 'light' || q === 'dark') return q;
    const saved = safeGet(STORAGE_KEYS.theme);
    if (saved === 'light' || saved === 'dark') return saved;
    return 'dark';
};

const readInitialPlatform = (): PlatformId | '' => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get('plat');
    if (q === 'netease' || q === 'qq' || q === 'kugou' || q === 'bodian') return q;
    const saved = safeGet(STORAGE_KEYS.activeProvider);
    if (saved === 'netease' || saved === 'qq' || saved === 'kugou' || saved === 'bodian') return saved;
    return '';
};

const readJson = <T,>(key: string, fallback: T): T => {
    try {
        const raw = safeGet(key);
        return raw ? JSON.parse(raw) as T : fallback;
    } catch {
        return fallback;
    }
};

const shouldAutoOpenLogin = (): boolean => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('shot') === '1' || params.get('page') || params.get('overlay')) return false;
    if (params.get('login') === '1') return true;
    if (params.get('fresh') === '1') return true;
    return safeGet(STORAGE_KEYS.loginPromptSeen) !== '1';
};

export interface PickUpStoreState {
    theme: PickupThemeMode;
    route: PickUpRoute;
    history: PickUpRoute[];
    searchInput: string;
    exploreCat: string;
    platform: PlatformId | '';
    loggedPlatforms: PlatformId[];
    likedIds: number[];
    collectedPlaylists: Record<string, boolean>;

    playerOpen: boolean;
    immersiveOpen: boolean;
    queueOpen: boolean;
    loginOpen: boolean;
    loginStep: 1 | 2;
    loginPreferred: PlatformId | null;
    qrStatus: 'waiting' | 'scanned';
    shotMode: boolean;

    queue: PickUpSong[];
    currentSongId: number;
    currentQueueIndex: number;
    currentPlaylistName: string;
    isPlaying: boolean;
    positionSec: number;
    durationSec: number;
    quality: string;
    loopMode: 'all' | 'one' | 'off';
    volume: number;
    lyricsFontLarge: boolean;

    toasts: Array<{ id: number; text: string; icon?: string }>;
    vipNotice: { song: PickUpSong; platform: PlatformId } | null;

    setTheme: (t: PickupThemeMode, opts?: { silent?: boolean }) => void;
    cycleTheme: () => void;
    navigate: (r: PickUpRoute) => void;
    goBack: () => void;
    setSearchInput: (s: string) => void;
    setExploreCat: (cat: string) => void;
    doSearch: (kw?: string, tab?: SearchTab) => void;
    openPlaylist: (pid: string) => void;
    openLibraryLiked: () => void;

    openLogin: (prefer?: PlatformId | null) => void;
    closeLogin: (remember?: boolean) => void;
    choosePlatformForQr: (p: PlatformId) => void;
    backToPlatSelect: () => void;
    skipLogin: () => void;
    /** 仅第一段界面预览用：第二段替换为真实扫码状态机回调（成功时写 §12.2 凭据键）。 */
    confirmPreviewLogin: (p: PlatformId) => void;
    previewPlatformContent: (p: PlatformId | '') => void;
    clearLocalAuthData: () => void;

    toggleLike: (id: number) => void;
    toggleCollectPlaylist: (pid: string) => void;

    playSongAt: (song: PickUpSong, list: PickUpSong[], openPage?: boolean, playlistName?: string) => void;
    playSongs: (list: PickUpSong[], shuffle?: boolean) => void;
    togglePlay: () => void;
    nextSong: () => void;
    prevSong: () => void;
    seekTo: (sec: number) => void;
    setVolume: (v: number) => void;
    toggleMute: () => void;
    cycleQuality: () => void;
    cycleLoopMode: () => void;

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
}

let toastSeq = 1;

const initialRoute = (): PickUpRoute => {
    const params = new URLSearchParams(window.location.search);
    const page = params.get('page');
    if (page === 'playlist') return { name: 'playlist', pid: params.get('pid') || 'p1' };
    if (page === 'search') return { name: 'search', kw: params.get('kw') || '周杰伦', tab: 'song' };
    if (page === 'explore') return { name: 'explore' };
    if (page === 'charts') return { name: 'charts' };
    if (page === 'library') return { name: 'library' };
    return { name: 'home' };
};

const initialOverlayFlags = () => {
    const params = new URLSearchParams(window.location.search);
    const overlay = params.get('overlay');
    return {
        playerOpen: overlay === 'player' || overlay === 'immersive',
        immersiveOpen: overlay === 'immersive',
        loginOpen: overlay === 'login' || overlay === 'loginStep2' || shouldAutoOpenLogin(),
        loginStep: (overlay === 'loginStep2' ? 2 : 1) as 1 | 2,
        loginPreferred: ((): PlatformId | null => {
            const p = params.get('plat');
            return p === 'netease' || p === 'qq' || p === 'kugou' || p === 'bodian' ? p : null;
        })(),
    };
};

const initialLiked = (): number[] => {
    const params = new URLSearchParams(window.location.search);
    const saved = readJson<number[] | null>(STORAGE_KEYS.likedIds, null);
    if (params.get('shot') === '1' && params.get('liked') === 'default') return [101, 102, 106, 107, 109];
    return Array.isArray(saved) ? saved : [101, 102, 106, 107, 109];
};

export const usePickUpStore = create<PickUpStoreState>((set, get) => {
    const flags = initialOverlayFlags();
    const initialSong = SONG_POOL[0];
    return {
        theme: readInitialTheme(),
        route: initialRoute(),
        history: [],
        searchInput: initialRoute().name === 'search' ? (initialRoute() as { kw: string }).kw : '',
        exploreCat: '推荐',
        platform: readInitialPlatform(),
        loggedPlatforms: (() => { const p = readInitialPlatform(); return p ? [p] : []; })(),
        likedIds: initialLiked(),
        collectedPlaylists: readJson<Record<string, boolean>>(STORAGE_KEYS.collectedPlaylists, {}),

        playerOpen: flags.playerOpen,
        immersiveOpen: flags.immersiveOpen,
        queueOpen: false,
        loginOpen: flags.loginOpen,
        loginStep: flags.loginStep,
        loginPreferred: flags.loginPreferred,
        qrStatus: 'waiting',
        shotMode: new URLSearchParams(window.location.search).get('shot') === '1',

        queue: getPlaylistSongs('p1'),
        currentSongId: initialSong.id,
        currentQueueIndex: 0,
        currentPlaylistName: '每日推荐',
        isPlaying: true,
        positionSec: 65,
        durationSec: initialSong.sec,
        quality: 'SQ',
        loopMode: 'all',
        volume: 72,
        lyricsFontLarge: false,

        toasts: [],
        vipNotice: null,

        setTheme: (t, opts) => {
            set({ theme: t });
            if (opts?.silent) {
                // URL theme= 参数按 §7.6 不覆盖本地偏好
            } else {
                safeSet(STORAGE_KEYS.theme, t);
                if (!get().shotMode) get().pushToast(`已切换为${t === 'dark' ? '深色' : '浅色'}主题`);
            }
        },
        cycleTheme: () => get().setTheme(get().theme === 'dark' ? 'light' : 'dark'),

        navigate: (r) => {
            const s = get();
            set({ route: r, history: [...s.history.slice(-19), s.route] });
            if (r.name === 'search') set({ searchInput: r.kw });
        },
        goBack: () => {
            const h = get().history;
            if (h.length === 0) { set({ route: { name: 'home' } }); return; }
            const prev = h[h.length - 1];
            set({ route: prev, history: h.slice(0, -1) });
        },
        setSearchInput: (s) => set({ searchInput: s }),
        setExploreCat: (cat) => set({ exploreCat: cat, route: { name: 'explore', cat } }),
        doSearch: (kw, tab = 'song') => {
            const s = get();
            const word = (typeof kw === 'string' ? kw : s.searchInput).trim() || '周杰伦';
            set({ searchInput: word, route: { name: 'search', kw: word, tab } });
        },
        openPlaylist: (pid) => get().navigate({ name: 'playlist', pid }),
        openLibraryLiked: () => get().navigate({ name: 'library', focusLiked: true }),

        openLogin: (prefer = null) => set({ loginOpen: true, loginStep: 1, loginPreferred: prefer, qrStatus: 'waiting' }),
        closeLogin: (remember = true) => {
            if (remember) safeSet(STORAGE_KEYS.loginPromptSeen, '1');
            set({ loginOpen: false, loginStep: 1, loginPreferred: null });
        },
        choosePlatformForQr: (p) => set({ loginStep: 2, loginPreferred: p, qrStatus: 'waiting' }),
        backToPlatSelect: () => set({ loginStep: 1, qrStatus: 'waiting' }),
        skipLogin: () => {
            safeSet(STORAGE_KEYS.loginPromptSeen, '1');
            set({ loginOpen: false, loginStep: 1, loginPreferred: null });
        },
        confirmPreviewLogin: (p) => {
            const s = get();
            safeSet(STORAGE_KEYS.loginPromptSeen, '1');
            safeSet(STORAGE_KEYS.activeProvider, p);
            // 预留 localStorage 凭据键位（§12.2），第一段不写真实平台 Cookie；真实凭据只进本浏览器。
            if (!safeGet(`online_provider:${p}:preview_bound`)) safeSet(`online_provider:${p}:preview_bound`, String(Date.now()));
            const logged = Array.from(new Set([...s.loggedPlatforms, p]));
            set({
                platform: p,
                loggedPlatforms: logged,
                loginOpen: false,
                loginStep: 1,
                loginPreferred: null,
                qrStatus: 'waiting',
            });
            if (!s.shotMode) get().pushToast(`已登录 ${p === 'netease' ? '网易云音乐' : p === 'qq' ? 'QQ音乐' : p === 'kugou' ? '酷狗音乐' : '波点音乐'}（预览态，仅保存在本机浏览器）`);
        },
        previewPlatformContent: (p) => {
            const s = get();
            if (p) safeSet(STORAGE_KEYS.activeProvider, p);
            else safeRemove(STORAGE_KEYS.activeProvider);
            set({ platform: p, loggedPlatforms: p && !s.loggedPlatforms.includes(p) ? [...s.loggedPlatforms, p] : s.loggedPlatforms });
            if (!s.shotMode) get().pushToast(p ? `首页内容归属已切换预览：${p}` : '已切换为未登录状态');
        },
        clearLocalAuthData: () => {
            try {
                Object.keys(localStorage).forEach(k => {
                    if (k.startsWith('online_provider:') || k === STORAGE_KEYS.activeProvider || k === STORAGE_KEYS.loginPromptSeen || k === STORAGE_KEYS.likedIds || k === STORAGE_KEYS.collectedPlaylists || k.startsWith('pickup_local_preview_session:')) {
                        localStorage.removeItem(k);
                    }
                });
            } catch { /* ignore */ }
            set({ platform: '', loggedPlatforms: [], likedIds: [], collectedPlaylists: {} });
            if (!get().shotMode) get().pushToast('已清除本机浏览器中的令牌、Cookie、歌单缓存与收藏缓存');
        },

        toggleLike: (id) => {
            const s = get();
            const has = s.likedIds.includes(id);
            const next = has ? s.likedIds.filter(x => x !== id) : [...s.likedIds, id];
            safeSet(STORAGE_KEYS.likedIds, JSON.stringify(next));
            set({ likedIds: next });
            if (!s.shotMode) get().pushToast(has ? '已取消喜欢' : '已加入「我喜欢的音乐」（保存于本机浏览器）');
        },
        toggleCollectPlaylist: (pid) => {
            const s = get();
            const next = { ...s.collectedPlaylists, [pid]: !s.collectedPlaylists[pid] };
            safeSet(STORAGE_KEYS.collectedPlaylists, JSON.stringify(next));
            set({ collectedPlaylists: next });
            if (!s.shotMode) get().pushToast(next[pid] ? '已加入「我收藏的歌单」（存于本机浏览器）' : '已取消收藏歌单');
        },

        playSongAt: (song, list, openPage = false, playlistName) => {
            const s = get();
            const queue = list && list.length ? list : [song];
            let idx = queue.findIndex(x => x.id === song.id);
            if (idx < 0) { queue.unshift(song); idx = 0; }
            // 第一段占位：VIP 未登录时弹琥珀金权益提示卡，同时播放 30s 试听预览演示（不触网）
            if (song.tag === 'vip' && !s.platform) {
                set({ vipNotice: { song, platform: song.originSrc } });
            } else {
                set({ vipNotice: null });
            }
            set({
                queue,
                currentSongId: song.id,
                currentQueueIndex: idx,
                currentPlaylistName: playlistName || s.currentPlaylistName || '正在播放',
                durationSec: song.sec,
                positionSec: 0,
                isPlaying: true,
                ...(openPage ? { playerOpen: true, immersiveOpen: false } : {}),
            });
        },
        playSongs: (list, shuffle = false) => {
            if (!list.length) return;
            const arr = list.map(x => ({ ...x }));
            if (shuffle) {
                for (let i = arr.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [arr[i], arr[j]] = [arr[j], arr[i]];
                }
            }
            get().playSongAt(arr[0], arr, false);
        },
        togglePlay: () => set({ isPlaying: !get().isPlaying }),
        nextSong: () => {
            const s = get();
            if (!s.queue.length) return;
            const nextIdx = s.loopMode === 'one' ? s.currentQueueIndex : (s.currentQueueIndex + 1) % s.queue.length;
            const next = s.queue[nextIdx];
            set({ currentQueueIndex: nextIdx, currentSongId: next.id, durationSec: next.sec, positionSec: 0, isPlaying: true });
        },
        prevSong: () => {
            const s = get();
            if (!s.queue.length) return;
            if (s.positionSec > 3) { set({ positionSec: 0 }); return; }
            const prevIdx = (s.currentQueueIndex - 1 + s.queue.length) % s.queue.length;
            const prev = s.queue[prevIdx];
            set({ currentQueueIndex: prevIdx, currentSongId: prev.id, durationSec: prev.sec, positionSec: 0, isPlaying: true });
        },
        seekTo: (sec) => set({ positionSec: Math.max(0, Math.min(get().durationSec || 1, sec)) }),
        setVolume: (v) => set({ volume: Math.max(0, Math.min(100, Math.round(v))) }),
        toggleMute: () => set({ volume: get().volume === 0 ? 72 : 0 }),
        cycleQuality: () => {
            const order = ['SQ', 'Hi-Res', '标准'];
            const next = order[(order.indexOf(get().quality) + 1) % order.length];
            set({ quality: next });
            if (!get().shotMode) get().pushToast(`音质已切换为 ${next}`);
        },
        cycleLoopMode: () => {
            const order: Array<'all' | 'one' | 'off'> = ['all', 'one', 'off'];
            const next = order[(order.indexOf(get().loopMode) + 1) % order.length];
            set({ loopMode: next });
            const label = next === 'all' ? '列表循环' : next === 'one' ? '单曲循环' : '随机播放';
            if (!get().shotMode) get().pushToast(`播放模式：${label}`);
        },

        openPlayer: () => set({ playerOpen: true, immersiveOpen: false }),
        closePlayer: () => {
            const fs = typeof document !== 'undefined' ? document.fullscreenElement : null;
            if (fs && document.exitFullscreen) void document.exitFullscreen().catch(() => {});
            set({ playerOpen: false, immersiveOpen: false, queueOpen: false });
        },
        openImmersive: () => {
            set({ playerOpen: true, immersiveOpen: true, queueOpen: false });
        },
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
            set({ currentQueueIndex: index, currentSongId: song.id, durationSec: song.sec, positionSec: 0, isPlaying: true });
        },
        shuffleQueue: () => {
            const s = get();
            const cur = s.queue[s.currentQueueIndex];
            const rest = s.queue.filter((_, i) => i !== s.currentQueueIndex);
            for (let i = rest.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [rest[i], rest[j]] = [rest[j], rest[i]];
            }
            const next = cur ? [cur, ...rest] : rest;
            set({ queue: next, currentQueueIndex: 0 });
        },
        clearQueue: () => {
            const s = get();
            const cur = s.queue[s.currentQueueIndex];
            if (cur) set({ queue: [cur], currentQueueIndex: 0 });
        },
        toggleLyricFontSize: () => set({ lyricsFontLarge: !get().lyricsFontLarge }),

        pushToast: (text) => {
            if (get().shotMode) return;
            const id = toastSeq++;
            set(s => ({ toasts: [...s.toasts.filter(t => t.text !== text).slice(-1), { id, text }] }));
            window.setTimeout(() => get().dismissToast(id), 2600);
        },
        dismissToast: (id) => set(s => ({ toasts: s.toasts.filter(t => t.id !== id) })),
        dismissVipNotice: () => set({ vipNotice: null }),
    };
});

export const selectCurrentSong = (s: PickUpStoreState): PickUpSong =>
    s.queue[s.currentQueueIndex] ?? s.queue.find(x => x.id === s.currentSongId) ?? SONG_POOL[0];
