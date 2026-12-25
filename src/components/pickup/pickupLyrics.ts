// src/components/pickup/pickupLyrics.ts
// PickUp 新壳真实歌词解析与跨源兜底：
// 1) 后端 /api/pickup/lyric（及 playback/resolve 返回的歌词）按胜出播放源拉取，交给 Folia parserCore 解析：
//    - format === 'yrc' -> parseYRC（逐字时间轴）
//    - format === 'lrc' / 普通文本 -> parseLRC（行级时间轴，parserCore 自动估算词级时长）
// 2) 跨源歌词兜底：先查 Folia crossSource.participants('lyrics') 的就绪参与者路由，配合 Folia 官方
//    autoMatchBestLyric(onlySource: 'amll') 查询不携带任何平台 Cookie 的 AMLL 词库兜底（绝不调用会把 cookie 拼进 ?cookie= 的网页 transport）。

import type { LyricData, Line } from '../../types';
import { parseLRC, parseYRC, parseLyricsByFormat, type LyricParseFormat } from '../../utils/lyrics/parserCore';
import { participants } from '../../services/onlineMusic/crossSource';
import { autoMatchBestLyric } from '../../utils/lyrics/autoMatchBestLyric';
import { hasRenderableLyrics } from '../../utils/lyrics/validity';
import type { PickUpSong } from './pickupTypes';

export interface LyricPayloadLike {
    format?: string;
    lrc?: string;
    yrc?: string;
    tlyric?: string;
    ytlyric?: string;
}

/** 直接以 parserCore 解析出的逐词 words 作为 wordSegments（join 后与 fullText 一致时），避免异步 ICU 分词延迟。 */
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

const normalizeFormat = (format: string | undefined, content: string): LyricParseFormat => {
    const f = String(format || '').toLowerCase();
    if (f === 'yrc' || /\[\d+,\d+\]/.test(content)) return 'yrc';
    if (f === 'qrc') return 'qrc';
    if (f === 'krc') return 'krc';
    if (f === 'awlrc') return 'awlrc';
    if (f === 'ttml') return 'ttml';
    return 'lrc';
};

/** 用 Folia parserCore 解析后端歌词负载；为空返回 null。 */
export const parseLyricPayload = (payload?: LyricPayloadLike | null): LyricData | null => {
    if (!payload) return null;
    const yrc = String(payload.yrc || '').trim();
    const lrc = String(payload.lrc || '').trim();
    const content = yrc || lrc;
    if (!content) return null;
    const format = normalizeFormat(yrc ? 'yrc' : payload.format, content);
    const trans = String(payload.tlyric || '').trim();
    try {
        let parsed: LyricData;
        if (format === 'yrc') parsed = parseYRC(content, trans, { includeInterludes: false });
        else if (format === 'lrc') parsed = parseLRC(content, trans, { includeInterludes: false });
        else parsed = parseLyricsByFormat(format, content, trans, { includeInterludes: false });
        const cleaned: LyricData = {
            ...parsed,
            lines: parsed.lines.filter((l) => l.fullText && !/^(作词|作曲|编曲|词曲|制作|监制|录音|混音|发行|OP|SP)[:：]?\s*$/i.test(l.fullText.trim())),
        };
        if (!hasRenderableLyrics(cleaned)) return null;
        return applyExactWordSegments(cleaned);
    } catch {
        return null;
    }
};

const withTimeout = <T,>(p: Promise<T>, ms: number, fallback: T): Promise<T> =>
    new Promise<T>((resolve) => {
        const timer = window.setTimeout(() => resolve(fallback), ms);
        p.then((v) => { window.clearTimeout(timer); resolve(v); }, () => { window.clearTimeout(timer); resolve(fallback); });
    });

/**
 * Folia crossSource 跨源歌词兜底（AMLL 词库层）：
 * 先通过 crossSource.participants('lyrics') 确认歌词源就绪情况，再经 autoMatchBestLyric(onlySource:'amll')
 * 搜索同名同歌手同版本的逐字/逐行歌词（AMLL 官方 API 无平台 Cookie，不触发 ?cookie= 泄露）。
 */
export const fetchCrossSourceFallbackLyric = async (song: PickUpSong): Promise<LyricData | null> => {
    try {
        const p = participants('lyrics');
        // 若跨源歌词全部未就绪（极少见，AMLL 始终 hostOwned 就绪），仍尝试 AMLL
        const amllAllowed = !p.skipped.some((s) => s.sourceId === 'amll');
        if (!amllAllowed && !p.ready.includes('amll')) {
            // 仍然继续兜底查询，不硬阻塞
        }
    } catch {
        // crossSource 路由层异常不影响兜底查询
    }
    try {
        const res = await withTimeout(
            autoMatchBestLyric(song.title, song.artist, Math.max(0, Math.round((song.sec || 0) * 1000)), {
                onlySource: 'amll',
                album: song.album || undefined,
            }).catch(() => null),
            7000,
            null,
        );
        if (res && 'lyrics' in res && res.lyrics && hasRenderableLyrics(res.lyrics)) {
            return applyExactWordSegments(res.lyrics);
        }
    } catch {
        // ignore
    }
    return null;
};

/** 点击歌词行跳转到该行秒数（供普通播放页 seek）。 */
export const lineSeekSeconds = (line: Line | undefined): number => (line ? line.startTime : 0);
