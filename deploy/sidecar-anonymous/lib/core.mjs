// Folia 匿名兜底音源 sidecar —— 共用基础设施
// 限流（≤2 req/s）、每源熔断、短期缓存、带超时的取数。

export const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** 带超时的取数：超时按超时算失败，不算对端错误。 */
export async function fetchWithTimeout(url, { timeoutMs = 6000, headers = {}, method = 'GET', body, raw = false, redirect = 'follow' } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method,
      body,
      redirect,
      signal: controller.signal,
      headers: { 'User-Agent': USER_AGENT, Accept: '*/*', ...headers },
    });
    // redirect:'manual' + raw 时允许把 3xx 交回调用方读 location（如 qijieya 取流 302）
    if (!response.ok && !(raw && redirect === 'manual' && response.status >= 300 && response.status < 400)) {
      const error = new Error(`HTTP ${response.status}`);
      error.status = response.status;
      error.kind = response.status === 429 ? 'limited' : 'http';
      throw error;
    }
    if (raw) return response;
    const text = await response.text();
    try {
      return JSON.parse(text);
    } catch {
      const error = new Error('the answer was not JSON');
      error.kind = 'parse';
      throw error;
    }
  } catch (error) {
    if (error?.name === 'AbortError') {
      const timeout = new Error('timeout');
      timeout.kind = 'timeout';
      throw timeout;
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 全局闸门：把对平台的请求限制在 rps 次/秒以内（默认 2）。
 * 串行排队，避免并发把平台的限流打满。
 */
export function createGate(rps) {
  const minGap = Math.max(1, Math.round(1000 / Math.max(0.1, rps)));
  let next = 0;
  let chain = Promise.resolve();
  return function gate() {
    const turn = chain.then(async () => {
      const wait = next - Date.now();
      if (wait > 0) await sleep(wait);
      next = Date.now() + minGap;
    });
    chain = turn.then(() => undefined, () => undefined);
    return turn;
  };
}

/**
 * 每源熔断：连续失败若干次就暂停问它一会儿（TrackFerry 的 Health/Outcome 语义：
 * 状态 open 的源不再被问，冷却后重新放行一次半开）。
 */
export class Breaker {
  constructor(name, { threshold = 3, cooldownMs = 60_000 } = {}) {
    this.name = name;
    this.threshold = threshold;
    this.cooldownMs = cooldownMs;
    this.failures = 0;
    this.openedAt = 0;
    this.probing = false;
    this.lastOutcome = null;
  }

  get open() {
    if (!this.openedAt) return false;
    if (Date.now() - this.openedAt >= this.cooldownMs) {
      this.openedAt = 0;
      this.failures = 0;
      return false;
    }
    return true;
  }

  /** 这次能不能问它。 */
  allow() {
    if (!this.open) return true;
    if (this.probing) return false;
    this.probing = true;
    return true;
  }

  success(state = 'ok', ms = 0, detail = '') {
    this.failures = 0;
    this.openedAt = 0;
    this.probing = false;
    this.lastOutcome = { source: this.name, state, ms, detail };
  }

  failure(state, ms = 0, detail = '') {
    this.probing = false;
    this.failures += 1;
    if (this.failures >= this.threshold) this.openedAt = Date.now();
    this.lastOutcome = { source: this.name, state, ms, detail };
  }

  status() {
    return {
      source: this.name,
      state: this.open ? 'open' : 'closed',
      failures: this.failures,
      last: this.lastOutcome,
    };
  }
}

/** 内存里的短期缓存（播放地址 ≤5 分钟，失败结果短一点）。 */
export class TtlCache {
  constructor(limit = 500) {
    this.map = new Map();
    this.limit = limit;
  }

  get(key) {
    const hit = this.map.get(key);
    if (!hit) return undefined;
    if (hit.expiresAt <= Date.now()) {
      this.map.delete(key);
      return undefined;
    }
    return hit.value;
  }

  set(key, value, ttlMs) {
    if (this.map.size >= this.limit) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
    this.map.set(key, { value, expiresAt: Date.now() + ttlMs });
    return value;
  }

  delete(key) {
    this.map.delete(key);
  }
}

/** 标题归一化：用来在换家找同一首歌时对得上。 */
export const normalizeTitle = (text) =>
  String(text || '')
    .toLowerCase()
    .replace(/[\s·・\-—_,，.。!！?？:：;；'"'"'"()（）【】\[\]《》〈〉「」『』~、/\\|]/g, '');

/** 歌手是否算同一个：完全相同，或一边包含另一边。 */
export const sameArtist = (a, b) => {
  const x = normalizeTitle(a);
  const y = normalizeTitle(b);
  if (!x || !y) return false;
  return x === y || x.includes(y) || y.includes(x);
};

/** 播放地址必须是 https（HTTPS 页面不能放 http 音轨）。 */
export const toHttps = (url) => (String(url || '').startsWith('http://') ? `https://${String(url).slice(7)}` : String(url || ''));
