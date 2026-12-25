import React from 'react';
import { hideAppSplash } from '../utils/appSplash';
import { isPickupShellEnabled } from '../utils/pickupShellFlag';

// src/components/AppSplashGate.tsx
// 包在根组件树外层：
// - 拾音新壳（非 ?legacy=1 且非 overlay/player/immersive 直达）：开场页由 PickUpShell 首页数据就绪后触发汇聚退场
//   （同时 appSplash 自带最短 580ms 停留与 2600ms 强制兜底，保证首屏品牌露出且绝不卡死）；
// - legacy / OBS / 遥控 / 直达 overlay：挂载后立即按普通淡出去除，保持原有体验。

const AppSplashGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    React.useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const overlay = params.get('overlay');
        const isDirectOverlay = overlay === 'login' || overlay === 'loginStep2' || overlay === 'player' || overlay === 'immersive';
        const isBrandSplashTarget = isPickupShellEnabled && !isDirectOverlay && params.get('page') !== 'playlist' && params.get('page') !== 'search';
        if (!isBrandSplashTarget) {
            hideAppSplash({ immediate: true });
            return;
        }
        // 兜底：即使 PickUpShell 尚未 ready（如直接进 search 等），1.1 秒内也主动触发汇聚
        const t = window.setTimeout(() => hideAppSplash(), 1100);
        return () => window.clearTimeout(t);
    }, []);

    return <>{children}</>;
};

export default AppSplashGate;
