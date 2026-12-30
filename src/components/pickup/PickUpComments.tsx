// src/components/pickup/PickUpComments.tsx
// 拾音播放页 · 歌曲热评：封面上浮气泡（bubbles）+「全部评论」面板（热评 / 最新，支持加载更多）。
// 数据来自同源网关 /netease/comment/*（匿名只读，不携带凭据、不写入任何账号数据）。

import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PickUpSong } from './pickupTypes';
import { Ic } from './PickUpIcons';

export interface PickUpComment {
    id: number;
    user: string;
    text: string;
    likes: number;
    at: number;
    timeStr: string;
    avatar?: string;
}

export type PickUpCommentTab = 'hot' | 'new';

export interface PickUpCommentPage {
    items: PickUpComment[];
    total: number;
    hasMore: boolean;
    nextOffset: number;
    cursor: string;
    tab: PickUpCommentTab;
}

export interface PickUpCommentLoadArgs {
    songId: string;
    tab: PickUpCommentTab;
    offset: number;
    cursor: string;
    limit: number;
    signal: AbortSignal;
}

/** 网易云歌曲 id：仅当前曲目来源为网易云时取评，其余平台跳过。 */
export const neteaseCommentIdOf = (song: PickUpSong | null | undefined): string => {
    if (!song || song.originSrc !== 'netease') return '';
    const fromMedia = String(song.mediaId || '').trim();
    const fromUid = String(song.uid || '').replace(/^ne:/, '').trim();
    const id = fromMedia || fromUid;
    return /^\d+$/.test(id) ? id : '';
};

const asNumber = (v: unknown): number => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : 0;
};

const pickAvatar = (u: any): string => {
    const raw = String(u?.avatarUrl || u?.avatar || '').trim();
    if (!raw) return '';
    if (raw.startsWith('//')) return `https:${raw}`;
    return raw.replace(/^http:\/\//i, 'https://');
};

/** 把网易云评论对象归一成界面模型（兼容 /comment/hot、/comment/new、/comment/music 三种返回）。 */
export const normalizePickUpComment = (raw: any): PickUpComment | null => {
    if (!raw || typeof raw !== 'object') return null;
    const id = asNumber(raw.commentId ?? raw.commentID ?? raw.id);
    const text = String(raw.content ?? raw.text ?? '').trim();
    if (!id || !text) return null;
    const user = raw.user || raw.userInfo || {};
    const at = asNumber(raw.time ?? raw.createTime);
    return {
        id,
        user: String(user.nickname ?? raw.nickname ?? '').trim() || '网易云用户',
        text,
        likes: asNumber(raw.likedCount ?? raw.likeCount),
        at,
        timeStr: String(raw.timeStr ?? '').trim(),
        avatar: pickAvatar(user),
    };
};

const normalizeList = (arr: unknown): PickUpComment[] => {
    if (!Array.isArray(arr)) return [];
    const seen = new Set<number>();
    const out: PickUpComment[] = [];
    for (const raw of arr) {
        const c = normalizePickUpComment(raw);
        if (c && !seen.has(c.id)) { seen.add(c.id); out.push(c); }
    }
    return out;
};

const pickTotal = (j: any): number => asNumber(j?.total ?? j?.data?.totalCount ?? j?.totalCount ?? j?.cnum);

/**
 * 读取一页评论。
 * - hot：GET /netease/comment/hot?id=&type=0&limit=&offset=（offset 递增分页，total 为热评总数）
 * - new：GET /netease/comment/new?id=&type=0&sortType=3&pageSize=&pageNo=&cursor=（cursor 游标分页）
 */
export async function fetchPickUpComments({ songId, tab, offset, cursor, limit, signal }: PickUpCommentLoadArgs): Promise<PickUpCommentPage> {
    const qs = new URLSearchParams();
    qs.set('id', songId);
    qs.set('type', '0');
    let url: string;
    if (tab === 'hot') {
        qs.set('limit', String(limit));
        qs.set('offset', String(offset));
        url = `/netease/comment/hot?${qs.toString()}`;
    } else {
        qs.set('sortType', '3');
        qs.set('pageSize', String(limit));
        qs.set('pageNo', String(Math.max(1, offset + 1)));
        if (cursor) qs.set('cursor', cursor);
        url = `/netease/comment/new?${qs.toString()}`;
    }
    const res = await fetch(url, { signal, credentials: 'omit', cache: 'no-store', headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const j: any = await res.json();
    if (j?.code !== 200) throw new Error(String(j?.msg || j?.message || `code ${j?.code ?? ''}`));
    if (tab === 'hot') {
        const items = normalizeList(j?.hotComments);
        const total = pickTotal(j);
        return { items, total, hasMore: Boolean(j?.hasMore), nextOffset: offset + items.length, cursor: '', tab };
    }
    const d = j?.data || {};
    const items = normalizeList(d?.comments);
    return {
        items,
        total: asNumber(d?.totalCount),
        hasMore: Boolean(d?.hasMore),
        nextOffset: offset + 1,
        cursor: String(d?.cursor ?? ''),
        tab,
    };
}

/* ---------------------------------------------------------------- 格式化 */

export const formatLikes = (n: number): string => {
    if (n >= 100_000_000) return `${(n / 100_000_000).toFixed(1).replace(/\.0$/, '')}亿`;
    if (n >= 10_000) return `${(n / 10_000).toFixed(n >= 100_000 ? 0 : 1).replace(/\.0$/, '')}万`;
    return n.toLocaleString('zh-CN');
};

const yearOf = (ms: number): string => (ms > 0 ? String(new Date(ms).getFullYear()) : '');

const dateOf = (ms: number, timeStr: string): string => {
    if (timeStr) return timeStr;
    if (!ms) return '';
    const d = new Date(ms);
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${mm}-${dd}`;
};

const glyphCount = (s: string): number => [...s.replace(/\s+/g, '')].length;

/* ---------------------------------------------------------------- 数据缓存与取数 */

const PAGE_CACHE = new Map<string, PickUpCommentPage>();
const PAGE_CACHE_LIMIT = 60;
const pageKeyOf = (songId: string, tab: PickUpCommentTab) => `${songId}\u0001${tab}`;

const rememberPage = (songId: string, page: PickUpCommentPage) => {
    const key = pageKeyOf(songId, page.tab);
    PAGE_CACHE.set(key, page);
    if (PAGE_CACHE.size > PAGE_CACHE_LIMIT) {
        const oldest = PAGE_CACHE.keys().next().value;
        if (oldest !== undefined) PAGE_CACHE.delete(oldest);
    }
};

/** 读取一首歌的热评首页（带 600ms 防抖、切歌中止、按歌缓存）。 */
export function usePickUpHotComments(songId: string): PickUpCommentPage | null {
    const [page, setPage] = useState<PickUpCommentPage | null>(() => (songId ? PAGE_CACHE.get(pageKeyOf(songId, 'hot')) || null : null));
    useEffect(() => {
        if (!songId) { setPage(null); return; }
        const cached = PAGE_CACHE.get(pageKeyOf(songId, 'hot'));
        if (cached) { setPage(cached); return; }
        setPage(null);
        const ctrl = new AbortController();
        const timer = window.setTimeout(() => {
            fetchPickUpComments({ songId, tab: 'hot', offset: 0, cursor: '', limit: 20, signal: ctrl.signal })
                .then((p) => {
                    if (ctrl.signal.aborted) return;
                    if (p.items.length) rememberPage(songId, p);
                    setPage(p);
                })
                .catch(() => { if (!ctrl.signal.aborted) setPage({ items: [], total: 0, hasMore: false, nextOffset: 0, cursor: '', tab: 'hot' }); });
        }, 600);
        return () => { window.clearTimeout(timer); ctrl.abort(); };
    }, [songId]);
    return page;
}

/* ---------------------------------------------------------------- 封面热评气泡 */

const AT_ONCE = 3;
const EVERY_MS = 3200;
const SHORT_GLYPHS = 120;
/* 弹幕轨道：固定 3 条水平轨道（不再用随机横向位置）。
   同一条轨道内的气泡按时间依次上升，间隔（3.2s）远大于上升周期（9–14s），
   因此纵向间距始终大于气泡高度，不会出现新评论一出来就压在旧评论上的情况。 */
const LANES = [0.01, 0.34, 0.67];

const riseLife = (c: PickUpComment): number => Math.min(14, Math.max(9, 8 + glyphCount(c.text) / 14));

interface FloatingComment { key: number; c: PickUpComment; lane: number; life: number }

const BubbleCard = memo(function BubbleCard({ item, lit, onToggle, onOpenAll, onEnd, total }: {
    item: FloatingComment;
    lit: boolean;
    onToggle: (key: number) => void;
    onOpenAll: (id: number) => void;
    onEnd: (key: number) => void;
    total: number;
}) {
    const c = item.c;
    const on = lit;
    return (
        <div
            className="pk-cb-track"
            style={{ '--x': `${LANES[item.lane] * 100}%`, '--life': `${item.life}s` } as React.CSSProperties}
            data-pk-comment-track={item.key}
            data-pk-lane={item.lane}
            onAnimationEnd={(e) => { if (e.target === e.currentTarget) onEnd(item.key); }}
        >
            <div
                className={`pk-cb-bubble ${on ? 'lit' : ''}`}
                role="button"
                tabIndex={0}
                aria-expanded={on}
                aria-label={on ? undefined : `${c.user}：${c.text}`}
                onClick={(e) => { e.stopPropagation(); onToggle(item.key); }}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onToggle(item.key); } }}
            >
                <p>{c.text}</p>
                <span className="pk-cb-by">
                    <b>{c.user}</b>
                    {c.likes > 0 && <span className="pk-cb-likes pk-num"><Ic id="heart" size={11} />{formatLikes(c.likes)}</span>}
                    {on && c.at > 0 && <span className="pk-num">{yearOf(c.at)}</span>}
                </span>
                {on && (
                    <button type="button" className="pk-cb-all" onClick={(e) => { e.stopPropagation(); onOpenAll(c.id); }}>
                        全部热评 {total > 0 ? <span className="pk-num">{total.toLocaleString('zh-CN')}</span> : null}
                    </button>
                )}
            </div>
        </div>
    );
});

/**
 * 封面热评弹幕：从下往上浮，最多同时 3 条、每 3.2s 浮上一条、分 3 条固定轨道，互不重叠。
 * 气泡为纯文字（无底色、无描边），靠文字投影浮在封面上；浮动区域比封面本身更宽、更高，因此显得稀疏。
 * 点一下钉住并展开（显示「全部热评」入口），点击别处或 Esc 松开；页面隐藏、暂停、鼠标停留时停止浮动。
 * 注释：仅用 transform / opacity 动画，prefers-reduced-motion 下由样式表关闭位移动画。
 */
export const PickUpCommentBubbles: React.FC<{
    page: PickUpCommentPage | null;
    paused?: boolean;
    hidden?: boolean;
    /** 弹幕总开关（默认 true）。false：停播 + 松开钉住 + 整层淡出（不卸载），240ms 后清空已浮起气泡 */
    enabled?: boolean;
    onOpenAll: (commentId?: number) => void;
}> = memo(function PickUpCommentBubbles({ page, paused = false, hidden = false, enabled = true, onOpenAll }) {
    const list = useMemo(() => {
        const items = page?.items || [];
        const short = items.filter((c) => glyphCount(c.text) <= SHORT_GLYPHS);
        const long = items.filter((c) => glyphCount(c.text) > SHORT_GLYPHS);
        return [...short, ...long];
    }, [page]);
    const [up, setUp] = useState<FloatingComment[]>([]);
    const [lit, setLit] = useState<number | null>(null);
    const [held, setHeld] = useState(false);
    const nextRef = useRef(0);
    const madeRef = useRef(0);
    const listRef = useRef(list);
    listRef.current = list;
    const still = Boolean(paused) || held || hidden || lit !== null || !enabled;

    // 列表变化（切歌）：清掉旧曲气泡与钉住状态
    useEffect(() => {
        setUp([]);
        setLit(null);
        nextRef.current = 0;
        madeRef.current = 0;
    }, [page]);

    // 关闭：立刻松开钉住态（释放 document 级 pointerdown/keydown 监听），保留已浮起气泡让整层淡出，
    // 240ms 后（淡出结束）再清空 DOM 与轮播游标；240ms 内重新打开则取消清空，气泡原地续播
    useEffect(() => {
        if (enabled) return;
        setLit(null);
        setHeld(false);
        const t = window.setTimeout(() => { setUp([]); nextRef.current = 0; madeRef.current = 0; }, 240);
        return () => window.clearTimeout(t);
    }, [enabled]);

    // 打开：madeRef 归零让第一条立刻浮起；nextRef 不动，评论不从头重复
    useEffect(() => { if (enabled) madeRef.current = 0; }, [enabled]);

    // 浮动节拍：静止时不新增；首个气泡立即出现，之后每 2.6s 一条，最多同时 4 条
    useEffect(() => {
        if (still || !list.length) return;
        const add = () => {
            setUp((u) => {
                if (u.length >= AT_ONCE) return u;
                const pool = listRef.current;
                if (!pool.length) return u;
                const c = pool[nextRef.current % pool.length];
                nextRef.current += 1;
                const n = madeRef.current++;
                return [...u, { key: n, c, lane: n % LANES.length, life: riseLife(c) }];
            });
        };
        if (madeRef.current === 0) add();
        const timer = window.setInterval(add, EVERY_MS);
        return () => window.clearInterval(timer);
    }, [still, list]);

    // 点别处或 Esc 松开钉住
    useEffect(() => {
        if (lit === null) return;
        const onDown = (e: PointerEvent) => {
            const t = e.target as Element | null;
            if (!t?.closest?.('.pk-cb-bubble.lit')) setLit(null);
        };
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setLit(null); };
        document.addEventListener('pointerdown', onDown, true);
        document.addEventListener('keydown', onKey);
        return () => { document.removeEventListener('pointerdown', onDown, true); document.removeEventListener('keydown', onKey); };
    }, [lit]);

    const gone = useCallback((key: number) => {
        setUp((u) => u.filter((b) => b.key !== key));
    }, []);
    const toggle = useCallback((key: number) => {
        setLit((cur) => (cur === key ? null : key));
    }, []);
    const openAll = useCallback((id: number) => { setLit(null); onOpenAll(id); }, [onOpenAll]);

    if (!page || !page.items.length) return null;

    return (
        <div
            className={`pk-comment-bubbles bubbles ${still ? 'still' : ''} ${lit !== null ? 'has-lit' : ''} ${enabled ? '' : 'off'}`}
            role="region"
            aria-label="网易云热评"
            aria-hidden={!enabled}
            data-pk-comment-bubbles="true"
            data-pk-bubbles-state={still ? 'still' : 'running'}
            data-pk-bubbles-enabled={enabled ? 'true' : 'false'}
            onMouseEnter={() => setHeld(true)}
            onMouseLeave={() => setHeld(false)}
        >
            {up.map((b) => (
                <div key={b.key} className="pk-cb-slot">
                    <BubbleCard item={b} lit={lit === b.key} onToggle={toggle} onOpenAll={openAll} onEnd={gone} total={page.total} />
                </div>
            ))}
        </div>
    );
});

/* ---------------------------------------------------------------- 全部评论面板 */

interface TabList {
    items: PickUpComment[];
    total: number;
    hasMore: boolean;
    nextOffset: number;
    cursor: string;
    busy: boolean;
    failed: boolean;
    loaded: boolean;
}

const emptyTabList = (): TabList => ({ items: [], total: 0, hasMore: true, nextOffset: 0, cursor: '', busy: false, failed: false, loaded: false });

const PAGE_SIZE = 20;

const CommentRow = memo(function CommentRow({ c, open, onFold }: { c: PickUpComment; open: boolean; onFold: () => void }) {
    const pRef = useRef<HTMLParagraphElement>(null);
    const [long, setLong] = useState(false);
    useLayoutEffect(() => {
        const el = pRef.current;
        if (!el) return;
        const line = parseFloat(getComputedStyle(el).lineHeight) || 26;
        setLong(el.scrollHeight > line * 6 + 2);
    }, [c.text]);
    return (
        <li id={`pk-talk-${c.id}`} className={`pk-talk-item ${open ? 'open' : ''}`}>
            <header>
                {c.avatar ? <img className="pk-talk-avatar" src={c.avatar} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span className="pk-talk-avatar pk-talk-avatar-ph" aria-hidden="true">{c.user.slice(0, 1)}</span>}
                <b>{c.user}</b>
                {c.at > 0 && <span className="pk-num">{dateOf(c.at, c.timeStr)}</span>}
                {c.likes > 0 && <span className="pk-talk-likes pk-num"><Ic id="heart" size={11} />{formatLikes(c.likes)}</span>}
            </header>
            <p ref={pRef}>{c.text}</p>
            {long && <button type="button" className="pk-talk-fold" onClick={onFold} aria-expanded={open}>{open ? '收起' : '展开'}</button>}
        </li>
    );
});

/**
 * 「全部评论」抽屉：热评 / 最新两个页签，滚动到底自动加载更多，失败可重试。
 * 面板挂在播放页内，打开时 Esc / 点击遮罩关闭（Shell 的 Esc 白名单已包含 [data-pk-comment-panel]）。
 */
export const PickUpCommentPanel: React.FC<{
    open: boolean;
    song: PickUpSong;
    songId: string;
    hotPage: PickUpCommentPage | null;
    startId?: number | null;
    onClose: () => void;
}> = memo(function PickUpCommentPanel({ open, song, songId, hotPage, startId, onClose }) {
    const [tab, setTab] = useState<PickUpCommentTab>('hot');
    const [lists, setLists] = useState<Record<PickUpCommentTab, TabList>>({ hot: emptyTabList(), new: emptyTabList() });
    const [openIds, setOpenIds] = useState<Set<number>>(() => new Set());
    const scrollerRef = useRef<HTMLDivElement>(null);
    const endRef = useRef<HTMLDivElement>(null);
    const listsRef = useRef(lists);
    listsRef.current = lists;
    const songRef = useRef(songId);
    songRef.current = songId;
    const hotPageRef = useRef(hotPage);
    hotPageRef.current = hotPage;
    const startIdRef = useRef(startId);
    startIdRef.current = startId;
    const reqSeq = useRef<Record<PickUpCommentTab, number>>({ hot: 0, new: 0 });
    const mounted = useRef(true);
    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; };
    }, []);

    // 每次打开或换歌：用已取到的热评首页初始化，最新页签待首次切换时再取（之后热评首页晚到由下方首次加载 effect 补取）
    useEffect(() => {
        if (!open) return;
        reqSeq.current.hot += 1;
        reqSeq.current.new += 1;
        const first = hotPageRef.current;
        const hot: TabList = first && first.items.length
            ? { items: first.items, total: first.total, hasMore: first.hasMore, nextOffset: first.nextOffset, cursor: '', busy: false, failed: false, loaded: true }
            : { ...emptyTabList(), loaded: false };
        setLists({ hot, new: emptyTabList() });
        setTab('hot');
        setOpenIds(new Set(startIdRef.current ? [startIdRef.current] : []));
    }, [open, songId]);

    const load = useCallback(async (which: PickUpCommentTab) => {
        const was = listsRef.current[which];
        if (was.busy || !was.hasMore) return;
        const sid = songRef.current;
        if (!sid) return;
        const seq = ++reqSeq.current[which];
        const offset = was.nextOffset;
        const cursor = was.cursor;
        setLists((ls) => ({ ...ls, [which]: { ...ls[which], busy: true, failed: false } }));
        try {
            const p = await fetchPickUpComments({ songId: sid, tab: which, offset, cursor, limit: PAGE_SIZE, signal: new AbortController().signal });
            if (!mounted.current || seq !== reqSeq.current[which]) return;
            if (which === 'hot' && offset === 0 && p.items.length) rememberPage(sid, p);
            setLists((ls) => {
                const seen = new Set(ls[which].items.map((c) => c.id));
                const items = [...ls[which].items, ...p.items.filter((c) => !seen.has(c.id))];
                const advanced = which === 'hot' ? p.nextOffset > offset : p.nextOffset > offset && p.items.length > 0;
                return {
                    ...ls,
                    [which]: {
                        items,
                        total: p.total || ls[which].total,
                        hasMore: p.hasMore && advanced,
                        nextOffset: p.nextOffset,
                        cursor: p.cursor,
                        busy: false,
                        failed: false,
                        loaded: true,
                    },
                };
            });
        } catch {
            if (!mounted.current || seq !== reqSeq.current[which]) return;
            setLists((ls) => ({ ...ls, [which]: { ...ls[which], busy: false, failed: true, loaded: true } }));
        }
    }, []);

    // 当前页签尚未取过数时首次加载（热评首页未就绪 / 切到「最新」）
    useEffect(() => {
        if (!open) return;
        const l = listsRef.current[tab];
        if (!l.loaded && !l.busy) void load(tab);
    }, [open, tab, load]);

    // Esc 关闭面板（Shell 的 Esc 白名单已放行本面板）
    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [open, onClose]);

    // 滚动到底（提前 240px）自动加载更多
    const current = lists[tab];
    useEffect(() => {
        if (!open) return;
        const end = endRef.current;
        if (!end || !current.hasMore || current.busy || current.failed || !current.loaded) return;
        if (typeof IntersectionObserver === 'undefined') return;
        const io = new IntersectionObserver((entries) => {
            if (entries.some((e) => e.isIntersecting)) void load(tab);
        }, { root: scrollerRef.current, rootMargin: '240px' });
        io.observe(end);
        return () => io.disconnect();
    }, [open, tab, current.hasMore, current.busy, current.failed, current.loaded, current.items.length, load]);

    // 从气泡点进来：定位到那条评论
    useEffect(() => {
        if (!open || !startId) return;
        const t = window.setTimeout(() => {
            document.getElementById(`pk-talk-${startId}`)?.scrollIntoView({ block: 'center' });
        }, 60);
        return () => window.clearTimeout(t);
    }, [open, startId, tab, current.items.length]);

    const fold = useCallback((id: number) => {
        setOpenIds((s) => {
            const n = new Set(s);
            if (n.has(id)) n.delete(id); else n.add(id);
            return n;
        });
    }, []);

    if (!open) return null;
    const l = current;
    return (
        <>
            <div className="pk-drawer-mask open pk-comment-mask" onClick={onClose} />
            <aside className="pk-comment-panel" role="dialog" aria-modal="true" aria-label="歌曲评论" data-pk-comment-panel="true">
                <div className="pk-talk-head">
                    <div className="pk-talk-head-main">
                        <div className="pk-talk-title">评论</div>
                        <div className="pk-talk-song">
                            <b>{song.title}</b>
                            {song.artist && <span>{song.artist}</span>}
                        </div>
                    </div>
                    <button type="button" className="pk-icon-btn" onClick={onClose} aria-label="关闭评论">
                        <Ic id="x" size={17} />
                    </button>
                </div>
                <div className="pk-talk-meta">
                    <span>网易云</span>
                    {l.total > 0 && <span className="pk-num">共 {l.total.toLocaleString('zh-CN')} 条</span>}
                </div>
                <div className="pk-talk-tabs" role="tablist" aria-label="评论排序">
                    <button type="button" role="tab" aria-selected={tab === 'hot'} className={`pk-talk-tab ${tab === 'hot' ? 'active' : ''}`} onClick={() => setTab('hot')}>热评</button>
                    <button type="button" role="tab" aria-selected={tab === 'new'} className={`pk-talk-tab ${tab === 'new' ? 'active' : ''}`} onClick={() => setTab('new')}>最新</button>
                </div>
                <div className="pk-talk-scroll" ref={scrollerRef}>
                    {!l.items.length && !l.busy && !l.failed && l.loaded && (
                        <div className="pk-talk-empty">这首歌还没有评论</div>
                    )}
                    {!l.items.length && !l.loaded && !l.busy && (
                        <div className="pk-talk-empty">正在加载评论…</div>
                    )}
                    <ol className="pk-talk-list">
                        {l.items.map((c) => <CommentRow key={c.id} c={c} open={openIds.has(c.id)} onFold={() => fold(c.id)} />)}
                    </ol>
                    <div ref={endRef} className="pk-talk-end">
                        {l.busy ? <span className="pk-talk-loading">加载中…</span>
                            : l.failed ? <button type="button" className="pk-talk-retry" onClick={() => void load(tab)}>没取到，再试一次</button>
                                : !l.hasMore && l.items.length > 0 ? <span>没有更多了</span>
                                    : null}
                    </div>
                </div>
            </aside>
        </>
    );
});
