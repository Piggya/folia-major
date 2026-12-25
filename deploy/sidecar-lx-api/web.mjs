// Folia 外部网页音源模块（协议 v1）：洛雪自定义源聚合通道（LX sidecar）
// 只向界面提供一个音源：lx —— 免登录，按 platformBestOrder 并发竞速返回可播直链。
// 该通道与「公共聚合（neteaseapi.gksm.store）」并列，作为匿名可播曲的另一条通道。
// 页面不展示技术性音源名：displayName / shortName 统一为「免费通道」。
// AGPL-3.0：本模块是 Folia 站点自部署的一部分，与 Folia 同许可；第三方 LX 脚本不随本模块分发，仅在服务端按清单调用。

export const foliaWebSource = 1;

export const manifest = {
  folium: 2,
  id: 'folia-lx-sources',
  name: 'Folia 洛雪自定义源聚合',
  version: '1.0.0',
  author: '站点维护者',
  description:
    '洛雪（LX Music）自定义源脚本服务端聚合通道：23 个实测可播脚本在服务端最小权限沙箱内运行，按平台最优顺序并发竞速返回可播直链；免登录，VIP/无版权如实提示。',
  sources: [
    {
      id: 'lx',
      name: { 'zh-CN': '免费通道', en: 'Free channel' },
      requires: ['search@1', 'songs@1', 'playback.audio@1', 'lyrics@1', 'auth@1'],
    },
  ],
};

export const locales = {
  'zh-CN': {
    name: { short: '免费通道', lx: '免费通道' },
    status: {
      restricted: '需会员',
      needLogin: '需登录',
      preview: '这一首只给到试听片段，完整版需会员；切到已登录的酷狗 / QQ / 网易云可听完整版。',
    },
  },
  en: {
    name: { short: 'Free channel', lx: 'Free channel' },
    status: {
      restricted: 'Members only',
      needLogin: 'Sign-in needed',
      preview: 'Only a preview clip is available; the full song needs a membership. Sign in to Kugou / QQ / NetEase to hear the whole song.',
    },
  },
};

export function createSource(env) {
  const apiBase = String((env && env.web && env.web.apiBase) || '').replace(/\/+$/, '');

  const url = (route, params = {}) => {
    const target = new URL(`${apiBase}${route}`, location.origin);
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== '') target.searchParams.set(key, String(value));
    }
    return target.toString();
  };

  const api = async (route, params) => {
    let response;
    try {
      response = await fetch(url(route, params), { headers: { Accept: 'application/json' } });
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
      throw env.error(body.error.code || 'unavailable', body.error.message || 'the request failed', { httpStatus: response.status });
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
    data: {
      provider: item.provider || '',
      restricted: Boolean(item.restricted),
      source: item.sourceLabel || '',
      attribution: item.attribution || '',
    },
  });

  const failureOf = (operation, error) => {
    const code = error && error.code;
    if (code === 'subscription-required') {
      return {
        case: 'subscription-required',
        message: '这首歌在免费通道的公开接口上要会员（VIP/付费）才能播。开通会员，或切到酷狗 / QQ / 网易云扫码登录后播放。',
        likelyCause: 'subscription',
      };
    }
    if (code === 'auth-required') {
      return {
        case: 'sign-in-needed',
        message: '免费通道没有这首歌的可播地址。切到酷狗 / QQ / 网易云扫码登录后可以播放。',
        likelyCause: 'sign-in',
        signedOut: true,
      };
    }
    if (code === 'preview-only') {
      return { case: 'preview-only', message: '免费通道只给到试听片段。切到已登录的酷狗 / QQ / 网易云可以听完整版。', likelyCause: 'subscription' };
    }
    if (code === 'network') return { case: 'unreachable', message: '免费通道暂时没有应答，过一会儿再试。' };
    if (code === 'unavailable') return { case: 'local-service-stopped', message: '免费通道后端没有运行或已关停。' };
    return null;
  };

  const guidanceImage = () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320">
  <rect width="320" height="320" rx="18" fill="#18181b" stroke="#3f3f46" stroke-width="2"/>
  <text x="160" y="120" text-anchor="middle" fill="#e4e4e7" font-size="20" font-family="sans-serif">免费通道</text>
  <text x="160" y="154" text-anchor="middle" fill="#a1a1aa" font-size="15" font-family="sans-serif">不需要账号，不用扫码</text>
  <text x="160" y="206" text-anchor="middle" fill="#a1a1aa" font-size="15" font-family="sans-serif">要完整版或会员曲？</text>
  <text x="160" y="234" text-anchor="middle" fill="#a1a1aa" font-size="15" font-family="sans-serif">请在左边选酷狗 / QQ / 网易云</text>
  <text x="160" y="262" text-anchor="middle" fill="#a1a1aa" font-size="15" font-family="sans-serif">用它们的 App 扫码登录</text>
</svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  };

  const capabilities = {
    'search@1': {
      access: 'anonymous',
      async searchSongs(query, limit, offset) {
        const body = await api('/search', { keyword: query, limit, offset });
        return { items: (body.items || []).map(toSong), total: body.total, hasMore: Boolean(body.hasMore) };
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
      get previewNotice() {
        return env.text('status.preview');
      },
      async getAudioSource(song, quality) {
        const body = await api('/audio', { id: song.id, quality });
        if (!body || !body.url) return null;
        return {
          url: body.url,
          mimeType: body.mimeType || 'audio/mpeg',
          quality: body.quality || 'standard',
          expiresAt: body.expiresAt,
          ...(body.preview === true ? { preview: true } : {}),
        };
      },
    },
    'lyrics@1': {
      access: 'anonymous',
      async getLyrics(song) {
        const body = await api('/lyric', { id: song.id });
        const text = body && body.lrc;
        if (!text) return null;
        return { main: { format: body.format || 'lrc', text } };
      },
    },
    'auth@1': {
      async getLoginStatus() {
        return null;
      },
      async logout() {},
      getLoginTexts() {
        return {
          title: '免费通道（免登录）',
          note: '这个音源不需要账号。左边选酷狗 / QQ / 网易云可以扫码登录，它们的会员曲才能整首播放。',
        };
      },
      async startLogin() {
        return `lx-${Date.now()}`;
      },
      async createQr() {
        return guidanceImage();
      },
      async checkLogin() {
        return { state: 'waiting' };
      },
      async cancelLogin() {},
      getLoginTtlMs() {
        return 600000;
      },
    },
  };

  let enabled = true;
  const lx = {
    id: 'lx',
    displayName: '免费通道',
    shortName: '免费通道',
    mark: { letter: '免', color: '#2f6f5e' },
    getAvailability() {
      return enabled ? { configured: true } : { configured: false, reason: 'not-configured', message: '免费通道已关闭' };
    },
    describeFailure: failureOf,
    capabilities,
  };

  fetch(url('/stats'), { headers: { Accept: 'application/json' } })
    .then((response) => response.json())
    .then((body) => {
      if (body && typeof body.enabled === 'boolean') enabled = body.enabled;
    })
    .catch(() => undefined);

  return [lx];
}
