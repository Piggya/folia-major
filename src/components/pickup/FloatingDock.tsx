// src/components/pickup/FloatingDock.tsx
// PickUp Floating Dock 悬浮液态玻璃播放胶囊（规范附 B）：
// - 不贴底（左右与底部 14px）、26px 大圆角、blur(26px) saturate(160%)、1px 白折射描边与强内高光；
// - 点击胶囊整体（封面/歌名/歌手/空白区）打开普通播放页；所有按钮/进度/音量控件隔离不冒泡；
// - 心形紧随歌名右侧固定 12px（.pk-bb-meta { flex: 0 1 auto }）；
// - 手机端为悬浮 mini 胶囊（Tab 栏上方 10px）+ 底部四入口 Tab 栏。

import React, { useEffect, useRef, useState } from 'react';
import { selectCurrentSong, usePickUpStore } from './pickupStore';
import { fmtTime, PLATFORMS } from './pickupMockData';
import { CoverArt, HeartButton, TagBadge } from './PickUpShared';
import { Ic } from './PickUpIcons';

const LoopIconName = (mode: 'all' | 'one' | 'off') => (mode === 'one' ? 'repeat-one' : 'repeat');

export const FloatingDock: React.FC = () => {
    const song = usePickUpStore(selectCurrentSong);
    const positionSec = usePickUpStore(s => s.positionSec);
    const durationSec = usePickUpStore(s => s.durationSec);
    const isPlaying = usePickUpStore(s => s.isPlaying);
    const loopMode = usePickUpStore(s => s.loopMode);
    const quality = usePickUpStore(s => s.quality);
    const qualityLevels = usePickUpStore(s => s.qualityLevels);
    const playVia = usePickUpStore(s => s.playVia);
    const volume = usePickUpStore(s => s.volume);
    const playerOpen = usePickUpStore(s => s.playerOpen);
    const queueOpen = usePickUpStore(s => s.queueOpen);
    const route = usePickUpStore(s => s.route);
    // 第四轮 ② Q2=A：「正在切换 →《下一首》」轻提示绑定到 Dock 歌手行（.pk-bb-artist 临时替换文字，主标题 .pk-bb-title 不动）
    const switchingHint = usePickUpStore(s => s.switchingHint);
    const switchingText = usePickUpStore(s => s.switchingText);
    const switchingTargetName = usePickUpStore(s => s.switchingTargetName);
    const switchingPending = usePickUpStore(s => Boolean(s.pendingSwitch));
    const showSwitchHint = switchingHint && switchingPending && Boolean(switchingText);

    const openPlayer = usePickUpStore(s => s.openPlayer);
    const openImmersive = usePickUpStore(s => s.openImmersive);
    const togglePlay = usePickUpStore(s => s.togglePlay);
    const nextSong = usePickUpStore(s => s.nextSong);
    const prevSong = usePickUpStore(s => s.prevSong);
    const seekTo = usePickUpStore(s => s.seekTo);
    const cycleLoopMode = usePickUpStore(s => s.cycleLoopMode);
    const selectQuality = usePickUpStore(s => s.selectQuality);
    const setVolume = usePickUpStore(s => s.setVolume);
    const toggleMute = usePickUpStore(s => s.toggleMute);
    const setQueueOpen = usePickUpStore(s => s.setQueueOpen);
    const navigate = usePickUpStore(s => s.navigate);

    const ratio = durationSec > 0 ? Math.min(1, Math.max(0, positionSec / durationSec)) : 0;
    const viaText = playVia && playVia !== 'account' ? ' · 聚合通道' : '';
    // 第五轮 ④：去掉「已切换来源：」前缀，只留「· 聚合通道」（音频源统一标注口径不变）
    const switchNote = song.playSrc && song.playSrc !== song.originSrc ? ` · 聚合通道` : viaText;
    const hasQualityChoice = qualityLevels.length > 1;
    const [qMenuOpen, setQMenuOpen] = useState(false);
    const [qFocus, setQFocus] = useState(0);
    const qWrapRef = useRef<HTMLDivElement>(null);
    const qBtnRef = useRef<HTMLButtonElement>(null);
    useEffect(() => { if (!hasQualityChoice && qMenuOpen) setQMenuOpen(false); }, [hasQualityChoice, qMenuOpen]);
    // 打开菜单时只设一次初始焦点；按键处理用 ref 读取最新档位列表，避免每次 focus 变化重跑 effect 把焦点重置回当前档
    const levelsRef = useRef(qualityLevels);
    levelsRef.current = qualityLevels;
    const focusRef = useRef(0);
    useEffect(() => {
        if (!qMenuOpen) return;
        const init = Math.max(0, qualityLevels.findIndex(l => l.label === quality));
        focusRef.current = init;
        setQFocus(init);
        const onKey = (e: KeyboardEvent) => {
            const list = levelsRef.current;
            if (!list.length) return;
            if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); setQMenuOpen(false); qBtnRef.current?.focus(); }
            else if (e.key === 'ArrowDown') { e.preventDefault(); e.stopImmediatePropagation(); focusRef.current = (focusRef.current + 1) % list.length; setQFocus(focusRef.current); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); e.stopImmediatePropagation(); focusRef.current = (focusRef.current - 1 + list.length) % list.length; setQFocus(focusRef.current); }
            else if (e.key === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); const lv = list[focusRef.current]; if (lv) { setQMenuOpen(false); void selectQuality(lv.id); } }
        };
        const onDown = (e: PointerEvent) => { const t = e.target as Node | null; if (t && (qWrapRef.current?.contains(t) || qBtnRef.current?.contains(t))) return; setQMenuOpen(false); };
        window.addEventListener('keydown', onKey, true);
        window.addEventListener('pointerdown', onDown, true);
        return () => { window.removeEventListener('keydown', onKey, true); window.removeEventListener('pointerdown', onDown, true); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [qMenuOpen]);

    const handleBarClick = (e: React.MouseEvent<HTMLElement>) => {
        const target = e.target as HTMLElement;
        if (target.closest('button, a, input, .pk-progress-track, .pk-vol-pop, .pk-vol-slider')) return;
        openPlayer();
    };

    const seekByEvent = (e: React.MouseEvent<HTMLDivElement>) => {
        const r = e.currentTarget.getBoundingClientRect();
        const p = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
        seekTo(p * durationSec);
    };

    const setVolByEvent = (e: React.MouseEvent<HTMLDivElement>) => {
        const r = e.currentTarget.getBoundingClientRect();
        const v = Math.round(Math.min(1, Math.max(0, (r.bottom - e.clientY) / r.height)) * 100);
        setVolume(v);
    };

    const currentNav = route.name === 'home' ? 'home' : route.name === 'explore' ? 'explore' : route.name === 'charts' ? 'charts' : route.name === 'library' ? 'library' : '';

    return (
        <>
            <footer
                className="pk-bottombar"
                id="pickupBottomBar"
                aria-label="播放控制条"
                onClick={handleBarClick}
                data-pk-dock="floating"
            >
                <div className="pk-bb-left">
                    <div className="pk-bb-cover-btn"><CoverArt ci={song.cover} label={song.title} srcUrl={song.coverUrl} /></div>
                    <div className="pk-bb-meta">
                        <div className="pk-bb-title">
                            <span className="pk-ellipsis" title={song.title}>{song.title}</span>
                            <TagBadge tag={song.tag} />
                        </div>
                        <div
                            className="pk-bb-artist"
                            data-pk-switching-hint="dock"
                            data-pk-switching-visible={showSwitchHint ? '1' : '0'}
                            data-pk-switching-pending={switchingPending ? '1' : '0'}
                            data-pk-switching-target={switchingTargetName}
                            data-pk-switching-text={showSwitchHint ? switchingText : ''}
                        >
                            {showSwitchHint ? (
                                <span key={switchingText} className="pk-switching-text" data-pk-switching-text-node="dock">{switchingText}</span>
                            ) : `${song.artist} · ${song.album}${switchNote}`}
                        </div>
                    </div>
                    <HeartButton id={song.id} size={16} title="喜欢当前歌曲" />
                </div>

                <div className="pk-bb-mini-controls">
                    <button type="button" className="pk-icon-btn" onClick={togglePlay} aria-label="播放或暂停">
                        <Ic id={isPlaying ? 'pause' : 'play'} size={20} />
                    </button>
                    <button type="button" className="pk-icon-btn" onClick={nextSong} aria-label="下一首">
                        <Ic id="next" size={20} />
                    </button>
                </div>

                <div className="pk-bb-center">
                    <div className="pk-bb-btns">
                        <button type="button" className={`pk-ctrl-btn ${loopMode !== 'all' ? 'active' : ''}`} title={`播放模式：${loopMode === 'all' ? '列表循环' : loopMode === 'one' ? '单曲循环' : '随机播放'}`} onClick={cycleLoopMode} aria-label="循环模式">
                            <Ic id={LoopIconName(loopMode)} size={16} />
                        </button>
                        <button type="button" className="pk-ctrl-btn" title="上一首" onClick={prevSong} aria-label="上一首"><Ic id="prev" /></button>
                        <button type="button" className="pk-play-main" title="播放 / 暂停（空格）" onClick={togglePlay} aria-label="播放或暂停">
                            <Ic id={isPlaying ? 'pause' : 'play'} size={20} />
                        </button>
                        <button type="button" className="pk-ctrl-btn" title="下一首" onClick={nextSong} aria-label="下一首"><Ic id="next" /></button>
                        <button type="button" className={`pk-ctrl-btn ${queueOpen ? 'active' : ''}`} title="列表（Q）" onClick={() => setQueueOpen(!queueOpen)} aria-label="列表">
                            <Ic id="list" size={17} />
                        </button>
                    </div>
                    <div className="pk-bb-progress">
                        <span className="pk-num">{fmtTime(positionSec)}</span>
                        <div className="pk-progress-track" onClick={seekByEvent} role="slider" aria-label="播放进度" aria-valuenow={Math.round(positionSec)} aria-valuemax={Math.round(durationSec)}>
                            <div className="pk-progress-fill-wrap"><div className="pk-progress-fill" style={{ transform: `scaleX(${ratio.toFixed(4)})` }} /></div>
                        </div>
                        <span className="pk-num">{fmtTime(durationSec)}</span>
                    </div>
                </div>

                <div className="pk-bb-right">
                    {hasQualityChoice && (
                        <div className="pk-quality-wrap pk-quality-wrap-up" ref={qWrapRef}>
                            <button
                                ref={qBtnRef}
                                type="button"
                                className={`pk-chip-btn pk-quality-chip ${qMenuOpen ? 'active' : ''}`}
                                onClick={(e) => { e.stopPropagation(); setQMenuOpen(v => !v); }}
                                title="音质"
                                aria-haspopup="listbox"
                                aria-expanded={qMenuOpen}
                                data-pk-action="dock-quality-menu"
                                data-pk-quality-current={quality}
                            >{quality} <Ic id="chev-d" size={11} /></button>
                            {qMenuOpen && (
                                <div className="pk-quality-menu pk-quality-menu-dock" role="listbox" aria-label="音质选择" data-pk-quality-menu="dock" onClick={(e) => e.stopPropagation()}>
                                    <div className="pk-quality-menu-head">音质</div>
                                    {qualityLevels.map((lv, i) => {
                                        const active = lv.label === quality;
                                        return (
                                            <button
                                                key={lv.id}
                                                type="button"
                                                role="option"
                                                aria-selected={active}
                                                className={`pk-quality-opt ${active ? 'active' : ''} ${i === qFocus ? 'focused' : ''}`}
                                                onMouseEnter={() => setQFocus(i)}
                                                onClick={() => { setQMenuOpen(false); void selectQuality(lv.id); }}
                                                data-pk-quality-option={lv.id}
                                            >
                                                <span className="pk-quality-opt-name">{lv.label}{lv.format ? <em>{lv.format.toUpperCase()}</em> : null}</span>
                                                <span className="pk-quality-opt-meta pk-num">{lv.kbps > 0 ? `${Math.round(lv.kbps)}kbps` : ''}{active ? ' · 当前' : ''}</span>
                                                {active && <Ic id="check" size={13} />}
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}
                    <button type="button" className={`pk-chip-btn ${playerOpen ? 'active' : ''}`} onClick={openPlayer} title="打开普通播放页">歌词</button>
                    <button type="button" className="pk-im-entry" onClick={openImmersive} title="一键进入沉浸动态歌词（快捷键 I）" data-pk-action="dock-immersive">
                        <Ic id="sparkle" size={14} />
                        <span className="pk-im-txt">沉浸歌词</span>
                    </button>
                    <div className="pk-vol-wrap">
                        <button type="button" className="pk-icon-btn" onClick={toggleMute} title="音量（点击静音）" aria-label="音量">
                            <Ic id={volume === 0 ? 'vol-mute' : 'vol'} size={18} />
                        </button>
                        <div className="pk-vol-pop">
                            <span className="pk-num" style={{ fontSize: 11, color: 'var(--text-2)' }}>{volume}</span>
                            <div className="pk-vol-slider" onClick={setVolByEvent} role="slider" aria-label="音量" aria-valuenow={volume} aria-valuemax={100}>
                                <div className="pk-vol-slider-fill" style={{ height: `${volume}%` }} />
                            </div>
                        </div>
                    </div>
                </div>
            </footer>

            <nav className="pk-tabbar" aria-label="手机底部导航">
                <button type="button" className={`pk-m-tab ${currentNav === 'home' ? 'active' : ''}`} onClick={() => navigate({ name: 'home' })}>
                    <Ic id="home" size={20} />首页
                </button>
                <button type="button" className={`pk-m-tab ${currentNav === 'explore' ? 'active' : ''}`} onClick={() => navigate({ name: 'explore' })}>
                    <Ic id="disc" size={20} />歌单
                </button>
                <button type="button" className={`pk-m-tab ${currentNav === 'charts' ? 'active' : ''}`} onClick={() => navigate({ name: 'charts' })}>
                    <Ic id="chart" size={20} />榜单
                </button>
                <button type="button" className={`pk-m-tab ${currentNav === 'library' ? 'active' : ''}`} onClick={() => navigate({ name: 'library' })}>
                    <Ic id="library" size={20} />我的
                </button>
            </nav>
        </>
    );
};
