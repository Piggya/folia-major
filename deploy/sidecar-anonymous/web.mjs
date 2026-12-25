// Folia 外部网页音源模块（协议 v1，docs/folium/web-sources.md）
//
// 部署者提供的自包含 ES 模块：网页版按 FOLIA_EXTRA_SOURCES 的配置 import() 它，
// 它交回音源定义，网页像注册自带平台一样注册它。
//
// 本模块只向界面提供一个音源：
//   aggregate —— 公共聚合 API（网易云 API Enhanced 公共镜像 https://neteaseapi.gksm.store），默认选中；
//                上游不可用时如实返回空结果。页面上的来源标签直接写新上游地址（2026-12-24 改接）。
// 匿名兜底（酷狗移动端 / 酷我 / 咪咕三家公开接口并联）保留在 sidecar 内部作为取流兜底，
// 不再作为界面上的可选音源行 / 搜索页签露出（2026-12-23 界面调整）。
//
// 来源标签：显示名 / 每首歌的 data.source 与 attribution 均为「公共聚合 API（neteaseapi.gksm.store）」。
// AGPL-3.0：本模块是 Folia 站点自部署的一部分，与 Folia 同许可。

/** 接口版本：Folia 只加载它认识的版本。 */
export const foliaWebSource = 1;

/** 模组清单（与 sources/<id>/mod.json 同形）。 */
export const manifest = {
  folium: 2,
  id: 'folia-anonymous-sources',
  name: 'Folia 公共聚合音源',
  version: '1.0.1',
  author: '站点维护者',
  description:
    '公共聚合 API 音源：网易云 API Enhanced 公共镜像 neteaseapi.gksm.store（仅网易云；VIP 曲如实提示需会员）；匿名兜底三家并联保留在 sidecar 内部作取流兜底，不单独在界面露出。',
  sources: [
    {
      id: 'aggregate',
      name: { 'zh-CN': '公共聚合 API（neteaseapi.gksm.store）', en: 'Public aggregate API (neteaseapi.gksm.store)' },
      requires: ['search@1', 'songs@1', 'playback.audio@1', 'lyrics@1', 'auth@1'],
    },
  ],
};

/** 语言表：模组自己的命名空间。 */
export const locales = {
  'zh-CN': {
    name: {
      short: '公共聚合',
      lyrics: '公共聚合（neteaseapi.gksm.store）',
      aggregate: '公共聚合（neteaseapi.gksm.store）',
    },
    status: {
      restricted: '需会员',
      needLogin: '需登录',
      aggregateOff: '公共聚合 API 已关闭（FALLBACK_AGG_ENABLED=false）',
      preview: '公共聚合接口只给试听片段（约 20–35 秒），完整版需会员；切到已登录的酷狗 / QQ / 网易云可听完整版。',
    },
  },
  en: {
    name: {
      short: 'Public aggregate',
      lyrics: 'Public aggregate (neteaseapi.gksm.store)',
      aggregate: 'Public aggregate (neteaseapi.gksm.store)',
    },
    status: {
      restricted: 'Members only',
      needLogin: 'Sign-in needed',
      aggregateOff: 'The public aggregate API is off (FALLBACK_AGG_ENABLED=false)',
      preview: 'The public aggregate API only offers a preview clip (about 20–35 s); the full song needs a membership. Sign in to Kugou / QQ / NetEase to hear the whole song.',
    },
  },
};

/** 音源定义。 */
export function createSource(env) {
  const apiBase = String((env && env.web && env.web.apiBase) || '').replace(/\/+$/, '');
  let aggregateEnabled = true;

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
      throw env.error(body.error.code || 'unavailable', body.error.message || 'the request failed', {
        httpStatus: response.status,
      });
    }
    return body;
  };

  /** 封面走同源中转：https 页面不能放 http 音轨/图，有些图床证书也是坏的。 */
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
        message: '这首歌在平台的公开接口上要会员（VIP/付费）才能播。开通会员，或切到酷狗 / QQ / 网易云扫码登录后播放。',
        likelyCause: 'subscription',
      };
    }
    if (code === 'auth-required') {
      return {
        case: 'sign-in-needed',
        message: '公共聚合接口（neteaseapi.gksm.store）没有这首歌的可播地址。切到酷狗 / QQ / 网易云扫码登录后可以播放。',
        likelyCause: 'sign-in',
        signedOut: true,
      };
    }
    if (code === 'preview-only') {
      return {
        case: 'preview-only',
        message: '公共聚合接口只给试听片段（约 20–35 秒）。切到已登录的酷狗 / QQ / 网易云可以听完整版。',
        likelyCause: 'subscription',
      };
    }
    if (code === 'network') {
      return { case: 'unreachable', message: '平台的公开接口没有应答，过一会儿再试。' };
    }
    if (code === 'unavailable') {
      return { case: 'local-service-stopped', message: '音源后端没有运行或已关停。' };
    }
    return null;
  };

  /** 登录窗口里给这个音源的图：它不需要账号，指向真正能扫码的平台。 */
  const guidanceImage = () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320">
  <rect width="320" height="320" rx="18" fill="#18181b" stroke="#3f3f46" stroke-width="2"/>
  <text x="160" y="120" text-anchor="middle" fill="#e4e4e7" font-size="20" font-family="sans-serif">公共聚合 API</text>
  <text x="160" y="154" text-anchor="middle" fill="#a1a1aa" font-size="15" font-family="sans-serif">不需要账号，不用扫码</text>
  <text x="160" y="206" text-anchor="middle" fill="#a1a1aa" font-size="15" font-family="sans-serif">要完整版或会员曲？</text>
  <text x="160" y="234" text-anchor="middle" fill="#a1a1aa" font-size="15" font-family="sans-serif">请在左边选酷狗 / QQ / 网易云</text>
  <text x="160" y="262" text-anchor="middle" fill="#a1a1aa" font-size="15" font-family="sans-serif">用它们的 App 扫码登录</text>
</svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  };

  const capabilities = (sourceId) => ({
    'search@1': {
      access: 'anonymous',
      async searchSongs(query, limit, offset) {
        const body = await api('/search', {
          keyword: query,
          limit,
          offset,
          prefer: sourceId === 'aggregate' ? 'aggregate' : '',
        });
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
      /** 搜索时就知道这首歌要会员：标出来，UI 说「需会员」而不是报错。 */
      getAvailability(song) {
        const data = (song && song.data) || {};
        if (data.restricted) {
          return { state: 'unknown', reason: 'restricted', label: '需会员' };
        }
        return { state: 'unknown' };
      },
    },
    'playback.audio@1': {
      audioQualityLevels: ['standard', 'high'],
      /** 试听片段播放时的说明（宿主在开始播 preview 音频时显示）。 */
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
          // 上游 freeTrialInfo 非空：只给试听片段（实测 20–35 秒），照实标 preview，由宿主提示「仅可试听」。
          ...(body.preview === true ? { preview: true } : {}),
          ...(body.preview === true && Number.isFinite(Number(body.clipStartMs)) ? { clipStartMs: Number(body.clipStartMs) } : {}),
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
      /** 匿名源不需要账号。 */
      async getLoginStatus() {
        return null;
      },
      async logout() {},
      /** 登录窗口里的说法：这个音源不用账号。 */
      getLoginTexts() {
        return {
          title: '公共聚合 API（neteaseapi.gksm.store · 免登录）',
          note: '这个音源不需要账号（上游：网易云 API Enhanced 公共镜像 neteaseapi.gksm.store）。左边选酷狗 / QQ / 网易云可以扫码登录，它们的会员曲才能整首播放。',
        };
      },
      /** 不弹真正的二维码：给一张指路图，指向真能扫码的平台。 */
      async startLogin() {
        return `anonymous-${Date.now()}`;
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
  });

  const aggregate = {
    id: 'aggregate',
    // 页面来源标签：搜索页签显示短名「公共聚合」，displayName / 歌曲 data.source / attribution 均带新上游地址。
    displayName: '公共聚合（neteaseapi.gksm.store）',
    shortName: '公共聚合',
    mark: { letter: '聚', color: '#8a6d3b' },
    getAvailability() {
      return aggregateEnabled
        ? { configured: true }
        : { configured: false, reason: 'not-configured', message: '公共聚合 API 已关闭（FALLBACK_AGG_ENABLED=false）' };
    },
    describeFailure: failureOf,
    capabilities: capabilities('aggregate'),
  };

  // 读一次后端状态：公共聚合 API 关着时，切换器里那一行显示「已关闭」。
  fetch(url('/stats'), { headers: { Accept: 'application/json' } })
    .then((response) => response.json())
    .then((body) => {
      if (body && body.aggregate) aggregateEnabled = Boolean(body.aggregate.enabled);
    })
    .catch(() => undefined);

  return [aggregate];
}
