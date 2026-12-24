// src/components/pickup/pickupBridge.ts
// PickUp 壳层与 Folia 播放/歌词内核之间的桥接：
// - 歌词解析复用 Folia src/utils/lyrics/parserCore.ts（parseEnhancedLRC）；
// - 时间信号写入 Folia 既有 motionSignals（lyricCurrentTime / currentTime），行号写 usePlaybackStore.currentLineIndex；
// - 第一段不设置 audioSrc、不调用 omni 取流，因此不会触碰任何真实取流/音源链路；
//   第二段接真实 <audio> 播放后，只需把时钟源切到 audioRef.current.currentTime 并改用 omni 返回的歌词文本解析。

import { useEffect, useMemo } from 'react';
import type { LyricData, Line } from '../../types';
import { parseEnhancedLRC } from '../../utils/lyrics/parserCore';
import { findLatestActiveLineIndex } from '../../utils/appPlaybackHelpers';
import { usePlaybackStore } from '../../stores/usePlaybackStore';
import { currentTime, lyricCurrentTime } from '../../stores/motionSignals';
import { selectCurrentSong, usePickUpStore } from './pickupStore';
import { DEMO_LYRICS } from './pickupMockData';

const fmtLrcStamp = (seconds: number): string => {
    const clamped = Math.max(0, seconds);
    const mins = Math.floor(clamped / 60);
    const secs = Math.floor(clamped % 60);
    const cs = Math.floor((clamped - Math.floor(clamped)) * 100);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
};

/**
 * 把设计稿演示歌词转成带逐词 <mm:ss.xx> 时间戳的增强 LRC，交给 Folia 官方 parserCore 解析。
 * 英文词之间带空格、中文词之间不加空格（规范 D11）。
 */
export const buildDemoLyricData = (songTitle: string, artist: string, songDurationSec: number): LyricData => {
    const scale = (songDurationSec || 269) / 70;
    const lrcLines: string[] = [`[ti:${songTitle}]`, `[ar:${artist}]`];
    const transLines: string[] = [];
    for (const line of DEMO_LYRICS) {
        const startSec = line.w * scale;
        const endSec = line.e * scale;
        const span = Math.max(0.4, endSec - startSec);
        let pos = startSec;
        let body = '';
        line.words.forEach((w, wi) => {
            body += `<${fmtLrcStamp(pos)}>${w}`;
            if (wi < line.words.length - 1 && !/[一-鿿]$/.test(w) && !/^[一-鿿]/.test(line.words[wi + 1])) {
                body += ' ';
            }
            pos = wi === line.words.length - 1 ? endSec : startSec + (span * (wi + 1)) / line.words.length;
        });
        lrcLines.push(`[${fmtLrcStamp(startSec)}]${body}`);
        if (line.sub) transLines.push(`[${fmtLrcStamp(startSec)}]${line.sub}`);
    }
    const tailSec = DEMO_LYRICS[DEMO_LYRICS.length - 1].e * scale + 2.5;
    lrcLines.push(`[${fmtLrcStamp(tailSec)}]尾奏`);
    return applyExactWordSegments(parseEnhancedLRC(lrcLines.join('\n'), transLines.join('\n'), { includeInterludes: false }));
};

/**
 * 直接以 parserCore 解析出的逐词 words 作为 wordSegments（若 join 后与 fullText 一致），
 * 使 classic 的 cjkSemanticLayout 零延迟采用给定语义词组，无需异步下载 ICU 词典。
 */
export const applyExactWordSegments = (lyrics: LyricData): LyricData => ({
    ...lyrics,
    lines: lyrics.lines.map(line => {
        const segs = line.words.map(w => w.text).filter(s => s.length > 0);
        if (segs.length > 0 && segs.join('') === line.fullText) {
            return { ...line, wordSegments: segs };
        }
        return line;
    }),
});

export const usePickupPlaybackBridge = () => {
    const song = usePickUpStore(selectCurrentSong);
    const positionSec = usePickUpStore(s => s.positionSec);
    const isPlaying = usePickUpStore(s => s.isPlaying);

    // 歌词时间轴：buildDemoLyricData 已按曲长把演示歌词（70s 轴）放大到歌曲秒数，
    // 因此这里的时钟直接使用 positionSec（歌曲秒数），与 lines 的 startTime/endTime 同单位。
    const lyricClockSec = positionSec;

    const lyricData = useMemo(
        () => buildDemoLyricData(song.title, song.artist, song.sec),
        [song.title, song.artist, song.sec],
    );

    const activeLineIndex = useMemo(
        () => findLatestActiveLineIndex(lyricData.lines, lyricClockSec),
        [lyricData, lyricClockSec],
    );

    // 同步 lyrics 与当前行到 Folia store（不设置 audioSrc，不触发任何取流请求）
    useEffect(() => {
        const st = usePlaybackStore.getState();
        if (st.lyrics !== lyricData) st.setLyricsState(lyricData);
        if (st.currentLineIndex !== activeLineIndex) st.setCurrentLineIndex(activeLineIndex);
    }, [lyricData, activeLineIndex]);

    // seek / 暂停时立即对齐 MotionValue 时钟
    useEffect(() => {
        lyricCurrentTime.set(lyricClockSec);
        currentTime.set(positionSec);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [positionSec, song.id]);

    // 播放中每帧推进 MotionValue（classic 逐字扫光/辉光平滑），并以 10Hz 回写一次 React 数字进度
    useEffect(() => {
        if (!isPlaying) return;
        let raf = 0;
        let last = performance.now();
        let anchorPos = usePickUpStore.getState().positionSec;
        let lastUiSync = last;
        const tick = (now: number) => {
            const dt = (now - last) / 1000;
            last = now;
            const s = usePickUpStore.getState();
            if (s.isPlaying) {
                anchorPos += dt;
                if (anchorPos >= s.durationSec) {
                    if (s.loopMode === 'one') { anchorPos = 0; s.seekTo(0); }
                    else { s.nextSong(); anchorPos = 0; }
                } else if (Math.abs(anchorPos - s.positionSec) > 1.5) {
                    // 外部发生 seek（点进度条/点歌词行），重置本地基准
                    anchorPos = s.positionSec;
                }
                lyricCurrentTime.set(anchorPos);
                currentTime.set(anchorPos);
                if (now - lastUiSync >= 100) {
                    lastUiSync = now;
                    s.seekTo(anchorPos);
                }
            }
            raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isPlaying, song.id]);

    const lines: Line[] = lyricData.lines;
    return { lyricData, lines, activeLineIndex, lyricClockSec };
};
