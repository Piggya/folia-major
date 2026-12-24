// src/components/pickup/PickUpPages.tsx
// PickUp 新壳主内容页面：首页、歌单广场、排行榜、歌单详情、我的、搜索结果。

import React, { useMemo, useState } from 'react';
import { usePickUpStore } from './pickupStore';
import {
    BASE_PLAYLISTS,
    CHART_DEFS,
    EXPLORE_CATS,
    PLATFORMS,
    PLATFORM_ORDER,
    SONG_POOL,
    buildMockSearchSongs,
    getContentProfile,
    getPlaylistMeta,
    getPlaylistSongs,
} from './pickupMockData';
import type { PickUpPlaylist, SearchTab } from './pickupTypes';
import { ChartCard, CoverArt, MiniSongRow, PlaylistCard, StateBox, TrackTable } from './PickUpShared';
import { Ic } from './PickUpIcons';

export const HomePage: React.FC = () => {
    const platform = usePickUpStore(s => s.platform);
    const likedIds = usePickUpStore(s => s.likedIds);
    const navigate = usePickUpStore(s => s.navigate);
    const openPlaylist = usePickUpStore(s => s.openPlaylist);
    const openLibraryLiked = usePickUpStore(s => s.openLibraryLiked);
    const playSongs = usePickUpStore(s => s.playSongs);
    const pushToast = usePickUpStore(s => s.pushToast);

    const prof = getContentProfile(platform);
    const homeChartSongs = useMemo(() => CHART_DEFS.slice(0, 3).map((_, ci) => SONG_POOL.slice(ci, ci + 3)), []);

    return (
        <section className="pk-page" aria-label="首页" data-pk-page="home">
            <div className="pk-hero-row">
                <div>
                    <div className="pk-eyebrow"><Ic id="sparkle" size={13} /><span>{prof.tag}</span></div>
                    <h1 className="pk-hero-title">{prof.greet}</h1>
                    {/* D26：未登录时副文案为空且不渲染 hidden 占位文案，仅保留留白 */}
                    {prof.sub ? <p className="pk-hero-sub">{prof.sub}</p> : null}
                </div>
                <button
                    type="button"
                    className="pk-btn-outline"
                    style={{ padding: '8px 15px', fontSize: 12 }}
                    onClick={() => playSongs(prof.hotSongs, true)}
                >
                    <Ic id="shuffle" size={15} />随便听听
                </button>
            </div>

            <div className="pk-quick-cards">
                <button
                    type="button"
                    className="pk-quick-card"
                    onClick={() => playSongs(prof.hotSongs)}
                >
                    <div className="pk-quick-art">
                        <CoverArt ci={prof.artCi} label={prof.artLabel} pure />
                        <span className="pk-qa-label">{prof.artLabel.slice(0, 3)}</span>
                    </div>
                    <div style={{ minWidth: 0, position: 'relative' }}>
                        <div className="pk-quick-title">{prof.dailyTitle}</div>
                        <div className="pk-quick-desc">{prof.dailySub}</div>
                    </div>
                </button>
                <button
                    type="button"
                    className="pk-quick-card"
                    onClick={() => { playSongs(SONG_POOL.slice(4, 10), true); pushToast('已开始播放私人 FM 精选'); }}
                >
                    <div className="pk-quick-art">
                        <CoverArt ci={1} label="FM 电台" pure />
                        <span className="pk-qa-label">FM</span>
                    </div>
                    <div style={{ minWidth: 0, position: 'relative' }}>
                        <div className="pk-quick-title">私人 FM</div>
                        <div className="pk-quick-desc">贴合口味的惊喜单曲，一点马上听</div>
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
                        <div className="pk-quick-desc">已收藏 {likedIds.length} 首心动歌曲 · 只存在本浏览器</div>
                    </div>
                </button>
            </div>

            <div className="pk-section-head">
                <h2 className="pk-section-title">推荐歌单 <small>FOR YOU</small></h2>
                <button type="button" className="pk-section-more" onClick={() => navigate({ name: 'explore' })}>查看更多 <Ic id="chev-r" size={14} /></button>
            </div>
            <div className="pk-pl-grid" data-pk-section="recommend-playlists">
                {prof.rec.map((p, i) => <PlaylistCard key={p.id} pl={p} ciOverride={(p.cover + i) % 12} songs={getPlaylistSongs(p.id)} />)}
            </div>

            <div className="pk-section-head">
                <h2 className="pk-section-title">排行榜 <small>TOP CHARTS</small></h2>
                <button type="button" className="pk-section-more" onClick={() => navigate({ name: 'charts' })}>全部榜单 <Ic id="chev-r" size={14} /></button>
            </div>
            <div className="pk-charts-grid" data-pk-section="charts">
                {CHART_DEFS.slice(0, 3).map((c, ci) => (
                    <ChartCard
                        key={c.id}
                        def={c as PickUpPlaylist & { sub?: string }}
                        name={prof.chartNames[ci] || c.name}
                        previewSongs={homeChartSongs[ci]}
                        allSongs={getPlaylistSongs(c.id)}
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
                        <button type="button" className="pk-section-more" onClick={() => openPlaylist('c-new')}>查看全部 ›</button>
                    </div>
                    {prof.newSongs.map(s => <MiniSongRow key={s.id} s={s} list={prof.newSongs} />)}
                </div>
                <div className="pk-panel-card">
                    <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        热歌速递
                        <button type="button" className="pk-section-more" onClick={() => openPlaylist('c-hot')}>查看全部 ›</button>
                    </div>
                    {prof.hotSongs.map(s => <MiniSongRow key={s.id} s={s} list={prof.hotSongs} />)}
                </div>
            </div>
        </section>
    );
};

export const ExplorePage: React.FC = () => {
    const exploreCat = usePickUpStore(s => s.exploreCat);
    const setExploreCat = usePickUpStore(s => s.setExploreCat);
    const extras = useMemo(() => {
        const out: PickUpPlaylist[] = [];
        for (let i = 0; i < 12; i++) {
            const b = BASE_PLAYLISTS[i % 6];
            out.push({
                ...b,
                id: `ex-${exploreCat}-${i}`,
                cover: (i * 2 + exploreCat.length) % 12,
                name: `${exploreCat} · ${b.name.split('｜')[0]} Vol.${i + 1}`,
            });
        }
        return out;
    }, [exploreCat]);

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
            <div className="pk-pl-grid">
                {extras.map(p => <PlaylistCard key={p.id} pl={p} />)}
            </div>
        </section>
    );
};

export const ChartsPage: React.FC = () => {
    const platform = usePickUpStore(s => s.platform);
    const prof = getContentProfile(platform);
    const names = [...prof.chartNames, ...CHART_DEFS.slice(4).map(c => c.name)];
    return (
        <section className="pk-page" aria-label="排行榜" data-pk-page="charts">
            <div className="pk-hero-row">
                <div>
                    <div className="pk-eyebrow">官方榜单 · 实时风向</div>
                    <h1 className="pk-hero-title">排行榜</h1>
                    <p className="pk-hero-sub">来自{platform ? PLATFORMS[platform].name : '全站精选'}的热门榜单，点单曲直接播放</p>
                </div>
            </div>
            <div className="pk-charts-grid">
                {CHART_DEFS.map((c, ci) => (
                    <ChartCard
                        key={c.id}
                        def={c as PickUpPlaylist & { sub?: string }}
                        name={names[ci] || c.name}
                        previewSongs={SONG_POOL.slice(ci % SONG_POOL.length, (ci % SONG_POOL.length) + 3)}
                        allSongs={getPlaylistSongs(c.id)}
                        ci={ci}
                    />
                ))}
            </div>
        </section>
    );
};

export const PlaylistPage: React.FC<{ pid: string }> = ({ pid }) => {
    const playSongs = usePickUpStore(s => s.playSongs);
    const collected = usePickUpStore(s => !!s.collectedPlaylists[pid]);
    const toggleCollectPlaylist = usePickUpStore(s => s.toggleCollectPlaylist);
    const pushToast = usePickUpStore(s => s.pushToast);
    const [filter, setFilter] = useState('');

    const meta = getPlaylistMeta(pid);
    const songs = useMemo(() => getPlaylistSongs(pid), [pid]);
    const kw = filter.trim().toLowerCase();
    const filtered = kw ? songs.filter(s => (s.title + s.artist + s.album).toLowerCase().includes(kw)) : songs;

    return (
        <section className="pk-page" aria-label="歌单详情" data-pk-page="playlist">
            <div className="pk-detail-hero-wrap">
                <div className="pk-detail-ambience">
                    <div
                        className="pk-detail-ambience-inner"
                        style={{ background: `linear-gradient(135deg, #e0315b, #ff8a56)` }}
                    />
                </div>
                <div className="pk-pl-detail-hero">
                    <div className="pk-pl-detail-cover"><CoverArt ci={meta.cover} label={meta.name.replace(/[｜·].*/, '')} /></div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
                            {(meta.tags || []).map(t => <span key={t} className="pk-tag-cat" style={{ cursor: 'default', fontSize: 11, padding: '4px 11px' }}>{t}</span>)}
                        </div>
                        <h1 className="pk-pl-detail-title">{meta.name}</h1>
                        <div className="pk-pl-author">
                            <div className="pk-author-dot">声</div>
                            <span>{meta.author}</span>
                            <span style={{ color: 'var(--text-3)' }}>·</span>
                            <span className="pk-num">{meta.count} · 播放 {meta.plays} 次</span>
                        </div>
                        <p className="pk-pl-desc">{meta.desc}</p>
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

            <div className="pk-tabs">
                <button type="button" className="pk-tab-btn active">歌曲 <span className="pk-num" style={{ color: 'var(--text-3)', fontWeight: 400, fontSize: 12 }}>({songs.length})</span></button>
                <button type="button" className="pk-tab-btn" onClick={() => pushToast('评论功能将在接入对应平台接口后开放（当前为界面预览）')}>评论</button>
                <button type="button" className="pk-tab-btn" onClick={() => pushToast('收藏者列表将在第二段接入后展示')}>收藏者</button>
            </div>
            <div className="pk-table-tools">
                <span>{kw ? `筛选出 ${filtered.length} 首匹配曲目` : `共 ${songs.length} 首 · 单击播放 · 双击打开播放页`}</span>
                <label className="pk-inline-filter">
                    <Ic id="search" size={13} />
                    <input value={filter} onChange={e => setFilter(e.target.value)} placeholder="筛选本歌单" aria-label="筛选本歌单" />
                </label>
            </div>
            <TrackTable songs={filtered} playlistName={meta.name} emptyKeyword={kw} />
        </section>
    );
};

export const LibraryPage: React.FC = () => {
    const platform = usePickUpStore(s => s.platform);
    const likedIds = usePickUpStore(s => s.likedIds);
    const openLogin = usePickUpStore(s => s.openLogin);
    const clearLocalAuthData = usePickUpStore(s => s.clearLocalAuthData);
    const previewPlatformContent = usePickUpStore(s => s.previewPlatformContent);
    const playSongs = usePickUpStore(s => s.playSongs);
    const pushToast = usePickUpStore(s => s.pushToast);

    const liked = SONG_POOL.filter(s => likedIds.includes(s.id));

    return (
        <section className="pk-page" aria-label="我的" data-pk-page="library">
            <div className="pk-hero-row">
                <div>
                    <div className="pk-eyebrow">我的音乐</div>
                    <h1 className="pk-hero-title">我的歌单与喜欢</h1>
                    <p className="pk-hero-sub">{platform ? `当前登录：${PLATFORMS[platform].name} · 该登录态仅在当前浏览器生效` : '未登录时喜欢与收藏只保存在这台设备的浏览器里'}</p>
                </div>
            </div>

            {!platform ? (
                <div className="pk-login-banner">
                    <div>
                        <div style={{ fontSize: 19, fontWeight: 700 }}>登录平台账号，同步你的歌单与会员权益</div>
                        <div style={{ fontSize: 13, color: 'var(--text-2)', marginTop: 8 }}>支持网易云音乐、QQ音乐、酷狗音乐、波点音乐扫码登录；登录信息仅保存在本机浏览器，不上传服务器</div>
                    </div>
                    <button type="button" className="pk-btn-primary" onClick={() => openLogin(null)}>扫码登录</button>
                </div>
            ) : (
                <div className="pk-login-banner" style={{ padding: '22px 28px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                        <div className="pk-plat-mark" style={{ width: 62, height: 62, fontSize: 24, borderRadius: 50 }}>{PLATFORMS[platform].mark}</div>
                        <div>
                            <div style={{ fontSize: 20, fontWeight: 700 }}>{PLATFORMS[platform].user}</div>
                            <div style={{ fontSize: 13, color: 'var(--text-2)', marginTop: 6 }}>
                                <span className="pk-tag-cat" style={{ padding: '3px 10px', fontSize: 12 }}>{PLATFORMS[platform].name} 已登录</span> 令牌存于本机 localStorage
                            </div>
                        </div>
                    </div>
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                        <button type="button" className="pk-btn-outline" onClick={() => openLogin(platform)}>切换平台</button>
                        <button type="button" className="pk-btn-outline" onClick={() => previewPlatformContent('')}>退出当前账号</button>
                    </div>
                </div>
            )}

            <div className="pk-storage-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                    <div style={{ fontWeight: 700, fontSize: 15, display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Ic id="shield" size={18} />登录态与本地数据落点
                    </div>
                    <button type="button" className="pk-btn-outline pk-btn-danger" style={{ padding: '8px 14px', fontSize: 12 }} onClick={clearLocalAuthData}>
                        <Ic id="trash" size={15} />清除本地登录态
                    </button>
                </div>
                <div className="pk-storage-grid">
                    <div className="pk-storage-cell">
                        <div className="pk-storage-cell-title">浏览器 localStorage</div>
                        <div className="pk-storage-cell-desc">仅存本机：各平台令牌 / Cookie、登录平台标记、主题偏好。不跨浏览器、不跨设备共享。</div>
                    </div>
                    <div className="pk-storage-cell">
                        <div className="pk-storage-cell-title">浏览器 IndexedDB</div>
                        <div className="pk-storage-cell-desc">仅存本机：账号歌单与收藏快照缓存，供快速展示；点上方按钮一并清空。</div>
                    </div>
                    <div className="pk-storage-cell">
                        <div className="pk-storage-cell-title">服务端（仅内存转发）</div>
                        <div className="pk-storage-cell-desc">跨域请求经服务端转发时，令牌只在内存短暂过手、即转即丢；不落盘、不入库、不写日志、不进备份。</div>
                    </div>
                </div>
            </div>

            <div className="pk-section-head">
                <div className="pk-section-title">我喜欢的音乐 <small className="pk-num">{liked.length}</small></div>
                <button type="button" className="pk-btn-primary" style={{ padding: '8px 18px', fontSize: 13 }} onClick={() => playSongs(liked)}>
                    <Ic id="play" size={15} />播放全部
                </button>
            </div>
            {liked.length > 0
                ? <TrackTable songs={liked} playlistName="我喜欢的音乐" />
                : <StateBox type="empty" title="还没有喜欢的歌曲" desc="在任意曲目行点击心形，即可加入「我喜欢的音乐」（仅保存在本机浏览器）。" btnText="去首页发现好歌" onClick={() => pushToast('点击左侧「首页」或下方导航即可返回发现页')} />}

            <div className="pk-section-head">
                <div className="pk-section-title">{platform ? '我在该平台收藏的歌单' : '我收藏的歌单（本机）'}</div>
            </div>
            <div className="pk-pl-grid">
                {BASE_PLAYLISTS.slice(0, 5).map(p => <PlaylistCard key={p.id} pl={p} />)}
            </div>
        </section>
    );
};

export const SearchPage: React.FC<{ kw: string; tab: SearchTab }> = ({ kw, tab }) => {
    const platform = usePickUpStore(s => s.platform);
    const doSearch = usePickUpStore(s => s.doSearch);
    const pushToast = usePickUpStore(s => s.pushToast);
    const [viewState, setViewState] = useState<'ok' | 'loading' | 'empty' | 'error'>('ok');

    const songs = useMemo(() => buildMockSearchSongs(kw, platform), [kw, platform]);
    const tabs: Array<{ id: SearchTab; label: string }> = [
        { id: 'song', label: '单曲' },
        { id: 'playlist', label: '歌单' },
        { id: 'album', label: '专辑' },
    ];

    return (
        <section className="pk-page" aria-label="搜索结果" data-pk-page="search">
            <div className="pk-hero-row" style={{ marginBottom: 10 }}>
                <div>
                    <div className="pk-eyebrow">全站搜索</div>
                    <h1 className="pk-hero-title" style={{ fontSize: 28 }}>搜索「{kw}」</h1>
                    <p className="pk-hero-sub">支持搜单曲、歌手，也支持直接搜歌单</p>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }} data-testid="pickup-search-state-switch">
                    <button type="button" className={`pk-chip-btn ${viewState === 'loading' ? 'active' : ''}`} onClick={() => setViewState('loading')}>骨架屏</button>
                    <button type="button" className={`pk-chip-btn ${viewState === 'empty' ? 'active' : ''}`} onClick={() => setViewState('empty')}>空态</button>
                    <button type="button" className={`pk-chip-btn ${viewState === 'error' ? 'active' : ''}`} onClick={() => setViewState('error')}>错误态</button>
                    <button type="button" className={`pk-chip-btn ${viewState === 'ok' ? 'active' : ''}`} onClick={() => setViewState('ok')}>正常</button>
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

            {viewState === 'loading' ? (
                <div className="pk-song-table">
                    {Array.from({ length: 6 }).map((_, i) => (
                        <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'center', height: 56, padding: '0 12px' }}>
                            <div className="pk-skeleton" style={{ width: 26, height: 13 }} />
                            <div className="pk-skeleton" style={{ width: 40, height: 40, borderRadius: 8 }} />
                            <div className="pk-skeleton" style={{ flex: 1, height: 13, borderRadius: 6 }} />
                            <div className="pk-skeleton" style={{ width: '14%', height: 13, borderRadius: 6 }} />
                        </div>
                    ))}
                </div>
            ) : viewState === 'empty' ? (
                <StateBox type="empty" title={`没有找到与「${kw}」相关的结果`} desc="试试缩短关键词、检查错别字，或直接搜索歌手名。" btnText="搜索热门「周杰伦」" onClick={() => { setViewState('ok'); doSearch('周杰伦'); }} />
            ) : viewState === 'error' ? (
                <StateBox type="error" title="搜索服务暂时繁忙" desc="部分平台搜索超时，与 VIP/无版权提示分开处理。点击重试恢复。" btnText="重新搜索" onClick={() => setViewState('ok')} />
            ) : tab === 'song' ? (
                <>
                    <div className="pk-search-meta">
                        <div style={{ lineHeight: 1.6 }}>
                            <b style={{ color: 'var(--text-1)' }}>全站搜歌</b> · 已汇总 {platform ? '你已登录的平台与' : ''}网易云音乐、QQ音乐、酷狗音乐、波点音乐的相关结果
                            <br />
                            <span style={{ color: 'var(--text-3)', fontSize: 11 }}>同名同歌手（时长相差 ≤2 秒）自动合并 · 现场版等不同版本完整保留、原唱优先{platform ? ' · 已登录平台会员曲优先呈现' : ''}</span>
                        </div>
                        <div className="pk-search-meta-chips">
                            {PLATFORM_ORDER.map(k => <span key={k} className="pk-search-meta-chip"><i className="pk-src-dot" />{PLATFORMS[k].short}</span>)}
                        </div>
                    </div>
                    <TrackTable songs={songs} showOrig playlistName={`搜索「${kw}」`} />
                </>
            ) : tab === 'playlist' ? (
                <>
                    <div className="pk-search-meta">
                        <div><b style={{ color: 'var(--text-1)' }}>搜歌单</b> · 精选各大平台热门歌单（来源：网易云音乐 · QQ音乐）</div>
                        <div className="pk-search-meta-chips">
                            <span className="pk-search-meta-chip"><i className="pk-src-dot" />网易云</span>
                            <span className="pk-search-meta-chip"><i className="pk-src-dot" />QQ音乐</span>
                        </div>
                    </div>
                    <div className="pk-pl-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))' }}>
                        {BASE_PLAYLISTS.map((p, i) => {
                            const suffix = ['热门精选歌单', '经典完整收录', '高音质无损典藏', '乐迷私藏曲库', '年度循环精选', '现场版合集'][i];
                            const srcShort = PLATFORMS[i % 2 === 0 ? 'netease' : 'qq'].short;
                            return (
                                <PlaylistCard
                                    key={p.id}
                                    pl={{ ...p, id: `search-${encodeURIComponent(kw)}`, name: `${kw} · ${suffix}`, author: `${srcShort}歌单` }}
                                    ciOverride={(p.cover + i) % 12}
                                />
                            );
                        })}
                    </div>
                </>
            ) : (
                <div className="pk-pl-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))' }}>
                    {BASE_PLAYLISTS.map((p, i) => {
                        const suffix = ['同名专辑', '精选集', '现场专辑', '概念EP'][i % 4];
                        const artist = ['周杰伦', '告五人', '郭顶', '毛不易'][i % 4];
                        return (
                            <PlaylistCard
                                key={p.id}
                                pl={{ ...p, name: `${kw} · ${suffix}（${2020 + i}）`, author: artist }}
                                ciOverride={(p.cover + 5) % 12}
                            />
                        );
                    })}
                </div>
            )}
        </section>
    );
};
