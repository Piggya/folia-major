// src/components/pickup/pickupMockData.ts
// PickUp 第一段界面还原的占位数据（与设计稿 v2.1 文案/结构一致）。
// 第二段接入登录态、四段取流竞速与全平台聚合搜索时，在 pickupDataService.ts 替换数据读取入口即可。

import type { PickUpPlaylist, PickUpSong, PlatformId, PlatformInfo } from './pickupTypes';

export const PLATFORMS: Record<PlatformId, PlatformInfo> = {
    netease: {
        id: 'netease', name: '网易云音乐', short: '网易云', mark: '网',
        benefit: '歌单、收藏与会员曲完整权益',
        qrHint: '打开网易云音乐 App → 右上角「扫一扫」',
        qrAppHint: '打开手机上的网易云音乐 App，点击右上角「扫一扫」',
        user: '云上听歌的人', homeTag: '猜你喜欢 · 你的网易云音乐口味',
        dailyTitle: '每日推荐', dailySub: '根据你的红心口味，今天为你推荐 30 首',
        recNames: ['私人雷达｜独立流行与梦泡', '晚风把浪漫写进歌里｜华语抒情', '清醒梦境 · 独立摇滚私藏', '日系 City Pop 霓虹夜行', '夜晚咖啡馆低吟浅唱', '钢琴与弦乐 · 专注时刻'],
        chartNames: ['热歌榜', '飙升榜', '新歌榜', '原创音乐榜'],
    },
    qq: {
        id: 'qq', name: 'QQ音乐', short: 'QQ音乐', mark: 'Q',
        benefit: '绿钻曲库、巅峰榜与每日30首',
        qrHint: '打开 QQ音乐 App 或手机 QQ →「扫一扫」',
        qrAppHint: '打开手机上的 QQ音乐 App 或手机 QQ，点击「扫一扫」',
        user: 'MusicU_3281', homeTag: '猜你喜欢 · 你的 QQ音乐口味',
        dailyTitle: '每日 30 首', dailySub: '根据你的偏好生成的每日歌单，0 点更新',
        recNames: ['国潮新声｜华语流行热歌精选', '天王天后巅峰之作大合集', '小众独立乐队宝藏歌单', '通勤解压 · 节奏流行精选', '咖啡馆里的爵士与 Bossa Nova', '韩语热单丨OST 与打歌舞台'],
        chartNames: ['巅峰榜·流行指数', '巅峰榜·飙升', '巅峰榜·新歌', '腾讯音乐由你榜'],
    },
    kugou: {
        id: 'kugou', name: '酷狗音乐', short: '酷狗', mark: 'K',
        benefit: '酷狗歌单、TOP500 与会员曲',
        qrHint: '打开酷狗音乐 App →「扫一扫」',
        qrAppHint: '打开手机上的酷狗音乐 App，点击右上角「扫一扫」',
        user: '酷狗耳朵同学', homeTag: '酷狗每日推荐 · 懂你耳朵',
        dailyTitle: '每日推荐', dailySub: '来自你酷狗账号的个性化推荐',
        recNames: ['经典老歌100首｜怀旧金曲', '粤语金曲精选 · 港乐不死', '车载重低音 DJ 精选', '晚风把浪漫写进歌里｜华语抒情', '电影原声与经典影视金曲', '民谣与诗 · 城市慢生活'],
        chartNames: ['酷狗 TOP500', '飙升榜', '新歌榜', '华语新歌榜'],
    },
    bodian: {
        id: 'bodian', name: '波点音乐', short: '波点', mark: '波',
        benefit: '波点歌单同步与会员曲权益',
        qrHint: '打开波点音乐 App →「我的」→「扫一扫」',
        qrAppHint: '打开波点音乐 App →「我的」→「扫一扫」',
        user: '波点乐迷', homeTag: '你的波点口味 · 心动氛围精选',
        dailyTitle: '我的喜欢', dailySub: '一键收听你标记喜欢的歌曲',
        recNames: ['波点心动推荐｜卧室 R&B', '松弛感爵士嘻哈 Lo-fi', '睡前助眠纯音与雨声', '城市漫游 Citywalk BGM', '复古电子与 Synthwave 夜驰', '独立女声 · 微醺夜晚'],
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
    if (/[\u4e00-\u9fff]/.test(seg.slice(0, 2)) && seg.length > 3) {
        const han = seg.match(/[\u4e00-\u9fff]{2,3}/);
        if (han) return han[0];
    }
    return seg.length <= 3 ? seg : seg.slice(0, 3);
};

export const BASE_PLAYLISTS: PickUpPlaylist[] = [
    { id: 'p1', name: '晚风把浪漫写进歌里｜华语抒情精选', author: '晚风收集者', count: '96首', plays: '2.4亿', tags: ['华语', '治愈', '夜晚'], desc: '适合傍晚下班路上听的中文慢歌合集。温柔男声与干净女声交替，把一天的疲惫交给音乐，慢慢放下。', cover: 0 },
    { id: 'p2', name: '清醒梦境 · Indie Pop & 独立摇滚', author: '独立唱片行', count: '64首', plays: '8900万', tags: ['独立', '摇滚', '小众'], desc: '来自独立厂牌的吉他失真与合成器浪潮，写给不甘平凡、仍在路上的你。', cover: 2 },
    { id: 'p3', name: '咖啡馆里的爵士与 Bossa Nova', author: '午后三点半', count: '120首', plays: '1.8亿', tags: ['爵士', '轻音乐', '学习'], desc: '慵懒萨克斯与木质吉他扫弦，阅读、工作或晒太阳时最舒服的背景声。', cover: 4 },
    { id: 'p4', name: '日语 City Pop 霓虹夜行', author: 'TokyoWave', count: '80首', plays: '1.5亿', tags: ['日语', '复古', '律动'], desc: '回到 1980 年代的东京街头，霓虹闪烁、晚风微凉与永不过时的律动。', cover: 5 },
    { id: 'p5', name: '欧美热单雷达 · 全球流行风向标', author: '环球音乐精选', count: '100首', plays: '5.2亿', tags: ['欧美', '流行', '热歌'], desc: '收录本周全球流媒体平台飙升最快的流行单曲，每周五同步更新。', cover: 1 },
    { id: 'p6', name: '钢琴与弦乐 · 纯音乐专注时刻', author: '静水流深', count: '75首', plays: '9600万', tags: ['纯音乐', '专注', '助眠'], desc: '无歌词打扰，干净的钢琴颗粒与温暖弦乐铺底，帮你迅速进入心流。', cover: 6 },
];

export const CHART_DEFS: PickUpPlaylist[] = [
    { id: 'c-hot', name: '热歌榜', author: '官方精选榜单', count: '100首', sub: '刚刚更新', cover: 10, plays: '28.6亿', tags: ['排行榜', '官方', '热门'], desc: '根据全站真实播放、收藏与分享热度综合计算，每日更新，发现近期最值得听的歌曲。', isChart: true } as PickUpPlaylist & { sub: string },
    { id: 'c-soar', name: '飙升榜', author: '官方精选榜单', count: '100首', sub: '每日更新', cover: 9, plays: '19.3亿', tags: ['排行榜', '飙升', '热门'], desc: '近 24 小时播放增幅最快的单曲排行，捕捉正在发生的新鲜旋律。', isChart: true } as PickUpPlaylist & { sub: string },
    { id: 'c-new', name: '新歌榜', author: '官方精选榜单', count: '100首', sub: '每日更新', cover: 0, plays: '12.7亿', tags: ['排行榜', '新歌', '首发'], desc: '新鲜上架的热门新作，按全站试听与收藏热度综合排序。', isChart: true } as PickUpPlaylist & { sub: string },
    { id: 'c-orig', name: '原创榜', author: '官方精选榜单', count: '100首', sub: '每周四更新', cover: 2, plays: '6.8亿', tags: ['原创', '独立'], desc: '挖掘唱作人原创佳作，每周四更新。', isChart: true } as PickUpPlaylist & { sub: string },
    { id: 'c-global', name: '全球流行榜', author: '官方精选榜单', count: '100首', sub: '每周更新', cover: 1, plays: '31.2亿', tags: ['欧美', '全球'], desc: '全球流媒体热门单曲风向标。', isChart: true } as PickUpPlaylist & { sub: string },
    { id: 'c-net', name: '网络热歌榜', author: '官方精选榜单', count: '100首', sub: '实时更新', cover: 7, plays: '15.4亿', tags: ['流行', '热歌'], desc: '近期讨论度最高的网络热门单曲合集。', isChart: true } as PickUpPlaylist & { sub: string },
];

export const EXPLORE_CATS = ['推荐', '流行', '华语', '欧美', '日语', '韩语', '摇滚', '民谣', '电子', '说唱', '爵士', '轻音乐', 'R&B', 'ACG', '学习', '运动', '夜晚'];

export const SONG_POOL: PickUpSong[] = [
    { id: 101, title: '晴天', artist: '周杰伦', album: '叶惠美', dur: '4:29', sec: 269, tag: 'vip', cover: 4, originSrc: 'netease', pop: true },
    { id: 102, title: '稻香', artist: '周杰伦', album: '魔杰座', dur: '3:43', sec: 223, tag: '', cover: 0, originSrc: 'netease', pop: true },
    { id: 103, title: '两 难', artist: '加木', album: '两 难', dur: '2:58', sec: 178, tag: 'vip', cover: 2, originSrc: 'qq', pop: true },
    { id: 104, title: '一程山路', artist: '毛不易', album: '平凡的一天', dur: '4:12', sec: 252, tag: '', cover: 6, originSrc: 'qq', pop: true },
    { id: 105, title: '唯一', artist: '告五人', album: '运气来得若有似无', dur: '4:33', sec: 273, tag: 'vip', cover: 9, originSrc: 'netease', pop: false },
    { id: 106, title: '凄美地', artist: '郭顶', album: '飞行器的执行周期', dur: '4:03', sec: 243, tag: '', cover: 10, originSrc: 'netease', pop: false },
    { id: 107, title: '夜空中最亮的星', artist: '逃跑计划', album: '世界', dur: '4:12', sec: 252, tag: '', cover: 5, originSrc: 'kugou', pop: true },
    { id: 108, title: '百年孤独', artist: '邓紫棋', album: '启示录', dur: '3:56', sec: 236, tag: 'try', cover: 11, originSrc: 'qq', pop: false },
    { id: 109, title: '晚风心里吹', artist: '阿梨粤', album: '晚风心里吹', dur: '3:39', sec: 219, tag: '', cover: 7, originSrc: 'kugou', pop: false },
    { id: 110, title: 'Sea Of Stars', artist: 'Aether & Bloom', album: 'Blue Hour', dur: '3:48', sec: 228, tag: '', cover: 1, originSrc: 'netease', pop: false },
    { id: 111, title: '想去海边', artist: '夏日入侵企画', album: '想去海边', dur: '3:52', sec: 232, tag: '', cover: 8, originSrc: 'bodian', pop: false },
    { id: 112, title: '保留', artist: '郭顶', album: '飞行器的执行周期', dur: '5:01', sec: 301, tag: 'vip', cover: 3, originSrc: 'netease', pop: false },
];

export interface DemoLyricLine {
    t: string;
    sub: string;
    words: string[];
    w: number;
    e: number;
}

// 演示歌词时间轴（70 秒），与《晴天》真实歌词结构一致，由 Folia parserCore 解析为增强 LRC。
export const DEMO_LYRICS: DemoLyricLine[] = [
    { t: '故事的小黄花', sub: 'From the blooming yellow flowers of the story', words: ['故事', '的', '小黄花'], w: 1.5, e: 5.2 },
    { t: '从出生那年就飘着', sub: 'Floating since the year I was born', words: ['从', '出生', '那年', '就飘着'], w: 5.2, e: 9.6 },
    { t: '童年的荡秋千', sub: 'The swing of childhood', words: ['童年', '的', '荡秋千'], w: 9.6, e: 14.0 },
    { t: '随记忆一直晃到现在', sub: 'Swinging with memories until now', words: ['随', '记忆', '一直', '晃到', '现在'], w: 14.0, e: 19.4 },
    { t: 'Re So So Si Do Si La', sub: '', words: ['Re', 'So', 'So', 'Si', 'Do', 'Si', 'La'], w: 19.4, e: 24.0 },
    { t: 'So La Si Si Si Si La Si La So', sub: '', words: ['So', 'La', 'Si', 'Si', 'Si', 'Si', 'La', 'Si', 'La', 'So'], w: 24.0, e: 30.5 },
    { t: '吹着前奏望着天空', sub: 'Humming the prelude, gazing at the sky', words: ['吹着', '前奏', '望着', '天空'], w: 30.5, e: 35.8 },
    { t: '我想起花瓣试着掉落', sub: 'I remember petals trying to fall', words: ['我', '想起', '花瓣', '试着', '掉落'], w: 35.8, e: 40.8 },
    { t: '为你翘课的那一天', sub: 'The day I skipped class for you', words: ['为', '你', '翘课', '的', '那一天'], w: 40.8, e: 46.0 },
    { t: '花落的那一天', sub: 'The day the flowers fell', words: ['花落', '的', '那一天'], w: 46.0, e: 51.0 },
    { t: '教室的那一间', sub: 'That classroom', words: ['教室', '的', '那一间'], w: 51.0, e: 55.8 },
    { t: '我怎么看不见', sub: 'Why can I no longer see it', words: ['我', '怎么', '看不见'], w: 55.8, e: 60.2 },
    { t: '消失的下雨天', sub: 'The vanished rainy day', words: ['消失', '的', '下雨天'], w: 60.2, e: 64.8 },
    { t: '我好想再淋一遍', sub: 'I wish I could get drenched in it once more', words: ['我', '好想', '再', '淋一遍'], w: 64.8, e: 70.0 },
];

export const fmtTime = (sec: number): string => {
    const s = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
    const m = Math.floor(s / 60);
    return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

export const getPlaylistMeta = (pid: string): PickUpPlaylist & { sub?: string } => {
    const found = BASE_PLAYLISTS.find(p => p.id === pid);
    if (found) return found;
    const ch = CHART_DEFS.find(c => c.id === pid) as (PickUpPlaylist & { sub?: string }) | undefined;
    if (ch) return ch;
    if (pid.startsWith('ex-')) {
        const cat = pid.split('-')[1] || '精选';
        return { ...BASE_PLAYLISTS[3], id: pid, cover: 3, name: `${cat}精选歌单`, author: '音乐馆精选', tags: [cat, '精选'], desc: '精心筛选的优质曲目合集，适合单曲循环与慢慢品味。' };
    }
    if (pid.startsWith('search-')) {
        const kw = decodeURIComponent(pid.slice(7)) || '精选';
        return { ...BASE_PLAYLISTS[0], id: pid, name: `${kw} · 热门精选歌单`, author: '网易云歌单' };
    }
    return BASE_PLAYLISTS[0];
};

export const getPlaylistSongs = (pid: string): PickUpSong[] => {
    const offset = Array.from(pid).reduce((a, c) => a + c.charCodeAt(0), 0) % SONG_POOL.length;
    return SONG_POOL.map((_, i) => ({ ...SONG_POOL[(i + offset) % SONG_POOL.length] }));
};

export interface HomeProfile {
    greet: string;
    sub: string;
    tag: string;
    dailyTitle: string;
    dailySub: string;
    artLabel: string;
    artCi: number;
    rec: PickUpPlaylist[];
    chartNames: string[];
    newSongs: PickUpSong[];
    hotSongs: PickUpSong[];
}

export const getContentProfile = (platform: PlatformId | ''): HomeProfile => {
    if (!platform) {
        return {
            // §7.2 D26：未登录不展示任何引导类宣传副句
            greet: '下午好，今天想听点什么？',
            sub: '',
            tag: '今日精选 · 热门推荐',
            dailyTitle: '今日热门 30',
            dailySub: '大家都在听的热门单曲，点开即播',
            artLabel: '热门',
            artCi: 0,
            rec: BASE_PLAYLISTS,
            chartNames: CHART_DEFS.slice(0, 4).map(c => c.name),
            newSongs: SONG_POOL.slice(2, 8),
            hotSongs: SONG_POOL.slice(0, 6),
        };
    }
    const info = PLATFORMS[platform];
    return {
        greet: `${info.user}，下午好`,
        sub: info.homeTag,
        tag: `${info.dailyTitle} · 专属口味`,
        dailyTitle: info.dailyTitle,
        dailySub: info.dailySub,
        artLabel: info.dailyTitle.slice(0, 4),
        artCi: platform === 'qq' ? 3 : platform === 'kugou' ? 8 : 1,
        rec: BASE_PLAYLISTS.map((x, i) => ({ ...x, name: info.recNames[i] || x.name })),
        chartNames: info.chartNames,
        newSongs: SONG_POOL.slice(1, 7),
        hotSongs: SONG_POOL.slice(0, 6),
    };
};

export const buildMockSearchSongs = (kw: string, platform: PlatformId | '') => {
    const direct = SONG_POOL.filter(s => s.title.includes(kw) || s.artist.includes(kw));
    const base = direct.length >= 3 ? direct : [...direct, ...SONG_POOL.filter(s => !direct.includes(s))];
    const out: Array<PickUpSong & { pop: boolean }> = [];
    const seen: Array<{ title: string; artist: string; sec: number }> = [];
    const push = (s: PickUpSong, versionLabel: string, durSec: number, originSrc: PlatformId, preferUser: PlatformId | '', isOrig: boolean) => {
        const keyMatch = seen.some(x => x.title === s.title && x.artist === s.artist && Math.abs(x.sec - durSec) <= 2);
        if (keyMatch) return;
        seen.push({ title: s.title, artist: s.artist, sec: durSec });
        out.push({
            ...s,
            id: s.id + out.length * 1000,
            title: versionLabel || s.title,
            originSrc,
            playSrc: preferUser || '',
            tag: isOrig ? s.tag : '',
            sec: durSec,
            dur: `${Math.floor(durSec / 60)}:${String(durSec % 60).padStart(2, '0')}`,
            pop: isOrig,
            baseTitle: s.title,
        });
    };
    base.slice(0, 10).forEach((s, i) => {
        const userLoggedThis = platform === s.originSrc;
        const pref = userLoggedThis && s.tag === 'vip' ? s.originSrc : '';
        push(s, '', s.sec, s.originSrc, pref, true);
        if (i < 2) push(s, `${s.title} (Live)`, s.sec + 14, 'qq', '', false);
    });
    out.sort((a, b) => {
        if (a.baseTitle === b.baseTitle && a.artist === b.artist && a.pop !== b.pop) return b.pop ? 1 : -1;
        const av = platform && a.tag === 'vip' && (a.originSrc === platform || a.playSrc === platform) ? 1 : 0;
        const bv = platform && b.tag === 'vip' && (b.originSrc === platform || b.playSrc === platform) ? 1 : 0;
        if (av !== bv) return bv - av;
        return (b.pop ? 1 : 0) - (a.pop ? 1 : 0);
    });
    return out;
};
