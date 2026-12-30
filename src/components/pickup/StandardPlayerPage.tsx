// src/components/pickup/StandardPlayerPage.tsx
// PickUp 普通播放页：左大封面 + 唱片侧露 + 操作组，右逐词扫高歌词列表，底部限宽播放控制条。
// 歌词解析来自 Folia parserCore（见 pickupBridge.ts），此处只负责常规列表展示与点击跳转。

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useMotionValueEvent } from 'framer-motion';
import { usePickUpStore, selectCurrentSong } from './pickupStore';
import { COVER_PALETTES, fmtTime } from './pickupMockData';
import { HeartButton, TagBadge } from './PickUpShared';
import { Ic } from './PickUpIcons';
import { getPickupAudioEngine } from './pickupAudioEngine';
import { PickUpCommentBubbles, PickUpCommentPanel, neteaseCommentIdOf, usePickUpHotComments } from './PickUpComments';
import type { Line } from '../../types';

const isHanEnd = (s: string) => /[一-鿿]$/.test(s.trim());
const isHanStart = (s: string) => /^[一-鿿]/.test(s.trim());
const lineWordStart = (l: Line, wi: number): number => {
    const span = Math.max(0.1, l.endTime - l.startTime);
    return l.startTime + (span * wi) / Math.max(1, l.words.length);
};

// 歌词设置：字号四档（与沉浸层同一套档位）与时间偏移三档
const LYRIC_FONT_STOPS: Array<{ value: number; label: string }> = [
    { value: 0.85, label: '小' },
    { value: 1, label: '标准' },
    { value: 1.15, label: '大' },
    { value: 1.3, label: '特大' },
];
const LYRIC_LINE_PX = 19;
const LYRIC_ACTIVE_PX = 26;
const LYRIC_SMALL_PX = 12;

interface Props {
    lines: Line[];
    activeLineIndex: number;
}

export const StandardPlayerPage: React.FC<Props> = ({ lines, activeLineIndex }) => {
    const open = usePickUpStore(s => s.playerOpen && !s.immersiveOpen);
    const song = usePickUpStore(selectCurrentSong);
    const positionSec = usePickUpStore(s => s.positionSec);
    const durationSec = usePickUpStore(s => s.durationSec);
    const isPlaying = usePickUpStore(s => s.isPlaying);
    const loopMode = usePickUpStore(s => s.loopMode);
    const quality = usePickUpStore(s => s.quality);
    const qualityLevels = usePickUpStore(s => s.qualityLevels);
    const playVia = usePickUpStore(s => s.playVia);
    const lyricStatus = usePickUpStore(s => s.lyricStatus);
    const isLoadingTrack = usePickUpStore(s => s.isLoadingTrack);
    const queue = usePickUpStore(s => s.queue);
    const currentPlaylistName = usePickUpStore(s => s.currentPlaylistName);
    const playSource = usePickUpStore(s => s.playSource);
    // 「正在切换 →《下一首》」轻提示复用播放页来源行（.pk-p-src-note）显示，不增高、不挤压标题、主标题不动
    const switchingHint = usePickUpStore(s => s.switchingHint);
    const switchingText = usePickUpStore(s => s.switchingText);
    const switchingTargetName = usePickUpStore(s => s.switchingTargetName);
    const switchingPending = usePickUpStore(s => Boolean(s.pendingSwitch));
    const showSwitchHint = switchingHint && switchingPending && Boolean(switchingText);

    const closePlayer = usePickUpStore(s => s.closePlayer);
    const togglePlay = usePickUpStore(s => s.togglePlay);
    const nextSong = usePickUpStore(s => s.nextSong);
    const prevSong = usePickUpStore(s => s.prevSong);
    const seekTo = usePickUpStore(s => s.seekTo);
    const cycleLoopMode = usePickUpStore(s => s.cycleLoopMode);
    const selectQuality = usePickUpStore(s => s.selectQuality);
    const openImmersive = usePickUpStore(s => s.openImmersive);
    const setQueueOpen = usePickUpStore(s => s.setQueueOpen);
    const lyricOffsetMs = usePickUpStore(s => s.lyricOffsetMs);
    const adjustLyricOffset = usePickUpStore(s => s.adjustLyricOffset);
    const resetLyricOffset = usePickUpStore(s => s.resetLyricOffset);
    const lyricFontScale = usePickUpStore(s => s.lyricFontScale);
    const setLyricFontScale = usePickUpStore(s => s.setLyricFontScale);
    const openArtist = usePickUpStore(s => s.openArtist);
    const openAlbumFromSong = usePickUpStore(s => s.openAlbumFromSong);
    const openPlaySource = usePickUpStore(s => s.openPlaySource);
    const lyricTimeMotion = getPickupAudioEngine().lyricTime;
    // 逐词高亮进度直接读真实 <audio> MotionValue（避免 React 200ms 粒度跳变）
    const [lyricNow, setLyricNow] = useState(() => lyricTimeMotion.get());
    useMotionValueEvent(lyricTimeMotion, 'change', (v) => {
        if (Math.abs(v - lyricNow) > 0.04) setLyricNow(v);
    });

    const trackRef = useRef<HTMLDivElement>(null);
    const viewportRef = useRef<HTMLDivElement>(null);
    const [qualityMenuOpen, setQualityMenuOpen] = useState(false);
    // 热评气泡 + 全部评论面板：仅网易云来源曲目取评；页面隐藏时暂停气泡浮动
    const commentSongId = neteaseCommentIdOf(song);
    const hotComments = usePickUpHotComments(commentSongId);
    const commentBubbles = usePickUpStore(s => s.commentBubbles);
    const setCommentBubbles = usePickUpStore(s => s.setCommentBubbles);
    const [commentsOpen, setCommentsOpen] = useState(false);
    const [commentsStartId, setCommentsStartId] = useState<number | null>(null);
    const [pageHidden, setPageHidden] = useState(() => (typeof document !== 'undefined' ? document.hidden : false));
    useEffect(() => {
        const onVis = () => setPageHidden(document.hidden);
        document.addEventListener('visibilitychange', onVis);
        return () => document.removeEventListener('visibilitychange', onVis);
    }, []);
    // 切歌后收起评论面板并清掉定位锚点
    useEffect(() => { setCommentsOpen(false); setCommentsStartId(null); }, [commentSongId]);
    const openComments = (commentId?: number) => { setCommentsStartId(commentId ?? null); setCommentsOpen(true); };
    const closeComments = () => { setCommentsOpen(false); setCommentsStartId(null); };
    const [qualityFocusIdx, setQualityFocusIdx] = useState(0);
    const qualityMenuRef = useRef<HTMLDivElement>(null);
    const qualityBtnRef = useRef<HTMLButtonElement>(null);

    // 音质菜单：只有该曲实际可用档位 > 1 时才显示按钮；Esc / 点击外部关闭；上下键选择、Enter 确认
    const hasQualityChoice = qualityLevels.length > 1;
    useEffect(() => {
        if (!hasQualityChoice && qualityMenuOpen) setQualityMenuOpen(false);
    }, [hasQualityChoice, qualityMenuOpen]);
    // 打开菜单时只设一次初始焦点；按键处理用 ref 读取最新档位列表，避免每次 focus 变化重跑 effect 把焦点重置回当前档
    const levelsRef = useRef(qualityLevels);
    levelsRef.current = qualityLevels;
    const focusRef = useRef(0);
    useEffect(() => {
        if (!qualityMenuOpen) return;
        const init = Math.max(0, qualityLevels.findIndex(l => l.label === quality));
        focusRef.current = init;
        setQualityFocusIdx(init);
        const onKey = (e: KeyboardEvent) => {
            const list = levelsRef.current;
            if (!list.length) return;
            if (e.key === 'Escape') {
                e.preventDefault(); e.stopImmediatePropagation();
                setQualityMenuOpen(false);
                qualityBtnRef.current?.focus();
            } else if (e.key === 'ArrowDown') {
                e.preventDefault(); e.stopImmediatePropagation();
                focusRef.current = (focusRef.current + 1) % list.length;
                setQualityFocusIdx(focusRef.current);
            } else if (e.key === 'ArrowUp') {
                e.preventDefault(); e.stopImmediatePropagation();
                focusRef.current = (focusRef.current - 1 + list.length) % list.length;
                setQualityFocusIdx(focusRef.current);
            } else if (e.key === 'Enter') {
                e.preventDefault(); e.stopImmediatePropagation();
                const lv = list[focusRef.current];
                if (lv) { setQualityMenuOpen(false); void selectQuality(lv.id); }
            }
        };
        const onDown = (e: PointerEvent) => {
            const t = e.target as Node | null;
            if (t && (qualityMenuRef.current?.contains(t) || qualityBtnRef.current?.contains(t))) return;
            setQualityMenuOpen(false);
        };
        window.addEventListener('keydown', onKey, true);
        window.addEventListener('pointerdown', onDown, true);
        return () => {
            window.removeEventListener('keydown', onKey, true);
            window.removeEventListener('pointerdown', onDown, true);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [qualityMenuOpen]);
    // 歌词设置菜单（字号四档 + 偏移三档）：入口在底部控制行右侧，菜单向上弹出；
    // 交互与音质菜单一致：Esc 关闭并归还焦点、↑↓ 在选项间循环、点外部关闭；Shell 的 Esc 白名单包含 [data-pk-offset-menu]，Esc 只关菜单不关播放页。
    const [lyricMenuOpen, setLyricMenuOpen] = useState(false);
    const lyricMenuRef = useRef<HTMLDivElement>(null);
    const lyricTriggerRef = useRef<HTMLButtonElement>(null);
    useEffect(() => {
        if (!lyricMenuOpen) return;
        const onKey = (e: KeyboardEvent) => {
            const menu = lyricMenuRef.current;
            const items = menu ? Array.from(menu.querySelectorAll<HTMLElement>('[role="menuitem"],[role="menuitemradio"]')) : [];
            if (!items.length) return;
            const cur = items.indexOf(document.activeElement as HTMLElement);
            if (e.key === 'Escape') {
                e.preventDefault(); e.stopImmediatePropagation();
                setLyricMenuOpen(false);
                lyricTriggerRef.current?.focus();
            } else if (e.key === 'ArrowDown') {
                e.preventDefault(); e.stopImmediatePropagation();
                items[(cur + 1 + items.length) % items.length]?.focus();
            } else if (e.key === 'ArrowUp') {
                e.preventDefault(); e.stopImmediatePropagation();
                items[(cur - 1 + items.length) % items.length]?.focus();
            }
        };
        const onDown = (e: PointerEvent) => {
            const t = e.target as Node | null;
            if (t && (lyricMenuRef.current?.contains(t) || lyricTriggerRef.current?.contains(t))) return;
            setLyricMenuOpen(false);
        };
        window.addEventListener('keydown', onKey, true);
        window.addEventListener('pointerdown', onDown, true);
        return () => {
            window.removeEventListener('keydown', onKey, true);
            window.removeEventListener('pointerdown', onDown, true);
        };
    }, [lyricMenuOpen]);
    // 歌词设置菜单：以按钮中心居中向上弹出，越出视口左右边缘时整体平移回视口内（左右各留 10px）
    useLayoutEffect(() => {
        if (!lyricMenuOpen) return;
        const place = () => {
            const menu = lyricMenuRef.current;
            const btn = lyricTriggerRef.current;
            if (!menu || !btn) return;
            menu.style.setProperty('--pk-menu-dx', '0px');
            menu.style.removeProperty('--pk-menu-origin-x');
            const b = btn.getBoundingClientRect();
            const w = menu.offsetWidth;                       // 300px / 窄屏 218px，取实测值
            const margin = 10;                                // 视口安全边距（要求 8–12px）
            const vw = document.documentElement.clientWidth;
            const btnCenter = b.left + b.width / 2;
            const idealLeft = btnCenter - w / 2;              // 严格居中时的左边界
            const maxLeft = Math.max(margin, vw - w - margin);
            const left = Math.min(Math.max(idealLeft, margin), maxLeft);
            menu.style.setProperty('--pk-menu-dx', `${Math.round(left - idealLeft)}px`);
            // 缩放原点跟随按钮，夹取后动画仍「从按钮方向展开」
            menu.style.setProperty('--pk-menu-origin-x', `${Math.round(btnCenter - left)}px`);
        };
        place();
        window.addEventListener('resize', place);
        return () => window.removeEventListener('resize', place);
    }, [lyricMenuOpen]);
    const userUntilRef = useRef<number>(0);
    const [showBackCurrent, setShowBackCurrent] = useState(false);
    // 滚轮浏览偏移（px）：保持 overflow:hidden 与 transform 架构，滚轮时累加 manualOffset，2.6s 无操作或点「回到当前行」归零
    const manualOffsetRef = useRef<number>(0);
    const wheelResumeTimerRef = useRef<number>(0);

    const pal = COVER_PALETTES[song.cover % 12];
    const ratio = durationSec > 0 ? Math.min(1, Math.max(0, positionSec / durationSec)) : 0;
    const loopIcon = loopMode === 'one' ? 'repeat-one' : 'repeat';

    const baseTyPx = (): number => {
        const vp = viewportRef.current;
        const track = trackRef.current;
        if (!vp || !track) return 0;
        const activeIdx = activeLineIndex >= 0 ? activeLineIndex : 0;
        const el = track.children[activeIdx] as HTMLElement | undefined;
        if (!el) return Math.round(vp.clientHeight / 2);
        return Math.round(vp.clientHeight / 2 - (el.offsetTop + el.offsetHeight / 2));
    };

    const applyTrackOffset = (manualPx: number) => {
        const vp = viewportRef.current;
        const track = trackRef.current;
        if (!vp || !track) return;
        const base = baseTyPx();
        const maxTy = Math.round(vp.clientHeight * 0.62);
        const minTy = Math.min(maxTy - 120, vp.clientHeight - track.scrollHeight - Math.round(vp.clientHeight * 0.2));
        const totalTy = Math.max(minTy, Math.min(maxTy, base + manualPx));
        track.style.transform = `translate3d(0, ${Math.round(totalTy)}px, 0)`;
        vp.setAttribute('data-pk-manual-offset', String(Math.round(totalTy - base)));
    };

    // 歌词行轨道位移（translate3d，不重建 innerHTML）
    const centerTrack = () => {
        manualOffsetRef.current = 0;
        applyTrackOffset(0);
    };

    useEffect(() => {
        if (!open) return;
        if (Date.now() > userUntilRef.current) {
            setShowBackCurrent(false);
            const id = requestAnimationFrame(centerTrack);
            return () => cancelAnimationFrame(id);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeLineIndex, open, song.id]);

    useEffect(() => {
        if (!open) return;
        const id = window.setTimeout(() => {
            if (Date.now() > userUntilRef.current) centerTrack();
        }, 80);
        const onResize = () => centerTrack();
        window.addEventListener('resize', onResize);
        return () => { window.clearTimeout(id); window.removeEventListener('resize', onResize); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    // 原生 wheel 监听（passive:false）：preventDefault 阻止滚轮冒泡带动背后页面，只平移歌词轨道
    useEffect(() => {
        if (!open) return;
        const vp = viewportRef.current;
        if (!vp) return;
        const onWheelNative = (e: WheelEvent) => {
            e.preventDefault();
            e.stopPropagation();
            userUntilRef.current = Date.now() + 2600;
            setShowBackCurrent(true);
            const dy = Math.max(-120, Math.min(120, e.deltaY));
            manualOffsetRef.current -= dy;
            applyTrackOffset(manualOffsetRef.current);
            window.clearTimeout(wheelResumeTimerRef.current);
            wheelResumeTimerRef.current = window.setTimeout(() => {
                if (Date.now() >= userUntilRef.current - 20) resumeFollow();
            }, 2650);
        };
        vp.addEventListener('wheel', onWheelNative, { passive: false });
        return () => {
            vp.removeEventListener('wheel', onWheelNative);
            window.clearTimeout(wheelResumeTimerRef.current);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, activeLineIndex, lines.length]);

    const touchStartYRef = useRef<number | null>(null);
    const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
        touchStartYRef.current = e.touches[0]?.clientY ?? null;
    };
    const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
        if (touchStartYRef.current === null) return;
        const y = e.touches[0]?.clientY ?? touchStartYRef.current;
        const dy = touchStartYRef.current - y;
        touchStartYRef.current = y;
        userUntilRef.current = Date.now() + 2600;
        setShowBackCurrent(true);
        manualOffsetRef.current += dy;
        applyTrackOffset(manualOffsetRef.current);
        window.clearTimeout(wheelResumeTimerRef.current);
        wheelResumeTimerRef.current = window.setTimeout(() => {
            if (Date.now() >= userUntilRef.current - 20) resumeFollow();
        }, 2650);
    };

    const resumeFollow = () => {
        userUntilRef.current = 0;
        window.clearTimeout(wheelResumeTimerRef.current);
        setShowBackCurrent(false);
        centerTrack();
    };

    const handleLyricLineClick = (l: Line) => {
        resumeFollow();
        // 行时间戳在原始歌词轴上；偏移后 lyricTime = audio - offset，故音频跳到 startTime + offsetSec 才落在该行起点
        seekTo(getPickupAudioEngine().audioSeekTargetForLyricTime(l.startTime));
    };

    const seekFromProgress = (e: React.MouseEvent<HTMLDivElement>) => {
        const r = e.currentTarget.getBoundingClientRect();
        const p = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
        seekTo(p * durationSec);
    };

    const toggleFullscreen = () => {
        if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
        else if (document.documentElement.requestFullscreen) void document.documentElement.requestFullscreen().catch(() => {});
    };

    return (
        <section
            className={`pk-overlay-page ${open ? 'active' : ''}`}
            aria-label="普通播放页"
            aria-hidden={!open}
            data-pk-overlay="player"
        >
            <div className="pk-p-bg">
                <div className="pk-p-blob pk-b1" style={{ background: pal[0] }} />
                <div className="pk-p-blob pk-b2" style={{ background: pal[1] }} />
                <div className="pk-p-blob pk-b3" style={{ background: pal[2] }} />
                <div className="pk-p-grain" />
            </div>

            <div className="pk-player-top">
                <div className="pk-player-top-left">
                    <button type="button" className="pk-icon-btn pk-bordered" onClick={closePlayer} title="收起播放页（Esc）" aria-label="收起播放页">
                        <Ic id="chev-d" />
                    </button>
                    {/* 来源可定位时渲染为可点链接（点击先 closePlayer 再进入对应页面）；前缀统一为「来自 xxx」 */}
                    <span className="pk-ellipsis">来自 {playSource.kind !== 'none' ? (
                        <button
                            type="button"
                            className="pk-p-link pk-p-source-link pk-ellipsis"
                            onClick={() => { closePlayer(); openPlaySource(playSource); }}
                            title={`查看来源：${currentPlaylistName || '每日推荐'}`}
                            data-pk-open-source={playSource.kind}
                        >{currentPlaylistName || '每日推荐'}</button>
                    ) : (
                        <b style={{ color: 'var(--text-1)', fontWeight: 600 }}>{currentPlaylistName || '每日推荐'}</b>
                    )}</span>
                </div>
                <div className="pk-player-top-right">
                    <button type="button" className="pk-pill-btn" onClick={() => setQueueOpen(true)}>
                        <Ic id="list" size={15} /><span className="pk-p-queue-txt">列表</span> <span className="pk-num">{queue.length}</span>
                    </button>
                    <button type="button" className="pk-im-entry pk-im-entry-lg" onClick={openImmersive} title="一键进入沉浸动态歌词（快捷键 I）" data-pk-action="enter-immersive">
                        <Ic id="sparkle" size={16} />沉浸歌词
                    </button>
                    <button type="button" className="pk-icon-btn pk-bordered" onClick={toggleFullscreen} title="浏览器全屏" aria-label="全屏">
                        <Ic id="max" size={16} />
                    </button>
                </div>
            </div>

            <div className="pk-player-body">
                <div className="pk-p-cover-col">
                    <div className="pk-big-cover-wrap">
                        <div className={`pk-vinyl-peek pk-vinyl-spin ${isPlaying ? '' : 'is-paused'}`} data-pk-vinyl-spin="true" data-pk-vinyl-state={isPlaying ? 'playing' : 'paused'} />
                        <div className="pk-big-cover">
                            {song.coverUrl ? (
                                <img src={song.coverUrl} alt={`${song.title}封面`} referrerPolicy="no-referrer" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                            ) : (
                                <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" role="img" aria-label={`${song.title}封面`} preserveAspectRatio="xMidYMid slice">
                                    <defs>
                                        <linearGradient id="pkBigCoverGrad" x1="0" y1="0" x2="1" y2="1">
                                            <stop offset="0%" stopColor={pal[0]} /><stop offset="55%" stopColor={pal[1]} /><stop offset="100%" stopColor={pal[2]} />
                                        </linearGradient>
                                    </defs>
                                    <rect width="200" height="200" fill="url(#pkBigCoverGrad)" />
                                    <text x="15" y="40" fill="#ffffff" fontFamily="'PingFang SC','Microsoft YaHei',sans-serif" fontSize="34" fontWeight="800">{song.title.slice(0, 2)}</text>
                                </svg>
                            )}
                        </div>
                        {commentSongId && (
                            <PickUpCommentBubbles
                                page={hotComments}
                                paused={!isPlaying || isLoadingTrack || !open || commentsOpen}
                                hidden={pageHidden}
                                enabled={commentBubbles}
                                onOpenAll={openComments}
                            />
                        )}
                    </div>
                    <div className="pk-p-song-title">{song.title}</div>
                    <div className="pk-p-song-sub" data-pk-song-sub="true">
                        <span className="pk-p-artist-links" data-pk-artist-links="true">
                            {String(song.artist || '').split('/').map(s => s.trim()).filter(Boolean).slice(0, 3).map((a, ai, arr) => (
                                <React.Fragment key={`${a}-${ai}`}>
                                    {ai > 0 && <span className="pk-p-dot"> / </span>}
                                    <button
                                        type="button"
                                        className="pk-p-link"
                                        title={`查看歌手：${a}`}
                                        data-pk-open-artist={a}
                                        data-pk-artist-platform={song.originSrc}
                                        onClick={() => openArtist(a, song.originSrc)}
                                    >{a}</button>
                                    {ai === arr.length - 1 && null}
                                </React.Fragment>
                            ))}
                            {!song.artist && <span>{song.artist}</span>}
                        </span>
                        {song.album ? (
                            <>
                                <span className="pk-p-dot"> · </span>
                                <button
                                    type="button"
                                    className="pk-p-link"
                                    title={`查看专辑：${song.album}`}
                                    data-pk-open-album={song.album}
                                    data-pk-album-id={song.albumId || ''}
                                    onClick={() => openAlbumFromSong(song)}
                                >{song.album}</button>
                            </>
                        ) : null}
                        {' '}<TagBadge tag={song.tag} />
                    </div>
                    {(isLoadingTrack || !song.uid.startsWith('empty:')) && (
                        <div
                            className="pk-p-src-note"
                            data-pk-play-via={playVia || 'free'}
                            data-pk-switching-hint="player"
                            data-pk-switching-visible={showSwitchHint ? '1' : '0'}
                            data-pk-switching-pending={switchingPending ? '1' : '0'}
                            data-pk-switching-target={switchingTargetName}
                            data-pk-switching-text={showSwitchHint ? switchingText : ''}
                        >
                            <i className="pk-src-dot" />
                            {showSwitchHint ? (
                                <span key={switchingText} className="pk-switching-text" data-pk-switching-text-node="player">{switchingText}</span>
                            ) : isLoadingTrack
                                ? '正在加载…'
                                /* 来源标签显示为「聚合通道」或「账号取流」，不带「来源：」前缀与码率后缀；
                                   data-pk-play-via 与 data-pk-switching-* 属性全部保留。 */
                                : viaLabel(playVia || 'free')}
                        </div>
                    )}
                    <div className="pk-p-action-row">
                        {song.id > 0 && <HeartButton id={song.id} size={20} />}
                        {commentSongId && (
                            <div className="pk-p-comment-wrap">
                                <button
                                    type="button"
                                    className="pk-comment-trigger"
                                    onClick={() => openComments()}
                                    aria-haspopup="dialog"
                                    aria-expanded={commentsOpen}
                                    title="查看歌曲评论"
                                    data-pk-action="open-comments"
                                    data-pk-comment-count={hotComments?.total || 0}
                                >
                                    <Ic id="list" size={12} />评论{hotComments?.total ? <span className="pk-num"> {hotComments.total.toLocaleString('zh-CN')}</span> : null}
                                </button>
                                <button
                                    type="button"
                                    role="switch"
                                    aria-checked={commentBubbles}
                                    aria-label="封面弹幕评论"
                                    className="pk-bubble-switch"
                                    onClick={() => setCommentBubbles(!commentBubbles)}
                                    title={commentBubbles ? '弹幕评论：已开，点击关闭' : '弹幕评论：已关，点击打开'}
                                    data-pk-action="toggle-comment-bubbles"
                                    data-pk-bubbles-on={commentBubbles ? '1' : '0'}
                                >
                                    <i className="pk-bs-dot" aria-hidden="true" />
                                    弹幕
                                </button>
                            </div>
                        )}
                        {hasQualityChoice && (
                            <div className="pk-quality-wrap">
                                <button
                                    ref={qualityBtnRef}
                                    type="button"
                                    className={`pk-pill-btn pk-quality-btn ${qualityMenuOpen ? 'open' : ''}`}
                                    onClick={() => { setQualityMenuOpen(v => !v); setLyricMenuOpen(false); }}
                                    aria-haspopup="listbox"
                                    aria-expanded={qualityMenuOpen}
                                    title="音质"
                                    data-pk-action="open-quality-menu"
                                    data-pk-quality-current={quality}
                                >
                                    <span>{quality}</span>
                                    {qualityLevels.find(l => l.label === quality)?.kbps ? <em className="pk-quality-kbps">{Math.round(qualityLevels.find(l => l.label === quality)!.kbps)}k</em> : null}
                                    <Ic id="chev-d" size={14} />
                                </button>
                                {qualityMenuOpen && (
                                    <div className="pk-quality-menu" role="listbox" aria-label="音质选择" ref={qualityMenuRef} data-pk-quality-menu="true">
                                        <div className="pk-quality-menu-head">音质</div>
                                        {qualityLevels.map((lv, i) => {
                                            const active = lv.label === quality;
                                            return (
                                                <button
                                                    key={lv.id}
                                                    type="button"
                                                    role="option"
                                                    aria-selected={active}
                                                    className={`pk-quality-opt ${active ? 'active' : ''} ${i === qualityFocusIdx ? 'focused' : ''}`}
                                                    onMouseEnter={() => setQualityFocusIdx(i)}
                                                    onClick={() => { setQualityMenuOpen(false); void selectQuality(lv.id); }}
                                                    data-pk-quality-option={lv.id}
                                                >
                                                    <span className="pk-quality-opt-name">{lv.label}{lv.format ? <em>{lv.format.toUpperCase()}</em> : null}</span>
                                                    <span className="pk-quality-opt-meta pk-num">{lv.kbps > 0 ? `${Math.round(lv.kbps)}kbps` : ''}{active ? ' · 当前' : ''}</span>
                                                    {active && <Ic id="check" size={14} />}
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                    {/* 歌词区直接提供滚轮浏览、触摸滑动、「回到当前行 ↓」与点击跳转功能，不额外渲染操作提示 DOM。 */}
                    {/* 歌词偏移入口位于右侧歌词区右下角（.pk-p-lyrics-col 内、.pk-p-lyrics-viewport 外部的同级容器），不占封面列。 */}
                </div>

                <div
                    className="pk-p-lyrics-col"
                    data-pk-lyric-scale={lyricFontScale}
                    style={{
                        '--pk-lyric-size': `${Math.round(LYRIC_LINE_PX * lyricFontScale)}px`,
                        '--pk-lyric-size-active': `${Math.round(LYRIC_ACTIVE_PX * lyricFontScale)}px`,
                        '--pk-lyric-small': `${Math.round(LYRIC_SMALL_PX * lyricFontScale)}px`,
                    } as React.CSSProperties}
                >
                    <div
                        ref={viewportRef}
                        className="pk-p-lyrics-viewport"
                        onTouchStart={handleTouchStart}
                        onTouchMove={handleTouchMove}
                        data-pk-lyrics-viewport="true"
                    >
                        <div ref={trackRef} className="pk-p-lyrics-track" data-pk-lyric-status={lyricStatus}>
                            {!lines.length && (
                                <div style={{ padding: '40px 12px', textAlign: 'center', color: 'var(--lyric-mid)', fontSize: 15, lineHeight: 1.9 }}>
                                    {/* 歌词空态使用简短状态文案 */}
                                    {lyricStatus === 'loading' || isLoadingTrack
                                        ? '正在加载歌词…'
                                        : (lyricStatus === 'empty' || lyricStatus === 'error')
                                            ? (song.uid.startsWith('empty:') ? '点击歌曲开始播放' : '暂无歌词')
                                            : '点击歌曲开始播放'}
                                </div>
                            )}
                            {lines.map((l, i) => {
                                const active = i === activeLineIndex;
                                const near = Math.abs(i - activeLineIndex) === 1;
                                return (
                                    <div
                                        key={`${i}-${l.startTime}`}
                                        className={`pk-lyric-line ${active ? 'active' : ''} ${near ? 'near' : ''}`}
                                        data-pk-line-index={i}
                                        data-pk-line-start={l.startTime.toFixed(3)}
                                        {...(active ? { 'data-pk-active-line-index': activeLineIndex, 'data-pk-lyric-now': lyricNow.toFixed(3) } : {})}
                                        style={active ? { fontSize: 'var(--pk-lyric-size-active, 26px)', padding: '16px 12px', color: 'var(--lyric-hi)' } : undefined}
                                        onClick={() => handleLyricLineClick(l)}
                                    >
                                        {l.words.map((w, wi) => {
                                            const prev = wi > 0 ? l.words[wi - 1].text : '';
                                            const space = wi > 0 && !isHanEnd(prev) && !isHanStart(w.text) ? ' ' : '';
                                            if (!active) {
                                                return <React.Fragment key={wi}>{space}{w.text}</React.Fragment>;
                                            }
                                            const wStart = Number.isFinite(w.startTime) ? w.startTime : lineWordStart(l, wi);
                                            const wEnd = Math.max(wStart + 0.08, Number.isFinite(w.endTime) ? w.endTime : wStart + 0.25);
                                            const wp = Math.min(100, Math.max(0, ((lyricNow - wStart) / (wEnd - wStart)) * 100));
                                            const sung = wp >= 99.5;
                                            return (
                                                <React.Fragment key={wi}>
                                                    {space}
                                                    <span
                                                        className={`pk-lw ${sung ? 'sung' : ''}`}
                                                        style={!sung ? {
                                                            display: 'inline',
                                                            backgroundImage: 'linear-gradient(90deg, var(--lyric-hi) ' + wp.toFixed(1) + '%, rgba(255,255,255,.42) ' + wp.toFixed(1) + '%)',
                                                            WebkitBackgroundClip: 'text',
                                                            backgroundClip: 'text',
                                                            color: 'transparent',
                                                        } : undefined}
                                                    >
                                                        {w.text}
                                                    </span>
                                                </React.Fragment>
                                            );
                                        })}
                                        {l.translation && <small>{l.translation}</small>}
                                    </div>
                                );
                            })}
                        </div>
                        <button type="button" className={`pk-back-current ${showBackCurrent ? 'show' : ''}`} onClick={resumeFollow}>回到当前行 ↓</button>
                    </div>
                </div>
            </div>

            <div className="pk-player-controls">
                <div className="pk-p-progress-row">
                    <span>{fmtTime(positionSec)}</span>
                    <div className="pk-progress-track" onClick={seekFromProgress} role="slider" aria-label="播放进度" aria-valuenow={Math.round(positionSec)} aria-valuemax={Math.round(durationSec)}>
                        <div className="pk-progress-fill-wrap"><div className="pk-progress-fill" style={{ transform: `scaleX(${ratio.toFixed(4)})` }} /></div>
                    </div>
                    <span>{fmtTime(durationSec)}</span>
                </div>
                <div className="pk-p-btns-row">
                    <button type="button" className={`pk-ctrl-btn ${loopMode !== 'all' ? 'active' : ''}`} onClick={cycleLoopMode} title="循环模式" aria-label="循环模式">
                        <Ic id={loopIcon} size={19} />
                    </button>
                    <button type="button" className="pk-ctrl-btn" style={{ width: 42, height: 42 }} onClick={prevSong} aria-label="上一首">
                        <Ic id="prev" size={24} />
                    </button>
                    <button type="button" className="pk-p-play-big" onClick={togglePlay} aria-label={isPlaying ? '暂停' : '播放'}>
                        <Ic id={isPlaying ? 'pause' : 'play'} size={24} />
                    </button>
                    <button type="button" className="pk-ctrl-btn" style={{ width: 42, height: 42 }} onClick={nextSong} aria-label="下一首">
                        <Ic id="next" size={24} />
                    </button>
                    <button type="button" className="pk-ctrl-btn" onClick={() => setQueueOpen(true)} title="列表" aria-label="列表">
                        <Ic id="list" size={20} />
                    </button>
                    <div className="pk-lyric-wrap">
                        <button
                            ref={lyricTriggerRef}
                            type="button"
                            className={`pk-ctrl-btn pk-lyric-trigger ${lyricMenuOpen ? 'open' : ''}`}
                            onClick={() => { setLyricMenuOpen(v => !v); setQualityMenuOpen(false); }}
                            aria-haspopup="menu"
                            aria-expanded={lyricMenuOpen}
                            title="歌词设置"
                            aria-label="歌词设置"
                            data-pk-action="open-lyric-menu"
                            data-pk-offset-trigger="true"
                        >
                            <Ic id="text-size" size={20} />
                        </button>
                        {lyricMenuOpen && (
                            <div className="pk-offset-menu pk-lyric-menu" role="menu" aria-label="歌词设置" data-pk-lyric-menu="true" data-pk-offset-menu="true" ref={lyricMenuRef}>
                                <div className="pk-lyric-menu-head">歌词设置</div>
                                <div className="pk-lyric-row">
                                    <span className="pk-lyric-row-label">字号</span>
                                    <div className="pk-lyric-opts" role="group" aria-label="歌词字号">
                                        {LYRIC_FONT_STOPS.map(stop => {
                                            const on = Math.abs(lyricFontScale - stop.value) < 0.01;
                                            return (
                                                <button key={stop.value} type="button" role="menuitemradio" aria-checked={on} className={`pk-offset-opt pk-lyric-opt ${on ? 'active' : ''}`} onClick={() => setLyricFontScale(stop.value)} data-pk-font-scale={stop.value}>{stop.label}</button>
                                            );
                                        })}
                                    </div>
                                </div>
                                <div className="pk-lyric-row pk-lyric-offset-row">
                                    <span className="pk-lyric-row-label">偏移</span>
                                    <div className="pk-lyric-opts" role="group" aria-label="歌词时间偏移">
                                        <button type="button" role="menuitem" className="pk-offset-opt pk-lyric-opt" onClick={() => adjustLyricOffset(100)} data-pk-offset-action="plus">+0.1</button>
                                        <button type="button" role="menuitem" className="pk-offset-opt pk-lyric-opt" onClick={() => adjustLyricOffset(-100)} data-pk-offset-action="minus">−0.1</button>
                                        <button type="button" role="menuitem" className="pk-offset-opt pk-lyric-opt pk-offset-opt-reset" onClick={resetLyricOffset} data-pk-offset-action="reset">归零</button>
                                    </div>
                                    <span className="pk-num pk-lyric-offset-val" data-pk-offset-value="true">{formatOffsetSec(lyricOffsetMs)}</span>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {commentSongId && (
                <PickUpCommentPanel
                    open={commentsOpen}
                    song={song}
                    songId={commentSongId}
                    hotPage={hotComments}
                    startId={commentsStartId}
                    onClose={closeComments}
                />
            )}
        </section>
    );
};

/** 统一界面源标注：aggregate / lx / free 一律显示「聚合通道」，账号取流如实显示「账号取流」。 */
export function viaLabel(via: string): string {
    if (via === 'account') return '账号取流';
    return '聚合通道';
}

export function formatOffsetSec(ms: number): string {
    const s = Math.round(ms) / 1000;
    const fixed = Math.abs(s) < 0.05 ? (0).toFixed(1) : s.toFixed(1);
    return `${s > 0.05 ? '+' : ''}${fixed}s`;
}
