// src/components/pickup/PickUpPages.tsx
// PickUp 新壳主内容页面（第二段：全部接真实数据）：首页、歌单广场、排行榜、歌单详情、我的、搜索结果。
// 不出现「公共聚合 / 匿名兜底 / gksm」等内部技术源字样；不展示第一段「骨架屏/空态/错误态」演示开关。

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { usePickUpStore } from './pickupStore';
import { EXPLORE_CATS, PLATFORMS, PLATFORM_ORDER } from './pickupMockData';
import type { PickUpPlaylist, PickUpSong, SearchTab } from './pickupTypes';
import { ChartCard, CoverArt, MiniSongRow, PlaylistCard, StateBox, TrackTable } from './PickUpShared';
import { Ic } from './PickUpIcons';

const PlaylistGridSkeleton: React.FC<{ n?: number }> = ({ n = 6 }) => (
    <div className="pk-pl-grid">
        {Array.from({ length: n }).map((_, i) => (
            <div key={i} style={{ padding: 10 }}>
                <div className="pk-skeleton" style={{ width: '100%', aspectRatio: '1 / 1', borderRadius: 14 }} />
                <div className="pk-skeleton" style={{ width: '80%', height: 14, borderRadius: 6, marginTop: 10 }} />
                <div className="pk-skeleton" style={{ width: '55%', height: 11, borderRadius: 6, marginTop: 8 }} />
            </div>
        ))}
    </div>
);

const TableSkeleton: React.FC<{ n?: number }> = ({ n = 6 }) => (
    <div className="pk-song-table">
        {Array.from({ length: n }).map((_, i) => (
            <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'center', height: 58, padding: '0 12px' }}>
                <div className="pk-skeleton" style={{ width: 26, height: 13 }} />
                <div className="pk-skeleton" style={{ width: 40, height: 40, borderRadius: 8 }} />
                <div className="pk-skeleton" style={{ flex: 1, height: 13, borderRadius: 6 }} />
                <div className="pk-skeleton" style={{ width: '14%', height: 13, borderRadius: 6 }} />
            </div>
        ))}
    </div>
);

export const HomePage: React.FC = () => {
    const platform = usePickUpStore(s => s.platform);
    const likedIds = usePickUpStore(s => s.likedIds);
    const navigate = usePickUpStore(s => s.navigate);
    const openLibraryLiked = usePickUpStore(s => s.openLibraryLiked);
    const playSongs = usePickUpStore(s => s.playSongs);
    const pushToast = usePickUpStore(s => s.pushToast);
    const openLogin = usePickUpStore(s => s.openLogin);
    const homeData = usePickUpStore(s => s.homeData);
    const homeLoading = usePickUpStore(s => s.homeLoading);
    const homeError = usePickUpStore(s => s.homeError);
    const loadHome = usePickUpStore(s => s.loadHome);

    const isLogged = Boolean(platform) && Boolean(homeData) && homeData?.source === platform;
    const profName = platform ? PLATFORMS[platform] : null;
    const dailySongs = (homeData?.daily && homeData.daily.length ? homeData.daily : homeData?.hotSongs || []) as PickUpSong[];
    const hotSongs = (homeData?.hotSongs?.length ? homeData.hotSongs : dailySongs) as PickUpSong[];
    const newSongs = (homeData?.newSongs || []) as PickUpSong[];
    const charts = homeData?.charts || [];
    const chartTracks = homeData?.chartTracks || [];
    const recommend = homeData?.recommend || [];

    const hotChart = charts[0];
    const secondChart = charts[1];
    const topHot = useMemo(() => hotChart ? { ...hotChart, previewTracks: chartTracks[0] || [] } : null, [hotChart, chartTracks]);
    const topSecond = useMemo(() => secondChart ? { ...secondChart, previewTracks: chartTracks[1] || [] } : null, [secondChart, chartTracks]);

    return (
        <section className="pk-page" aria-label="首页" data-pk-page="home" data-pk-home-source={homeData?.source || 'loading'}>
            {/* 首屏封面（豆包方案 B 液态玻璃卡片版式落地）：大字标「拾音 PickUp」+ slogan「静听此刻」+ 声波环 + 液态玻璃卡 */}
            <div className="pk-hero-cover" data-pk-region="hero-cover" data-pk-hero-variant="B-glass-card">
                <svg className="pk-hero-rings" viewBox="0 0 800 800" fill="none" aria-hidden="true">
                    <g stroke="rgba(255,255,255,0.20)" strokeWidth="1">
                        <circle cx="400" cy="400" r="96" />
                        <circle cx="400" cy="400" r="140" strokeDasharray="3 7" />
                        <circle cx="400" cy="400" r="186" />
                        <circle cx="400" cy="400" r="236" strokeDasharray="2 10" />
                        <circle cx="400" cy="400" r="292" />
                        <circle cx="400" cy="400" r="352" strokeDasharray="4 12" />
                    </g>
                    <g fill="rgba(255,255,255,0.5)">
                        <circle cx="400" cy="108" r="2.4" /><circle cx="636" cy="400" r="1.8" /><circle cx="400" cy="692" r="2" /><circle cx="164" cy="400" r="1.6" />
                    </g>
                </svg>
                <div className="pk-hero-cover-card">
                    <h1 className="pk-hero-brand" aria-label="拾音 PickUp">拾音</h1>
                    <div className="pk-hero-en">PickUp</div>
                    <div className="pk-hero-rule" />
                    <div className="pk-hero-slogan">静听此刻</div>
                </div>
                <div className="pk-hero-cover-side">
                    <div className="pk-hero-cover-tag">{isLogged && profName ? profName.homeTag : '好歌正在路上'}</div>
                    <div className="pk-hero-cover-actions">
                        <button
                            type="button"
                            className="pk-btn-outline pk-hero-btn"
                            onClick={() => {
                                if (hotSongs.length) playSongs(hotSongs, true);
                                else pushToast('正在为你准备今日好歌，请稍候');
                            }}
                        >
                            <Ic id="shuffle" size={15} />随便听听
                        </button>
                    </div>
                </div>
            </div>

            <div className="pk-quick-cards">
                <button
                    type="button"
                    className="pk-quick-card"
                    onClick={() => {
                        if (dailySongs.length) playSongs(dailySongs);
                        else if (isLogged && platform) openLogin(platform);
                        else pushToast('正在加载今日热门');
                    }}
                >
                    <div className="pk-quick-art">
                        <CoverArt ci={0} label={dailySongs[0]?.title || (isLogged ? '每日推荐' : '今日热门')} srcUrl={dailySongs[0]?.coverUrl} pure />
                        <span className="pk-qa-label">{(isLogged ? (profName?.dailyTitle || '每日推荐') : '今日热门').slice(0, 4)}</span>
                    </div>
                    <div style={{ minWidth: 0, position: 'relative' }}>
                        <div className="pk-quick-title">{isLogged ? (profName?.dailyTitle || '每日推荐') : '今日热门'}</div>
                        <div className="pk-quick-desc">{isLogged ? (profName?.dailySub || '你的专属日推') : '正在热播的歌曲，点开即听'}</div>
                    </div>
                </button>
                <button
                    type="button"
                    className="pk-quick-card"
                    onClick={() => {
                        if (topHot && topHot.previewTracks.length) {
                            playSongs(topHot.previewTracks, true);
                            pushToast(`已开始播放：${topHot.name}`);
                        } else if (hotSongs.length) {
                            playSongs(hotSongs, true);
                        } else {
                            pushToast('歌单加载中，请稍候');
                        }
                    }}
                >
                    <div className="pk-quick-art">
                        <CoverArt ci={1} label={topHot?.name || '热门榜单'} srcUrl={topHot?.coverUrl || hotSongs[0]?.coverUrl} pure />
                        <span className="pk-qa-label">热榜</span>
                    </div>
                    <div style={{ minWidth: 0, position: 'relative' }}>
                        <div className="pk-quick-title">热榜电台</div>
                        <div className="pk-quick-desc">贴合热度的惊喜单曲，一点马上听</div>
                    </div>
                </button>
                <button
                    type="button"
                    className="pk-quick-card"
                    onClick={openLibraryLiked}
                >
                    <div className="pk-quick-art">
                        <CoverArt ci={7} label="我喜欢" pure />
                        <span className="pk-qa-label">我喜欢</span>
                    </div>
                    <div style={{ minWidth: 0, position: 'relative' }}>
                        <div className="pk-quick-title">{platform ? '我喜欢的音乐' : '本机喜欢'}</div>
                        <div className="pk-quick-desc">已收藏 {likedIds.length} 首喜欢的歌曲</div>
                    </div>
                </button>
            </div>

            {homeError && !homeData ? (
                <StateBox type="error" title="首页内容暂时加载失败" desc={homeError} btnText="重新加载" onClick={() => void loadHome(true)} />
            ) : (
                <>
                    <div className="pk-section-head">
                        <h2 className="pk-section-title">推荐歌单 <small>FOR YOU</small></h2>
                        <button type="button" className="pk-section-more" onClick={() => navigate({ name: 'explore' })}>查看更多 <Ic id="chev-r" size={14} /></button>
                    </div>
                    {homeLoading && !recommend.length ? <PlaylistGridSkeleton n={6} /> : (
                        <div className="pk-pl-grid" data-pk-section="recommend-playlists">
                            {recommend.map((p, i) => <PlaylistCard key={p.id} pl={p} ciOverride={(p.cover + i) % 12} songs={p.previewTracks} />)}
                        </div>
                    )}

                    <div className="pk-section-head">
                        <h2 className="pk-section-title">排行榜 <small>TOP CHARTS</small></h2>
                        <button type="button" className="pk-section-more" onClick={() => navigate({ name: 'charts' })}>全部榜单 <Ic id="chev-r" size={14} /></button>
                    </div>
                    <div className="pk-charts-grid" data-pk-section="charts">
                        {charts.slice(0, 3).map((c, ci) => (
                            <ChartCard
                                key={c.id}
                                def={c}
                                name={c.name}
                                previewSongs={chartTracks[ci] || c.previewTracks || []}
                                allSongs={chartTracks[ci] || c.previewTracks || []}
                                ci={ci}
                            />
                        ))}
                    </div>

                    <div className="pk-section-head">
                        <h2 className="pk-section-title">新歌首发与热歌</h2>
                    </div>
                    <div className="pk-new-split">
                        <div className="pk-panel-card">
                            <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                新歌首发
                                {newSongs.length > 0 && <span style={{ fontSize: 12, color: 'var(--text-3)', fontWeight: 400 }}>{newSongs.length} 首新歌</span>}
                            </div>
                            {homeLoading && !newSongs.length
                                ? <div style={{ padding: '8px 0' }}><div className="pk-skeleton" style={{ height: 44, marginBottom: 8, borderRadius: 8 }} /><div className="pk-skeleton" style={{ height: 44, borderRadius: 8 }} /></div>
                                : newSongs.map(s => <MiniSongRow key={s.uid} s={s} list={newSongs} />)}
                        </div>
                        <div className="pk-panel-card">
                            <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                热歌速递
                                {topSecond && <span style={{ fontSize: 12, color: 'var(--text-3)', fontWeight: 400 }}>{topSecond.name}</span>}
                            </div>
                            {(topSecond?.previewTracks?.length ? topSecond.previewTracks : hotSongs).map(s => <MiniSongRow key={s.uid} s={s} list={topSecond?.previewTracks?.length ? topSecond.previewTracks : hotSongs} />)}
                        </div>
                    </div>
                </>
            )}
        </section>
    );
};

export const ExplorePage: React.FC = () => {
    const exploreCat = usePickUpStore(s => s.exploreCat);
    const setExploreCat = usePickUpStore(s => s.setExploreCat);
    const exploreData = usePickUpStore(s => s.exploreData);
    const exploreLoading = usePickUpStore(s => s.exploreLoading);

    return (
        <section className="pk-page" aria-label="歌单广场" data-pk-page="explore">
            <div className="pk-hero-row">
                <div><h1 className="pk-hero-title">歌单广场</h1><p className="pk-hero-sub">按心情、场景与语种，遇见下一段循环</p></div>
            </div>
            <div className="pk-cat-bar">
                {EXPLORE_CATS.map(c => (
                    <button key={c} type="button" className={`pk-tag-cat ${exploreCat === c ? 'active' : ''}`} onClick={() => setExploreCat(c)}>{c}</button>
                ))}
            </div>
            {exploreLoading && !exploreData.length ? (
                <PlaylistGridSkeleton n={12} />
            ) : exploreData.length ? (
                <div className="pk-pl-grid">
                    {exploreData.map(p => <PlaylistCard key={p.id} pl={p} />)}
                </div>
            ) : (
                <StateBox type="empty" title="该分类暂时没有歌单" desc="换个分类看看，或回到「推荐」发现热门歌单。" btnText="查看推荐歌单" onClick={() => setExploreCat('推荐')} />
            )}
        </section>
    );
};

export const ChartsPage: React.FC = () => {
    const platform = usePickUpStore(s => s.platform);
    const chartsData = usePickUpStore(s => s.chartsData);
    const chartsPreviews = usePickUpStore(s => s.chartsPreviews);
    const chartsLoading = usePickUpStore(s => s.chartsLoading);

    return (
        <section className="pk-page" aria-label="排行榜" data-pk-page="charts">
            <div className="pk-hero-row">
                <div>
                    <div className="pk-eyebrow">官方榜单 · 实时风向</div>
                    <h1 className="pk-hero-title">排行榜</h1>
                    <p className="pk-hero-sub">来自{platform ? PLATFORMS[platform].name : '各平台'}的榜单，点单曲直接播放</p>
                </div>
            </div>
            {chartsLoading && !chartsData.length ? (
                <PlaylistGridSkeleton n={6} />
            ) : (
                <div className="pk-charts-grid">
                    {chartsData.map((c, ci) => (
                        <ChartCard
                            key={c.id}
                            def={c}
                            name={c.name}
                            previewSongs={chartsPreviews[ci] || c.previewTracks || []}
                            allSongs={chartsPreviews[ci] || c.previewTracks || []}
                            ci={ci}
                        />
                    ))}
                </div>
            )}
        </section>
    );
};

export const PlaylistPage: React.FC<{ pid: string }> = ({ pid }) => {
    const playSongs = usePickUpStore(s => s.playSongs);
    const collected = usePickUpStore(s => !!s.collectedPlaylists[pid]);
    const toggleCollectPlaylist = usePickUpStore(s => s.toggleCollectPlaylist);
    const playlistCache = usePickUpStore(s => s.playlistCache);
    const playlistLoading = usePickUpStore(s => s.playlistLoading);
    const playlistError = usePickUpStore(s => s.playlistError);
    const loadPlaylistDetail = usePickUpStore(s => s.loadPlaylistDetail);
    const [filter, setFilter] = useState('');

    const detail = playlistCache[pid];
    const meta: PickUpPlaylist | undefined = detail?.meta;
    const songs = useMemo(() => detail?.tracks || [], [detail]);
    const kw = filter.trim().toLowerCase();
    const filtered = kw ? songs.filter(s => (s.title + s.artist + s.album).toLowerCase().includes(kw)) : songs;

    return (
        <section className="pk-page" aria-label="歌单详情" data-pk-page="playlist" data-pk-playlist-id={pid}>
            {meta ? (
                <div className="pk-detail-hero-wrap">
                    <div className="pk-detail-ambience">
                        <div className="pk-detail-ambience-inner" style={{ background: meta.coverUrl ? `url("${meta.coverUrl}") center / cover no-repeat` : 'linear-gradient(135deg, #e0315b, #ff8a56)' }} />
                    </div>
                    <div className="pk-pl-detail-hero">
                        <div className="pk-pl-detail-cover"><CoverArt ci={meta.cover} label={meta.name} srcUrl={meta.coverUrl} /></div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
                                {(meta.tags || []).slice(0, 4).map(t => <span key={t} className="pk-tag-cat" style={{ cursor: 'default', fontSize: 11, padding: '4px 11px' }}>{t}</span>)}
                            </div>
                            <h1 className="pk-pl-detail-title">{meta.name}</h1>
                            <div className="pk-pl-author">
                                <div className="pk-author-dot">声</div>
                                <span>{meta.author}</span>
                                <span style={{ color: 'var(--text-3)' }}>·</span>
                                <span className="pk-num">{meta.count}{meta.plays ? ` · 播放 ${meta.plays}` : ''}</span>
                            </div>
                            {meta.desc && <p className="pk-pl-desc">{meta.desc.slice(0, 220)}{meta.desc.length > 220 ? '…' : ''}</p>}
                            <div className="pk-pl-actions">
                                <button type="button" className="pk-btn-primary" onClick={() => playSongs(songs)}>
                                    <Ic id="play" size={17} />播放全部
                                </button>
                                <button type="button" className="pk-btn-outline" onClick={() => playSongs(songs, true)}>
                                    <Ic id="shuffle" size={16} />随机播放
                                </button>
                                <button
                                    type="button"
                                    className={`pk-btn-outline ${collected ? 'active' : ''}`}
                                    onClick={() => toggleCollectPlaylist(pid)}
                                >
                                    <Ic id="star" size={16} style={collected ? { fill: 'currentColor' } : undefined} />
                                    {collected ? '已收藏歌单' : '收藏歌单'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            ) : playlistError ? (
                <StateBox type="error" title="歌单加载失败" desc={playlistError} btnText="重新加载" onClick={() => void loadPlaylistDetail(pid, true)} />
            ) : (
                <PlaylistGridSkeleton n={4} />
            )}

            {meta && (
                <>
                    <div className="pk-tabs">
                        <button type="button" className="pk-tab-btn active">歌曲 <span className="pk-num" style={{ color: 'var(--text-3)', fontWeight: 400, fontSize: 12 }}>({songs.length})</span></button>
                    </div>
                    <div className="pk-table-tools">
                        <span>{kw ? `筛选出 ${filtered.length} 首匹配曲目` : `共 ${songs.length} 首 · 单击播放 · 双击打开播放页`}</span>
                        <label className="pk-inline-filter">
                            <Ic id="search" size={13} />
                            <input value={filter} onChange={e => setFilter(e.target.value)} placeholder="筛选本歌单" aria-label="筛选本歌单" />
                        </label>
                    </div>
                    {playlistLoading && !songs.length ? <TableSkeleton /> : (
                        <TrackTable songs={filtered} playlistName={meta.name} emptyKeyword={kw} />
                    )}
                </>
            )}
            {meta && playlistLoading && <div style={{ padding: '12px 0', color: 'var(--text-3)', fontSize: 12 }}>正在同步曲目…</div>}
            {meta && playlistLoading && !filtered.length && <TableSkeleton />}
        </section>
    );
};

export const LibraryPage: React.FC = () => {
    const route = usePickUpStore(s => s.route);
    const likedFocusSeq = usePickUpStore(s => s.likedFocusSeq);
    const likedRef = useRef<HTMLDivElement>(null);
    const [likedFlash, setLikedFlash] = useState(false);
    useEffect(() => {
        // 点侧栏「我喜欢的音乐」：滚到「我喜欢的音乐」区块并短暂高亮（即使已经在 library 页也生效）
        if (route.name !== 'library' || !route.focusLiked) return;
        const id = window.setTimeout(() => {
            const el = likedRef.current;
            if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                setLikedFlash(true);
                window.setTimeout(() => setLikedFlash(false), 1600);
            }
        }, 60);
        return () => window.clearTimeout(id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [likedFocusSeq, route.name]);
    const platform = usePickUpStore(s => s.platform);
    const likedIds = usePickUpStore(s => s.likedIds);
    const likedSongsLocal = usePickUpStore(s => s.likedSongs);
    const openLogin = usePickUpStore(s => s.openLogin);
    const clearLocalAuthData = usePickUpStore(s => s.clearLocalAuthData);
    const previewPlatformContent = usePickUpStore(s => s.previewPlatformContent);
    const logoutOnePlatform = usePickUpStore(s => s.logoutOnePlatform);
    const playSongs = usePickUpStore(s => s.playSongs);
    const libraryData = usePickUpStore(s => s.libraryData);
    const libraryLoading = usePickUpStore(s => s.libraryLoading);
    const loadLibrary = usePickUpStore(s => s.loadLibrary);
    const collectedItems = usePickUpStore(s => s.collectedItems);
    const verifiedPlatforms = usePickUpStore(s => s.verifiedPlatforms);
    const profiles = usePickUpStore(s => s.profiles);

    const isPlatformLogged = Boolean(platform && verifiedPlatforms.includes(platform));
    const likedSongs: PickUpSong[] = isPlatformLogged && libraryData?.likedSongs?.length
        ? libraryData.likedSongs
        : likedSongsLocal.filter(s => likedIds.includes(s.id));

    const localCollected = Object.values(collectedItems);

    return (
        <section className="pk-page" aria-label="我的" data-pk-page="library">
            <div className="pk-hero-row">
                <div>
                    <div className="pk-eyebrow">我的音乐</div>
                    <h1 className="pk-hero-title">我的歌单与喜欢</h1>
                </div>
            </div>

            {!platform ? (
                <div className="pk-login-banner">
                    <div>
                        <div style={{ fontSize: 19, fontWeight: 700 }}>登录平台账号，同步你的歌单</div>
                    </div>
                    <button type="button" className="pk-btn-primary" onClick={() => openLogin(null)}>扫码登录</button>
                </div>
            ) : (
                <div className="pk-login-banner" style={{ padding: '22px 28px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                        {profiles[platform]?.avatarUrl ? (
                            <img src={profiles[platform].avatarUrl} alt="头像" style={{ width: 62, height: 62, borderRadius: '50%', objectFit: 'cover' }} referrerPolicy="no-referrer" />
                        ) : (
                            <div className="pk-plat-mark" style={{ width: 62, height: 62, fontSize: 24, borderRadius: '50%' }}>{PLATFORMS[platform].mark}</div>
                        )}
                        <div>
                            <div style={{ fontSize: 20, fontWeight: 700 }}>{profiles[platform]?.nickname || PLATFORMS[platform].user}</div>
                            <div style={{ fontSize: 13, color: 'var(--text-2)', marginTop: 6 }}>
                                <span className="pk-tag-cat" style={{ padding: '3px 10px', fontSize: 12 }}>{PLATFORMS[platform].name}</span>
                            </div>
                        </div>
                    </div>
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                        <button type="button" className="pk-btn-outline" onClick={() => openLogin(platform)}>切换平台</button>
                        <button type="button" className="pk-btn-outline" onClick={() => previewPlatformContent('')}>切换未登录首页</button>
                        <button type="button" className="pk-btn-outline" onClick={() => void logoutOnePlatform(platform)}>退出当前账号</button>
                    </div>
                </div>
            )}

            {verifiedPlatforms.length > 1 && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                    {verifiedPlatforms.map((id) => (
                        <button key={id} type="button" className={`pk-chip-btn ${platform === id ? 'active' : ''}`} onClick={() => previewPlatformContent(id)}>
                            {PLATFORMS[id].name}{platform === id ? '（当前）' : ''}
                        </button>
                    ))}
                </div>
            )}

            <div className="pk-storage-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                    <div style={{ fontWeight: 700, fontSize: 15, display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Ic id="shield" size={18} />登录态与本地数据
                    </div>
                    <button type="button" className="pk-btn-outline pk-btn-danger" style={{ padding: '8px 14px', fontSize: 12 }} onClick={clearLocalAuthData}>
                        <Ic id="trash" size={15} />清除本地登录态
                    </button>
                </div>
                <div className="pk-storage-grid">
                    <div className="pk-storage-cell">
                        <div className="pk-storage-cell-title">浏览器 localStorage</div>
                        <div className="pk-storage-cell-desc">各平台令牌 / Cookie、登录平台标记、主题偏好。</div>
                    </div>
                    <div className="pk-storage-cell">
                        <div className="pk-storage-cell-title">浏览器 IndexedDB</div>
                        <div className="pk-storage-cell-desc">账号歌单与收藏快照缓存。</div>
                    </div>
                    <div className="pk-storage-cell">
                        <div className="pk-storage-cell-title">服务端（仅内存转发）</div>
                        <div className="pk-storage-cell-desc">请求转发时令牌仅在内存过手，不落盘、不入库、不写日志。</div>
                    </div>
                </div>
            </div>

            {platform && isPlatformLogged && (
                <div style={{ marginTop: 24 }}>
                    <div className="pk-section-head">
                        <div className="pk-section-title">{PLATFORMS[platform].short}歌单 <small className="pk-num">{libraryData?.playlists?.length || 0}</small></div>
                        <button type="button" className="pk-section-more" onClick={() => void loadLibrary()}>{libraryLoading ? '同步中…' : '刷新'}</button>
                    </div>
                    {libraryData?.playlists?.length ? (
                        <div className="pk-pl-grid">
                            {libraryData.playlists.map((p: PickUpPlaylist) => <PlaylistCard key={p.id} pl={p} />)}
                        </div>
                    ) : (
                        <div style={{ fontSize: 13, color: 'var(--text-3)', padding: '8px 0' }}>{libraryLoading ? '正在同步该平台歌单…' : '暂未读取到该平台歌单，可点击刷新重试。'}</div>
                    )}
                    {libraryData?.dailySongs?.length ? (
                        <div style={{ marginTop: 20 }}>
                            <div className="pk-section-head"><div className="pk-section-title">该平台日推 / FM</div></div>
                            {libraryData.dailySongs.slice(0, 8).map(s => <MiniSongRow key={s.uid} s={s} list={libraryData.dailySongs || []} />)}
                        </div>
                    ) : null}
                </div>
            )}

            <div ref={likedRef} id="pk-liked-section" className={`pk-liked-section ${likedFlash ? 'flash' : ''}`} data-pk-section="liked" data-pk-liked-focus={likedFocusSeq}>
                <div className="pk-section-head">
                    <div className="pk-section-title">我喜欢的音乐 <small className="pk-num">{likedSongs.length}</small></div>
                    {likedSongs.length > 0 && (
                        <button type="button" className="pk-btn-primary" style={{ padding: '8px 18px', fontSize: 13 }} onClick={() => playSongs(likedSongs)}>
                            <Ic id="play" size={15} />播放全部
                        </button>
                    )}
                </div>
                {likedSongs.length > 0
                    ? <TrackTable songs={likedSongs} playlistName="我喜欢的音乐" />
                    : <StateBox type="empty" title="还没有喜欢的歌曲" desc="在任意曲目行点击心形，即可加入「我喜欢的音乐」。" btnText="去首页发现好歌" onClick={() => usePickUpStore.getState().navigate({ name: 'home' })} />}
            </div>

            {localCollected.length > 0 && (
                <>
                    <div className="pk-section-head">
                        <div className="pk-section-title">我收藏的歌单</div>
                    </div>
                    <div className="pk-pl-grid">
                        {localCollected.map(p => <PlaylistCard key={p.id} pl={p} />)}
                    </div>
                </>
            )}
        </section>
    );
};

export const SearchPage: React.FC<{ kw: string; tab: SearchTab }> = ({ kw, tab }) => {
    const doSearch = usePickUpStore(s => s.doSearch);
    const searchResult = usePickUpStore(s => s.searchResult);
    const searchLoading = usePickUpStore(s => s.searchLoading);
    const searchError = usePickUpStore(s => s.searchError);

    const matched = searchResult && searchResult.kw === kw && searchResult.tab === tab ? searchResult : null;
    const songs = matched?.songs || [];
    const playlists = matched?.playlists || [];
    const albums = matched?.albums || [];

    const tabs: Array<{ id: SearchTab; label: string }> = [
        { id: 'song', label: '单曲' },
        { id: 'playlist', label: '歌单' },
        { id: 'album', label: '专辑' },
    ];

    const hitPlatforms = matched?.platforms?.length ? matched.platforms : PLATFORM_ORDER;
    const showInitialLoading = searchLoading || (!matched && !searchError);

    return (
        <section className="pk-page" aria-label="搜索结果" data-pk-page="search">
            <div className="pk-hero-row" style={{ marginBottom: 10 }}>
                <div>
                    <div className="pk-eyebrow">全站搜索</div>
                    <h1 className="pk-hero-title" style={{ fontSize: 28 }}>搜索「{kw}」</h1>
                    <p className="pk-hero-sub">支持搜单曲、歌手，也支持直接搜歌单</p>
                </div>
            </div>

            <div className="pk-tabs">
                {tabs.map(t => (
                    <button
                        key={t.id}
                        type="button"
                        className={`pk-tab-btn ${tab === t.id ? 'active' : ''}`}
                        onClick={() => doSearch(kw, t.id)}
                    >
                        {t.label}
                    </button>
                ))}
            </div>

            {searchError ? (
                <StateBox type="error" title="搜索服务暂时繁忙" desc={searchError} btnText="重新搜索" onClick={() => usePickUpStore.getState().runSearch(kw, tab)} />
            ) : showInitialLoading ? (
                <TableSkeleton n={6} />
            ) : tab === 'song' ? (
                songs.length ? (
                    <>
                        <div className="pk-search-meta">
                            <div style={{ lineHeight: 1.6 }}>
                                <b style={{ color: 'var(--text-1)' }}>全站搜歌</b> · 已汇总网易云音乐、QQ音乐、酷狗音乐、波点音乐的相关结果（含你已登录的平台）
                                <br />
                                <span style={{ color: 'var(--text-3)', fontSize: 11 }}>同名同歌手（时长相差 ≤2 秒）自动合并 · 现场版等不同版本完整保留、原唱优先</span>
                            </div>
                            <div className="pk-search-meta-chips">
                                {hitPlatforms.map(k => <span key={k} className="pk-search-meta-chip" data-pk-hit-platform={k}><i className="pk-src-dot" />{PLATFORMS[k]?.short || k}</span>)}
                            </div>
                        </div>
                        <div data-pk-search-song-count={songs.length}>
                            <TrackTable songs={songs} showOrig playlistName={`搜索「${kw}」`} />
                        </div>
                    </>
                ) : (
                    <StateBox type="empty" title={`没有找到与「${kw}」相关的歌曲`} desc="试试缩短关键词、检查错别字，或直接搜索歌手名。" btnText="搜索热门「周杰伦」" onClick={() => doSearch('周杰伦', 'song')} />
                )
            ) : tab === 'playlist' ? (
                <>
                    <div className="pk-search-meta">
                        <div><b style={{ color: 'var(--text-1)' }}>搜歌单</b> · 来源：网易云音乐 · QQ音乐</div>
                        <div className="pk-search-meta-chips">
                            <span className="pk-search-meta-chip"><i className="pk-src-dot" />网易云</span>
                            <span className="pk-search-meta-chip"><i className="pk-src-dot" />QQ音乐</span>
                        </div>
                    </div>
                    {playlists.length ? (
                        <div className="pk-pl-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))' }}>
                            {playlists.map(p => <PlaylistCard key={p.id} pl={p} />)}
                        </div>
                    ) : (
                        <StateBox type="empty" title="没有找到相关歌单" desc="换个关键词试试。" btnText="搜索「周杰伦」" onClick={() => doSearch('周杰伦', 'playlist')} />
                    )}
                </>
            ) : (
                albums.length ? (
                    <div className="pk-pl-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))' }}>
                        {albums.map(p => <PlaylistCard key={p.id} pl={p} />)}
                    </div>
                ) : (
                    <StateBox type="empty" title="没有找到相关专辑" desc="换个关键词试试。" btnText="搜索「周杰伦」" onClick={() => doSearch('周杰伦', 'album')} />
                )
            )}
        </section>
    );
};
