// src/utils/appSplash.ts
// 控制 index.html 内联的品牌开场页（#app-splash）：
// - 品牌开场页最短停留 ≥ 520ms（自 navigationStart 起算，默认 580ms），数据就绪即可提前触发汇聚；
// - PPT 式平滑汇聚过渡：卡片轻微蓄力后收拢淡出、声波环向外扩散淡出、首页内容同步上浮淡入（全部只动 transform/opacity）；
// - prefers-reduced-motion: reduce 下降级为纯淡入淡出（180ms）；
// - 超时兜底：模块加载后 2600ms 若仍未退场，强制移除，绝不阻断交互。

const SPLASH_ELEMENT_ID = 'app-splash';
const REDUCED_MOTION = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// 与 index.html 中 #app-splash 的 transition 时长保持一致（480ms 品牌卡汇聚）。
const FADE_OUT_MS = REDUCED_MOTION ? 200 : 480;
const MIN_HOLD_MS = 580;

let hideRequested = false;
let hideStarted = false;
let removeTimer: number | null = null;
const readyCallbacks: Array<() => void> = [];

const isReducedMotion = (): boolean => {
    try {
        return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    } catch {
        return REDUCED_MOTION;
    }
};

const runRemove = (durationMs: number) => {
    const splash = document.getElementById(SPLASH_ELEMENT_ID);
    if (splash) splash.remove();
    delete document.documentElement.dataset.pickupSplash;
    while (readyCallbacks.length) {
        const cb = readyCallbacks.shift();
        try { cb?.(); } catch { /* ignore */ }
    }
    void durationMs;
};

const beginConverge = () => {
    if (hideStarted) return;
    hideStarted = true;
    const splash = document.getElementById(SPLASH_ELEMENT_ID);
    const reduced = isReducedMotion();
    const duration = reduced ? 200 : FADE_OUT_MS;

    // 通知首屏主题同步（防 JS 懒加载主题属性未写入时浅色主题闪暗底）
    document.documentElement.dataset.pickupSplash = reduced ? 'reduced' : 'converging';
    if (splash) {
        if (reduced) {
            splash.style.transitionDuration = `${duration}ms`;
        }
        splash.classList.add('is-hiding');
    }
    removeTimer = window.setTimeout(() => {
        removeTimer = null;
        runRemove(duration);
    }, duration);
};

/**
 * 请求收起品牌开场页。
 * @param immediate true 时忽略最短停留时间立即开始（非品牌开场模式或兜底场景）。
 */
export const hideAppSplash = (opts?: { immediate?: boolean; maxWaitMs?: number }): void => {
    if (hideStarted) return;
    hideRequested = true;
    const splash = document.getElementById(SPLASH_ELEMENT_ID);
    if (!splash) {
        runRemove(0);
        return;
    }
    if (opts?.immediate) {
        if (removeTimer) window.clearTimeout(removeTimer);
        removeTimer = null;
        beginConverge();
        return;
    }
    // performance.now() 即自 navigationStart 起的毫秒数，天然排除 bundle 加载耗时差异
    const elapsed = typeof performance !== 'undefined' && Number.isFinite(performance.now()) ? performance.now() : MIN_HOLD_MS;
    const remain = Math.max(0, MIN_HOLD_MS - elapsed);
    const cap = Math.min(remain, opts?.maxWaitMs ?? remain);
    window.setTimeout(() => beginConverge(), cap);
};

/** 供登录弹窗等后续引导等待开场页完全退场（确保时序错开，不叠在开场页上）。 */
export const whenAppSplashRemoved = (): Promise<void> => {
    if (!document.getElementById(SPLASH_ELEMENT_ID) || hideStarted && !document.getElementById(SPLASH_ELEMENT_ID)) {
        return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
        readyCallbacks.push(resolve);
    });
};

// 终极兜底：2.6 秒强制收起，确保 SSR 异常/接口挂起时不会卡在开场页
if (typeof window !== 'undefined') {
    window.setTimeout(() => {
        if (!hideStarted) {
            if (hideRequested || document.getElementById(SPLASH_ELEMENT_ID)) hideAppSplash({ immediate: true });
        }
    }, 2600);
}
