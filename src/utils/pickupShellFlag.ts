// src/utils/pickupShellFlag.ts
// PickUp「拾音」新壳开关：默认启用已审核的 v2.1 新壳界面。
// 排障回退：URL 带 ?legacy=1 时显示 Folia 原界面（保留给第三段部署对比验收使用）。

export const isPickupShellEnabled = ((): boolean => {
    try {
        if (typeof window === 'undefined') return true;
        return new URLSearchParams(window.location.search).get('legacy') !== '1';
    } catch {
        return true;
    }
})();
