import React, { useEffect, useRef } from 'react';

// 为搜索框、首页快捷卡、播放栏、登录框生成随容器尺寸变化的折射贴图。
// Map the normal of a rounded rectangle into R/G. Only its rim bends the
// backdrop. Keeping the centre neutral also keeps the cost independent of DPR.
function makeLens(width: number, height: number, radius: number) {
    const canvas = document.createElement('canvas');
    const ratio = Math.min(1, 960 / width, 400 / height);
    canvas.width = Math.ceil(width * ratio);
    canvas.height = Math.ceil(height * ratio);
    const context = canvas.getContext('2d');
    if (!context) return null;
    const pixels = context.createImageData(canvas.width, canvas.height);
    const band = Math.min(20, radius * 0.86);
    for (let y = 0; y < canvas.height; y++) {
        const py = (y + 0.5) / ratio - height / 2;
        const dy = Math.sign(py) * Math.max(0, Math.abs(py) - height / 2 + radius);
        for (let x = 0; x < canvas.width; x++) {
            const px = (x + 0.5) / ratio - width / 2;
            const dx = Math.sign(px) * Math.max(0, Math.abs(px) - width / 2 + radius);
            const distance = Math.sqrt(dx * dx + dy * dy);
            const t = Math.min(1, Math.max(0, (radius - distance) / band));
            const offset = distance > 0 ? 124 * (1 - t) ** 2 / distance : 0;
            const i = 4 * (y * canvas.width + x);
            pixels.data[i] = 128 - dx * offset;
            pixels.data[i + 1] = 128 - dy * offset;
            pixels.data[i + 3] = 255;
        }
    }
    context.putImageData(pixels, 0, 0);
    return canvas.toDataURL();
}

function attachLens(element: HTMLElement, filter: SVGFilterElement) {
    const map = filter.querySelector('feImage');
    if (!map) return;
    let lastSize = '';
    let timer = 0;
    const measure = () => {
        const width = element.offsetWidth;
        const height = element.offsetHeight;
        const radius = Math.min(parseFloat(getComputedStyle(element).borderTopLeftRadius), height / 2, width / 2);
        const size = [width, height, radius].join('-');
        if (size === lastSize || !radius) return;
        lastSize = size;
        try {
            const url = makeLens(width, height, radius);
            if (!url) return;
            // Percentage lengths would resolve against the SVG viewport, not the card.
            for (const node of [filter, map]) {
                node.setAttribute('width', String(width));
                node.setAttribute('height', String(height));
            }
            map.setAttribute('href', url);
            element.style.setProperty('--pk-lens', `url("#${filter.id}")`);
        } catch {
            element.style.removeProperty('--pk-lens');
        }
    };
    const observer = new ResizeObserver(() => {
        window.clearTimeout(timer);
        timer = window.setTimeout(measure, 90);
    });
    observer.observe(element);
    return () => {
        window.clearTimeout(timer);
        observer.disconnect();
        element.style.removeProperty('--pk-lens');
        map.removeAttribute('href');
    };
}

// Fixed small set of surfaces, never one filter per track or cover.
const lenses = [
    { selector: '.pk-search-box', index: 0, blur: 1, scale: 24 },
    ...[0, 1, 2].map((index) => ({ selector: '.pk-quick-card', index, blur: 1.2, scale: 38 })),
    { selector: '.pk-bottombar', index: 0, blur: 2.75, scale: 78 },
    { selector: '.pk-modal', index: 0, blur: 9, scale: 50 },
];

export const GlassOptics = ({ page, login }: { page: string; login: boolean }) => {
    const svg = useRef<SVGSVGElement>(null);
    useEffect(() => {
        const root = svg.current?.closest('.pk-root');
        if (!root || !('ResizeObserver' in window) || !CSS.supports('backdrop-filter', 'url("#lens")')) return;
        // SVG backdrop filters are currently rendered reliably by Blink.
        if (!('chrome' in window) || window.matchMedia('(prefers-reduced-transparency: reduce), (forced-colors: active)').matches) return;
        const cleanup = lenses.map(({ selector, index }, i) => {
            const target = Array.from(root.querySelectorAll<HTMLElement>(selector)).at(index);
            const filter = svg.current?.querySelector<SVGFilterElement>(`#pickup-lens-${i}`);
            if (target && filter) return attachLens(target, filter);
        });
        return () => cleanup.forEach((dispose) => dispose?.());
    }, [page, login]);

    return (
        <svg ref={svg} width="0" height="0" aria-hidden="true" className="pk-lens-defs">
            <defs>
                {lenses.map(({ scale, blur }, i) => (
                    <filter key={i} id={`pickup-lens-${i}`} filterUnits="userSpaceOnUse" x="0" y="0" colorInterpolationFilters="sRGB">
                        <feGaussianBlur in="SourceGraphic" stdDeviation={blur} edgeMode="duplicate" result="soft" />
                        <feImage x="0" y="0" preserveAspectRatio="none" result="lens" />
                        <feDisplacementMap in="soft" in2="lens" scale={scale} xChannelSelector="R" yChannelSelector="G" />
                    </filter>
                ))}
            </defs>
        </svg>
    );
};
