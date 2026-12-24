// src/components/pickup/PickUpShell.tsx
// PickUp「拾音」新壳主入口（第一段：界面还原 + classic 沉浸歌词层复用）。
// 集成边界：
// - 挂在 Folia AppShell 内（保留 Folia <audio> decks、播放桥、音源注册与设置内核）；
// - 不在侧栏内放登录卡片或 AGPL 条目；右上角唯一登录胶囊；AGPL 备注为 .pk-stage 直属子元素（规范 D23 / D25）；
// - 界面不出现「公共聚合 / 匿名兜底 / gksm」等技术音源名，也不出现「未登录也能…」宣传句（D26）。

import React, { useCallback, useEffect, useRef, useState } from 'react';
import './pickupTheme.css';
import { usePickUpStore } from './pickupStore';
import { BASE_PLAYLISTS, PLATFORMS } from './pickupMockData';
import { Ic, PICKUP_LOGO_SVG, PickUpIconSprite } from './PickUpIcons';
import { CoverArt } from './PickUpShared';
import { ChartsPage, ExplorePage, HomePage, LibraryPage, PlaylistPage, SearchPage } from './PickUpPages';
import { FloatingDock } from './FloatingDock';
import { StandardPlayerPage } from './StandardPlayerPage';
import { ImmersiveClassicPage } from './ImmersiveClassicPage';
import { LoginModal } from './LoginModal';
import { QueueDrawer } from './QueueDrawer';
import { FeedbackLayer } from './PickUpShared';
import { usePickupPlaybackBridge } from './pickupBridge';
import i18n from '../../i18n/config';

export const PickUpShell: React.FC = () => {
    const theme = usePickUpStore(s => s.theme);
    const route = usePickUpStore(s => s.route);
    const likedIds = usePickUpStore(s => s.likedIds);
    const platform = usePickUpStore(s => s.platform);
    const searchInput = usePickUpStore(s => s.searchInput);
    const playerOpen = usePickUpStore(s => s.playerOpen);
    const immersiveOpen = usePickUpStore(s => s.immersiveOpen);
    const queueOpen = usePickUpStore(s => s.queueOpen);
    const loginOpen = usePickUpStore(s => s.loginOpen);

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

    // 保持 Folia i18n 为中文（zh-CN），使 classic 内部「暂无歌词」等文案为中文
    useEffect(() => {
        if (i18n.language !== 'zh-CN' && i18n.hasResourceBundle('zh-CN', 'translation')) {
            void i18n.changeLanguage('zh-CN');
        }
        document.title = '拾音 PickUp · 静听此刻';
        document.documentElement.lang = 'zh-CN';
    }, []);

    // 同步深浅色到 <html data-theme>，保证 portal 或 html 级选择器不冲突
    useEffect(() => {
        document.documentElement.dataset.pickupTheme = theme;
    }, [theme]);

    // 快捷键：/ 聚焦搜索；Space 播放/暂停（非输入态）；I 进入/退出沉浸；Esc 关闭弹层/沉浸/播放页；F 全屏；Q 队列
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement | null;
            const isTyping = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
            if (e.ctrlKey || e.metaKey || e.altKey) return;

            if (e.key === '/' && !isTyping) {
                e.preventDefault();
                searchInputRef.current?.focus();
                return;
            }
            if (isTyping) {
                if (e.key === 'Escape') (target as HTMLElement)?.blur();
                return;
            }

            if (e.key === 'Escape') {
                e.stopImmediatePropagation();
                if (queueOpen) { setQueueOpen(false); return; }
                if (loginOpen) { usePickUpStore.getState().closeLogin(true); return; }
                if (immersiveOpen) { usePickUpStore.getState().closeImmersive(); return; }
                if (playerOpen) { usePickUpStore.getState().closePlayer(); return; }
                return;
            }

            // 弹窗打开期间其余快捷键不触发播放
            if (loginOpen) return;

            if (e.code === 'Space') {
                // 若焦点在 button 上，原生按钮 click 已处理，不重复切播放
                if (target?.tagName === 'BUTTON') return;
                e.preventDefault();
                usePickUpStore.getState().togglePlay();
            } else if (e.code === 'KeyI') {
                e.preventDefault();
                if (usePickUpStore.getState().immersiveOpen) usePickUpStore.getState().closeImmersive();
                else usePickUpStore.getState().openImmersive();
            } else if (e.code === 'KeyQ') {
                e.preventDefault();
                setQueueOpen(!usePickUpStore.getState().queueOpen);
            } else if (e.code === 'KeyF') {
                if (playerOpen || immersiveOpen) {
                    e.preventDefault();
                    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
                    else if (document.documentElement.requestFullscreen) void document.documentElement.requestFullscreen().catch(() => {});
                }
            }
        };
        // capture 阶段先于 Folia bridge 注册，处理完调用 stopImmediatePropagation 避免旧逻辑抢按键
        window.addEventListener('keydown', onKeyDown, true);
        return () => window.removeEventListener('keydown', onKeyDown, true);
    }, [queueOpen, loginOpen, immersiveOpen, playerOpen, setQueueOpen]);

    const onContentScroll = useCallback(() => {
        setScrolled((contentRef.current?.scrollTop ?? 0) > 8);
    }, []);

    const navActive = (name: string) => {
        if (name === 'home') return route.name === 'home';
        if (name === 'explore') return route.name === 'explore';
        if (name === 'charts') return route.name === 'charts';
        if (name === 'library') return route.name === 'library';
        return false;
    };

    const topPlat = platform ? PLATFORMS[platform] : null;

    return (
        <div className="pk-root pk-stage" data-theme={theme} id="pickupStage" data-testid="pickup-shell">
            <PickUpIconSprite />

            {/* 画布弥散光晕（附 A.3） */}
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
                    <button type="button" className={`pk-nav-item ${navActive('library') ? 'active' : ''}`} onClick={() => navigate({ name: 'library' })} title="我的歌单">
                        <Ic id="library" /><span>我的歌单</span>
                    </button>
                    <button type="button" className="pk-nav-item" onClick={openLibraryLiked} title="我喜欢的音乐">
                        <Ic id="heart" /><span>我喜欢的音乐</span><em className="pk-badge-mini pk-num" data-pk-liked-count="true">{likedIds.length}</em>
                    </button>

                    <div className="pk-nav-group-label">最近收听</div>
                    <div className="pk-side-playlists">
                        {BASE_PLAYLISTS.slice(0, 3).map(p => (
                            <button key={p.id} type="button" className="pk-side-pl" onClick={() => openPlaylist(p.id)}>
                                <span className="pk-side-pl-thumb"><CoverArt ci={p.cover} label={p.name.replace(/[｜·].*/, '')} /></span>
                                <span className="pk-ellipsis">{p.name.split('｜')[0]}</span>
                            </button>
                        ))}
                        <div className="pk-side-note">登录后展示该平台歌单<br />（不同浏览器互不影响）</div>
                    </div>
                    {/* D23：侧栏内不放登录卡片、不放 AGPL 条目 */}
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
                            <button type="button" className="pk-platform-pill" onClick={() => openLogin(platform || null)} title={topPlat ? `已选：${topPlat.name}（点击切换/登录）` : '登录或切换平台'} data-pk-action="top-login">
                                <span className="pk-avatar-sm">{topPlat ? topPlat.mark : '游'}</span>
                                <span className="pk-plat-pill-txt">{topPlat ? topPlat.user : '登录同步歌单'}</span>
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
                    </main>
                </div>
            </div>

            {/* D25：AGPL 备注是页面容器 .pk-stage 的直属子元素，不在 aside.pk-sidebar 内，绝对定位于左下角 */}
            <a
                className="pk-agpl-line"
                id="agplSourceLink"
                href="/source/"
                title="获取基于 Folia（AGPL-3.0）二次开发的修改版源码（AGPL §13）"
                data-testid="pickup-agpl-link"
                onClick={(e) => {
                    // 预览环境若 /source/ 未静态托管，允许浏览器正常跳转同源 /source/（部署段负责挂静态源码页）
                    void e;
                }}
            >
                基于 Folia（AGPL-3.0）二次开发
            </a>

            <FloatingDock />
            <StandardPlayerPage lines={lines} activeLineIndex={activeLineIndex} />
            <ImmersiveClassicPage lines={lines} activeLineIndex={activeLineIndex} />
            <QueueDrawer />
            <LoginModal />
            <FeedbackLayer />
        </div>
    );
};

export default PickUpShell;
