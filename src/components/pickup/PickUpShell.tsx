// src/components/pickup/PickUpShell.tsx
// PickUp「拾音」新壳主入口（第二轮反馈修正版）。
// - 首屏封面（index.html 内联 #app-splash）：豆包方案 B 液态玻璃卡片 + 超大字标；本文件只负责挂载后 1 秒再弹登录引导；
// - 侧栏歌单区只属于用户个人：登录后展示该平台账号歌单（真实数据），未登录只展示本机收藏的歌单，其余为简洁空态，绝无「精选/推荐」；
// - 左上角品牌区：Logo 放大到 34px，与「拾音 PickUp / 静听此刻」字标间距、基线对齐重调；
// - 快捷键统一收口在 window capture 阶段：弹层/抽屉打开、文本输入、滑杆 focus 时让路，防 e.repeat 连发与双触发。

import React, { useCallback, useEffect, useRef, useState } from 'react';
import './pickupTheme.css';
import { usePickUpStore } from './pickupStore';
import { PLATFORMS } from './pickupMockData';
import { Ic, PICKUP_LOGO_SVG, PickUpIconSprite } from './PickUpIcons';
import { CoverArt } from './PickUpShared';
import { AlbumFilterPage, ArtistPage, ChartsPage, ExplorePage, HomePage, LibraryPage, PlaylistPage, SearchPage } from './PickUpPages';
import { hideAppSplash } from '../../utils/appSplash';
import { FloatingDock } from './FloatingDock';
import { StandardPlayerPage } from './StandardPlayerPage';
import { ImmersiveClassicPage } from './ImmersiveClassicPage';
import { LoginModal } from './LoginModal';
import { QueueDrawer } from './QueueDrawer';
import { FeedbackLayer } from './PickUpShared';
import { usePickupPlaybackBridge } from './pickupBridge';
import { getPickupAudioEngine } from './pickupAudioEngine';
import i18n from '../../i18n/config';

const isTypingEl = (t: EventTarget | null): boolean => {
    const el = t as HTMLElement | null;
    if (!el) return false;
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable) return true;
    return Boolean(el.closest('[role="combobox"], [role="menu"], [data-folia-key-capture="true"]'));
};

export const PickUpShell: React.FC = () => {
    const theme = usePickUpStore(s => s.theme);
    const route = usePickUpStore(s => s.route);
    const likedIds = usePickUpStore(s => s.likedIds);
    const platform = usePickUpStore(s => s.platform);
    const profiles = usePickUpStore(s => s.profiles);
    const searchInput = usePickUpStore(s => s.searchInput);
    const queueOpen = usePickUpStore(s => s.queueOpen);
    const loginOpen = usePickUpStore(s => s.loginOpen);
    const libraryData = usePickUpStore(s => s.libraryData);
    const collectedItems = usePickUpStore(s => s.collectedItems);

    const navigate = usePickUpStore(s => s.navigate);
    const goBack = usePickUpStore(s => s.goBack);
    const setSearchInput = usePickUpStore(s => s.setSearchInput);
    const doSearch = usePickUpStore(s => s.doSearch);
    const openLibraryLiked = usePickUpStore(s => s.openLibraryLiked);
    const openLogin = usePickUpStore(s => s.openLogin);
    const cycleTheme = usePickUpStore(s => s.cycleTheme);
    const openPlaylist = usePickUpStore(s => s.openPlaylist);
    const setQueueOpen = usePickUpStore(s => s.setQueueOpen);

    const { lines, activeLineIndex } = usePickupPlaybackBridge();

    const [scrolled, setScrolled] = useState(false);
    const searchInputRef = useRef<HTMLInputElement>(null);
    const contentRef = useRef<HTMLElement>(null);

    useEffect(() => {
        if (i18n.language !== 'zh-CN' && i18n.hasResourceBundle('zh-CN', 'translation')) {
            void i18n.changeLanguage('zh-CN');
        }
        document.title = '拾音 PickUp · 静听此刻';
        document.documentElement.lang = 'zh-CN';
        // 预热引擎并绑定事件（不自动播放，避免违反自动播放策略）
        getPickupAudioEngine().setVolumePercent(usePickUpStore.getState().volume);
        const st = usePickUpStore.getState();
        st.__bindAudioEngine();

        // 冷启动：校验本机凭据（通过则归属该平台，否则保持未登录网易云公共归属），加载真实首页
        const cur0 = usePickUpStore.getState().route;
        if (cur0.name === 'home') {
            const homePromise = st.loggedPlatforms.length > 0 ? st.refreshLoginVerification() : st.loadHome(true);
            // 首页数据就绪即可开始退场（appSplash 内部保证 ≥580ms 品牌停留 + 480ms 平滑汇聚 + 2600ms 兜底）
            void homePromise.then(() => hideAppSplash()).catch(() => hideAppSplash());
        } else if (st.loggedPlatforms.length > 0) {
            void st.refreshLoginVerification();
            window.setTimeout(() => hideAppSplash(), 640);
        } else {
            void st.loadHome(true);
            window.setTimeout(() => hideAppSplash(), 640);
        }

        // 若是 URL 直达 search/playlist 等子路由，加载对应数据
        const cur = usePickUpStore.getState().route;
        if (cur.name === 'search') void st.runSearch(cur.kw, cur.tab || 'song');
        else if (cur.name === 'playlist' && cur.pid) void st.loadPlaylistDetail(cur.pid);
        else if (cur.name === 'explore') void st.loadExplore();
        else if (cur.name === 'charts') void st.loadCharts();

        // 首屏登录引导：进站约 1 秒后再首次弹出，且与品牌开场页（580ms 停留 + 480ms 汇聚 ≈ 1.06s）错开时序，
        // 确保不在 splash 上方叠弹窗、进站约 1.0–1.4s 内弹出。
        let loginTimer = 0;
        if (st.shouldAutoLoginLater) {
            const elapsed = typeof performance !== 'undefined' ? performance.now() : 0;
            const splashRemaining = Math.max(0, 580 + 480 - elapsed) + 120;
            const delay = Math.max(1000, splashRemaining);
            loginTimer = window.setTimeout(() => {
                const now = usePickUpStore.getState();
                if (!now.loginOpen && now.shouldAutoLoginLater) now.openLogin(null);
            }, delay);
        }
        return () => { if (loginTimer) window.clearTimeout(loginTimer); };
    }, []);

    // 路由切换复位滚动容器 scrollTop（instant，避免 CSS scroll-behavior:smooth 造成「整页抬高」观感）
    useEffect(() => {
        const el = contentRef.current;
        if (el) {
            const prevBehavior = el.style.scrollBehavior;
            el.style.scrollBehavior = 'auto';
            el.scrollTop = 0;
            el.style.scrollBehavior = prevBehavior;
        }
        if (window.scrollY !== 0) window.scrollTo(0, 0);
        setScrolled(false);
    }, [route.name, route.name === 'library' ? route.focusLiked : false, route.name === 'playlist' ? route.pid : '', route.name === 'search' ? route.kw : '']);

    useEffect(() => {
        const onPop = () => usePickUpStore.getState().handlePopState();
        window.addEventListener('popstate', onPop);
        return () => window.removeEventListener('popstate', onPop);
    }, []);

    useEffect(() => {
        document.documentElement.dataset.pickupTheme = theme;
        document.documentElement.style.backgroundColor = theme === 'light' ? '#f1f2f5' : '#0b0c11';
        if (document.body) document.body.style.backgroundColor = theme === 'light' ? '#f1f2f5' : '#0b0c11';
        const metaTheme = document.querySelector('meta[name="theme-color"]');
        if (metaTheme) metaTheme.setAttribute('content', theme === 'light' ? '#f1f2f5' : '#0b0c11');
    }, [theme]);

    // 统一键盘快捷键（capture 阶段；处理成功一律 stopImmediatePropagation，杜绝与 Folia 原桥或其他监听双触发）
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            const st = usePickUpStore.getState();
            const typing = isTypingEl(e.target);
            const target = e.target as HTMLElement | null;
            const onSlider = Boolean(target?.closest?.('[role="slider"]'));

            if (e.key === 'Escape') {
                // 音质下拉菜单 / 歌词偏移菜单 / 沉浸层调节面板打开时，Esc 交给它们各自后注册的 window capture 监听器关闭自身（此处不 stopPropagation、不退出底层播放页或沉浸层）。
                // 第四轮 ⑥：Shell 的 window capture 先注册先跑，[data-pk-offset-menu] 必须在白名单里，否则 Esc 会直接 closePlayer() 而不是只关菜单。
                if (document.querySelector('[data-pk-quality-menu], [data-pk-offset-menu], [data-pk-panel="immersive-settings"]')) return;
                if (st.queueOpen) { e.preventDefault(); e.stopImmediatePropagation(); st.setQueueOpen(false); return; }
                if (st.loginOpen) { e.preventDefault(); e.stopImmediatePropagation(); st.closeLogin(true); return; }
                if (st.immersiveOpen) { e.preventDefault(); e.stopImmediatePropagation(); st.closeImmersive(); return; }
                if (st.playerOpen) { e.preventDefault(); e.stopImmediatePropagation(); st.closePlayer(); return; }
                return;
            }
            if (typing) {
                return;
            }
            if (e.key === '/') {
                e.preventDefault();
                e.stopImmediatePropagation();
                searchInputRef.current?.focus();
                return;
            }
            // 登录弹层打开期间其余快捷键全部让路
            if (st.loginOpen) return;
            if (e.repeat || e.defaultPrevented) return;

            if (e.code === 'Space') {
                if (target?.tagName === 'BUTTON' || onSlider) return;
                e.preventDefault();
                e.stopImmediatePropagation();
                st.togglePlay();
            } else if (e.code === 'KeyI' && !st.queueOpen) {
                e.preventDefault();
                e.stopImmediatePropagation();
                if (st.immersiveOpen) st.closeImmersive();
                else st.openImmersive();
            } else if (e.code === 'KeyQ' && !st.immersiveOpen) {
                e.preventDefault();
                e.stopImmediatePropagation();
                st.setQueueOpen(!st.queueOpen);
            } else if (e.code === 'ArrowRight' && st.playerOpen) {
                e.preventDefault();
                e.stopImmediatePropagation();
                st.seekTo(engineSafePos() + 5);
            } else if (e.code === 'ArrowLeft' && st.playerOpen) {
                e.preventDefault();
                e.stopImmediatePropagation();
                st.seekTo(engineSafePos() - 5);
            } else if (e.code === 'KeyF') {
                if (st.playerOpen || st.immersiveOpen) {
                    e.preventDefault();
                    e.stopImmediatePropagation();
                    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
                    else if (document.documentElement.requestFullscreen) void document.documentElement.requestFullscreen().catch(() => {});
                }
            }
        };
        window.addEventListener('keydown', onKeyDown, true);
        return () => window.removeEventListener('keydown', onKeyDown, true);
    }, [setQueueOpen]);

    const onContentScroll = useCallback(() => {
        setScrolled((contentRef.current?.scrollTop ?? 0) > 8);
    }, []);

    const navActive = (name: string) => route.name === name;

    const topPlat = platform ? PLATFORMS[platform] : null;
    const topNick = platform ? (profiles[platform]?.nickname || topPlat?.user) : '';

    // 侧栏歌单区只属于用户个人（真实数据，绝不塞推荐内容）：
    // - 已登录平台：展示该平台账号下的歌单（libraryData.playlists）；
    // - 未登录 / 未读到：只展示本机收藏的歌单（collectedItems）；
    // - 都没有：展示简洁空态文案。
    const isLoggedPlatform = Boolean(platform && libraryData?.platform === platform);
    const ownPlaylists = isLoggedPlatform
        ? libraryData!.playlists
        : Object.values(collectedItems);
    const sideLists = ownPlaylists.slice(0, 12);
    const sideEmptyText = platform
        ? (libraryData ? '还没有自己的歌单' : '正在同步你的歌单…')
        : (sideLists.length ? '' : '登录后在这里显示你的歌单');

    return (
        <div className="pk-root pk-stage" data-theme={theme} id="pickupStage" data-testid="pickup-shell" data-pk-platform={platform || 'guest'}>
            <PickUpIconSprite />

            <div className="pk-ambient" aria-hidden="true">
                <div className="pk-ambient-set pk-ambient-dark">
                    <div className="pk-glow-orb pk-orb-1" /><div className="pk-glow-orb pk-orb-2" /><div className="pk-glow-orb pk-orb-3" /><div className="pk-glow-orb pk-orb-4" />
                </div>
                <div className="pk-ambient-set pk-ambient-light">
                    <div className="pk-glow-orb pk-orb-1" /><div className="pk-glow-orb pk-orb-2" /><div className="pk-glow-orb pk-orb-3" /><div className="pk-glow-orb pk-orb-4" />
                </div>
            </div>

            <div className="pk-app-shell">
                <aside className="pk-sidebar" aria-label="主导航" data-pk-region="sidebar">
                    <div className="pk-brand">
                        <div className="pk-brand-logo" id="pickupBrandLogo" aria-label="拾音 Logo">{PICKUP_LOGO_SVG}</div>
                        <div className="pk-brand-text">
                            <div className="pk-brand-name">拾音<span className="pk-brand-en">PickUp</span></div>
                            <div className="pk-brand-sub">静听此刻</div>
                        </div>
                    </div>

                    <button type="button" className={`pk-nav-item ${navActive('home') ? 'active' : ''}`} onClick={() => navigate({ name: 'home' })} title="首页">
                        <Ic id="home" /><span>首页</span>
                    </button>
                    <button type="button" className={`pk-nav-item ${navActive('explore') ? 'active' : ''}`} onClick={() => navigate({ name: 'explore' })} title="歌单广场">
                        <Ic id="disc" /><span>歌单广场</span>
                    </button>
                    <button type="button" className={`pk-nav-item ${navActive('charts') ? 'active' : ''}`} onClick={() => navigate({ name: 'charts' })} title="排行榜">
                        <Ic id="chart" /><span>排行榜</span>
                    </button>

                    <div className="pk-nav-group-label">我的音乐</div>
                    <button type="button" className={`pk-nav-item ${navActive('library') && !(route.name === 'library' && route.focusLiked) ? 'active' : ''}`} onClick={() => navigate({ name: 'library' })} title="我的歌单">
                        <Ic id="library" /><span>我的歌单</span>
                    </button>
                    <button type="button" className={`pk-nav-item ${route.name === 'library' && route.focusLiked ? 'active' : ''}`} onClick={openLibraryLiked} title="我喜欢的音乐" data-pk-action="open-liked">
                        <Ic id="heart" /><span>我喜欢的音乐</span><em className="pk-badge-mini pk-num" data-pk-liked-count="true">{likedIds.length}</em>
                    </button>

                    <div className="pk-nav-group-label" data-pk-region="side-playlists-label">我的歌单</div>
                    <div className="pk-side-playlists" data-pk-region="side-playlists">
                        {sideLists.length > 0 ? sideLists.map(p => (
                            <button key={p.id} type="button" className="pk-side-pl" onClick={() => openPlaylist(p.id)} title={p.name}>
                                <span className="pk-side-pl-thumb"><CoverArt ci={p.cover} label={p.name.replace(/[｜·].*/, '')} srcUrl={p.coverUrl} /></span>
                                <span className="pk-ellipsis">{p.name.split('｜')[0]}</span>
                            </button>
                        )) : (
                            <div className="pk-side-empty" data-pk-side-empty="true">
                                <span>{sideEmptyText}</span>
                            </div>
                        )}
                    </div>
                </aside>

                <div className="pk-main">
                    <header className={`pk-topbar ${scrolled ? 'scrolled' : ''}`}>
                        <div className="pk-back-fwd">
                            <button type="button" className="pk-icon-btn" onClick={goBack} title="返回上一页" aria-label="返回">
                                <Ic id="chev-l" size={16} />
                            </button>
                        </div>
                        <div className="pk-search-box" data-pk-region="search-box">
                            <button type="button" className="pk-search-mag-btn" onClick={() => doSearch()} aria-label="搜索" title="搜索（回车）">
                                <Ic id="search" size={15} />
                            </button>
                            <input
                                ref={searchInputRef}
                                type="search"
                                value={searchInput}
                                onChange={e => setSearchInput(e.target.value)}
                                onKeyDown={e => { if (e.key === 'Enter') doSearch(); }}
                                placeholder="搜索歌曲、歌手或歌单"
                                aria-label="搜索歌曲、歌手或歌单"
                                autoComplete="off"
                            />
                            <span className="pk-search-kbd">/</span>
                        </div>
                        <div className="pk-top-right">
                            <button type="button" className="pk-icon-btn pk-bordered" onClick={cycleTheme} title={`主题：${theme === 'dark' ? '深色' : '浅色'}（点击切换）`} aria-label="切换深浅主题" data-pk-action="toggle-theme">
                                <Ic id={theme === 'dark' ? 'moon' : 'sun'} size={16} />
                            </button>
                            <button type="button" className="pk-platform-pill" onClick={() => openLogin(platform || null)} title={topPlat ? `当前：${topPlat.name}（点击切换/登录）` : '登录或切换平台'} data-pk-action="top-login">
                                <span className="pk-avatar-sm">{topPlat ? topPlat.mark : '游'}</span>
                                <span className="pk-plat-pill-txt">{topPlat ? topNick : '登录同步歌单'}</span>
                            </button>
                        </div>
                    </header>

                    <main className="pk-content" ref={contentRef} onScroll={onContentScroll} data-pk-region="content">
                        {route.name === 'home' && <HomePage />}
                        {route.name === 'explore' && <ExplorePage />}
                        {route.name === 'charts' && <ChartsPage />}
                        {route.name === 'playlist' && <PlaylistPage key={route.pid} pid={route.pid} />}
                        {route.name === 'library' && <LibraryPage />}
                        {route.name === 'search' && <SearchPage key={`${route.kw}-${route.tab || 'song'}`} kw={route.kw} tab={route.tab || 'song'} />}
                        {route.name === 'artist' && <ArtistPage key={`${route.nameStr}-${route.platform || ''}-${route.album || ''}`} nameStr={route.nameStr} platform={route.platform} album={route.album} />}
                        {route.name === 'albumFilter' && <AlbumFilterPage key={`${route.title}-${route.albumId || ''}-${route.platform || ''}`} title={route.title} albumId={route.albumId} platform={route.platform} />}
                    </main>
                </div>
            </div>

            <a
                className="pk-agpl-line"
                id="agplSourceLink"
                href="/source/"
                title="获取基于 Folia（AGPL-3.0）二次开发的修改版源码（AGPL §13）"
                data-testid="pickup-agpl-link"
            >
                基于 Folia（AGPL-3.0）二次开发
            </a>

            <FloatingDock />
            <StandardPlayerPage lines={lines} activeLineIndex={activeLineIndex} />
            <ImmersiveClassicPage lines={lines} activeLineIndex={activeLineIndex} />
            <QueueDrawer />
            <LoginModal />
            <FeedbackLayer />
            {/* 第四轮 ②：「正在切换 →《下一首》」独立数据挂点（占位，不绑定最终呈现位置）。
                呈现位置待用户拍板后下一轮决定；本轮只暴露状态与文案数据（data-pk-switching-hint / data-pk-switching-text），
                视觉隐藏（不占位、不遮挡、不进 Tab 序），供下一轮直接替换为最终形态。 */}
            <SwitchingHintProbe />
        </div>
    );
};

/** 第四轮 ②：「正在切换」提示的独立数据挂点（占位）。只读 store 的 pending 状态与文案数据，不做最终 UI。 */
const SwitchingHintProbe: React.FC = () => {
    const switchingHint = usePickUpStore(s => s.switchingHint);
    const switchingText = usePickUpStore(s => s.switchingText);
    const switchingTargetName = usePickUpStore(s => s.switchingTargetName);
    const pending = usePickUpStore(s => Boolean(s.pendingSwitch));
    return (
        <div
            className="pk-switching-hint-probe"
            aria-hidden="true"
            data-pk-switching-hint="probe"
            data-pk-switching-visible={switchingHint ? '1' : '0'}
            data-pk-switching-pending={pending ? '1' : '0'}
            data-pk-switching-target={switchingTargetName}
            data-pk-switching-text={switchingHint ? switchingText : ''}
            style={{ display: 'none' }}
        >
            {switchingHint ? switchingText : ''}
        </div>
    );
};

function engineSafePos(): number {
    return getPickupAudioEngine().getCurrentTime();
}

export default PickUpShell;
