// 平台搜索与 ID 映射：把 (歌名, 歌手) 解析成 LX 脚本要求的本平台 ID
// 四个平台用各自公开搜索接口（全部免登录）：
//   kw 酷我：search.kuwo.cn/r.s                → DC_TARGETID (songmid)
//   kg 酷狗：mobilecdn.kugou.com/api/v3/search/song → hash
//   mg 咪咕：app.u.nf.migu.cn/.../search/v1.0  → copyrightId + songId(contentId)
//   wy 网易云：neteaseapi.gksm.store/cloudsearch → id
//   tx QQ：c.y.qq.com smartbox / musicu（匿名常被上游 2001 拒绝 → 如实返回 null，调用方跳过）
// 匹配规则：标题归一化相等（允许主标题一致且版本后缀一致），歌手互相包含；优先带「原唱」特征的条目。

import { fetchWithTimeout, normalizeTitle, sameArtist } from './core.mjs';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const TIMEOUT = 5000;

const clean = (text) =>
  String(text ?? '')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, '')
    .trim();

const splitArtists = (text) => clean(text).split(/[\/、,&，;；]/).map((s) => s.trim()).filter(Boolean);

// 2A（2026-12-25）：补齐 hip-hop/beat/变速/倍速/升降调/消音/剪辑/串烧/铃声/原版以外的改编后缀等版本标识
const VERSION_WORDS = /(live|现场|演唱会|伴奏|remix|dj|翻唱|cover|纯音乐|钢琴|吉他|治愈|童声|3d|环绕|全景|音效|片段|试听|demo|instrumental|karaoke|ktv|变速|倍速|加速|减速|慢放|降调|升调|变调|消音|串烧|剪辑|铃声|hip-?hop|嘻哈|说唱|beat|卡点|歌词版|纯享版|完整版)/i;

/** 标题相似度：0 完全相同（或仅含署名类括号）；>1 含不同版本词；-1 不匹配 */
function titleScore(candidateTitle, targetTitle) {
  const a = normalizeTitle(candidateTitle);
  const b = normalizeTitle(targetTitle);
  if (!a || !b) return -1;
  if (a === b) return 0;
  const strip = (t) => normalizeTitle(String(t)
    .replace(/[（(\[【][^）)\]】]*[）)\]】]/g, (full, m) => {
      const inner = String(full).replace(/^[（(\[【]|[）)\]】]$/g, '');
      // 署名括号剥掉，改编/版本括号保留内部文字参与主标题比对
      return /^(原唱|原唱者)/.test(inner) || (!versionHit(inner) && /^[\u4e00-\u9fa5A-Za-z0-9·.\s]{1,20}$/.test(inner) && !/版|翻|唱/.test(inner)) ? '' : inner;
    }));
  const sa = strip(candidateTitle);
  const sb = strip(targetTitle);
  if (sa && sb && sa === sb) return 0;
  if (sa && sb) {
    const va = versionHit(candidateTitle);
    const vb = versionHit(targetTitle);
    // 任一方多出版本词或版本词不一致，直接判不同版本（score 3，不会被 pickBest 选中）
    if (va !== vb) return 3;
    return va && vb ? 1 : 3;
  }
  return -1;
}

const versionHit = (t) => VERSION_WORDS.test(String(t || ''));

function pickBest(candidates, { title, artist, durationMs }) {
  let best = null;
  let restrictedExact = null;
  const targetDur = Number(durationMs) || 0;
  for (const item of candidates) {
    const score = titleScore(item.title, title);
    if (score < 0 || score > 1) continue;
    if (artist) {
      // 歌手匹配需排除「周杰伦.」装饰后缀假账号：先剥首尾空白与大小写比较精确成员，或同主歌手包含但长度差 <=3
      const normA = (x) => String(x || '').toLowerCase().replace(/\s+/g, '').trim();
      const targetFirst = normA(String(artist).split(/[\/、,&，;；]/)[0]);
      const okArtist = splitArtists(item.artist).some((a) => {
        const ia = normA(a);
        return ia && targetFirst && (ia === targetFirst || ((ia.includes(targetFirst) || targetFirst.includes(ia)) && Math.abs(ia.length - targetFirst.length) <= 2 && !/[.…。·]$/.test(String(a).trim())));
      });
      if (!okArtist) continue;
    }
    // 时长硬门槛（2A）：目标时长已知时，候选时长与目标相差 > max(4.5s, 目标时长*3%) 一律直接淘汰，
    // 杜绝把 116s 短版或 209s 3D 环绕版当成 215s 原唱（原逻辑 diff>30s 只加 2 分，照样会选中替身）。
    const itemDur = Number(item.durationMs) || 0;
    if (targetDur > 0 && itemDur > 0) {
      const maxDiff = Math.max(4500, targetDur * 0.03);
      if (Math.abs(itemDur - targetDur) > maxDiff) continue;
    }
    if (item.restricted) {
      if (!restrictedExact) restrictedExact = item;
      continue;
    }
    let total = score * 10;
    if (artist) total -= 8;
    if (targetDur && itemDur) {
      const diff = Math.abs(itemDur - targetDur);
      total += diff / 1000; // 时长越接近越优先
      if (diff <= 3000) total -= 3;
    }
    if (!best || total < best.total) best = { ...item, total };
  }
  if (best) return best;
  // 受限原版兜底同样要求已过上方时长硬门槛（在循环内筛过 duration 后才记入 restrictedExact）
  return restrictedExact ? { ...restrictedExact, restrictedOnly: true } : null;
}

/* ----------------------------------------------------------- 各平台搜索 */

async function searchKw(keyword) {
  const url = new URL('http://search.kuwo.cn/r.s');
  url.searchParams.set('client', 'kt');
  url.searchParams.set('all', keyword);
  url.searchParams.set('pn', '0');
  url.searchParams.set('rn', '10');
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
  const body = await fetchWithTimeout(url.toString(), { timeoutMs: TIMEOUT, headers: { 'User-Agent': UA } });
  const list = Array.isArray(body?.abslist) ? body.abslist : [];
  return list.filter((it) => it && it.DC_TARGETID).map((it) => {
    const fee = it.payInfo?.feeType || {};
    const restricted = fee.song === '1' || fee.vip === '1' || it.payInfo?.listen_fragment === '1';
    return {
      id: String(it.DC_TARGETID),
      title: clean(it.SONGNAME),
      artist: clean(it.ARTIST),
      album: clean(it.ALBUM),
      durationMs: Number(it.DURATION) > 0 ? Number(it.DURATION) * 1000 : undefined,
      restricted,
      raw: it,
    };
  });
}

async function searchKg(keyword) {
  const url = new URL('http://mobilecdn.kugou.com/api/v3/search/song');
  url.searchParams.set('format', 'json');
  url.searchParams.set('page', '1');
  url.searchParams.set('pagesize', '10');
  url.searchParams.set('showtype', '1');
  url.searchParams.set('keyword', keyword);
  const body = await fetchWithTimeout(url.toString(), { timeoutMs: TIMEOUT, headers: { 'User-Agent': UA } });
  const list = Array.isArray(body?.data?.info) ? body.data.info : [];
  return list.filter((it) => it && it.hash).map((it) => ({
    id: String(it.hash),
    // 酷狗移动端 songname 已含后缀，若未含则用 filename / trans_param.songname_suffix 补齐，防止 3D 环绕版顶着无后缀歌名混入
    title: (() => {
      const base = clean(it.songname) || clean(String(it.filename || '').split(' - ').slice(1).join(' - '));
      const suffix = clean(String(it.trans_param?.songname_suffix || it.othername_original || '').trim());
      return suffix && base && !base.includes(suffix) ? `${base} ${suffix}` : (base || clean(it.filename));
    })(),
    artist: clean(it.singername),
    album: clean(it.album_name),
    durationMs: Number(it.duration) > 0 ? Number(it.duration) * 1000 : undefined,
    restricted: Number(it.privilege) >= 10,
    raw: it,
  }));
}

async function searchMg(keyword) {
  const url = new URL('https://app.u.nf.migu.cn/pc/resource/song/item/search/v1.0');
  url.searchParams.set('text', keyword);
  url.searchParams.set('pageNo', '1');
  url.searchParams.set('pageSize', '10');
  const body = await fetchWithTimeout(url.toString(), { timeoutMs: TIMEOUT, headers: { 'User-Agent': UA, channel: '014000D' } });
  const list = Array.isArray(body) ? body : (Array.isArray(body?.data) ? body.data : []);
  return list.filter((it) => it && (it.copyrightId || it.songId || it.contentId)).map((it) => {
    const tags = Array.isArray(it.showTags) ? it.showTags : [];
    return {
      id: String(it.songId || it.contentId || it.copyrightId),
      title: clean(it.songName),
      artist: (Array.isArray(it.singerList) ? it.singerList : []).map((s) => clean(s.name)).filter(Boolean).join('/'),
      album: clean(it.album),
      durationMs: Number(it.duration) > 0 ? Number(it.duration) * 1000 : undefined,
      restricted: tags.some((t) => String(t).toLowerCase().includes('vip')),
      raw: it,
    };
  });
}

async function searchWy(keyword) {
  const base = process.env.LX_WY_SEARCH_BASE || 'https://neteaseapi.gksm.store';
  const url = new URL(`${base}/cloudsearch`);
  url.searchParams.set('keywords', keyword);
  url.searchParams.set('limit', '10');
  const body = await fetchWithTimeout(url.toString(), { timeoutMs: TIMEOUT, headers: { 'User-Agent': UA } });
  const list = body?.result?.songs;
  if (!Array.isArray(list)) return [];
  return list.filter((it) => it && it.id).map((it) => ({
    id: String(it.id),
    title: clean(it.name),
    artist: (Array.isArray(it.ar) ? it.ar : []).map((a) => clean(a.name)).filter(Boolean).join('/'),
    album: clean(it.al?.name),
    durationMs: Number(it.dt) || undefined,
    restricted: Number(it.fee) === 1 || Number(it.privilege?.st) < 0,
    raw: it,
  }));
}

async function searchTx(keyword) {
  // 匿名 smartbox：上游常以 2001 拒绝（带会话才不限），失败如实返回空
  const url = new URL('https://c.y.qq.com/splcloud/fcgi-bin/smartbox_new.fcg');
  url.searchParams.set('key', keyword);
  url.searchParams.set('format', 'json');
  url.searchParams.set('inCharset', 'utf-8');
  url.searchParams.set('outCharset', 'utf-8');
  url.searchParams.set('g_tk', '5381');
  url.searchParams.set('hostUin', '0');
  url.searchParams.set('uin', '0');
  url.searchParams.set('needNewCode', '0');
  url.searchParams.set('platform', 'yqq.json');
  const body = await fetchWithTimeout(url.toString(), { timeoutMs: TIMEOUT, headers: { 'User-Agent': UA, Referer: 'https://y.qq.com/' } });
  if (Number(body?.code) !== 0) {
    const error = new Error(`qq smartbox code=${body?.code}`);
    error.kind = 'restricted';
    throw error;
  }
  const list = Array.isArray(body?.data?.song?.itemlist) ? body.data.song.itemlist : [];
  return list.filter((it) => it && it.mid).map((it) => ({
    id: String(it.mid),
    songId: it.id ? String(it.id) : '',
    title: clean(it.name),
    artist: clean(it.singer),
    album: '',
    durationMs: undefined,
    restricted: false,
    raw: it,
  }));
}

const SEARCHERS = { kw: searchKw, kg: searchKg, mg: searchMg, wy: searchWy, tx: searchTx };

/**
 * 把歌曲解析成目标平台 ID。返回 { id, extra, title, artist, album, durationMs, restricted, candidate } 或 null。
 * target: { title, artist, album, durationMs }
 */
export async function mapToPlatform(platform, target) {
  const searcher = SEARCHERS[platform];
  if (!searcher) return null;
  const title = String(target?.title || '').trim();
  if (!title) return null;
  const artist = String(target?.artist || '').split(/[\/、,&，;；]/)[0].trim();
  const keyword = artist ? `${title} ${artist}` : title;
  const candidates = await searcher(keyword);
  const best = pickBest(candidates, { title, artist, durationMs: target?.durationMs });
  if (!best) return null;
  return best;
}

/** 把映射结果拼成脚本要的 musicInfo（洛雪字段习惯） */
export function buildMusicInfo(platform, target, mapped) {
  const info = {
    name: mapped.title || target.title,
    title: mapped.title || target.title,
    singer: mapped.artist || target.artist || '',
    artist: mapped.artist || target.artist || '',
    albumName: mapped.album || target.album || '',
    album: mapped.album || target.album || '',
    interval: target.interval || '',
    source: platform,
  };
  if (platform === 'kw') {
    info.songmid = mapped.id;
    info.rid = mapped.id;
    info.id = mapped.id;
  } else if (platform === 'kg') {
    info.hash = String(mapped.id).toUpperCase();
    info.songmid = info.hash;
    info.id = info.hash;
    const raw = mapped.raw || {};
    if (raw.sqhash) info.sqhash = raw.sqhash;
    if (raw['320hash']) info.hash320 = raw['320hash'];
    if (raw.album_id) info.albumId = String(raw.album_id);
  } else if (platform === 'tx') {
    info.songmid = mapped.id;
    info.id = mapped.songId || mapped.id;
    info.songId = mapped.songId || mapped.id;
    info.strMediaMid = mapped.id;
  } else if (platform === 'wy') {
    info.songmid = mapped.id;
    info.id = mapped.id;
  } else if (platform === 'mg') {
    const raw = mapped.raw || {};
    info.copyrightId = String(raw.copyrightId || '');
    info.songmid = mapped.id;
    info.id = mapped.id;
    info.contentId = String(raw.contentId || mapped.id);
  }
  return info;
}
