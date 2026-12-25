// Folia 匿名兜底音源 sidecar —— 三家公开接口（酷狗移动端 / 酷我 / 咪咕）
// 调用链来自调研报告 2.1 A/B/C 节与 TrackFerry internal/online 的实现。
// 全部是公开接口，不需要任何账号、cookie 或 token。

import { fetchWithTimeout, toHttps } from './core.mjs';

const TEXT_TIMEOUT = 6000;

const clean = (text) =>
  String(text ?? '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;/g, "'")
    .trim();

const splitArtists = (text) =>
  clean(text)
    .split(/[\/、,&，;；]/)
    .map((part) => part.trim())
    .filter(Boolean);

const secondsToMs = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 1000) : undefined;
};

/* ------------------------------------------------------------------ 酷狗 */

const KUGOU_SEARCH = 'http://mobilecdn.kugou.com/api/v3/search/song';
const KUGOU_PLAY = 'http://m.kugou.com/app/i/getSongInfo.php';
const KUGOU_LYRIC_SEARCH = 'http://krcs.kugou.com/search';
const KUGOU_LYRIC_DOWNLOAD = 'http://lyrics.kugou.com/download';

const kugou = {
  id: 'kugou',
  label: '酷狗移动端',
  async search({ keyword, limit, offset, page }) {
    const url = new URL(KUGOU_SEARCH);
    url.searchParams.set('format', 'json');
    url.searchParams.set('page', String(page + 1));
    url.searchParams.set('pagesize', String(Math.min(30, limit)));
    url.searchParams.set('showtype', '1');
    url.searchParams.set('keyword', keyword);
    const body = await fetchWithTimeout(url.toString(), { timeoutMs: TEXT_TIMEOUT });
    const list = Array.isArray(body?.data?.info) ? body.data.info : [];
    return list
      .filter((item) => item && item.hash)
      .map((item) => ({
        provider: 'kugou',
        pid: String(item.hash),
        extra: { albumId: item.album_id ? String(item.album_id) : '', name: clean(item.songname) },
        title: clean(item.songname),
        artist: clean(item.singername),
        album: clean(item.album_name),
        durationMs: secondsToMs(item.duration),
        cover: clean(String(item.trans_param?.union_cover || '').replace('{size}', '480')),
        // privilege: 0 = 用户上传, 8 = 已授权, 10 = 需付费
        restricted: Number(item.privilege) >= 10,
        sourceLabel: '酷狗移动端',
      }));
  },
  async audio(song, quality) {
    const url = new URL(KUGOU_PLAY);
    url.searchParams.set('cmd', 'playInfo');
    url.searchParams.set('hash', song.pid);
    const body = await fetchWithTimeout(url.toString(), {
      timeoutMs: TEXT_TIMEOUT,
      headers: { Referer: 'http://m.kugou.com/' },
    });
    if (!body?.url) {
      // privilege>=10 才是「要会员/付费」；平台找不到这首歌（errcode 30001 / data not found）时
      // 不该说成要会员，那属于「公开接口没有这首歌」，宿主那边是「需要登录」那一类。
      const privileged = Number(body?.privilege) >= 10;
      const error = new Error(privileged ? 'restricted' : 'no-audio');
      error.kind = privileged ? 'restricted' : 'no-audio';
      throw error;
    }
    const seconds = Number(body?.timeLength || 0);
    if (seconds > 0 && song.durationMs && seconds * 1000 < song.durationMs * 0.6) {
      const error = new Error('preview');
      error.kind = 'preview';
      throw error;
    }
    return { url: toHttps(body.url), quality: quality === 'high' ? 'high' : 'standard' };
  },
  async lyric(song) {
    const search = new URL(KUGOU_LYRIC_SEARCH);
    search.searchParams.set('ver', '1');
    search.searchParams.set('man', 'yes');
    search.searchParams.set('client', 'pc');
    search.searchParams.set('keyword', song.title);
    search.searchParams.set('duration', '-1');
    search.searchParams.set('hash', song.pid);
    if (song.extra?.albumId) search.searchParams.set('album_id', song.extra.albumId);
    const found = await fetchWithTimeout(search.toString(), { timeoutMs: TEXT_TIMEOUT });
    const candidate = Array.isArray(found?.candidates) ? found.candidates[0] : null;
    if (!candidate?.accesskey) return null;
    const download = new URL(KUGOU_LYRIC_DOWNLOAD);
    download.searchParams.set('ver', '1');
    download.searchParams.set('client', 'pc');
    download.searchParams.set('fmt', 'lrc');
    download.searchParams.set('charset', 'utf8');
    download.searchParams.set('accesskey', candidate.accesskey);
    download.searchParams.set('id', candidate.id);
    download.searchParams.set('audio_id', candidate.audio_id || song.pid);
    const body = await fetchWithTimeout(download.toString(), {
      timeoutMs: TEXT_TIMEOUT,
      headers: { Referer: 'http://krcs.kugou.com/' },
    });
    if (!body?.content) return null;
    return decodeLyric(body.content, body.fmt);
  },
};

/* ------------------------------------------------------------------ 酷我 */

const KUWO_SEARCH = 'http://search.kuwo.cn/r.s';
const KUWO_PLAY = 'https://mobi.kuwo.cn/mobi.s';
const KUWO_LYRIC = 'http://kuwo.cn/openapi/v1/www/lyric/getlyric';

const kuwo = {
  id: 'kuwo',
  label: '酷我音乐',
  async search({ keyword, limit, offset, page }) {
    const url = new URL(KUWO_SEARCH);
    url.searchParams.set('client', 'kt');
    url.searchParams.set('all', keyword);
    url.searchParams.set('pn', String(page)); // 酷我的分页从 0 起
    url.searchParams.set('rn', String(Math.min(30, limit)));
    url.searchParams.set('ver', 'kwplayer_ar_9.2.2.1');
    url.searchParams.set('vipver', '1');
    url.searchParams.set('show_copyright_off', '1');
    url.searchParams.set('newver', '1');
    url.searchParams.set('ft', 'music');
    url.searchParams.set('cluster', '0');
    url.searchParams.set('strategy', '2012');
    url.searchParams.set('encoding', 'utf8');
    url.searchParams.set('rformat', 'json');
    url.searchParams.set('vermerge', '1');
    url.searchParams.set('mobi', '1');
    url.searchParams.set('issubtitle', '1');
    const body = await fetchWithTimeout(url.toString(), { timeoutMs: TEXT_TIMEOUT });
    const list = Array.isArray(body?.abslist) ? body.abslist : [];
    return list
      .filter((item) => item && item.DC_TARGETID)
      .map((item) => {
        const fee = item.payInfo?.feeType || {};
        const restricted =
          fee.song === '1' ||
          fee.vip === '1' ||
          fee.album === '1' ||
          item.payInfo?.cannotOnlinePlay === '1' ||
          item.payInfo?.listen_fragment === '1';
        return {
          provider: 'kuwo',
          pid: String(item.DC_TARGETID),
          extra: {},
          title: clean(item.SONGNAME),
          artist: clean(item.ARTIST),
          album: clean(item.ALBUM),
          durationMs: secondsToMs(item.DURATION),
          cover: kuwoCover(item.web_albumpic_short),
          restricted,
          sourceLabel: '酷我音乐',
        };
      });
  },
  async audio(song, quality) {
    const url = new URL(KUWO_PLAY);
    url.searchParams.set('f', 'web');
    url.searchParams.set('source', 'kwplayer_ar_9.2.2.1');
    url.searchParams.set('type', 'convert_url_with_sign');
    url.searchParams.set('rid', song.pid);
    url.searchParams.set('br', quality === 'high' ? '320kmp3' : '128kmp3');
    const body = await fetchWithTimeout(url.toString(), { timeoutMs: TEXT_TIMEOUT });
    if (!body?.data?.url) {
      const error = new Error('no-audio');
      error.kind = 'no-audio';
      throw error;
    }
    // 付费歌会回一个别的 id 的 11 秒公告
    if (body.data.rid && String(body.data.rid) !== song.pid) {
      const error = new Error('restricted');
      error.kind = 'restricted';
      throw error;
    }
    const seconds = Number(body.data.duration || 0);
    if (seconds > 0 && song.durationMs && seconds * 1000 < song.durationMs * 0.6) {
      const error = new Error('preview');
      error.kind = 'preview';
      throw error;
    }
    return { url: toHttps(body.data.url), quality: quality === 'high' ? 'high' : 'standard' };
  },
  async lyric(song) {
    const url = new URL(KUWO_LYRIC);
    url.searchParams.set('musicId', song.pid);
    const body = await fetchWithTimeout(url.toString(), { timeoutMs: TEXT_TIMEOUT });
    const lines = Array.isArray(body?.data?.lrclist) ? body.data.lrclist : [];
    if (!lines.length) return null;
    const text = lines
      .map((line) => {
        const seconds = Number(line.time);
        if (!Number.isFinite(seconds)) return null;
        const minutes = Math.floor(seconds / 60);
        const rest = seconds - minutes * 60;
        const stamp = `[${String(minutes).padStart(2, '0')}:${rest.toFixed(2).padStart(5, '0')}]`;
        const content = clean(line.lineLyric);
        return content ? `${stamp}${content}` : null;
      })
      .filter(Boolean)
      .join('\n');
    return text ? { format: 'lrc', text } : null;
  },
};

function kuwoCover(short) {
  const value = String(short || '');
  if (!value) return '';
  const index = value.indexOf('/');
  const rest = index >= 0 ? value.slice(index + 1) : value;
  return rest ? `https://img1.kuwo.cn/star/albumcover/500/${rest}` : '';
}

/* ------------------------------------------------------------------ 咪咕 */

const MIGU_SEARCH = 'https://app.u.nf.migu.cn/pc/resource/song/item/search/v1.0';
const MIGU_PLAY = 'https://app.c.nf.migu.cn/MIGUM3.0/strategy/pc/listen/v1.0';
const MIGU_HEADERS = { channel: '014000D' };

const migu = {
  id: 'migu',
  label: '咪咕音乐',
  async search({ keyword, limit, offset, page }) {
    const url = new URL(MIGU_SEARCH);
    url.searchParams.set('text', keyword);
    url.searchParams.set('pageNo', String(page + 1));
    url.searchParams.set('pageSize', String(Math.min(30, limit)));
    const body = await fetchWithTimeout(url.toString(), { timeoutMs: TEXT_TIMEOUT, headers: MIGU_HEADERS });
    const list = Array.isArray(body) ? body : [];
    return list
      .filter((item) => item && item.contentId)
      .map((item) => {
        const tags = Array.isArray(item.showTags) ? item.showTags : [];
        const restricted = tags.some((tag) => String(tag).toLowerCase().includes('vip') || tag === 'pay');
        return {
          provider: 'migu',
          pid: String(item.contentId),
          extra: { copyrightId: item.copyrightId ? String(item.copyrightId) : '', lrcUrl: miguArt(item.lrcUrl) },
          title: clean(item.songName),
          artist: (Array.isArray(item.singerList) ? item.singerList : []).map((s) => clean(s.name)).filter(Boolean).join('/'),
          album: clean(item.album),
          durationMs: secondsToMs(item.duration),
          cover: miguArt(item.img3, item.img2, item.img1),
          restricted,
          sourceLabel: '咪咕音乐',
        };
      });
  },
  async audio(song, quality) {
    const url = new URL(MIGU_PLAY);
    url.searchParams.set('scene', '');
    url.searchParams.set('netType', '01');
    url.searchParams.set('resourceType', '2');
    url.searchParams.set('copyrightId', song.extra?.copyrightId || '');
    url.searchParams.set('contentId', song.pid);
    url.searchParams.set('toneFlag', quality === 'high' ? 'HQ' : 'PQ');
    const body = await fetchWithTimeout(url.toString(), { timeoutMs: TEXT_TIMEOUT, headers: MIGU_HEADERS });
    if (!body?.data?.url) {
      const restricted = Boolean(body?.data?.cannotCode);
      const error = new Error(restricted ? 'restricted' : 'no-audio');
      error.kind = restricted ? 'restricted' : 'no-audio';
      throw error;
    }
    return { url: toHttps(body.data.url), quality: quality === 'high' ? 'high' : 'standard' };
  },
  async lyric(song) {
    const url = song.extra?.lrcUrl;
    if (!url) return null;
    const response = await fetchWithTimeout(url, { timeoutMs: TEXT_TIMEOUT, raw: true });
    const text = await response.text();
    return text && text.includes('[') ? { format: 'lrc', text } : null;
  },
};

function miguArt(...paths) {
  for (const value of paths) {
    if (!value) continue;
    if (String(value).startsWith('//')) return `https:${value}`;
    if (String(value).startsWith('/')) return `https://d.musicapp.migu.cn${value}`;
    return String(value);
  }
  return '';
}

/* ---------------------------------------------------------- 歌词解码 */

/** 酷狗的 content 是 base64；少数情况下直接给明文，两种都认。 */
function decodeLyric(content, fmt) {
  const raw = String(content);
  if (/^\s*\[/.test(raw)) return { format: 'lrc', text: raw };
  try {
    const decoded = Buffer.from(raw, 'base64').toString('utf8');
    if (decoded && decoded.includes('[')) return { format: fmt === 'krc' ? 'lrc' : 'lrc', text: decoded };
  } catch {
    /* 落到下面 */
  }
  return raw ? { format: 'lrc', text: raw } : null;
}

/* ------------------------------------------------------------- 导出 */

export const PROVIDERS = { kugou, kuwo, migu };
export const PROVIDER_ORDER = ['kugou', 'kuwo', 'migu'];
export { splitArtists };
