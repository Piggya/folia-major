// src/components/pickup/ImmersiveClassicPage.tsx
// PickUp 沉浸动态歌词层：直接挂载 Folia 官方纯 props 组件 <VisualizerRenderer mode="classic">。
// - 不重写歌词渲染器：逐字旋转点亮、辉光与呼吸动画完全由 Folia classic 自身实现；
// - 时间信号使用 Folia motionSignals.lyricCurrentTime，lines 来自 parserCore，seed 使用歌曲 id；
// - 背景使用 Folia 内置 common（封面柔光），并覆盖顶部品牌角标为「拾音 · 沉浸歌词」；
// - 可调项（对齐 / 字号 / 字体 / classic 流光参数 / 副字幕）对齐 Folia 原 classic 设置面板：全部透传给官方
//   VisualizerRenderer 的 props（classicTuning / lyricsFontScale / theme / subtitle*），不自己重排歌词。
//
// 第五轮 Q8=A（工作包 2）：
// - 性能地基：<VisualizerRenderer> 子树抽成 React.memo 子组件 <ClassicVisualizerLayer>；theme / classicTuning /
//   background / subtitle* 全部 useMemo 固定引用，外层组件导出也包 React.memo；
//   positionSec 订阅下沉到 <ImmersiveProgressBar> 小组件，进度推进（5Hz）与面板开关 / idle 切换不再触发 canvas 子树重渲染。
// - 6 项可调项：字重 / 动效强度 / 副字幕 / 封面柔光浓度 / 背景动画开关（backgroundStaticMode）/ 和声字幕开关，全部本机持久化。
// - 调节面板加一行 28px 小页签「歌词 ｜ 副字幕 ｜ 背景」收纳，宽仍 300px、右侧选项 11px、左侧标签 12px、字号四档不动。
// 第五轮 Q9=A：鼠标静止 3.5s 后沉浸层按钮彻底隐身（opacity 0 + visibility 延迟 var(--dur-out) + pointer-events none），
//   悬停控件 / 拖进度条 / 调节面板开着时不隐藏，鼠标移出窗口立即隐藏，触控 tap / 移动鼠标 / 按键 / focusin 唤回。

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MotionValue } from 'framer-motion';
import VisualizerRenderer from '../visualizer/VisualizerRenderer';
import type { VisualizerBackgroundConfig } from '../visualizer/backgrounds/definition';
import { useVisualizerSettingsStore } from '../../stores/useVisualizerSettingsStore';
import type { Theme, SubtitleContentMode, SubtitleOverlayLayout, AudioBands } from '../../types';
import { COVER_PALETTES, fmtTime } from './pickupMockData';
import { selectCurrentSong, usePickUpStore } from './pickupStore';
import type { ImmersiveAnimation, ImmersiveFontWeight, ImmersiveGlow, ImmersiveSubtitleMode } from './pickupStore';
import { getPickupAudioEngine } from './pickupAudioEngine';
import { Ic } from './PickUpIcons';
import { formatOffsetSec } from './StandardPlayerPage';
import type { ClassicTuning, Line } from '../../types';

const IMMERSIVE_THEME: Theme = {
    name: 'PickUp Classic',
    backgroundColor: '#120d16',
    primaryColor: '#ffffff',
    accentColor: '#ffd9c7',
    secondaryColor: '#f4bfa8',
    fontStyle: 'sans',
    animationIntensity: 'normal',
};

/** Q9=A：鼠标/触控静止多久后沉浸层控件彻底隐身（毫秒）。 */
const IDLE_HIDE_MS = 3500;

const buildCoverDataUri = (ci: number, title: string): string => {
    const p = COVER_PALETTES[ci % 12];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${p[0]}"/><stop offset="55%" stop-color="${p[1]}"/><stop offset="100%" stop-color="${p[2]}"/></linearGradient></defs><rect width="200" height="200" fill="url(#g)"/><circle cx="80" cy="70" r="60" fill="${p[0]}" opacity=".55"/><circle cx="140" cy="140" r="50" fill="${p[2]}" opacity=".65"/></svg>`;
    void title;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

interface Props {
    lines: Line[];
    activeLineIndex: number;
}

const FONT_STYLES: Array<{ id: 'sans' | 'serif' | 'mono'; label: string }> = [
    { id: 'sans', label: '黑体' },
    { id: 'serif', label: '宋体' },
    { id: 'mono', label: '等宽' },
];
const ALIGN_OPTIONS: Array<{ id: 'auto' | 'left' | 'center' | 'right'; label: string }> = [
    { id: 'auto', label: '自动' },
    { id: 'left', label: '左' },
    { id: 'center', label: '中' },
    { id: 'right', label: '右' },
];
// Q2=A：歌词字号档位保持第三轮拍板四档 0.85 / 1.0 / 1.15 / 1.3，任何调项改动都不触碰
const FONT_SCALE_STOPS: Array<{ value: number; label: string }> = [
    { value: 0.85, label: '小' },
    { value: 1.0, label: '标准' },
    { value: 1.15, label: '大' },
    { value: 1.3, label: '特大' },
];
// 第五轮 Q8=A 新增 6 项可调项的档位（标签文字精简，保证右侧胶囊在 300px 窄面板里单行放下不折行）
const FONT_WEIGHT_OPTIONS: Array<{ value: ImmersiveFontWeight; label: string }> = [
    { value: 500, label: '细' },
    { value: 600, label: '中' },
    { value: 700, label: '粗' },
];
const ANIMATION_OPTIONS: Array<{ value: Exclude<ImmersiveAnimation, 'auto'>; label: string }> = [
    { value: 'calm', label: '平静' },
    { value: 'normal', label: '标准' },
    { value: 'chaotic', label: '灵动' },
];
const SUBTITLE_OPTIONS: Array<{ value: ImmersiveSubtitleMode; label: string }> = [
    { value: 'translation', label: '仅译文' },
    { value: 'translationNext', label: '译文+下句' },
    { value: 'off', label: '关闭' },
];
const GLOW_OPTIONS: Array<{ value: ImmersiveGlow; label: string }> = [
    { value: 35, label: '35%' },
    { value: 50, label: '50%' },
    { value: 75, label: '75%' },
];

/** 窄屏断点与仓库 CSS 的 @media (max-width: 767.98px) 保持一致。 */
const NARROW_QUERY = '(max-width: 767.98px)';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const CONTROLS_SELECTOR = '.pk-im-top-left, .pk-im-top-right, .pk-im-bar, .pk-im-btns';

const useMediaQuery = (query: string): boolean => {
    const [matches, setMatches] = useState(() => {
        try { return typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query).matches : false; } catch { return false; }
    });
    useEffect(() => {
        let mq: MediaQueryList | null = null;
        try { mq = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query) : null; } catch { mq = null; }
        if (!mq) return;
        const on = () => setMatches(mq!.matches);
        on();
        mq.addEventListener('change', on);
        return () => mq!.removeEventListener('change', on);
    }, [query]);
    return matches;
};

/* ── 第五轮 Q8=A：沉浸层 canvas 子树（React.memo + 固定引用 props，不订阅 positionSec） ── */
interface ClassicLayerProps {
    currentTime: MotionValue<number>;
    duration: number;
    currentLineIndex: number;
    lines: Line[];
    theme: Theme;
    audioPower: MotionValue<number>;
    audioBands: AudioBands;
    isPlaying: boolean;
    songTitle: string;
    songArtist: string;
    songAlbum: string;
    coverUrl: string;
    seed: string;
    lyricsFontScale: number;
    subtitleFontScale: number;
    subtitleContentMode: SubtitleContentMode;
    hideTranslationSubtitle: boolean;
    showSubtitleTranslation: boolean;
    subtitleOverlayLayout: SubtitleOverlayLayout;
    showHarmonySubtitle: boolean;
    backgroundStaticMode: boolean;
    background: VisualizerBackgroundConfig;
    classicTuning: ClassicTuning;
    onLyricLineSeek: (lyricTimeSec: number) => void;
}

const ClassicVisualizerLayer = React.memo(function ClassicVisualizerLayer(props: ClassicLayerProps) {
    // 渲染计数标记（写入 .pk-im-canvas 的 data-pk-canvas-renders，纯属性、零布局开销）：
    // 供本地与线上回归直接断言「进度条 5Hz 更新时 memo 子树确实跳过渲染」。
    const renderCountRef = React.useRef(0);
    renderCountRef.current += 1;
    useEffect(() => {
        const el = document.querySelector('.pk-im-canvas');
        if (el) el.setAttribute('data-pk-canvas-renders', String(renderCountRef.current));
    });
    const {
        currentTime, duration, currentLineIndex, lines, theme, audioPower, audioBands,
        isPlaying, songTitle, songArtist, songAlbum, coverUrl, seed,
        lyricsFontScale, subtitleFontScale, subtitleContentMode, hideTranslationSubtitle,
        showSubtitleTranslation, subtitleOverlayLayout, showHarmonySubtitle,
        backgroundStaticMode, background, classicTuning, onLyricLineSeek,
    } = props;
    return (
        <VisualizerRenderer
            mode="classic"
            currentTime={currentTime}
            duration={duration}
            currentLineIndex={currentLineIndex}
            lines={lines}
            theme={theme}
            subtitleTheme={theme}
            isDaylight={false}
            audioPower={audioPower}
            audioBands={audioBands}
            showText
            songTitle={songTitle}
            songArtist={songArtist}
            songAlbum={songAlbum}
            coverUrl={coverUrl}
            seed={seed}
            paused={!isPlaying}
            lyricsFontScale={lyricsFontScale}
            subtitleFontScale={subtitleFontScale}
            showSubtitleTranslation={showSubtitleTranslation}
            hideTranslationSubtitle={hideTranslationSubtitle}
            subtitleContentMode={subtitleContentMode}
            subtitleOverlayLayout={subtitleOverlayLayout}
            showHarmonySubtitle={showHarmonySubtitle}
            backgroundStaticMode={backgroundStaticMode}
            onLyricLineSeek={onLyricLineSeek}
            background={background}
            classicTuning={classicTuning}
        />
    );
});

/* ── 第五轮 Q8=A：进度条小组件自己订阅 positionSec，外层不再每 200ms 重渲染 ── */
const ImmersiveProgressBar = React.memo(function ImmersiveProgressBar({ durationSec, onSeek }: { durationSec: number; onSeek: (sec: number) => void }) {
    const positionSec = usePickUpStore(s => s.positionSec);
    const ratio = durationSec > 0 ? Math.min(1, Math.max(0, positionSec / durationSec)) : 0;
    return (
        <div className="pk-im-bar">
            <span>{fmtTime(positionSec)}</span>
            <div
                className="pk-progress-track"
                onClick={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    const p = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
                    onSeek(p * durationSec);
                }}
                role="slider"
                aria-label="沉浸层播放进度"
                aria-valuenow={Math.round(positionSec)}
                aria-valuemax={Math.round(durationSec)}
            >
                <div className="pk-progress-fill-wrap"><div className="pk-progress-fill" style={{ transform: `scaleX(${ratio.toFixed(4)})` }} /></div>
            </div>
            <span>{fmtTime(durationSec)}</span>
        </div>
    );
});

type PanelTab = 'lyrics' | 'subtitle' | 'background';

const ImmersiveClassicPageInner: React.FC<Props> = ({ lines, activeLineIndex }) => {
    const open = usePickUpStore(s => s.immersiveOpen);
    const song = usePickUpStore(selectCurrentSong);
    const durationSec = usePickUpStore(s => s.durationSec);
    const isPlaying = usePickUpStore(s => s.isPlaying);
    const loopMode = usePickUpStore(s => s.loopMode);
    const lyricAlign = usePickUpStore(s => s.lyricAlign);
    const lyricFontScale = usePickUpStore(s => s.lyricFontScale);
    const lyricFontStyle = usePickUpStore(s => s.lyricFontStyle);
    const classicWordRotation = usePickUpStore(s => s.classicWordRotation);
    const classicWordSpacing = usePickUpStore(s => s.classicWordSpacing);
    const classicBreathing = usePickUpStore(s => s.classicBreathing);
    const classicLegacyLayout = usePickUpStore(s => s.classicLegacyLayout);
    const classicAvoidOverlap = usePickUpStore(s => s.classicAvoidOverlap);
    // 第五轮 Q8=A 新增 6 项
    const immersiveFontWeight = usePickUpStore(s => s.immersiveFontWeight);
    const immersiveAnimation = usePickUpStore(s => s.immersiveAnimation);
    const immersiveSubtitleMode = usePickUpStore(s => s.immersiveSubtitleMode);
    const immersiveGlow = usePickUpStore(s => s.immersiveGlow);
    const immersiveBgAnim = usePickUpStore(s => s.immersiveBgAnim);
    const immersiveHarmony = usePickUpStore(s => s.immersiveHarmony);

    const closeImmersive = usePickUpStore(s => s.closeImmersive);
    const togglePlay = usePickUpStore(s => s.togglePlay);
    const nextSong = usePickUpStore(s => s.nextSong);
    const prevSong = usePickUpStore(s => s.prevSong);
    const seekTo = usePickUpStore(s => s.seekTo);
    const cycleLoopMode = usePickUpStore(s => s.cycleLoopMode);
    const openPlayer = usePickUpStore(s => s.openPlayer);
    const setLyricAlign = usePickUpStore(s => s.setLyricAlign);
    const setLyricFontScale = usePickUpStore(s => s.setLyricFontScale);
    const setLyricFontStyle = usePickUpStore(s => s.setLyricFontStyle);
    const setClassicTuning = usePickUpStore(s => s.setClassicTuning);
    const resetClassicTuning = usePickUpStore(s => s.resetClassicTuning);
    const lyricOffsetMs = usePickUpStore(s => s.lyricOffsetMs);
    const adjustLyricOffset = usePickUpStore(s => s.adjustLyricOffset);
    const resetLyricOffset = usePickUpStore(s => s.resetLyricOffset);
    const setImmersiveFontWeight = usePickUpStore(s => s.setImmersiveFontWeight);
    const setImmersiveAnimation = usePickUpStore(s => s.setImmersiveAnimation);
    const setImmersiveSubtitleMode = usePickUpStore(s => s.setImmersiveSubtitleMode);
    const setImmersiveGlow = usePickUpStore(s => s.setImmersiveGlow);
    const setImmersiveBgAnim = usePickUpStore(s => s.setImmersiveBgAnim);
    const setImmersiveHarmony = usePickUpStore(s => s.setImmersiveHarmony);
    const resetImmersivePrefs = usePickUpStore(s => s.resetImmersivePrefs);

    const [isFullscreen, setIsFullscreen] = useState(Boolean(document.fullscreenElement));
    const [idle, setIdle] = useState(false);
    const [idleHard, setIdleHard] = useState(false);
    const [panelOpen, setPanelOpen] = useState(false);
    const [panelTab, setPanelTab] = useState<PanelTab>('lyrics');
    const panelRef = useRef<HTMLDivElement>(null);
    const sectionRef = useRef<HTMLElement>(null);
    const controlsHoverRef = useRef(false);
    const draggingRef = useRef(false);
    const lastMoveArmRef = useRef(0);
    const selfFocusRef = useRef(false);

    const isNarrow = useMediaQuery(NARROW_QUERY);
    const prefersReducedMotion = useMediaQuery(REDUCED_MOTION_QUERY);

    const fallbackCoverDataUri = useMemo(() => buildCoverDataUri(song.cover, song.title), [song.cover, song.title]);
    const coverUrl = song.coverUrl || fallbackCoverDataUri;
    const seed = useMemo(() => `pickup-${song.id}`, [song.id]);
    const engine = getPickupAudioEngine();
    const audioBands = engine.audioBands;
    const audioPower = engine.audioPower;
    const lyricCurrentTime = engine.lyricTime;

    const handleSeekLyric = useCallback((lyricTimeSec: number) => {
        // classic 回调的是原始歌词行秒数；当前歌词时钟已按 offset 平移，跳回对应音频位置需加回 offsetSec
        seekTo(getPickupAudioEngine().audioSeekTargetForLyricTime(lyricTimeSec));
    }, [seekTo]);

    const handleSeek = useCallback((sec: number) => { seekTo(sec); }, [seekTo]);

    // 从普通播放页或「沉浸歌词」胶囊一键切入时同步官方 classic 模式设置（保持 classic 视觉模式）
    useEffect(() => {
        if (open) {
            const st = useVisualizerSettingsStore.getState();
            if (st.visualizerMode !== 'classic') st.handleSetVisualizerMode('classic');
        } else {
            setPanelOpen(false);
        }
    }, [open]);

    useEffect(() => {
        const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
        document.addEventListener('fullscreenchange', onFs);
        return () => document.removeEventListener('fullscreenchange', onFs);
    }, []);

    const toggleFullscreen = useCallback(() => {
        if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
        else if (document.documentElement.requestFullscreen) void document.documentElement.requestFullscreen().catch(() => {});
    }, []);

    // 第五轮 Q9=A：静止 3.5s 彻底隐身；悬停控件 / 拖进度条不隐藏；移出窗口或切后台立即隐藏；面板开着不隐藏；
    // 触控 tap、鼠标移动（60ms 节流）、任意按键、focusin、窗口重获焦点均可唤回。
    useEffect(() => {
        if (!open) { setIdle(false); setIdleHard(false); return; }
        if (panelOpen) { setIdle(false); setIdleHard(false); return; }
        let timer = 0;
        const maybeIdle = () => {
            // 指针停在控件上或正在拖进度条时不隐藏，只把计时器顺延
            if (controlsHoverRef.current || draggingRef.current) {
                window.clearTimeout(timer);
                timer = window.setTimeout(maybeIdle, IDLE_HIDE_MS);
                return;
            }
            // 隐藏瞬间若键盘焦点仍停在被隐藏的按钮上，移回根容器避免焦点悬空在 visibility:hidden 元素里
            // （selfFocusRef 屏蔽这次程序内 focus 触发的 focusin，防止刚 setIdle(true) 又被 focusin 翻回 false）
            const active = document.activeElement as HTMLElement | null;
            if (active && active.closest(CONTROLS_SELECTOR)) {
                selfFocusRef.current = true;
                sectionRef.current?.focus({ preventScroll: true });
                selfFocusRef.current = false;
            }
            setIdle(true);
        };
        const clearAndArm = () => {
            setIdle(false);
            setIdleHard(false);
            window.clearTimeout(timer);
            timer = window.setTimeout(maybeIdle, IDLE_HIDE_MS);
        };
        const onPointerMove = (e: PointerEvent) => {
            const t = e.target as Element | null;
            const onCtrl = !!(t && typeof t.closest === 'function' && t.closest(CONTROLS_SELECTOR));
            controlsHoverRef.current = onCtrl;
            if (onCtrl) {
                clearAndArm();
                return;
            }
            const now = performance.now();
            if (now - lastMoveArmRef.current < 60) return;
            lastMoveArmRef.current = now;
            clearAndArm();
        };
        const onPointerDown = (e: PointerEvent) => {
            const t = e.target as Element | null;
            draggingRef.current = !!(t && typeof t.closest === 'function' && t.closest('.pk-im-bar .pk-progress-track'));
            controlsHoverRef.current = !!(t && typeof t.closest === 'function' && t.closest(CONTROLS_SELECTOR));
            clearAndArm();
        };
        const onPointerEnd = () => {
            draggingRef.current = false;
            clearAndArm();
        };
        const hideNow = () => {
            window.clearTimeout(timer);
            const active = document.activeElement as HTMLElement | null;
            if (active && active.closest(CONTROLS_SELECTOR)) {
                selfFocusRef.current = true;
                sectionRef.current?.focus({ preventScroll: true });
                selfFocusRef.current = false;
            }
            setIdle(true);
            setIdleHard(true);
        };
        const onMouseOutDoc = (e: MouseEvent) => { if (!e.relatedTarget) hideNow(); };
        const onVisibility = () => { if (document.hidden) hideNow(); };
        // 只有焦点真正落在可见控件内部才算用户主动操作唤醒；程序内把焦点移到根容器的 focusin 不算
        const onFocusIn = (e: FocusEvent) => {
            if (selfFocusRef.current) return;
            const t = e.target as Element | null;
            if (t && typeof t.closest === 'function' && t.closest(CONTROLS_SELECTOR)) clearAndArm();
        };

        clearAndArm();
        window.addEventListener('pointermove', onPointerMove, { passive: true });
        window.addEventListener('pointerdown', onPointerDown, { passive: true });
        window.addEventListener('pointerup', onPointerEnd, { passive: true });
        window.addEventListener('pointercancel', onPointerEnd, { passive: true });
        window.addEventListener('touchstart', clearAndArm, { passive: true });
        // PickUpShell 的全局快捷键在 window capture 更早注册，并对 Space / 方向键 / KeyF / KeyI 调
        // stopImmediatePropagation()（同节点后注册的 keydown 监听器会被截断）。
        // 因此：① keydown 用 capture 处理未被截断的键（如 Tab、Esc、普通字母键）立即唤回；
        //       ② 额外监听 PickUpShell 不消费的 keyup，保证按 Space/方向键/F 松手瞬间必然唤回。
        window.addEventListener('keydown', clearAndArm, true);
        window.addEventListener('keyup', clearAndArm);
        window.addEventListener('focus', clearAndArm);
        window.addEventListener('focusin', onFocusIn);
        document.addEventListener('mouseout', onMouseOutDoc);
        document.addEventListener('visibilitychange', onVisibility);
        return () => {
            window.clearTimeout(timer);
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('pointerdown', onPointerDown);
            window.removeEventListener('pointerup', onPointerEnd);
            window.removeEventListener('pointercancel', onPointerEnd);
            window.removeEventListener('touchstart', clearAndArm);
            window.removeEventListener('keydown', clearAndArm, true);
            window.removeEventListener('keyup', clearAndArm);
            window.removeEventListener('focus', clearAndArm);
            window.removeEventListener('focusin', onFocusIn);
            document.removeEventListener('mouseout', onMouseOutDoc);
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, [open, panelOpen]);

    // 调节面板：Esc 关闭面板（捕获阶段拦截，避免直接退出沉浸层）；点击面板外部关闭
    useEffect(() => {
        if (!panelOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopImmediatePropagation();
                setPanelOpen(false);
            }
        };
        const onDown = (e: PointerEvent) => {
            const t = e.target as Node | null;
            if (panelRef.current && t && !panelRef.current.contains(t)) {
                const btn = (t as HTMLElement).closest?.('[data-pk-action="toggle-immersive-settings"]');
                if (!btn) setPanelOpen(false);
            }
        };
        window.addEventListener('keydown', onKey, true);
        window.addEventListener('pointerdown', onDown, true);
        return () => {
            window.removeEventListener('keydown', onKey, true);
            window.removeEventListener('pointerdown', onDown, true);
        };
    }, [panelOpen]);

    // 主题：字体风格/字重/动效强度透传给 Folia 官方 VisualizerRenderer（classic 通过 resolveThemeFontStack / resolveThemeFontWeight 读取）
    // 动效强度：用户选过则固定；未选过时窄屏默认 calm（竖屏整齐易读）、桌面保持 normal（已验收观感零变化）；
    // prefers-reduced-motion 下统一降级为 calm。
    const resolvedAnimation = useMemo<'calm' | 'normal' | 'chaotic'>(() => {
        if (prefersReducedMotion) return 'calm';
        if (immersiveAnimation !== 'auto') return immersiveAnimation;
        return isNarrow ? 'calm' : 'normal';
    }, [immersiveAnimation, isNarrow, prefersReducedMotion]);

    const theme = useMemo<Theme>(() => ({
        ...IMMERSIVE_THEME,
        fontStyle: lyricFontStyle,
        fontWeight: immersiveFontWeight,
        animationIntensity: resolvedAnimation,
    }), [lyricFontStyle, immersiveFontWeight, resolvedAnimation]);

    const classicTuning = useMemo<ClassicTuning>(() => ({
        enableWordRotation: classicWordRotation,
        breathingFloatMultiplier: classicBreathing,
        useLegacyLayout: classicLegacyLayout,
        wordSpacing: classicWordSpacing,
        avoidOverlap: classicAvoidOverlap,
        lyricAlign,
    }), [classicWordRotation, classicBreathing, classicLegacyLayout, classicWordSpacing, classicAvoidOverlap, lyricAlign]);

    // 背景：common 柔光封面；common.opacity 是盖在封面柔光上的 theme.backgroundColor 罩层不透明度（越小封面色越透）。
    // 对应拍板标签：清透 35%（罩层 0.35，封面色最透）/ 适中 50%（默认 0.50，修掉 0.75 深紫罩盖死封面色）/ 经典 75%（原 0.75 观感）。
    const background = useMemo<VisualizerBackgroundConfig>(() => ({
        mode: 'common',
        common: {
            useCoverColorBg: true,
            opacity: immersiveGlow / 100,
            disableGeometricBackground: true,
            disableVignette: false,
        },
    }), [immersiveGlow]);

    // 副字幕：按踩坑预案第 12 条，底部共享字幕读 hideTranslationSubtitle / showSubtitleTranslation / subtitleOverlayLayout，
    // 不读 subtitleContentMode（subtitleContentMode 只同步传给和声字幕的译文行，保持口径一致）。
    const subtitleProps = useMemo(() => {
        const off = immersiveSubtitleMode === 'off';
        const contentMode: SubtitleContentMode = off ? 'none' : 'translation';
        const layout: SubtitleOverlayLayout = immersiveSubtitleMode === 'translationNext'
            ? 'translation+next'
            : 'translation';
        return {
            hideTranslationSubtitle: off,
            showSubtitleTranslation: !off,
            subtitleContentMode: contentMode,
            subtitleOverlayLayout: layout,
        };
    }, [immersiveSubtitleMode]);

    // 副字幕字号：桌面与歌词字号同步；窄屏乘 0.85 系数（底部译文 18px 下限在手机上偏大）
    const subtitleFontScale = useMemo(() => {
        const base = Math.min(1.3, Math.max(0.85, lyricFontScale));
        return isNarrow ? Math.min(1.1, Math.max(0.8, base * 0.85)) : base;
    }, [lyricFontScale, isNarrow]);

    const backgroundStaticMode = !immersiveBgAnim || prefersReducedMotion;

    // 背景画布的静态打底（当官方背景层首帧尚未就绪时兜底，确保首帧即暖色柔光）
    const pal = COVER_PALETTES[song.cover % 12];
    const fallbackBg = `radial-gradient(circle at 24% 30%, ${pal[1]} 0%, transparent 56%), radial-gradient(circle at 76% 34%, ${pal[0]} 0%, transparent 52%), radial-gradient(circle at 52% 82%, ${pal[2]} 0%, transparent 58%), linear-gradient(135deg, #141024 0%, #0b0a14 60%, #120c18 100%)`;

    const resetAll = useCallback(() => {
        resetClassicTuning();
        setLyricAlign('center');
        setLyricFontScale(1);
        setLyricFontStyle('sans');
        resetLyricOffset();
        resetImmersivePrefs();
    }, [resetClassicTuning, setLyricAlign, setLyricFontScale, setLyricFontStyle, resetLyricOffset, resetImmersivePrefs]);

    const controlsHidden = idle && !panelOpen;

    return (
        <section
            ref={sectionRef}
            tabIndex={-1}
            className={`pk-im-page ${open ? 'active' : ''} ${controlsHidden ? 'pk-idle' : ''} ${idleHard && !panelOpen ? 'pk-idle-hard' : ''}`}
            aria-label="沉浸动态歌词"
            aria-hidden={!open}
            data-pk-overlay="immersive"
            data-pk-visualizer="classic"
            data-pk-lyric-align={lyricAlign}
            data-pk-lyric-font-scale={lyricFontScale}
            data-pk-im-idle={controlsHidden ? '1' : '0'}
        >
            <div style={{ position: 'absolute', inset: 0, background: fallbackBg, zIndex: 0 }} />
            {open && (
                <div className="pk-im-canvas" data-testid="pickup-classic-visualizer">
                    <ClassicVisualizerLayer
                        currentTime={lyricCurrentTime}
                        duration={durationSec}
                        currentLineIndex={activeLineIndex}
                        lines={lines}
                        theme={theme}
                        audioPower={audioPower}
                        audioBands={audioBands}
                        isPlaying={isPlaying}
                        songTitle={song.title}
                        songArtist={song.artist}
                        songAlbum={song.album}
                        coverUrl={coverUrl}
                        seed={seed}
                        lyricsFontScale={lyricFontScale}
                        subtitleFontScale={subtitleFontScale}
                        subtitleContentMode={subtitleProps.subtitleContentMode}
                        hideTranslationSubtitle={subtitleProps.hideTranslationSubtitle}
                        showSubtitleTranslation={subtitleProps.showSubtitleTranslation}
                        subtitleOverlayLayout={subtitleProps.subtitleOverlayLayout}
                        showHarmonySubtitle={immersiveHarmony}
                        backgroundStaticMode={backgroundStaticMode}
                        background={background}
                        classicTuning={classicTuning}
                        onLyricLineSeek={handleSeekLyric}
                    />
                </div>
            )}
            <div className="pk-im-vignette" />

            <div className="pk-im-top">
                <div className="pk-im-top-left">
                    <button type="button" className="pk-im-pill" tabIndex={controlsHidden ? -1 : 0} onClick={closeImmersive} title="返回播放页（Esc）" data-pk-action="exit-immersive">
                        <Ic id="chev-l" size={15} /><span className="pk-back-txt">返回播放页</span>
                    </button>
                    <span className="pk-im-brand-tag" data-pk-brand="immersive">拾音 · 沉浸歌词</span>
                </div>
                <div className="pk-im-top-right">
                    <button
                        type="button"
                        className={`pk-im-pill ${panelOpen ? 'active' : ''}`}
                        tabIndex={controlsHidden ? -1 : 0}
                        onClick={() => setPanelOpen(v => !v)}
                        title="歌词调节（对齐 / 字号 / 字体 / 副字幕 / 背景）"
                        aria-expanded={panelOpen}
                        aria-haspopup="dialog"
                        data-pk-action="toggle-immersive-settings"
                    >
                        <Ic id="sliders" size={15} /><span>调节</span>
                    </button>
                    <button type="button" className="pk-im-pill" tabIndex={controlsHidden ? -1 : 0} onClick={toggleFullscreen} title="切换浏览器全屏（F）">
                        <Ic id={isFullscreen ? 'min' : 'max'} size={15} />
                        <span>{isFullscreen ? '退出全屏' : '全屏'}</span>
                    </button>
                    <button type="button" className="pk-im-pill" tabIndex={controlsHidden ? -1 : 0} style={{ width: 38, height: 38, padding: 0, justifyContent: 'center' }} onClick={closeImmersive} title="关闭沉浸层（Esc）" aria-label="关闭沉浸层">
                        <Ic id="x" size={16} />
                    </button>
                </div>
            </div>

            {open && panelOpen && (
                <div className="pk-im-settings" ref={panelRef} role="dialog" aria-label="歌词调节" data-pk-panel="immersive-settings" data-pk-panel-active-tab={panelTab}>
                    <div className="pk-im-settings-head">
                        <span className="pk-im-settings-title">歌词调节</span>
                        <button type="button" className="pk-im-settings-reset" onClick={resetAll} title="恢复默认">重置</button>
                    </div>

                    <div className="pk-im-tabs" role="tablist" aria-label="调节分组">
                        {([
                            ['lyrics', '歌词'],
                            ['subtitle', '副字幕'],
                            ['background', '背景'],
                        ] as Array<[PanelTab, string]>).map(([id, label]) => (
                            <button
                                key={id}
                                type="button"
                                role="tab"
                                aria-selected={panelTab === id}
                                className={`pk-im-tab ${panelTab === id ? 'active' : ''}`}
                                onClick={() => setPanelTab(id)}
                                data-pk-panel-tab={id}
                            >{label}</button>
                        ))}
                    </div>

                    {panelTab === 'lyrics' && (
                        <div className="pk-im-tab-body" data-pk-panel-body="lyrics">
                            <div className="pk-im-set-row">
                                <span className="pk-im-set-label">对齐方式</span>
                                <div className="pk-im-seg" role="group" aria-label="歌词对齐方式">
                                    {ALIGN_OPTIONS.map(o => (
                                        <button
                                            key={o.id}
                                            type="button"
                                            className={`pk-im-seg-btn ${lyricAlign === o.id ? 'active' : ''}`}
                                            aria-pressed={lyricAlign === o.id}
                                            onClick={() => setLyricAlign(o.id)}
                                            data-pk-align={o.id}
                                        >{o.label}</button>
                                    ))}
                                </div>
                            </div>

                            <div className="pk-im-set-row">
                                <span className="pk-im-set-label">字号 <em className="pk-num">{Math.round(lyricFontScale * 100)}%</em></span>
                                <div className="pk-im-seg" role="group" aria-label="歌词字号">
                                    {FONT_SCALE_STOPS.map(item => (
                                        <button
                                            key={item.value}
                                            type="button"
                                            className={`pk-im-seg-btn ${Math.abs(lyricFontScale - item.value) < 0.01 ? 'active' : ''}`}
                                            aria-pressed={Math.abs(lyricFontScale - item.value) < 0.01}
                                            onClick={() => setLyricFontScale(item.value)}
                                            data-pk-font-scale={item.value}
                                        >{item.label}</button>
                                    ))}
                                </div>
                            </div>

                            <div className="pk-im-set-row">
                                <span className="pk-im-set-label">字体</span>
                                <div className="pk-im-seg" role="group" aria-label="歌词字体">
                                    {FONT_STYLES.map(f => (
                                        <button
                                            key={f.id}
                                            type="button"
                                            className={`pk-im-seg-btn ${lyricFontStyle === f.id ? 'active' : ''}`}
                                            aria-pressed={lyricFontStyle === f.id}
                                            onClick={() => setLyricFontStyle(f.id)}
                                            data-pk-font-style={f.id}
                                        >{f.label}</button>
                                    ))}
                                </div>
                            </div>

                            <div className="pk-im-set-row">
                                <span className="pk-im-set-label">字重</span>
                                <div className="pk-im-seg" role="group" aria-label="歌词字重">
                                    {FONT_WEIGHT_OPTIONS.map(w => (
                                        <button
                                            key={w.value}
                                            type="button"
                                            className={`pk-im-seg-btn ${immersiveFontWeight === w.value ? 'active' : ''}`}
                                            aria-pressed={immersiveFontWeight === w.value}
                                            onClick={() => setImmersiveFontWeight(w.value)}
                                            data-pk-font-weight={w.value}
                                        >{w.label}</button>
                                    ))}
                                </div>
                            </div>

                            <div className="pk-im-set-row">
                                <span className="pk-im-set-label">动效强度</span>
                                <div className="pk-im-seg" role="group" aria-label="歌词动效强度">
                                    {ANIMATION_OPTIONS.map(a => (
                                        <button
                                            key={a.value}
                                            type="button"
                                            className={`pk-im-seg-btn ${resolvedAnimation === a.value ? 'active' : ''}`}
                                            aria-pressed={resolvedAnimation === a.value}
                                            onClick={() => setImmersiveAnimation(a.value)}
                                            data-pk-animation={a.value}
                                        >{a.label}</button>
                                    ))}
                                </div>
                            </div>

                            <div className="pk-im-set-row">
                                <span className="pk-im-set-label">排版模式</span>
                                <div className="pk-im-seg" role="group" aria-label="排版模式">
                                    <button type="button" className={`pk-im-seg-btn ${!classicLegacyLayout ? 'active' : ''}`} aria-pressed={!classicLegacyLayout} onClick={() => setClassicTuning({ useLegacyLayout: false })} data-pk-tuning="layout-adaptive">自适应</button>
                                    <button type="button" className={`pk-im-seg-btn ${classicLegacyLayout ? 'active' : ''}`} aria-pressed={classicLegacyLayout} onClick={() => setClassicTuning({ useLegacyLayout: true })} data-pk-tuning="layout-legacy">旧版</button>
                                </div>
                            </div>

                            <div className="pk-im-set-row">
                                <span className="pk-im-set-label">逐字旋转</span>
                                <button
                                    type="button"
                                    role="switch"
                                    aria-checked={classicWordRotation}
                                    className={`pk-im-switch ${classicWordRotation ? 'on' : ''}`}
                                    onClick={() => setClassicTuning({ enableWordRotation: !classicWordRotation })}
                                    data-pk-tuning="wordRotation"
                                ><i /></button>
                            </div>

                            <div className="pk-im-set-row pk-im-offset-row">
                                <span className="pk-im-set-label">歌词微调 <em className="pk-num" data-pk-offset-value="true">{formatOffsetSec(lyricOffsetMs)}</em></span>
                                <div className="pk-im-offset-ctrl" role="group" aria-label="歌词时间偏移" data-pk-lyric-offset-control="immersive">
                                    <button type="button" className="pk-im-offset-btn" onClick={() => adjustLyricOffset(-100)} title="歌词提前 0.1s" data-pk-offset-action="minus">−0.1s</button>
                                    <button type="button" className="pk-im-offset-btn" onClick={() => adjustLyricOffset(100)} title="歌词延后 0.1s" data-pk-offset-action="plus">+0.1s</button>
                                    <button type="button" className="pk-im-offset-btn reset" onClick={resetLyricOffset} title="偏移归零" data-pk-offset-action="reset">归零</button>
                                </div>
                            </div>
                        </div>
                    )}

                    {panelTab === 'subtitle' && (
                        <div className="pk-im-tab-body" data-pk-panel-body="subtitle">
                            <div className="pk-im-set-row">
                                <span className="pk-im-set-label">副字幕</span>
                                <div className="pk-im-seg" role="group" aria-label="副字幕">
                                    {SUBTITLE_OPTIONS.map(o => (
                                        <button
                                            key={o.value}
                                            type="button"
                                            className={`pk-im-seg-btn ${immersiveSubtitleMode === o.value ? 'active' : ''}`}
                                            aria-pressed={immersiveSubtitleMode === o.value}
                                            onClick={() => setImmersiveSubtitleMode(o.value)}
                                            data-pk-subtitle-mode={o.value}
                                        >{o.label}</button>
                                    ))}
                                </div>
                            </div>

                            <div className="pk-im-set-row">
                                <span className="pk-im-set-label">和声字幕</span>
                                <button
                                    type="button"
                                    role="switch"
                                    aria-checked={immersiveHarmony}
                                    className={`pk-im-switch ${immersiveHarmony ? 'on' : ''}`}
                                    onClick={() => setImmersiveHarmony(!immersiveHarmony)}
                                    data-pk-subtitle-harmony="true"
                                ><i /></button>
                            </div>
                        </div>
                    )}

                    {panelTab === 'background' && (
                        <div className="pk-im-tab-body" data-pk-panel-body="background">
                            <div className="pk-im-set-row">
                                <span className="pk-im-set-label">封面柔光</span>
                                <div className="pk-im-seg" role="group" aria-label="封面柔光浓度">
                                    {GLOW_OPTIONS.map(o => (
                                        <button
                                            key={o.value}
                                            type="button"
                                            className={`pk-im-seg-btn ${immersiveGlow === o.value ? 'active' : ''}`}
                                            aria-pressed={immersiveGlow === o.value}
                                            onClick={() => setImmersiveGlow(o.value)}
                                            title={`封面柔光 ${o.label}`}
                                            data-pk-glow={o.value}
                                        >{o.label}</button>
                                    ))}
                                </div>
                            </div>

                            <div className="pk-im-set-row">
                                <span className="pk-im-set-label">背景动画</span>
                                <button
                                    type="button"
                                    role="switch"
                                    aria-checked={immersiveBgAnim}
                                    className={`pk-im-switch ${immersiveBgAnim ? 'on' : ''}`}
                                    onClick={() => setImmersiveBgAnim(!immersiveBgAnim)}
                                    data-pk-bg-anim="true"
                                ><i /></button>
                            </div>

                            <label className="pk-im-set-row pk-im-set-slider">
                                <span className="pk-im-set-label">呼吸浮动 <em className="pk-num">{classicBreathing.toFixed(2)}×</em></span>
                                <input
                                    type="range" min={0} max={2} step={0.05} value={classicBreathing}
                                    aria-label="呼吸浮动范围"
                                    onChange={(e) => setClassicTuning({ breathingFloatMultiplier: Number(e.target.value) })}
                                    data-pk-tuning="breathing"
                                />
                            </label>

                            <label className="pk-im-set-row pk-im-set-slider">
                                <span className="pk-im-set-label">单词间距 <em className="pk-num">{classicWordSpacing.toFixed(2)}×</em></span>
                                <input
                                    type="range" min={0} max={2} step={0.05} value={classicWordSpacing}
                                    aria-label="单词间距"
                                    disabled={classicLegacyLayout}
                                    onChange={(e) => setClassicTuning({ wordSpacing: Number(e.target.value) })}
                                    data-pk-tuning="wordSpacing"
                                />
                            </label>

                            <div className="pk-im-set-row">
                                <span className="pk-im-set-label">防止文字重叠</span>
                                <button
                                    type="button"
                                    role="switch"
                                    aria-checked={classicAvoidOverlap}
                                    disabled={classicLegacyLayout}
                                    className={`pk-im-switch ${classicAvoidOverlap ? 'on' : ''}`}
                                    onClick={() => setClassicTuning({ avoidOverlap: !classicAvoidOverlap })}
                                    data-pk-tuning="avoidOverlap"
                                ><i /></button>
                            </div>
                        </div>
                    )}
                </div>
            )}

            <div className="pk-im-bottom">
                <ImmersiveProgressBar durationSec={durationSec} onSeek={handleSeek} />
                <div className="pk-im-btns">
                    <button type="button" className="pk-im-pill pk-im-pill-play" tabIndex={controlsHidden ? -1 : 0} onClick={cycleLoopMode} title="循环模式" aria-label="循环模式">
                        <Ic id={loopMode === 'one' ? 'repeat-one' : 'repeat'} size={17} />
                    </button>
                    <button type="button" className="pk-im-pill pk-im-pill-play" tabIndex={controlsHidden ? -1 : 0} onClick={prevSong} title="上一首" aria-label="上一首">
                        <Ic id="prev" />
                    </button>
                    <button type="button" className="pk-im-play-main" tabIndex={controlsHidden ? -1 : 0} onClick={togglePlay} aria-label={isPlaying ? '暂停' : '播放'}>
                        <Ic id={isPlaying ? 'pause' : 'play'} size={22} />
                    </button>
                    <button type="button" className="pk-im-pill pk-im-pill-play" tabIndex={controlsHidden ? -1 : 0} onClick={nextSong} title="下一首" aria-label="下一首">
                        <Ic id="next" />
                    </button>
                    <button type="button" className="pk-im-pill pk-im-pill-play" tabIndex={controlsHidden ? -1 : 0} onClick={openPlayer} title="返回普通播放页" aria-label="返回普通播放页">
                        <Ic id="disc" size={17} />
                    </button>
                </div>
            </div>
        </section>
    );
};

/* 第五轮 Q8=A：外层 React.memo —— PickUpShell 每 200ms（positionSec）重渲染不再波及沉浸层子树 */
export const ImmersiveClassicPage = React.memo(ImmersiveClassicPageInner);
