// src/utils/immersiveLyricsMode.ts
// [Folia 自部署改动] 普通播放器（still）↔ 全屏沉浸歌词（classic 等）的一键切换。
// 原始项目：chthollyphile/folia-major（AGPL-3.0）；本文件为新增文件。
// 行为：当前是 still 时切到上次使用的沉浸模式（默认 classic）；当前是任意沉浸模式时记住它并切回 still。
// 结果通过 handleSetVisualizerMode 写入 localStorage('visualizer_mode')，刷新后保持。

import type { VisualizerMode } from '../types';
import { useVisualizerSettingsStore } from '../stores/useVisualizerSettingsStore';

export const PLAIN_VISUALIZER_MODE: VisualizerMode = 'still';
export const DEFAULT_IMMERSIVE_VISUALIZER_MODE: VisualizerMode = 'classic';
const IMMERSIVE_MODE_STORAGE_KEY = 'folia_immersive_visualizer_mode';

const readImmersiveMode = (): VisualizerMode => {
    try {
        const saved = localStorage.getItem(IMMERSIVE_MODE_STORAGE_KEY);
        if (saved && saved !== PLAIN_VISUALIZER_MODE) {
            return saved as VisualizerMode;
        }
    } catch {
        // localStorage 不可用（隐私模式等）时退回默认沉浸模式
    }
    return DEFAULT_IMMERSIVE_VISUALIZER_MODE;
};

export const toggleImmersiveLyricsMode = (): void => {
    const store = useVisualizerSettingsStore.getState();
    const current = store.visualizerMode;
    if (current === PLAIN_VISUALIZER_MODE) {
        store.handleSetVisualizerMode(readImmersiveMode());
        return;
    }
    try {
        localStorage.setItem(IMMERSIVE_MODE_STORAGE_KEY, current);
    } catch {
        // 记住上次沉浸模式失败不影响切回 still
    }
    store.handleSetVisualizerMode(PLAIN_VISUALIZER_MODE);
};
