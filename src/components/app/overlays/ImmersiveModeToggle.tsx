import React, { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Maximize2, Minimize2 } from 'lucide-react';
import { useAppViewStore } from '../../../stores/useAppViewStore';
import { useVisualizerSettingsStore } from '../../../stores/useVisualizerSettingsStore';
import { PLAIN_VISUALIZER_MODE, toggleImmersiveLyricsMode } from '../../../utils/immersiveLyricsMode';

// src/components/app/overlays/ImmersiveModeToggle.tsx
// [Folia 自部署改动] 播放页顶部居中的切换按钮：普通播放器（still）↔ 全屏沉浸歌词。
// 仅在播放页（view === 'player'）显示；点击后调用 toggleImmersiveLyricsMode()，
// 模式写入 localStorage('visualizer_mode')，刷新后保持。快捷键 I（见 usePlaybackInteractionBridge）。

const ImmersiveModeToggle: React.FC = () => {
    const { t } = useTranslation();
    const currentView = useAppViewStore(state => state.view);
    const visualizerMode = useVisualizerSettingsStore(state => state.visualizerMode);
    const isPlain = visualizerMode === PLAIN_VISUALIZER_MODE;

    const handleClick = useCallback((event: React.MouseEvent<HTMLButtonElement>) => {
        event.stopPropagation();
        toggleImmersiveLyricsMode();
    }, []);

    if (currentView !== 'player') {
        return null;
    }

    const label = isPlain ? t('ui.immersiveLyricsEnter', '沉浸歌词') : t('ui.immersiveLyricsExit', '普通播放器');
    const hint = t('ui.immersiveLyricsHint', '在普通播放器与全屏沉浸歌词之间切换（快捷键 I）');

    return (
        <button
            type="button"
            data-testid="immersive-mode-toggle"
            data-visualizer-mode={visualizerMode}
            aria-label={hint}
            title={hint}
            onClick={handleClick}
            className="pointer-events-auto fixed top-4 left-1/2 z-[70] inline-flex -translate-x-1/2 items-center gap-2 rounded-full border border-white/15 bg-black/45 px-4 py-2 text-sm text-white/90 shadow-lg backdrop-blur-md transition-colors hover:bg-white/15"
        >
            {isPlain ? <Maximize2 size={16} aria-hidden="true" /> : <Minimize2 size={16} aria-hidden="true" />}
            <span>{label}</span>
        </button>
    );
};

export default ImmersiveModeToggle;
