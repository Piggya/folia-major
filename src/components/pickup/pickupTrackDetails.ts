import { pickupDataService, type ResolvePlaybackResult } from './pickupDataService';
import { getPickupAudioEngine } from './pickupAudioEngine';
import type { PickUpSong } from './pickupTypes';
import type { PickUpStoreState, QualityId, QualityLevel } from './pickupStore';

// 播放成功后独立补齐当前音轨的歌词与音质，任一请求失败都不打断播放。
export const QUALITY_LABELS: Record<QualityId, string> = { standard: '标准', high: '高', lossless: '无损' };
const QUALITY_ORDER: QualityId[] = ['standard', 'high', 'lossless'];

type UpdateDetails = (fields: Partial<Pick<PickUpStoreState,
    'lyricData' | 'lyricStatus' | 'activeLineIndex' | 'qualityLevels' | 'qualityProbing' | 'quality'
>>) => void;

const withTimeout = <T>(task: Promise<T>, ms: number) =>
    new Promise<T | null>((resolve) => {
        const timer = window.setTimeout(() => resolve(null), ms);
        task.then((value) => {
            window.clearTimeout(timer);
            resolve(value);
        }, () => {
            window.clearTimeout(timer);
            resolve(null);
        });
    });

// 两项任务只属于已提交的音轨。切换尚未成功或暂停时，当前曲的歌词仍可正常返回。
export function loadTrackDetails(
    song: PickUpSong,
    result: ResolvePlaybackResult,
    currentQuality: QualityId,
    isCurrent: () => boolean,
    update: UpdateDetails,
) {
    const readLyrics = async () => {
        const lyrics = await import('./pickupLyrics');
        if (!isCurrent()) return;
        let data = lyrics.parseLyricPayload(result.lyric);
        if (!data) {
            const payload = await withTimeout(pickupDataService.resolveLyric(song, result.lyricRef), 6000);
            if (!isCurrent()) return;
            data = lyrics.parseLyricPayload(payload);
        }
        if (!data) data = await withTimeout(lyrics.fetchCrossSourceFallbackLyric(song), 4500);
        if (!isCurrent()) return;
        if (!data) {
            update({ lyricStatus: 'empty' });
            return;
        }
        const position = getPickupAudioEngine().getLyricTime();
        let index = -1;
        for (const line of data.lines) {
            if (line.startTime > position) break;
            index++;
        }
        update({ lyricData: data, activeLineIndex: index, lyricStatus: 'ready' });
    };

    const probe = async () => {
        const response = await pickupDataService.probeQualities(song);
        if (!isCurrent()) return;
        const levels: QualityLevel[] = [];
        for (const id of QUALITY_ORDER) {
            const row = response.levels.find((item) => item.id === id);
            if (row) levels.push({ id, label: row.label || QUALITY_LABELS[id], kbps: row.kbps, format: row.format });
        }
        const current = levels.find((item) => item.id === currentQuality);
        update({
            qualityProbing: false,
            ...(levels.length ? { qualityLevels: levels } : {}),
            ...(current ? { quality: current.label } : {}),
        });
    };

    void readLyrics().catch(() => {
        if (isCurrent()) update({ lyricStatus: 'error' });
    });
    void probe().catch(() => {
        if (isCurrent()) update({ qualityProbing: false });
    });
}
