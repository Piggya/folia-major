// src/components/pickup/ImmersiveClassicPage.tsx
// PickUp 沉浸动态歌词层：直接挂载 Folia 官方纯 props 组件 <VisualizerRenderer mode="classic">。
// - 不重写歌词渲染器：逐字旋转点亮、辉光与呼吸动画完全由 Folia classic 自身实现；
// - 时间信号使用 Folia motionSignals.lyricCurrentTime，lines 来自 parserCore，seed 使用歌曲 id；
// - 背景使用 Folia 内置 common（封面柔光 + 无 3D/重型依赖），并覆盖顶部品牌角标为「拾音 · 沉浸歌词」；
// - 可调项（对齐 / 字号 / 字体 / classic 流光参数 / 副字幕）对齐 Folia 原 classic 设置面板：全部透传给官方
//   VisualizerRenderer 的 props（classicTuning / lyricsFontScale / theme / subtitle*），不自己重排歌词。

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motionValue } from 'framer-motion';
import VisualizerRenderer from '../visualizer/VisualizerRenderer';
import { useVisualizerSettingsStore } from '../../stores/useVisualizerSettingsStore';
import type { Theme } from '../../types';
import { COVER_PALETTES, fmtTime } from './pickupMockData';
import { selectCurrentSong, usePickUpStore } from './pickupStore';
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
// Q2=A：歌词字号档位上限 1.4→1.3（最大 93.6px 不再超大），四档命名互不重复（不再两个「特大」）
const FONT_SCALE_STOPS: Array<{ value: number; label: string }> = [
    { value: 0.85, label: '小' },
    { value: 1.0, label: '标准' },
    { value: 1.15, label: '大' },
    { value: 1.3, label: '特大' },
];

export const ImmersiveClassicPage: React.FC<Props> = ({ lines, activeLineIndex }) => {
    const open = usePickUpStore(s => s.immersiveOpen);
    const song = usePickUpStore(selectCurrentSong);
    const positionSec = usePickUpStore(s => s.positionSec);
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

    const [isFullscreen, setIsFullscreen] = useState(Boolean(document.fullscreenElement));
    const [idle, setIdle] = useState(false);
    const [panelOpen, setPanelOpen] = useState(false);
    const panelRef = useRef<HTMLDivElement>(null);

    const fallbackCoverDataUri = buildCoverDataUri(song.cover, song.title);
    const engine = getPickupAudioEngine();
    const audioBands = engine.audioBands;
    const audioPower = engine.audioPower;
    const lyricCurrentTime = engine.lyricTime;
    const ratio = durationSec > 0 ? Math.min(1, Math.max(0, positionSec / durationSec)) : 0;

    const handleSeekLyric = useCallback((lyricTimeSec: number) => {
        // classic 回调的是原始歌词行秒数；当前歌词时钟已按 offset 平移，跳回对应音频位置需加回 offsetSec
        seekTo(getPickupAudioEngine().audioSeekTargetForLyricTime(lyricTimeSec));
    }, [seekTo]);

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

    useEffect(() => {
        if (!open) { setIdle(false); return; }
        let timer = 0;
        const arm = () => {
            setIdle(false);
            window.clearTimeout(timer);
            timer = window.setTimeout(() => setIdle(true), 4200);
        };
        arm();
        window.addEventListener('pointermove', arm);
        window.addEventListener('pointerdown', arm);
        return () => {
            window.clearTimeout(timer);
            window.removeEventListener('pointermove', arm);
            window.removeEventListener('pointerdown', arm);
        };
    }, [open]);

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

    // 主题：字体风格/字重透传给 Folia 官方 VisualizerRenderer（classic 通过 resolveThemeFontStack / resolveThemeFontWeight 读取）
    const theme: Theme = {
        ...IMMERSIVE_THEME,
        fontStyle: lyricFontStyle,
        fontWeight: 700,
    };
    const classicTuning: ClassicTuning = {
        enableWordRotation: classicWordRotation,
        breathingFloatMultiplier: classicBreathing,
        useLegacyLayout: classicLegacyLayout,
        wordSpacing: classicWordSpacing,
        avoidOverlap: classicAvoidOverlap,
        lyricAlign,
    };

    // 背景画布的静态打底（当官方背景层首帧尚未就绪时兜底，确保首帧即暖色柔光）
    const pal = COVER_PALETTES[song.cover % 12];
    const fallbackBg = `radial-gradient(circle at 24% 30%, ${pal[1]} 0%, transparent 56%), radial-gradient(circle at 76% 34%, ${pal[0]} 0%, transparent 52%), radial-gradient(circle at 52% 82%, ${pal[2]} 0%, transparent 58%), linear-gradient(135deg, #141024 0%, #0b0a14 60%, #120c18 100%)`;

    return (
        <section
            className={`pk-im-page ${open ? 'active' : ''} ${idle && !panelOpen ? 'pk-idle' : ''}`}
            aria-label="沉浸动态歌词"
            aria-hidden={!open}
            data-pk-overlay="immersive"
            data-pk-visualizer="classic"
            data-pk-lyric-align={lyricAlign}
            data-pk-lyric-font-scale={lyricFontScale}
        >
            <div style={{ position: 'absolute', inset: 0, background: fallbackBg, zIndex: 0 }} />
            {open && (
                <div className="pk-im-canvas" data-testid="pickup-classic-visualizer">
                    <VisualizerRenderer
                        mode="classic"
                        currentTime={lyricCurrentTime}
                        duration={durationSec}
                        currentLineIndex={activeLineIndex}
                        lines={lines}
                        theme={theme}
                        subtitleTheme={theme}
                        isDaylight={false}
                        audioPower={audioPower}
                        audioBands={audioBands}
                        showText
                        songTitle={song.title}
                        songArtist={song.artist}
                        songAlbum={song.album}
                        coverUrl={song.coverUrl || fallbackCoverDataUri}
                        seed={`pickup-${song.id}`}
                        paused={!isPlaying}
                        lyricsFontScale={lyricFontScale}
                        subtitleFontScale={Math.min(1.3, Math.max(0.85, lyricFontScale))}
                        showSubtitleTranslation
                        hideTranslationSubtitle={false}
                        subtitleContentMode="translation"
                        onLyricLineSeek={handleSeekLyric}
                        background={{
                            mode: 'common',
                            common: {
                                useCoverColorBg: true,
                                disableGeometricBackground: true,
                                disableVignette: false,
                            },
                        }}
                        classicTuning={classicTuning}
                    />
                </div>
            )}
            <div className="pk-im-vignette" />

            <div className="pk-im-top">
                <div className="pk-im-top-left">
                    <button type="button" className="pk-im-pill" onClick={closeImmersive} title="返回播放页（Esc）" data-pk-action="exit-immersive">
                        <Ic id="chev-l" size={15} /><span className="pk-back-txt">返回播放页</span>
                    </button>
                    <span className="pk-im-brand-tag" data-pk-brand="immersive">拾音 · 沉浸歌词</span>
                </div>
                <div className="pk-im-top-right">
                    <button
                        type="button"
                        className={`pk-im-pill ${panelOpen ? 'active' : ''}`}
                        onClick={() => setPanelOpen(v => !v)}
                        title="歌词调节（对齐 / 字号 / 字体 / 流光参数）"
                        aria-expanded={panelOpen}
                        aria-haspopup="dialog"
                        data-pk-action="toggle-immersive-settings"
                    >
                        <Ic id="sliders" size={15} /><span>调节</span>
                    </button>
                    <button type="button" className="pk-im-pill" onClick={toggleFullscreen} title="切换浏览器全屏（F）">
                        <Ic id={isFullscreen ? 'min' : 'max'} size={15} />
                        <span>{isFullscreen ? '退出全屏' : '全屏'}</span>
                    </button>
                    <button type="button" className="pk-im-pill" style={{ width: 38, height: 38, padding: 0, justifyContent: 'center' }} onClick={closeImmersive} title="关闭沉浸层（Esc）" aria-label="关闭沉浸层">
                        <Ic id="x" size={16} />
                    </button>
                </div>
            </div>

            {open && panelOpen && (
                <div className="pk-im-settings" ref={panelRef} role="dialog" aria-label="歌词调节" data-pk-panel="immersive-settings">
                    <div className="pk-im-settings-head">
                        <span className="pk-im-settings-title">歌词调节</span>
                        <button type="button" className="pk-im-settings-reset" onClick={() => { resetClassicTuning(); setLyricAlign('center'); setLyricFontScale(1); setLyricFontStyle('sans'); resetLyricOffset(); }} title="恢复默认">重置</button>
                    </div>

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

                    <div className="pk-im-set-row pk-im-offset-row">
                        <span className="pk-im-set-label">歌词微调 <em className="pk-num" data-pk-offset-value="true">{formatOffsetSec(lyricOffsetMs)}</em></span>
                        <div className="pk-im-offset-ctrl" role="group" aria-label="歌词时间偏移" data-pk-lyric-offset-control="immersive">
                            <button type="button" className="pk-im-offset-btn" onClick={() => adjustLyricOffset(-100)} title="歌词提前 0.1s" data-pk-offset-action="minus">−0.1s</button>
                            <button type="button" className="pk-im-offset-btn" onClick={() => adjustLyricOffset(100)} title="歌词延后 0.1s" data-pk-offset-action="plus">+0.1s</button>
                            <button type="button" className="pk-im-offset-btn reset" onClick={resetLyricOffset} title="偏移归零" data-pk-offset-action="reset">归零</button>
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

                    <div className="pk-im-set-row">
                        <span className="pk-im-set-label">排版模式</span>
                        <div className="pk-im-seg" role="group" aria-label="排版模式">
                            <button type="button" className={`pk-im-seg-btn ${!classicLegacyLayout ? 'active' : ''}`} aria-pressed={!classicLegacyLayout} onClick={() => setClassicTuning({ useLegacyLayout: false })} data-pk-tuning="layout-adaptive">自适应</button>
                            <button type="button" className={`pk-im-seg-btn ${classicLegacyLayout ? 'active' : ''}`} aria-pressed={classicLegacyLayout} onClick={() => setClassicTuning({ useLegacyLayout: true })} data-pk-tuning="layout-legacy">旧版</button>
                        </div>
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

            <div className="pk-im-bottom">
                <div className="pk-im-bar">
                    <span>{fmtTime(positionSec)}</span>
                    <div
                        className="pk-progress-track"
                        onClick={(e) => {
                            const r = e.currentTarget.getBoundingClientRect();
                            const p = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
                            seekTo(p * durationSec);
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
                <div className="pk-im-btns">
                    <button type="button" className="pk-im-pill pk-im-pill-play" onClick={cycleLoopMode} title="循环模式" aria-label="循环模式">
                        <Ic id={loopMode === 'one' ? 'repeat-one' : 'repeat'} size={17} />
                    </button>
                    <button type="button" className="pk-im-pill pk-im-pill-play" onClick={prevSong} title="上一首" aria-label="上一首">
                        <Ic id="prev" />
                    </button>
                    <button type="button" className="pk-im-play-main" onClick={togglePlay} aria-label={isPlaying ? '暂停' : '播放'}>
                        <Ic id={isPlaying ? 'pause' : 'play'} size={22} />
                    </button>
                    <button type="button" className="pk-im-pill pk-im-pill-play" onClick={nextSong} title="下一首" aria-label="下一首">
                        <Ic id="next" />
                    </button>
                    <button type="button" className="pk-im-pill pk-im-pill-play" onClick={openPlayer} title="返回普通播放页" aria-label="返回普通播放页">
                        <Ic id="disc" size={17} />
                    </button>
                </div>
            </div>
        </section>
    );
};

void motionValue;
