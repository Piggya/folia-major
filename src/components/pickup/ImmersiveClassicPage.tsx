// src/components/pickup/ImmersiveClassicPage.tsx
// PickUp 沉浸动态歌词层：直接挂载 Folia 官方纯 props 组件 <VisualizerRenderer mode="classic">。
// - 不重写歌词渲染器：逐字旋转点亮、辉光与呼吸动画完全由 Folia classic 自身实现；
// - 时间信号使用 Folia motionSignals.lyricCurrentTime，lines 来自 parserCore，seed 使用歌曲 id；
// - 背景使用 Folia 内置 common（封面柔光 + 无 3D/重型依赖），并覆盖顶部品牌角标为「拾音」（无 FOLIA·CLASSIC）。

import React, { useCallback, useEffect, useState } from 'react';
import { motionValue } from 'framer-motion';
import VisualizerRenderer from '../visualizer/VisualizerRenderer';
import { useVisualizerSettingsStore } from '../../stores/useVisualizerSettingsStore';
import type { Theme } from '../../types';
import { COVER_PALETTES, fmtTime } from './pickupMockData';
import { selectCurrentSong, usePickUpStore } from './pickupStore';
import { getPickupAudioEngine } from './pickupAudioEngine';
import { Ic } from './PickUpIcons';
import type { Line } from '../../types';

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

export const ImmersiveClassicPage: React.FC<Props> = ({ lines, activeLineIndex }) => {
    const open = usePickUpStore(s => s.immersiveOpen);
    const song = usePickUpStore(selectCurrentSong);
    const positionSec = usePickUpStore(s => s.positionSec);
    const durationSec = usePickUpStore(s => s.durationSec);
    const isPlaying = usePickUpStore(s => s.isPlaying);
    const loopMode = usePickUpStore(s => s.loopMode);
    const lyricsFontLarge = usePickUpStore(s => s.lyricsFontLarge);

    const closeImmersive = usePickUpStore(s => s.closeImmersive);
    const togglePlay = usePickUpStore(s => s.togglePlay);
    const nextSong = usePickUpStore(s => s.nextSong);
    const prevSong = usePickUpStore(s => s.prevSong);
    const seekTo = usePickUpStore(s => s.seekTo);
    const cycleLoopMode = usePickUpStore(s => s.cycleLoopMode);
    const toggleLyricFontSize = usePickUpStore(s => s.toggleLyricFontSize);
    const openPlayer = usePickUpStore(s => s.openPlayer);

    const [isFullscreen, setIsFullscreen] = useState(Boolean(document.fullscreenElement));
    const [idle, setIdle] = useState(false);

    const fallbackCoverDataUri = buildCoverDataUri(song.cover, song.title);
    const engine = getPickupAudioEngine();
    const audioBands = engine.audioBands;
    const audioPower = engine.audioPower;
    const lyricCurrentTime = engine.lyricTime;
    const ratio = durationSec > 0 ? Math.min(1, Math.max(0, positionSec / durationSec)) : 0;

    const handleSeekLyric = useCallback((lyricTimeSec: number) => {
        // classic 点击歌词回调的是歌词轴秒数；lines 的时间戳已按曲长放大为歌曲秒数，直接 seek。
        seekTo(lyricTimeSec);
    }, [seekTo]);

    // 从普通播放页或「沉浸歌词」胶囊一键切入时同步官方 classic 模式设置（保持 classic 视觉模式）
    useEffect(() => {
        if (open) {
            const st = useVisualizerSettingsStore.getState();
            if (st.visualizerMode !== 'classic') st.handleSetVisualizerMode('classic');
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

    // 背景画布的静态打底（当官方背景层首帧尚未就绪时兜底，确保首帧即暖色柔光）
    const pal = COVER_PALETTES[song.cover % 12];
    const fallbackBg = `radial-gradient(circle at 24% 30%, ${pal[1]} 0%, transparent 56%), radial-gradient(circle at 76% 34%, ${pal[0]} 0%, transparent 52%), radial-gradient(circle at 52% 82%, ${pal[2]} 0%, transparent 58%), linear-gradient(135deg, #141024 0%, #0b0a14 60%, #120c18 100%)`;

    return (
        <section
            className={`pk-im-page ${open ? 'active' : ''} ${idle ? 'pk-idle' : ''}`}
            aria-label="沉浸动态歌词"
            aria-hidden={!open}
            data-pk-overlay="immersive"
            data-pk-visualizer="classic"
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
                        theme={IMMERSIVE_THEME}
                        subtitleTheme={IMMERSIVE_THEME}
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
                        lyricsFontScale={lyricsFontLarge ? 1.22 : 1}
                        subtitleFontScale={1}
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
                        classicTuning={{
                            enableWordRotation: true,
                            breathingFloatMultiplier: 1,
                            useLegacyLayout: false,
                            wordSpacing: 0.7,
                            avoidOverlap: false,
                        }}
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
                    <button type="button" className="pk-im-pill" onClick={toggleLyricFontSize} title="切换歌词字号">
                        字号 · {lyricsFontLarge ? '大字' : '标准'}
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
