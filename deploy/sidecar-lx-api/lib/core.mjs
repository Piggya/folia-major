// 公共小工具：带超时的取数、熔断器、TTL 缓存、标题归一化（与 anonymous-api 同一套语义，独立实现）

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function fetchWithTimeout(url, { timeoutMs = 6000, headers = {}, method = 'GET', body, raw = false, redirect = 'follow' } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method,
      body,
      redirect,
      signal: controller.signal,
      headers: { Accept: '*/*', ...headers },
    });
    if (!response.ok) {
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
    this.lastOutcome = { source: this.name, state, ms, detail: String(detail || '').slice(0, 160) };
  }

  failure(state, ms = 0, detail = '') {
    this.probing = false;
    this.failures += 1;
    if (this.failures >= this.threshold) this.openedAt = Date.now();
    this.lastOutcome = { source: this.name, state, ms, detail: String(detail || '').slice(0, 160) };
  }

  status() {
    return { source: this.name, state: this.open ? 'open' : 'closed', failures: this.failures, last: this.lastOutcome };
  }
}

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

export const normalizeTitle = (text) =>
  String(text || '')
    .toLowerCase()
    .replace(/[\s·・\-—_,，.。!！?？:：;；'"'"'"()（）【】\[\]《》〈〉「」『』~、/\\|]/g, '');

export const sameArtist = (a, b) => {
  const x = normalizeTitle(a);
  const y = normalizeTitle(b);
  if (!x || !y) return false;
  return x === y || x.includes(y) || y.includes(x);
};

export const toHttps = (url) => (String(url || '').startsWith('http://') ? `https://${String(url).slice(7)}` : String(url || ''));
