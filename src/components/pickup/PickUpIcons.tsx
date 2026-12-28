// src/components/pickup/PickUpIcons.tsx
// PickUp 内联 SVG 图标精灵（与已审核设计稿 v2.1 完全相同的 38 个 path 几何，零外部图标请求，单色 currentColor）。
// 注：Folia AGENTS.md 约定常规界面图标用 lucide-react；此处为保证与审核通过稿像素级一致，保留设计稿同源线性 SVG symbol。

import React from 'react';

export const PICKUP_LOGO_SVG = (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M18.77 8.93 A7.35 7.35 0 1 1 9.13 5.03" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="12" cy="11.8" r="3.25" fill="currentColor" />
    </svg>
);

const SYMBOLS: Record<string, string> = {
    home: '<path d="M3.5 10.2 12 3.5l8.5 6.7V20a1 1 0 0 1-1 1h-4.8v-5.8H9.3V21H4.5a1 1 0 0 1-1-1z"/>',
    disc: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.6"/><path d="M12 3a9 9 0 0 1 9 9" opacity=".5"/>',
    chart: '<path d="M4 20V11M10 20V4M16 20v-8"/><path d="M2.5 20h19" opacity=".6"/>',
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z"/>',
    library: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3.5H6.5A2.5 2.5 0 0 0 4 6v13.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/><path d="M9 8h6" opacity=".7"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-3.8-3.8"/>',
    play: '<path d="M7 4.8c0-.8.9-1.3 1.6-.8l10.6 7.2c.6.4.6 1.2 0 1.6L8.6 20c-.7.5-1.6 0-1.6-.8z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="6" y="4.5" width="4" height="15" rx="1.4" fill="currentColor" stroke="none"/><rect x="14" y="4.5" width="4" height="15" rx="1.4" fill="currentColor" stroke="none"/>',
    prev: '<path d="M18.5 5.5v13L9 12z" fill="currentColor" stroke="none"/><path d="M6 5v14" stroke-width="2.3"/>',
    next: '<path d="M5.5 5.5v13L15 12z" fill="currentColor" stroke="none"/><path d="M18 5v14" stroke-width="2.3"/>',
    'chev-r': '<path d="m9 6 6 6-6 6"/>',
    'chev-l': '<path d="m15 6-6 6 6 6"/>',
    'chev-d': '<path d="m6 9 6 6 6-6"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    max: '<path d="M8.5 3.5H4.8c-.7 0-1.3.6-1.3 1.3v3.7m17 0V4.8c0-.7-.6-1.3-1.3-1.3h-3.7m0 17h3.7c.7 0 1.3-.6 1.3-1.3v-3.7m-17 0v3.7c0 .7.6 1.3 1.3 1.3h3.7"/>',
    min: '<path d="M3.5 8.5h3.7c.7 0 1.3-.6 1.3-1.3V3.5m12 0v3.7c0 .7.6 1.3 1.3 1.3h3.7m0 12h-3.7c-.7 0-1.3.6-1.3 1.3v-3.7m-12 0v-3.7c0-.7-.6-1.3-1.3-1.3H3.5"/>',
    sparkle: '<path d="m12 3 2.3 6.1L20.5 11.5l-6.2 2.3L12 20l-2.3-6.2L3.5 11.5l6.2-2.4z"/><path d="M19 3v3.5M20.8 4.8h-3.6"/>',
    list: '<path d="M8.5 6h12M8.5 12h12M8.5 18h12"/><circle cx="4" cy="6" r="1" fill="currentColor"/><circle cx="4" cy="12" r="1" fill="currentColor"/><circle cx="4" cy="18" r="1" fill="currentColor"/>',
    'text-size': '<path d="M7.6 5.5 2.6 19.5M7.6 5.5l5 14"/><path d="M4.4 15.2h6.4"/><path d="M18.9 10.4 15.4 19.5M18.9 10.4l3.5 9.1"/><path d="M16.7 16.6h4.4"/>',
    shuffle: '<path d="m16.5 3.5 4 4-4 4"/><path d="M3.5 19.5 20.5 7.5M20.5 3.5h-4M3.5 4.5l5.5 5.5M20.5 20.5h-4M14 14.5l6.5 6"/>',
    repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="m7 22-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
    'repeat-one': '<path d="m17 2 4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="m7 22-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/><path d="M11 9.5h1.5v5" stroke-width="1.7"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 16.8l-5.4 3 1.1-6.1-4.5-4.3 6.1-.8z"/>',
    music: '<path d="M9 18V5.2l11-2v12.6"/><circle cx="6.2" cy="18" r="3.2"/><circle cx="17.2" cy="15.8" r="3.2"/>',
    vol: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.8a9 9 0 0 1 0 12.4"/>',
    'vol-mute': '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="m16 9.5 5 5m0-5-5 5"/>',
    moon: '<path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7z"/>',
    sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4"/>',
    shield: '<path d="M12 3 4.5 6v5.5c0 4.8 3.2 8.3 7.5 9.5 4.3-1.2 7.5-4.7 7.5-9.5V6z"/><path d="m9 12 2 2 4-4"/>',
    trash: '<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l.8 13h9.4l.8-13M10 11v5M14 11v5"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14 4.5L20 16m0 4v-4h-4"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    alert: '<path d="M10.3 4.2 2.8 18a1.8 1.8 0 0 0 1.6 2.6h15.2a1.8 1.8 0 0 0 1.6-2.6L13.7 4.2a2 2 0 0 0-3.4 0z"/><path d="M12 9v4.5M12 17.2v.1"/>',
    empty: '<circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-3.8-3.8M8.5 11h5"/>',
    sliders: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2.2"/><circle cx="8" cy="17" r="2.2"/>',
    check2: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    volume: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
};

let spriteInjected = false;

export const PickUpIconSprite: React.FC = () => (
    <svg width="0" height="0" style={{ position: 'absolute', pointerEvents: 'none' }} aria-hidden="true" data-pickup-sprite="true">
        {Object.entries(SYMBOLS).map(([id, inner]) => (
            <symbol key={id} id={`pk-i-${id}`} viewBox="0 0 24 24" dangerouslySetInnerHTML={{ __html: inner }} />
        ))}
    </svg>
);

export const ensurePickUpSprite = () => { spriteInjected = true; };

export const Ic: React.FC<{ id: string; size?: number; className?: string; style?: React.CSSProperties }> = ({ id, size, style, className }) => (
    <svg
        className={`pk-ic${className ? ` ${className}` : ''}`}
        style={{ ...(size ? { width: size, height: size } : null), ...style }}
        aria-hidden="true"
    >
        <use href={`#pk-i-${id}`} />
    </svg>
);

void spriteInjected;
