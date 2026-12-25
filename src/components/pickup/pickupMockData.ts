// src/components/pickup/pickupMockData.ts
// 第二段说明：本文件已不再存放任何演示歌曲、演示歌词、演示歌单或模拟搜索结果。
// 这里仅保留纯展示常量（平台名称/文案模板、封面渐变兜底调色板、分类栏名称、时间格式化与封面兜底标签），
// 真实歌曲、歌单、榜单、歌词、账号与搜索结果全部来自后端 `/api/pickup/*` 与本地播放引擎。

import type { PickUpPlaylist, PlatformId, PlatformInfo } from './pickupTypes';

export const PLATFORMS: Record<PlatformId, PlatformInfo> = {
    netease: {
        id: 'netease', name: '网易云音乐', short: '网易云', mark: '网',
        benefit: '歌单、收藏与会员曲完整权益',
        qrHint: '打开网易云音乐 App → 右上角「扫一扫」',
        qrAppHint: '打开手机上的网易云音乐 App，点击右上角「扫一扫」',
        user: '网易云乐迷', homeTag: '你的网易云音乐口味 · 精选推荐',
        dailyTitle: '每日推荐', dailySub: '根据你的红心口味，今天为你推荐好歌',
        recNames: [],
        chartNames: ['热歌榜', '飙升榜', '新歌榜', '原创音乐榜'],
    },
    qq: {
        id: 'qq', name: 'QQ音乐', short: 'QQ音乐', mark: 'Q',
        benefit: '绿钻曲库、巅峰榜与每日30首',
        qrHint: '打开 QQ音乐 App 或手机 QQ →「扫一扫」',
        qrAppHint: '打开手机上的 QQ音乐 App 或手机 QQ，点击「扫一扫」',
        user: 'QQ音乐乐迷', homeTag: '你的 QQ音乐口味 · 精选推荐',
        dailyTitle: '每日 30 首', dailySub: '根据你的偏好生成的每日歌单，0 点更新',
        recNames: [],
        chartNames: ['巅峰榜·流行指数', '巅峰榜·飙升', '巅峰榜·新歌', '腾讯音乐由你榜'],
    },
    kugou: {
        id: 'kugou', name: '酷狗音乐', short: '酷狗', mark: 'K',
        benefit: '酷狗歌单、TOP500 与会员曲',
        qrHint: '打开酷狗音乐 App →「扫一扫」',
        qrAppHint: '打开手机上的酷狗音乐 App，点击右上角「扫一扫」',
        user: '酷狗乐迷', homeTag: '酷狗精选推荐 · 懂你耳朵',
        dailyTitle: '每日推荐', dailySub: '来自你酷狗账号的个性化推荐',
        recNames: [],
        chartNames: ['酷狗 TOP500', '飙升榜', '新歌榜', '华语新歌榜'],
    },
    bodian: {
        id: 'bodian', name: '波点音乐', short: '波点', mark: '波',
        benefit: '波点歌单同步与会员曲权益',
        qrHint: '打开波点音乐 App →「我的」→「扫一扫」',
        qrAppHint: '打开波点音乐 App →「我的」→「扫一扫」',
        user: '波点乐迷', homeTag: '你的波点口味 · 心动氛围精选',
        dailyTitle: '我的喜欢', dailySub: '一键收听你标记喜欢的歌曲',
        recNames: [],
        chartNames: ['热门精选', '飙升风向', '新歌风向', '氛围私藏'],
    },
};

export const PLATFORM_ORDER: PlatformId[] = ['netease', 'qq', 'kugou', 'bodian'];

export const COVER_PALETTES: string[][] = [
    ['#ff8a56', '#e0315b', '#3c0f35'],
    ['#4fd1c5', '#5b5bd6', '#191942'],
    ['#7c6cf2', '#3b2d86', '#14102b'],
    ['#3ddc97', '#158467', '#062e28'],
    ['#f8c65c', '#ee7452', '#6e1d33'],
    ['#26c6da', '#3d3491', '#120a2e'],
    ['#d8b4fe', '#7c6cf2', '#1f1548'],
    ['#fb7185', '#b91c4c', '#360a1e'],
    ['#38bdf8', '#1d4ed8', '#0a1d4d'],
    ['#fb923c', '#e11d48', '#43102c'],
    ['#475569', '#1e293b', '#0b0f19'],
    ['#f9a8d4', '#a78bfa', '#2e1a52'],
];

const COVER_SHORT_MAP: Array<[string, string]> = [
    ['晚风把浪漫', '晚风'], ['清醒梦境', '清醒'], ['咖啡馆里', '午后'], ['日语 City Pop', '夜行'],
    ['欧美热单', '热单'], ['钢琴与弦乐', '静谧'], ['热歌榜', '热歌'], ['飙升榜', '飙升'],
    ['新歌榜', '新歌'], ['原创榜', '原创'], ['全球流行榜', '全球'], ['网络热歌榜', '流行'],
    ['FM 电台', 'FM'], ['私人 FM', 'FM'],
];

export const shortCoverLabel = (label: string): string => {
    const s = String(label || '精选').trim();
    for (const [k, v] of COVER_SHORT_MAP) if (s.startsWith(k) || s.includes(k)) return v;
    const seg = s.split(/[｜|·—\s]/)[0].trim() || s;
    if (/[一-鿿]/.test(seg.slice(0, 2)) && seg.length > 3) {
        const han = seg.match(/[一-鿿]{2,3}/);
        if (han) return han[0];
    }
    return seg.length <= 3 ? seg : seg.slice(0, 3);
};

export const EXPLORE_CATS = ['推荐', '流行', '华语', '欧美', '日语', '韩语', '摇滚', '民谣', '电子', '说唱', '爵士', '轻音乐', 'R&B', 'ACG', '学习', '运动', '夜晚'];

export const fmtTime = (sec: number): string => {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
};

/** 字符串键 → 稳定非负整数 id（避免列表行 key 与心形喜欢 id 冲突）。 */
export const stableNumericId = (key: string): number => {
    const s = String(key || '');
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return (h >>> 0) % 2000000000 + 1;
};

export const emptyHomeProfile = (): { greet: string; tag: string; sub: string; artCi: number; artLabel: string; dailyTitle: string; dailySub: string } => ({
    greet: '静听此刻，好歌正在路上',
    tag: '今日精选',
    sub: '',
    artCi: 0,
    artLabel: '今日热门',
    dailyTitle: '今日热门',
    dailySub: '公开热歌与热门精选，点开即听',
});

export const fallbackPlaylistMeta = (pid: string): PickUpPlaylist => ({
    id: pid,
    name: '加载歌单中…',
    author: '',
    count: '',
    plays: '',
    tags: [],
    desc: '',
    cover: Math.abs(pid.length * 7) % 12,
});
