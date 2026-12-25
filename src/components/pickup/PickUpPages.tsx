// src/components/pickup/PickUpPages.tsx
// PickUp 新壳主内容页面（第二段：全部接真实数据）：首页、歌单广场、排行榜、歌单详情、我的、搜索结果。
// 不出现「公共聚合 / 匿名兜底 / gksm」等内部技术源字样；不展示第一段「骨架屏/空态/错误态」演示开关。

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { usePickUpStore } from './pickupStore';
import { EXPLORE_CATS, PLATFORMS, PLATFORM_ORDER } from './pickupMockData';
import type { PickUpPlaylist, PickUpSong, PlatformId, SearchTab } from './pickupTypes';
import { pickupDataService } from './pickupDataService';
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
            {/* Q1=A：首页顶部不再出现站名大字 banner（站名只在品牌开场页出现一次）；改为 28px 标题行，保留问候语与「随便听听」 */}
            <div className="pk-home-titlebar" data-pk-region="home-titlebar">
                <div className="pk-home-title-left">
                    <h1 className="pk-home-title">今天听点什么</h1>
                    <div className="pk-home-tagline">{isLogged && profName ? profName.homeTag : '好歌正在路上'}</div>
                </div>
                <button
                    type="button"
                    className="pk-btn-outline pk-hero-btn pk-home-shuffle"
                    onClick={() => {
                        if (hotSongs.length) playSongs(hotSongs, true);
                        else pushToast('正在为你准备今日好歌，请稍候');
                    }}
                    data-pk-action="home-shuffle"
                >
                    <Ic id="shuffle" size={14} />随便听听
                </button>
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
                                <button type="button" className="pk-btn-primary" onClick={() => playSongs(songs, false, { kind: 'playlist', pid, name: meta.name })}>
                                    <Ic id="play" size={17} />播放全部
                                </button>
                                <button type="button" className="pk-btn-outline" onClick={() => playSongs(songs, true, { kind: 'playlist', pid, name: meta.name })}>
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
                        <TrackTable songs={filtered} playlistName={meta.name} emptyKeyword={kw} source={{ kind: 'playlist', pid, name: meta.name }} />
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
    const isLikedFocus = route.name === 'library' && Boolean(route.focusLiked);
    useEffect(() => {
        // 点「我喜欢的音乐」：只显示我喜欢的音乐区块，不调用 scrollIntoView（杜绝整页抬高与平滑滚动抖动）。
        // 第四轮 ③：已删除 likedFlash 高亮（灰框闪烁）；likedFocusSeq 保留，用于本 effect 复位滚动。
        if (!isLikedFocus) return;
        const contentEl = document.querySelector('.pk-content') as HTMLElement | null;
        if (contentEl && contentEl.scrollTop !== 0) contentEl.scrollTop = 0;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [likedFocusSeq, isLikedFocus]);
    const navigate = usePickUpStore(s => s.navigate);
    const libraryError = usePickUpStore(s => s.libraryError);
    const libraryErrorCode = usePickUpStore(s => s.libraryErrorCode);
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

    const likedBlock = (
        <div ref={likedRef} id="pk-liked-section" className="pk-liked-section" data-pk-section="liked" data-pk-liked-focus={isLikedFocus ? likedFocusSeq : 0}>
            <div className="pk-section-head" style={isLikedFocus ? { marginTop: 4 } : undefined}>
                {/* 第四轮 ④：focus 视图里 h1 已显示「我喜欢的音乐」，区块内不再重复标题文字（仅保留数量与「播放全部」） */}
                {isLikedFocus
                    ? <span className="pk-sr-only">我喜欢的音乐 <span className="pk-num">{likedSongs.length}</span></span>
                    : <div className="pk-section-title">我喜欢的音乐 <small className="pk-num">{likedSongs.length}</small></div>}
                {likedSongs.length > 0 && (
                    <button type="button" className="pk-btn-primary" style={{ padding: '8px 18px', fontSize: 13 }} onClick={() => playSongs(likedSongs, false, { kind: 'liked' })}>
                        <Ic id="play" size={15} />播放全部
                    </button>
                )}
            </div>
            {likedSongs.length > 0
                ? <TrackTable songs={likedSongs} playlistName="我喜欢的音乐" source={{ kind: 'liked' }} />
                : <StateBox type="empty" title="还没有喜欢的歌曲" desc="在任意曲目行点击心形，即可加入「我喜欢的音乐」。" btnText="去首页发现好歌" onClick={() => navigate({ name: 'home' })} />}
        </div>
    );

    if (isLikedFocus) {
        return (
            <section className="pk-page" aria-label="我喜欢的音乐" data-pk-page="library-liked" data-pk-liked-only="true">
                {/* 第四轮 ④：右上角「查看我的歌单与全部」按钮已删（左侧栏「我的歌单」/ 底栏「我的」已有入口）；
                    focus 视图里标题只保留 h1 一处，区块内不再重复渲染「我喜欢的音乐」标题文字。 */}
                <div className="pk-hero-row" style={{ marginBottom: 8 }}>
                    <div>
                        <div className="pk-eyebrow">我的音乐</div>
                        <h1 className="pk-hero-title" style={{ fontSize: 28 }}>我喜欢的音乐</h1>
                    </div>
                </div>
                {libraryError && (
                    <div className="pk-lib-error" role="alert" data-pk-library-error={libraryErrorCode || 'error'}>
                        <span>{libraryError}</span>
                        {platform && <button type="button" className="pk-chip-btn" onClick={() => openLogin(platform)}>重新扫码</button>}
                    </div>
                )}
                {likedBlock}
            </section>
        );
    }

    return (
        <section className="pk-page" aria-label="我的" data-pk-page="library">
            <div className="pk-hero-row">
                <div>
                    <div className="pk-eyebrow">我的音乐</div>
                    <h1 className="pk-hero-title">我的歌单与喜欢</h1>
                </div>
            </div>

            {libraryError && (
                <div className="pk-lib-error" role="alert" data-pk-library-error={libraryErrorCode || 'error'}>
                    <span>{libraryError}</span>
                    <div style={{ display: 'flex', gap: 8 }}>
                        {platform && <button type="button" className="pk-chip-btn" onClick={() => void loadLibrary()}>重试</button>}
                        <button type="button" className="pk-chip-btn" onClick={() => openLogin(platform || 'bodian')}>重新扫码</button>
                    </div>
                </div>
            )}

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

            {likedBlock}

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
        { id: 'artist', label: '歌手' },
        { id: 'playlist', label: '歌单' },
        { id: 'album', label: '专辑' },
    ];

    // 从聚合结果提取歌手候选：按「歌手名（全角/半角与空格归一）+ 平台」分组，不做跨平台同名合并
    const openArtist = usePickUpStore(s => s.openArtist);
    const artistGroups = useMemo(() => buildArtistGroups(songs, kw), [songs, kw]);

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
                        {artistGroups.length > 0 && (
                            <div className="pk-artist-strip" data-pk-artist-strip="true">
                                <span className="pk-artist-strip-label">相关歌手</span>
                                {artistGroups.slice(0, 8).map(g => (
                                    <button
                                        key={`${g.platform}-${g.norm}`}
                                        type="button"
                                        className="pk-artist-chip"
                                        onClick={() => openArtist(g.name, g.platform)}
                                        data-pk-artist-chip={g.name}
                                        data-pk-artist-chip-platform={g.platform}
                                    >
                                        <span>{g.name}</span>
                                        <em>{PLATFORMS[g.platform]?.short || g.platform}</em>
                                    </button>
                                ))}
                            </div>
                        )}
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
                            <TrackTable songs={songs} showOrig playlistName={`搜索「${kw}」`} source={{ kind: 'search', kw, tab }} />
                        </div>
                    </>
                ) : (
                    <StateBox type="empty" title={`没有找到与「${kw}」相关的歌曲`} desc="试试缩短关键词、检查错别字，或直接搜索歌手名。" btnText="搜索热门「周杰伦」" onClick={() => doSearch('周杰伦', 'song')} />
                )
            ) : tab === 'artist' ? (
                <>
                    <div className="pk-search-meta">
                        <div>
                            <b style={{ color: 'var(--text-1)' }}>搜歌手「{kw}」</b> · 按歌手名 + 平台徽章区分同名（同名不跨平台合并），点击歌手查看其歌曲列表
                        </div>
                        <div className="pk-search-meta-chips">
                            <span className="pk-search-meta-chip">共 {artistGroups.length} 位歌手</span>
                        </div>
                    </div>
                    {artistGroups.length ? (
                        <div className="pk-artist-grid" data-pk-artist-grid="true">
                            {artistGroups.map(g => (
                                <button
                                    key={`${g.platform}-${g.norm}`}
                                    type="button"
                                    className="pk-artist-card"
                                    onClick={() => openArtist(g.name, g.platform)}
                                    data-pk-artist-card={g.name}
                                    data-pk-artist-platform={g.platform}
                                >
                                    <div className="pk-artist-avatar"><CoverArt ci={g.cover} label={g.name} srcUrl={g.coverUrl} /></div>
                                    <div className="pk-artist-info">
                                        <div className="pk-artist-name">{g.name}</div>
                                        <div className="pk-artist-meta">
                                            <span className="pk-src-tag"><i className="pk-src-dot" />{PLATFORMS[g.platform]?.short || g.platform}</span>
                                            <span>{g.count} 首相关歌曲</span>
                                        </div>
                                        {g.albums.length > 0 && <div className="pk-artist-albums">{g.albums.slice(0, 2).join(' · ')}</div>}
                                    </div>
                                </button>
                            ))}
                        </div>
                    ) : (
                        <StateBox type="empty" title={`没有找到与「${kw}」相关的歌手`} desc="换个歌手名试试，或到单曲标签查看同名歌曲。" btnText="搜索「周杰伦」" onClick={() => doSearch('周杰伦', 'artist')} />
                    )}
                </>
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

/* ------------------------------------------------------------ 歌手 / 专辑筛选（Q4=A：歌手名 + 平台徽章 + 专辑名 + URL 带参消歧） */

const fullToHalf = (s: string): string => s.replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0)).replace(/\u3000/g, ' ');
export const normArtistText = (s: string): string => fullToHalf(String(s || '')).toLowerCase().replace(/\s+/g, '');

/** 把「周杰伦/杨瑞代」等串拆成单个歌手名（与后端 util.splitArtists 同口径）。 */
const splitArtistNames = (raw: string): string[] =>
    String(raw || '').split(/[\/、,，&]/).map((x) => fullToHalf(x).trim()).filter(Boolean);

interface ArtistGroup {
    name: string;
    norm: string;
    platform: PlatformId;
    count: number;
    albums: string[];
    coverUrl?: string;
    cover: number;
}

function buildArtistGroups(songs: PickUpSong[], kw: string): ArtistGroup[] {
    const kwNorm = normArtistText(kw);
    const map = new Map<string, ArtistGroup>();
    for (const s of songs) {
        const names = splitArtistNames(s.artist);
        const matchedNames = names.length ? names : [s.artist].filter(Boolean);
        for (const name of matchedNames) {
            const norm = normArtistText(name);
            if (!norm) continue;
            // 搜索页歌手候选：优先保留与关键词相关（互相包含）的歌手，避免合唱曲中不相关嘉宾刷屏
            if (kwNorm && !(norm.includes(kwNorm) || kwNorm.includes(norm))) continue;
            const plat: PlatformId = s.originSrc || 'netease';
            const key = `${plat}|${norm}`;
            const cur = map.get(key);
            if (cur) {
                cur.count += 1;
                if (s.album && !cur.albums.includes(s.album)) cur.albums.push(s.album);
                if (!cur.coverUrl && s.coverUrl) { cur.coverUrl = s.coverUrl; cur.cover = s.cover; }
            } else {
                map.set(key, { name, norm, platform: plat, count: 1, albums: s.album ? [s.album] : [], coverUrl: s.coverUrl, cover: s.cover });
            }
        }
    }
    return [...map.values()].sort((a, b) => {
        const ae = kwNorm && a.norm === kwNorm ? 1 : 0;
        const be = kwNorm && b.norm === kwNorm ? 1 : 0;
        if (ae !== be) return be - ae;
        const ap = kwNorm && a.norm.startsWith(kwNorm) ? 1 : 0;
        const bp = kwNorm && b.norm.startsWith(kwNorm) ? 1 : 0;
        if (ap !== bp) return bp - ap;
        return b.count - a.count;
    });
}

export const ArtistPage: React.FC<{ nameStr: string; platform?: PlatformId | ''; album?: string }> = ({ nameStr, platform = '', album = '' }) => {
    const openArtist = usePickUpStore(s => s.openArtist);
    const playSongs = usePickUpStore(s => s.playSongs);
    const [songs, setSongs] = useState<PickUpSong[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [seq, setSeq] = useState(0);

    useEffect(() => {
        let cancelled = false;
        const kw = album ? `${nameStr} ${album}` : nameStr;
        setLoading(true);
        setError('');
        pickupDataService.searchSongs(kw)
            .then((r) => { if (!cancelled) { setSongs(r.items || []); setLoading(false); } })
            .catch((e) => { if (!cancelled) { setError(e instanceof Error ? e.message : '加载失败'); setLoading(false); } });
        return () => { cancelled = true; };
    }, [nameStr, album, seq]);

    const targetNorm = normArtistText(nameStr);
    const matchedAll = useMemo(() => songs.filter((s) => {
        const names = splitArtistNames(s.artist);
        const okName = names.some((n) => {
            const nn = normArtistText(n);
            return nn === targetNorm || nn.includes(targetNorm) || targetNorm.includes(nn);
        }) || normArtistText(s.artist).includes(targetNorm);
        if (!okName) return false;
        if (album && normArtistText(s.album) !== normArtistText(album)) return false;
        return true;
    }), [songs, targetNorm, album]);

    const filtered = useMemo(() => (platform ? matchedAll.filter((s) => s.originSrc === platform) : matchedAll), [matchedAll, platform]);

    // 该歌手在聚合结果中出现的平台分布（供同名消歧切换，不做跨平台同名合并）
    const platCounts = useMemo(() => {
        const m = new Map<PlatformId, number>();
        for (const s of matchedAll) m.set(s.originSrc, (m.get(s.originSrc) || 0) + 1);
        return PLATFORM_ORDER.filter((p) => m.has(p)).map((p) => ({ id: p, count: m.get(p) || 0 }));
    }, [matchedAll, PLATFORM_ORDER]);

    const displayName = nameStr.trim() || '歌手';

    return (
        <section
            className="pk-page"
            aria-label={`歌手 ${displayName}`}
            data-pk-page="artist"
            data-pk-artist-name={displayName}
            data-pk-artist-platform={platform || 'all'}
            data-pk-artist-count={filtered.length}
        >
            <div className="pk-hero-row" style={{ marginBottom: 12 }}>
                <div style={{ minWidth: 0 }}>
                    <div className="pk-eyebrow">歌手筛选</div>
                    <h1 className="pk-hero-title" style={{ fontSize: 28, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <span>{displayName}</span>
                        {platform && <span className="pk-src-tag" style={{ fontSize: 12, padding: '3px 10px' }} data-pk-artist-badge={platform}><i className="pk-src-dot" />{PLATFORMS[platform]?.name || platform}</span>}
                        <span style={{ fontSize: 13, fontWeight: 400, color: 'var(--text-3)' }} className="pk-num">命中 {filtered.length} 首</span>
                    </h1>
                    <p className="pk-hero-sub" style={{ marginTop: 6 }}>
                        歌手名 + 来源平台双重筛选，同名歌手不跨平台合并{album ? ` · 当前限定专辑「${album}」` : ''}
                    </p>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {filtered.length > 0 && (
                        <button type="button" className="pk-btn-primary" style={{ padding: '8px 18px', fontSize: 13 }} onClick={() => playSongs(filtered, false)}>
                            <Ic id="play" size={15} />播放全部
                        </button>
                    )}
                    {album && <button type="button" className="pk-btn-outline" style={{ padding: '7px 14px', fontSize: 12 }} onClick={() => openArtist(displayName, platform)}>清除专辑限定</button>}
                </div>
            </div>

            <div className="pk-plat-filter-bar" data-pk-artist-platform-tabs="true">
                <button
                    type="button"
                    className={`pk-chip-btn pk-plat-filter-chip ${!platform ? 'active' : ''}`}
                    onClick={() => openArtist(displayName, '', album || undefined)}
                    data-pk-artist-filter-platform="all"
                >全部平台（仅查看，不合并同名）</button>
                {platCounts.map((pc) => (
                    <button
                        key={pc.id}
                        type="button"
                        className={`pk-chip-btn pk-plat-filter-chip ${platform === pc.id ? 'active' : ''}`}
                        onClick={() => openArtist(displayName, pc.id, album || undefined)}
                        data-pk-artist-filter-platform={pc.id}
                    ><i className="pk-src-dot" />{PLATFORMS[pc.id]?.short || pc.id} <em className="pk-num">{pc.count}</em></button>
                ))}
            </div>

            {error ? (
                <StateBox type="error" title="歌手歌曲加载失败" desc={error} btnText="重试" onClick={() => setSeq((x) => x + 1)} />
            ) : loading ? (
                <TableSkeleton n={8} />
            ) : filtered.length ? (
                <TrackTable songs={filtered} showOrig playlistName={`${displayName}${platform ? `（${PLATFORMS[platform]?.short || ''}）` : ''}`} source={{ kind: 'artist', name: displayName, platform: platform || undefined, album: album || undefined }} />
            ) : (
                <StateBox
                    type="empty"
                    title={`未找到「${displayName}」${platform ? `在${PLATFORMS[platform]?.short}` : ''}的匹配歌曲`}
                    desc={platform && matchedAll.length ? `该歌手在其他平台有 ${matchedAll.length} 条结果，可点上方平台徽章切换查看（同名不合并）。` : '换个歌手名或清除专辑限定试试。'}
                    btnText={platform ? '切换全部平台' : '重新搜索'}
                    onClick={() => platform ? openArtist(displayName, '', album || undefined) : setSeq((x) => x + 1)}
                />
            )}
        </section>
    );
};

export const AlbumFilterPage: React.FC<{ title: string; albumId?: string; platform?: PlatformId | '' }> = ({ title, albumId, platform }) => {
    const openPlaylist = usePickUpStore(s => s.openPlaylist);
    const playSongs = usePickUpStore(s => s.playSongs);
    const [songs, setSongs] = useState<PickUpSong[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [seq, setSeq] = useState(0);

    useEffect(() => {
        if (albumId) {
            // 若外部直接带 albumId 打开列表页，先跳到已有专辑详情页（与 Q4=A 一致）
            openPlaylist(albumId);
            return;
        }
        let cancelled = false;
        setLoading(true);
        setError('');
        pickupDataService.searchSongs(title)
            .then((r) => { if (!cancelled) { setSongs(r.items || []); setLoading(false); } })
            .catch((e) => { if (!cancelled) { setError(e instanceof Error ? e.message : '加载失败'); setLoading(false); } });
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [title, albumId, seq]);

    const targetNorm = normArtistText(title);
    const filtered = useMemo(() => songs.filter((s) => {
        const al = normArtistText(s.album);
        const okAl = Boolean(al) && (al === targetNorm || al.includes(targetNorm) || targetNorm.includes(al));
        if (!okAl) return false;
        if (platform && s.originSrc !== platform) return false;
        return true;
    }), [songs, targetNorm, platform]);

    return (
        <section
            className="pk-page"
            aria-label={`专辑 ${title}`}
            data-pk-page="album-filter"
            data-pk-album-title={title}
            data-pk-album-count={filtered.length}
        >
            <div className="pk-hero-row" style={{ marginBottom: 12 }}>
                <div>
                    <div className="pk-eyebrow">专辑筛选</div>
                    <h1 className="pk-hero-title" style={{ fontSize: 28, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <span>{title}</span>
                        {platform && <span className="pk-src-tag" style={{ fontSize: 12, padding: '3px 10px' }}><i className="pk-src-dot" />{PLATFORMS[platform]?.short}</span>}
                        <span style={{ fontSize: 13, fontWeight: 400, color: 'var(--text-3)' }} className="pk-num">命中 {filtered.length} 首</span>
                    </h1>
                    <p className="pk-hero-sub" style={{ marginTop: 6 }}>按专辑名匹配聚合结果中的专辑字段（每条保留原唱/翻唱版本与平台来源标签）</p>
                </div>
                {filtered.length > 0 && (
                    <button type="button" className="pk-btn-primary" style={{ padding: '8px 18px', fontSize: 13 }} onClick={() => playSongs(filtered, false, { kind: 'album', albumId: albumId || undefined, title, platform: platform || undefined })}>
                        <Ic id="play" size={15} />播放全部
                    </button>
                )}
            </div>
            {error ? (
                <StateBox type="error" title="专辑歌曲加载失败" desc={error} btnText="重试" onClick={() => setSeq((x) => x + 1)} />
            ) : loading ? (
                <TableSkeleton n={8} />
            ) : filtered.length ? (
                <TrackTable songs={filtered} showOrig playlistName={`专辑「${title}」`} source={{ kind: 'album', albumId: albumId || undefined, title, platform: platform || undefined }} />
            ) : (
                <StateBox type="empty" title={`未找到专辑「${title}」的曲目`} desc="该专辑可能未公开专辑字段，试试搜索专辑内单曲。" btnText="去搜索" onClick={() => usePickUpStore.getState().doSearch(title)} />
            )}
        </section>
    );
};
