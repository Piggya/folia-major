// Folia 外部网页音源模块（协议 v1）：波点音乐
//
// 后端是包装 npm 包 bodian-music-api（AGPL-3.0，Mintcolour 维护）的 sidecar，
// 搜索匿名可用；完整曲库与会员曲要扫码登录（凭据只存在本浏览器 localStorage，服务端零落盘）。
//
// AGPL-3.0：本模块是 Folia 站点自部署的一部分，与 Folia 同许可。

/** 接口版本：Folia 只加载它认识的版本。 */
export const foliaWebSource = 1;

/** 模组清单（与 sources/<id>/mod.json 同形）。 */
export const manifest = {
  folium: 2,
  id: 'folia-bodian-source',
  name: 'Folia 波点音源',
  version: '1.0.0',
  author: '站点维护者',
  description:
    '波点音乐音源：扫码登录、搜索、播放、歌词（逐行 + 逐字），歌单/专辑/歌手曲目。凭据只存本浏览器。',
  sources: [
    {
      id: 'bodian',
      name: { 'zh-CN': '波点音乐', en: 'Bodian Music' },
      requires: ['search@1', 'songs@1', 'playback.audio@1', 'lyrics@1', 'auth@1', 'catalog@1'],
    },
  ],
};

/** 语言表：模组自己的命名空间。 */
export const locales = {
  'zh-CN': {
    name: { short: '波点', lyrics: '波点音乐' },
    login: {
      title: '用波点音乐 App 扫码',
      note: '打开波点音乐 App，扫这个码登录',
    },
    status: {
      needLogin: '需登录',
      needMember: '需会员',
    },
  },
  en: {
    name: { short: 'Bodian', lyrics: 'Bodian Music' },
    login: {
      title: 'Scan with the Bodian Music app',
      note: 'Open the Bodian Music app and scan this code',
    },
    status: {
      needLogin: 'Sign-in needed',
      needMember: 'Members only',
    },
  },
};

/** 音源定义。 */
export function createSource(env) {
  const apiBase = String((env && env.web && env.web.apiBase) || '').replace(/\/+$/, '');

  const url = (route, params = {}) => {
    const target = new URL(`${apiBase}${route}`, location.origin);
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== '') target.searchParams.set(key, String(value));
    }
    return target.toString();
  };

  const LS_SESSION = 'online_provider:bodian:session';
  const LS_TOKEN = 'online_provider:bodian:token';
  const LS_UID = 'online_provider:bodian:uid';
  const LS_NICK = 'online_provider:bodian:nickname';
  const LS_CLIENT = 'bodian:client_id';

  const readSessionHeader = () => {
    try {
      const direct = localStorage.getItem(LS_SESSION);
      if (direct && direct.includes('token=')) return direct;
      const tokRaw = localStorage.getItem(LS_TOKEN) || '';
      let uid = localStorage.getItem(LS_UID) || '';
      let token = tokRaw;
      if (tokRaw.startsWith('{')) { const j = JSON.parse(tokRaw); uid = String(j.uid || uid); token = String(j.token || ''); }
      if (uid && token) return `uid=${uid}; token=${token}`;
    } catch {}
    return '';
  };
  const ensureClientId = () => {
    try {
      let c = localStorage.getItem(LS_CLIENT) || '';
      if (!c) { c = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36)); localStorage.setItem(LS_CLIENT, c); }
      return c;
    } catch { return ''; }
  };

  const api = async (route, params) => {
    const headers = { Accept: 'application/json', 'X-Bodian-Client-Id': ensureClientId() };
    const sess = readSessionHeader();
    if (sess) headers['X-Bodian-Session'] = sess;
    try {
      const nick = localStorage.getItem(LS_NICK);
      if (nick) headers['X-Bodian-Nickname'] = encodeURIComponent(nick);
    } catch {}
    let response;
    try {
      response = await fetch(url(route, params), { headers });
    } catch (cause) {
      throw env.error('network', 'the source backend did not answer', { cause });
    }
    let body = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    if (!body) throw env.error('invalid-response', 'the source backend answered something unreadable');
    if (body.error) {
      throw env.error(body.error.code || 'unavailable', body.error.message || 'the request failed', {
        httpStatus: response.status,
      });
    }
    return body;
  };

  const coverOf = (coverUrl) => (coverUrl ? `${apiBase}/cover?u=${encodeURIComponent(coverUrl)}` : undefined);

  const toSong = (item) => ({
    id: item.id,
    title: item.title || '',
    artists: (item.artists || []).map((artist) => ({ id: artist.id, name: artist.name })),
    album: item.album ? { id: item.album.id, name: item.album.name } : undefined,
    durationMs: item.durationMs || undefined,
    coverUrl: coverOf(item.coverUrl),
    data: { restricted: Boolean(item.restricted), preview: Boolean(item.preview) },
  });

  const failureOf = (operation, error) => {
    const code = error && error.code;
    if (code === 'auth-required') {
      return {
        case: 'sign-in-needed',
        message: '波点要扫码登录才能听这首歌。点「登录」，用波点音乐 App 扫码。',
        likelyCause: 'sign-in',
        signedOut: true,
      };
    }
    if (code === 'subscription-required') {
      return {
        case: 'subscription-required',
        message: '波点：这首歌要解锁付费才能播。登录有权益的账号，或切到酷狗 / QQ / 网易云。',
        likelyCause: 'subscription',
      };
    }
    if (code === 'region-restricted') {
      return { case: 'region-restricted', message: '波点只在中国大陆网络可用。', likelyCause: 'region' };
    }
    if (code === 'network') {
      return { case: 'unreachable', message: '波点的接口没有应答，过一会儿再试。' };
    }
    if (code === 'unavailable') {
      return { case: 'local-service-stopped', message: '音源后端没有运行或已关停。' };
    }
    return null;
  };

  const capabilities = {
    'search@1': {
      // 匿名也能搜。
      access: 'anonymous',
      async searchSongs(query, limit, offset) {
        const body = await api('/search', { keyword: query, limit, offset });
        return {
          items: (body.items || []).map(toSong),
          total: body.total,
          hasMore: Boolean(body.hasMore),
        };
      },
    },
    'songs@1': {
      access: 'anonymous',
      async getSong(id) {
        const body = await api('/song', { id });
        if (!body || !body.id) return null;
        return toSong(body);
      },
      getAvailability(song) {
        const data = (song && song.data) || {};
        if (data.restricted) return { state: 'unknown', reason: 'restricted', label: '需会员' };
        return { state: 'unknown' };
      },
    },
    'playback.audio@1': {
      audioQualityLevels: ['standard', 'high'],
      async getAudioSource(song, quality) {
        const body = await api('/audio', { id: song.id, quality });
        if (!body || !body.url) return null;
        return {
          url: body.url,
          mimeType: body.mimeType || 'audio/mpeg',
          quality: body.quality || 'standard',
          expiresAt: body.expiresAt,
          preview: Boolean(body.preview),
          clipStartMs: body.clipStartMs,
        };
      },
    },
    'lyrics@1': {
      access: 'anonymous',
      async getLyrics(song) {
        const body = await api('/lyric', { id: song.id });
        const result = {};
        if (body && body.lrc) result.main = { format: body.format || 'lrc', text: body.lrc };
        if (body && body.wordByWord) result.wordByWord = { format: 'awlrc', text: body.wordByWord };
        return Object.keys(result).length ? result : null;
      },
    },
    'auth@1': {
      async getLoginStatus() {
        if (!readSessionHeader()) return null;
        const body = await api('/login/status', {});
        if (!body || !body.linked || !body.name) return null;
        try { localStorage.setItem(LS_NICK, body.name); } catch {}
        return { id: body.id || body.name, nickname: body.name, avatarUrl: body.avatarUrl };
      },
      async logout() {
        try {
          localStorage.removeItem(LS_SESSION);
          localStorage.removeItem(LS_TOKEN);
          localStorage.removeItem(LS_UID);
          localStorage.removeItem(LS_NICK);
        } catch {}
      },
      getLoginTexts() {
        return {
          title: '用波点音乐 App 扫码',
          note: '打开波点音乐 App，扫这个码登录。登录凭据只保存在本浏览器 localStorage。',
        };
      },
      async startLogin() {
        const body = await api('/login/qr', {});
        if (!body || !body.key) throw env.error('unavailable', 'the QR code could not be created');
        return body.key;
      },
      async createQr(key) {
        const body = await api('/login/qr', { key });
        if (!body || !body.imageUrl) throw env.error('unavailable', 'the QR code could not be created');
        return body.imageUrl;
      },
      async checkLogin(key) {
        const body = await api('/login/qr/check', { key });
        const state = body && body.state;
        if (state === 'confirmed') {
          if (body.uid && body.token) {
            try {
              localStorage.setItem(LS_SESSION, `uid=${body.uid}; token=${body.token}`);
              localStorage.setItem(LS_TOKEN, String(body.token));
              localStorage.setItem(LS_UID, String(body.uid));
              if (body.user && body.user.nickname) localStorage.setItem(LS_NICK, String(body.user.nickname));
            } catch {}
          }
          return { state: 'confirmed' };
        }
        if (state === 'scanned') return { state: 'scanned' };
        if (state === 'expired') return { state: 'expired' };
        if (state === 'waiting') return { state: 'waiting' };
        return { state: 'error', message: '波点的登录状态没有读出来' };
      },
      async cancelLogin(key) {
        await api('/login/qr/cancel', { key });
      },
      getLoginTtlMs() {
        return 300000;
      },
    },
    'catalog@1': {
      async getPlaylistTracks(id, limit, offset) {
        const body = await api('/playlist/tracks', { id, limit, offset });
        return { items: (body.items || []).map(toSong), total: body.total, hasMore: Boolean(body.hasMore) };
      },
      async getPlaylistDetail(id) {
        const body = await api('/playlist/detail', { id });
        return body && body.id ? body : null;
      },
      async getAlbumTracks(id, limit, offset) {
        const body = await api('/album/tracks', { id, limit, offset });
        return { items: (body.items || []).map(toSong), total: body.total, hasMore: Boolean(body.hasMore) };
      },
      async getAlbumDetail(id) {
        const body = await api('/album/detail', { id });
        return body && body.id ? body : null;
      },
      async getArtistSongs(id, limit, offset) {
        const body = await api('/artist/songs', { id, limit, offset });
        return { items: (body.items || []).map(toSong), total: body.total, hasMore: Boolean(body.hasMore) };
      },
      async getArtistDetail(id) {
        const body = await api('/artist/detail', { id });
        return body && body.id ? body : null;
      },
    },
  };

  return {
    id: 'bodian',
    displayName: '波点音乐',
    shortName: '波点',
    mark: { letter: '波', color: '#3f6bbd' },
    describeFailure: failureOf,
    capabilities,
  };
}
