// src/components/pickup/PickUpShared.tsx
// PickUp 新壳共享展示组件：封面、心形、标签、歌单卡、榜单卡、曲目表与反馈提示。

import React, { useRef, useState } from 'react';
import type { PickUpPlaylist, PickUpPlaySource, PickUpSong, PlatformId, SongTag } from './pickupTypes';
import { COVER_PALETTES, PLATFORMS, shortCoverLabel } from './pickupMockData';
import { usePickUpStore, selectCurrentSong } from './pickupStore';
import { Ic } from './PickUpIcons';

const escapeXml = (s: string) =>
    String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[c]!);

export const CoverArt: React.FC<{ ci: number; label: string; pure?: boolean; srcUrl?: string }> = ({ ci: index, label, pure = false, srcUrl }) => {
    const ci = Number.isSafeInteger(index) ? index : 0;
    const [failedUrl, setFailedUrl] = React.useState<string>('');
    const [loadedUrl, setLoadedUrl] = React.useState<string>('');
    const p = COVER_PALETTES[((ci % COVER_PALETTES.length) + COVER_PALETTES.length) % COVER_PALETTES.length];
    const safeId = `pkcg-${Math.abs((ci * 97 + label.length * 13 + (label.charCodeAt(0) || 65) * 7) % 99991)}-${Math.abs(ci * 31 + label.length)}`;
    const w = shortCoverLabel(label);
    const showImg = Boolean(srcUrl && srcUrl !== failedUrl);
    return (
        <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}>
            <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" role="img" aria-label={`${label}封面`} preserveAspectRatio="xMidYMid slice" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block', opacity: showImg && loadedUrl === srcUrl ? 0 : 1, transition: 'opacity 280ms cubic-bezier(0.22, 1, 0.36, 1)' }}>
                <defs>
                    <linearGradient id={safeId} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor={p[0]} />
                        <stop offset="55%" stopColor={p[1]} />
                        <stop offset="100%" stopColor={p[2]} />
                    </linearGradient>
                    <radialGradient id={`${safeId}r`} cx=".28" cy=".24" r=".8">
                        <stop offset="0%" stopColor="#fff" stopOpacity=".34" />
                        <stop offset="100%" stopColor="#fff" stopOpacity="0" />
                    </radialGradient>
                </defs>
                <rect width="200" height="200" fill={`url(#${safeId})`} />
                <rect width="200" height="200" fill={`url(#${safeId}r)`} />
                <circle cx="152" cy="46" r="52" fill="none" stroke="rgba(255,255,255,.22)" strokeWidth="1.2" />
                <circle cx="152" cy="46" r="36" fill="rgba(255,255,255,.08)" />
                <path d="M0 156 Q56 118 104 142 T200 122 V200 H0 Z" fill="rgba(8,8,20,.2)" />
                <path d="M0 176 Q64 146 124 166 T200 152 V200 H0 Z" fill="rgba(8,8,20,.28)" />
                <circle cx="150" cy="148" r="19" fill="rgba(255,255,255,.14)" stroke="rgba(255,255,255,.32)" strokeWidth="1" />
                <circle cx="150" cy="148" r="5" fill="rgba(10,10,20,.5)" />
                {!pure && (
                    <>
                        <text x="15" y="40" fill="#ffffff" fontFamily="'PingFang SC','Microsoft YaHei',sans-serif" fontSize={w.length <= 2 ? 34 : 28} fontWeight="800" letterSpacing={w.length <= 2 ? 3 : 2}>{escapeXml(w)}</text>
                        <text x="16" y="58" fill="rgba(255,255,255,.78)" fontFamily="system-ui,sans-serif" fontSize="8" fontWeight="600" letterSpacing="2">{ci % 2 === 0 ? 'PICKUP SELECT' : 'VINYL ARCHIVE'}</text>
                    </>
                )}
            </svg>
            {showImg && (
                <img
                    src={srcUrl}
                    alt={`${label}封面`}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() => setFailedUrl(srcUrl || '')}
                    onLoad={() => setLoadedUrl(srcUrl || '')}
                    data-pk-cover-loaded={loadedUrl === srcUrl ? '1' : '0'}
                    style={{
                        position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block',
                        // 低清渐变占位（下方 SVG）先显示，高清封面加载完成后淡入，避免空白跳动
                        opacity: loadedUrl === srcUrl ? 1 : 0,
                        transition: 'opacity 280ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                />
            )}
        </div>
    );
};

export const TagBadge: React.FC<{ tag: SongTag }> = ({ tag }) => {
    if (tag === 'vip') return <span className="pk-tag pk-tag-vip">VIP</span>;
    if (tag === 'try') return <span className="pk-tag pk-tag-try">试听</span>;
    return null;
};

export const SrcTag: React.FC<{ src: PlatformId }> = ({ src }) => (
    <span className="pk-src-tag"><i className="pk-src-dot" />{PLATFORMS[src]?.short ?? src}</span>
);

export const HeartButton: React.FC<{ id: number; size?: number; title?: string; className?: string }> = ({ id, size = 16, title = '喜欢', className = '' }) => {
    const liked = usePickUpStore(s => s.likedIds.includes(id));
    const toggleLike = usePickUpStore(s => s.toggleLike);
    const [popKey, setPopKey] = useState(0);
    const [popping, setPopping] = useState(false);
    const timerRef = useRef<number | undefined>(undefined);

    return (
        <button
            key={popKey}
            type="button"
            className={`pk-heart-btn ${liked ? 'liked' : ''} ${popping ? 'pop' : ''} ${className}`}
            title={liked ? '取消喜欢' : title}
            aria-label={`喜欢当前歌曲`}
            onClick={(e) => {
                e.stopPropagation();
                toggleLike(id);
                setPopKey(k => k + 1);
                setPopping(true);
                window.clearTimeout(timerRef.current);
                timerRef.current = window.setTimeout(() => setPopping(false), 360);
            }}
        >
            <Ic id="heart" size={size} />
        </button>
    );
};

export const PlaylistCard: React.FC<{ pl: PickUpPlaylist; ciOverride?: number; songs?: PickUpSong[]; onOpen?: (pid: string) => void }> = ({ pl, ciOverride, songs, onOpen }) => {
    const openPlaylist = usePickUpStore(s => s.openPlaylist);
    const playSongs = usePickUpStore(s => s.playSongs);
    const playPlaylist = usePickUpStore(s => s.playPlaylist);
    const pending = usePickUpStore(s => s.playlistPlayPending === pl.id);
    const ci = ciOverride ?? pl.cover;
    const handleOpen = () => (onOpen ? onOpen(pl.id) : openPlaylist(pl.id));
    // 歌单卡只有摘要、没有曲目列表：点「直接播放」先取歌单详情拿到 tracks 再入队；只有调用方已带完整曲目（如详情页）才直接播
    const handlePlay = (e?: React.SyntheticEvent) => {
        e?.stopPropagation();
        if (songs && songs.length) { playSongs(songs); return; }
        void playPlaylist(pl.id);
    };
    return (
        <div
            className="pk-pl-card"
            role="button"
            tabIndex={0}
            onClick={handleOpen}
            onKeyDown={(e) => { if (e.key === 'Enter') handleOpen(); }}
            aria-label={pl.name}
        >
            <div className="pk-pl-cover-wrap">
                {pl.plays ? null : null}
                <div className="pk-pl-cover">
                    <CoverArt ci={ci} label={pl.name.replace(/[｜·].*/, '')} srcUrl={pl.coverUrl} />
                    <div className="pk-pl-cover-shade" />
                </div>
                {pl.plays && <span className="pk-play-count">
                    <svg style={{ display: 'inline', width: 9, height: 9, verticalAlign: -1, marginRight: 3 }} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4l14 8-14 8z" /></svg>
                    {pl.plays}
                </span>}
                <span
                    className={`pk-pl-play-fab ${pending ? 'pending' : ''}`}
                    role="button"
                    tabIndex={0}
                    aria-label={`播放 ${pl.name}`}
                    aria-busy={pending}
                    data-pk-action="play-playlist-card"
                    data-pk-playlist-id={pl.id}
                    onClick={handlePlay}
                    onKeyDown={(e) => { if (e.key === 'Enter') handlePlay(e); }}
                >
                    <Ic id={pending ? 'refresh' : 'play'} size={16} />
                </span>
            </div>
            <div className="pk-pl-name">{pl.name}</div>
            <div className="pk-pl-meta">{pl.count}{pl.author ? ` · ${pl.author}` : ''}</div>
        </div>
    );
};

export const ChartCard: React.FC<{ def: PickUpPlaylist & { sub?: string }; name: string; previewSongs: PickUpSong[]; allSongs: PickUpSong[]; ci: number }> = ({ def, name, previewSongs, allSongs, ci }) => {
    const openPlaylist = usePickUpStore(s => s.openPlaylist);
    const playSongs = usePickUpStore(s => s.playSongs);
    const playSongAt = usePickUpStore(s => s.playSongAt);
    const openPlayer = usePickUpStore(s => s.openPlayer);
    // 榜单卡预览曲目的播放来源记为该榜单（id 即 playlist pid）
    const chartSource: PickUpPlaySource = { kind: 'chart', pid: def.id, name };
    return (
        <div className="pk-chart-card">
            <div
                className="pk-chart-top"
                role="button"
                tabIndex={0}
                onClick={() => openPlaylist(def.id)}
                onKeyDown={(e) => { if (e.key === 'Enter') openPlaylist(def.id); }}
            >
                <div className="pk-chart-art"><CoverArt ci={def.cover} label={name} srcUrl={def.coverUrl} /></div>
                <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="pk-chart-title pk-ellipsis">{name}</div>
                    <div className="pk-chart-upd"><span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--ok-color)', display: 'inline-block' }} />{def.updateFrequency || def.sub || '每日更新'}</div>
                </div>
                <button
                    type="button"
                    className="pk-icon-btn pk-bordered"
                    title={`播放 ${name}`}
                    aria-label={`播放 ${name}`}
                    onClick={(e) => { e.stopPropagation(); playSongs(allSongs, false, chartSource); }}
                >
                    <Ic id="play" size={16} />
                </button>
            </div>
            <div className="pk-chart-songs">
                {previewSongs.slice(0, 3).map((s, k) => (
                    <button
                        key={s.id}
                        type="button"
                        className={`pk-chart-song ${k === 0 ? 'top' : ''}`}
                        onClick={() => { playSongAt(s, previewSongs, false, name, chartSource); }}
                        onDoubleClick={(e) => { e.preventDefault(); playSongAt(s, previewSongs, true, name, chartSource); openPlayer(); }}
                    >
                        <i className="pk-num">0{k + 1}</i>
                        <span className="pk-cs-name">{s.title}</span>
                        <em>{s.artist}</em>
                    </button>
                ))}
            </div>
            <div className="pk-chart-foot">
                <span>{def.count || `${allSongs.length} 首`}</span>
                <button type="button" className="pk-section-more" style={{ padding: '2px 4px' }} onClick={() => openPlaylist(def.id)}>查看全部 ›</button>
            </div>
        </div>
    );
};

export const TrackTable: React.FC<{ songs: PickUpSong[]; showOrig?: boolean; playlistName?: string; emptyKeyword?: string; source?: PickUpPlaySource }> = ({ songs, showOrig = false, playlistName, emptyKeyword, source }) => {
    const currentSong = usePickUpStore(selectCurrentSong);
    const isPlaying = usePickUpStore(s => s.isPlaying);
    const pendingUid = usePickUpStore(s => s.pendingSwitch?.song.uid || '');
    const playSongAt = usePickUpStore(s => s.playSongAt);
    const openPlayer = usePickUpStore(s => s.openPlayer);

    if (!songs.length) {
        return (
            <div className="pk-song-table">
                <div className="pk-state-box" style={{ border: 'none', background: 'transparent', boxShadow: 'none', padding: '36px 20px' }}>
                    <div className="pk-state-icon"><Ic id="empty" size={30} /></div>
                    <div className="pk-state-title">歌单里没有匹配的歌曲</div>
                    <div className="pk-state-desc">{emptyKeyword ? `没有找到包含「${emptyKeyword}」的曲目，换个关键词试试。` : '这里暂时没有曲目。'}</div>
                </div>
            </div>
        );
    }

    return (
        <div className="pk-song-table">
            <div className="pk-st-head">
                <div style={{ textAlign: 'center' }}>#</div>
                <div>歌名</div>
                <div className="pk-hide-m">歌手</div>
                <div className="pk-hide-m">专辑</div>
                <div className="pk-st-src-cell pk-st-src-h">来源</div>
                <div className="pk-st-time pk-hide-m">时长</div>
                <div />
            </div>
            {songs.map((s, i) => {
                const playing = currentSong.uid !== '' && currentSong.uid === s.uid;
                // pendingSwitch 目标行单独标记（不抢 playing 高亮，playing 始终与实际发声曲目一致）
                const pending = !playing && pendingUid !== '' && pendingUid === s.uid;
                const effSrc = s.playSrc || s.originSrc;
                return (
                    <div
                        key={`${s.id}-${i}`}
                        className={`pk-st-row ${playing ? 'playing' : ''} ${pending ? 'pk-st-pending' : ''}`}
                        data-pk-pending={pending ? '1' : undefined}
                        tabIndex={0}
                        aria-label={`播放 ${s.title}`}
                        onClick={() => playSongAt(s, songs, false, playlistName, source)}
                        onDoubleClick={(e) => { e.preventDefault(); playSongAt(s, songs, true, playlistName, source); openPlayer(); }}
                        onKeyDown={(e) => { if (e.key === 'Enter') playSongAt(s, songs, false, playlistName, source); }}
                    >
                        <div className="pk-st-num">
                            {playing
                                ? <span className={`pk-eq-bars ${isPlaying ? '' : 'pk-is-paused'}`}><i /><i /><i /><i /></span>
                                : <span className="pk-num-txt pk-num">{String(i + 1).padStart(2, '0')}</span>}
                            <span className="pk-row-play-ic"><Ic id="play" size={15} /></span>
                        </div>
                        <div className="pk-st-song">
                            <div className="pk-st-thumb"><CoverArt ci={s.cover} label={s.title} srcUrl={s.coverUrl} /></div>
                            <div style={{ minWidth: 0, flex: 1 }}>
                                <div className="pk-st-song-name">
                                    <span className="pk-st-txt">{s.title}</span>
                                    <TagBadge tag={s.tag} />
                                    {showOrig && s.pop && <span className="pk-orig-badge" style={{ marginLeft: 5 }}>原唱</span>}
                                </div>
                                {/* 窄屏在歌名下方显示 12px 歌手 · 专辑副行（桌面默认 display:none） */}
                                <div className="pk-st-artist-mobile">{s.artist}{s.album ? ` · ${s.album}` : ''}</div>
                                {s.playSrc && s.playSrc !== s.originSrc && (
                                    <div className="pk-src-note"><i />已切换至{PLATFORMS[s.playSrc].name}</div>
                                )}
                            </div>
                        </div>
                        <div className="pk-st-cell-sub pk-hide-m">{s.artist}</div>
                        <div className="pk-st-cell-sub pk-hide-m">{s.album}</div>
                        <div className="pk-st-src-cell"><SrcTag src={effSrc} /></div>
                        <div className="pk-st-time pk-hide-m">{s.dur}</div>
                        <div className="pk-st-like-cell">
                            <HeartButton id={s.id} size={16} title={`喜欢 ${s.title}`} />
                        </div>
                    </div>
                );
            })}
        </div>
    );
};

export const MiniSongRow: React.FC<{ s: PickUpSong; list: PickUpSong[] }> = ({ s, list }) => {
    const playSongAt = usePickUpStore(s => s.playSongAt);
    return (
        <div
            className="pk-mini-song"
            role="button"
            tabIndex={0}
            onClick={() => playSongAt(s, list, false, '新歌与热歌')}
            onKeyDown={(e) => { if (e.key === 'Enter') playSongAt(s, list, false, '新歌与热歌'); }}
        >
            <div className="pk-mini-thumb"><CoverArt ci={s.cover} label={s.title} srcUrl={s.coverUrl} /></div>
            <div className="pk-mini-info">
                <div className="pk-mini-title"><span className="pk-ellipsis">{s.title}</span><TagBadge tag={s.tag} /></div>
                <div className="pk-mini-sub">
                    {s.artist} · {s.album}
                    {s.playSrc && s.playSrc !== s.originSrc ? ` · 已切换来源：${PLATFORMS[s.playSrc].short}` : ''}
                </div>
            </div>
            <SrcTag src={s.playSrc || s.originSrc} />
            <span className="pk-mini-time pk-num pk-hide-m">{s.dur}</span>
            <HeartButton id={s.id} size={15} title={`喜欢 ${s.title}`} />
        </div>
    );
};

export const StateBox: React.FC<{ type: 'empty' | 'error'; title: string; desc: string; btnText: string; onClick: () => void }> = ({ type, title, desc, btnText, onClick }) => (
    <div className="pk-state-box">
        <div className="pk-state-icon"><Ic id={type === 'empty' ? 'empty' : 'alert'} size={30} /></div>
        <div className="pk-state-title">{title}</div>
        <div className="pk-state-desc">{desc}</div>
        <button type="button" className={type === 'error' ? 'pk-btn-primary' : 'pk-btn-outline'} onClick={onClick}>
            {type === 'error' && <Ic id="refresh" size={15} />}{btnText}
        </button>
    </div>
);

export const FeedbackLayer: React.FC = () => {
    const toasts = usePickUpStore(s => s.toasts);
    const dismissToast = usePickUpStore(s => s.dismissToast);
    const vipNotice = usePickUpStore(s => s.vipNotice);
    const dismissVipNotice = usePickUpStore(s => s.dismissVipNotice);
    const openLogin = usePickUpStore(s => s.openLogin);
    const shotMode = usePickUpStore(s => s.shotMode);

    return (
        <div className="pk-toast-stack" aria-live="polite" data-pk-vip-visible={vipNotice ? '1' : '0'}>
            {vipNotice && (
                <div className="pk-vip-toast" role="status" data-testid="pickup-vip-toast">
                    <div className="pk-vip-toast-ic"><Ic id="star" size={19} /></div>
                    <div style={{ flex: 1 }}>
                        {/* 提示标题与正文使用前端按 code/vip 映射的简短文案，不渲染后端长说明句；保留测试与动作属性 */}
                        <div className="pk-vip-toast-title">{vipNotice.title || '暂时无法播放'}</div>
                        <div className="pk-vip-toast-desc">{vipNotice.message}</div>
                        <div className="pk-vip-toast-btns">
                            {/* 超时 / 网络类失败（showLogin=false）与登录无关，只保留「知道了」；会员曲、登录失效、无音源仍给登录入口 */}
                            {vipNotice.showLogin !== false && (
                                <button
                                    type="button"
                                    className="pk-vip-btn-login"
                                    onClick={() => { const p = vipNotice.platform; dismissVipNotice(); openLogin(p); }}
                                >
                                    登录{PLATFORMS[vipNotice.platform]?.name || '音乐平台'}
                                </button>
                            )}
                            <button type="button" className="pk-vip-btn-plain" onClick={dismissVipNotice} data-pk-action="dismiss-vip">知道了</button>
                        </div>
                    </div>
                </div>
            )}
            {!shotMode && toasts.map(t => (
                <div key={t.id} className="pk-toast" onClick={() => dismissToast(t.id)}>
                    <Ic id="check" size={15} />
                    <span>{t.text}</span>
                </div>
            ))}
        </div>
    );
};
