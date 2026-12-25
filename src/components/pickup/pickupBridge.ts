// src/components/pickup/pickupBridge.ts
// PickUp 壳层与真实播放内核的桥接（第二段：真实 <audio> 时钟 + parserCore 歌词 + crossSource 跨源兜底）：
// - 真实时钟唯一来源：getPickupAudioEngine().getCurrentTime() / lyricTime（第四轮 ② 双 deck 下只读「当前活跃 deck」）；
//   不在此文件累加时间、不写 Folia 的 lyrics 状态（避免 Folia 视觉 RAF 用错行表）；
// - 仅把当前行号通过 store.activeLineIndex 同步给普通播放页与 classic props；
// - 歌词 MotionValue 与频段 MotionValue 使用引擎专属实例（pickupLyricCurrentTime / pickupAudioPower / pickupAudioBands），
//   不与 Folia usePlaybackVisualizerBridge 写的全局 audioPower 呼吸值打架。

import { useEffect, useMemo } from 'react';
import { findLatestActiveLineIndex } from '../../utils/appPlaybackHelpers';
import type { Line, LyricData } from '../../types';
import { selectCurrentSong, usePickUpStore } from './pickupStore';
import { getPickupAudioEngine } from './pickupAudioEngine';

export const usePickupPlaybackBridge = () => {
    const song = usePickUpStore(selectCurrentSong);
    const lyricData: LyricData | null = usePickUpStore(s => s.lyricData);
    const activeLineIndex = usePickUpStore(s => s.activeLineIndex);
    const positionSec = usePickUpStore(s => s.positionSec);
    const isPlaying = usePickUpStore(s => s.isPlaying);

    useEffect(() => {
        usePickUpStore.getState().__bindAudioEngine();
    }, []);

    const lines: Line[] = useMemo(() => lyricData?.lines || [], [lyricData]);

    // RAF 从真实 <audio>.currentTime 计算当前行号（10Hz 驱动行切换；MotionValue 每帧由引擎自己更新）
    useEffect(() => {
        const engine = getPickupAudioEngine();
        let raf = 0;
        let lastLine = usePickUpStore.getState().activeLineIndex;
        let lastFrame = 0;
        const tick = (now: number) => {
            // 逐句命中读取与逐词高亮完全相同的已偏移歌词时钟（engine.lyricTime），保证逐句/逐词同一轴
            const t = engine.lyricTime.get();
            if (now - lastFrame >= 80) {
                lastFrame = now;
                const ls = usePickUpStore.getState();
                if (ls.lyricData && ls.lyricData.lines.length) {
                    const idx = findLatestActiveLineIndex(ls.lyricData.lines, t);
                    if (idx !== lastLine) {
                        lastLine = idx;
                        ls.__setActiveLineIndex(idx);
                    }
                } else if (lastLine !== -1) {
                    lastLine = -1;
                    ls.__setActiveLineIndex(-1);
                }
            }
            raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
    }, []);

    return {
        lyricData,
        lines,
        activeLineIndex,
        lyricClockSec: positionSec,
        lyricTimeMotion: getPickupAudioEngine().lyricTime,
        isPlaying,
        currentUid: song.uid,
    };
};
