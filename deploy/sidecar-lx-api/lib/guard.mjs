// 出站请求防护：第三方 LX 脚本只能通过这里发 HTTP 请求（最小权限）
// 规则：
//   1. 只允许 http/https，端口只允许 80/443（脚本里出现的 10004/3035 等非常规端口一律拒绝）
//   2. 拒绝 localhost / .local / .internal 等内网主机名
//   3. 解析 DNS 后，任何解析结果落在回环/私网/链路本地/云元数据/CGNAT 段都拒绝（防 SSRF）
//   4. 重定向手动跟随（最多 5 跳），每一跳都重新校验
//   5. 响应体上限 6 MiB，超时上限 15s

import dns from 'node:dns/promises';
import net from 'node:net';

const MAX_BODY = 6 * 1024 * 1024;
const MAX_REDIRECTS = 5;
const DNS_TTL_MS = 60_000;
const dnsCache = new Map();

const BLOCKED_HOST_SUFFIXES = ['.localhost', '.local', '.internal', '.home.arpa', '.lan'];
const BLOCKED_HOSTS = new Set(['localhost', 'metadata.google.internal', 'metadata', 'instance-data']);

export function isPrivateIPv4(ip) {
  const parts = ip.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // multicast / reserved
  return false;
}

export function isPrivateIP(ip) {
  const text = String(ip || '').toLowerCase();
  if (net.isIPv4(text)) return isPrivateIPv4(text);
  if (net.isIPv6(text)) {
    if (text === '::' || text === '::1') return true;
    if (text.startsWith('::ffff:')) return isPrivateIPv4(text.slice(7));
    if (text.startsWith('fc') || text.startsWith('fd')) return true;
    if (text.startsWith('fe80') || text.startsWith('fe9') || text.startsWith('fea') || text.startsWith('feb')) return true;
    return false;
  }
  return true;
}

async function resolveHost(hostname) {
  const lower = hostname.toLowerCase();
  if (net.isIP(lower)) return [lower];
  const hit = dnsCache.get(lower);
  if (hit && hit.expiresAt > Date.now()) return hit.addresses;
  const records = await dns.lookup(lower, { all: true, verbatim: true });
  const addresses = records.map((r) => r.address);
  dnsCache.set(lower, { addresses, expiresAt: Date.now() + DNS_TTL_MS });
  if (dnsCache.size > 600) {
    const first = dnsCache.keys().next().value;
    dnsCache.delete(first);
  }
  return addresses;
}

/** 校验一个 URL 是否允许第三方脚本访问；通过返回 URL 对象，否则抛带 code='egress-blocked' 的 Error。 */
export async function assertEgressAllowed(rawUrl) {
  let url;
  try {
    url = new URL(String(rawUrl));
  } catch {
    const error = new Error('invalid url');
    error.code = 'egress-blocked';
    throw error;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    const error = new Error(`scheme not allowed: ${url.protocol}`);
    error.code = 'egress-blocked';
    throw error;
  }
  if (url.username || url.password) {
    const error = new Error('url credentials not allowed');
    error.code = 'egress-blocked';
    throw error;
  }
  const port = url.port ? Number(url.port) : url.protocol === 'https:' ? 443 : 80;
  if (port !== 80 && port !== 443) {
    const error = new Error(`port not allowed: ${port}`);
    error.code = 'egress-blocked';
    throw error;
  }
  const host = url.hostname.toLowerCase();
  if (!host || BLOCKED_HOSTS.has(host) || BLOCKED_HOST_SUFFIXES.some((s) => host.endsWith(s))) {
    const error = new Error(`host not allowed: ${host}`);
    error.code = 'egress-blocked';
    throw error;
  }
  if (net.isIP(host)) {
    if (isPrivateIP(host)) {
      const error = new Error(`private ip not allowed: ${host}`);
      error.code = 'egress-blocked';
      throw error;
    }
    return url;
  }
  let addresses;
  try {
    addresses = await resolveHost(host);
  } catch (cause) {
    const error = new Error(`dns failed: ${host}`);
    error.code = 'dns-failed';
    error.cause = cause;
    throw error;
  }
  if (!addresses.length || addresses.some((ip) => isPrivateIP(ip))) {
    const error = new Error(`host resolves to private address: ${host}`);
    error.code = 'egress-blocked';
    throw error;
  }
  return url;
}

const toBuffer = (value) => {
  if (Buffer.isBuffer(value)) return value;
  if (value instanceof ArrayBuffer) return Buffer.from(value);
  if (ArrayBuffer.isView(value)) return Buffer.from(value.buffer, value.byteOffset, value.byteLength);
  return Buffer.from(String(value));
};

/**
 * 受控 HTTP 请求（needle 兼容回调签名）：(err, resp{statusCode,statusMessage,headers,bytes,raw,body}, body)
 * 返回取消函数。opts: { method, headers, body, form, formData, timeout }
 */
export function guardedRequest(rawUrl, opts, cb, hooks = {}) {
  if (typeof opts === 'function') {
    cb = opts;
    opts = {};
  }
  opts = opts || {};
  const method = String(opts.method || 'get').toUpperCase();
  const timeoutMs = Math.min(15000, Math.max(1500, Number(opts.timeout) > 0 ? Number(opts.timeout) : 8000));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('response_timeout')), timeoutMs);
  let finished = false;
  const done = (err, resp, body) => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    if (hooks.onDone) hooks.onDone(controller);
    if (typeof cb === 'function') {
      try {
        cb(err, resp, body);
      } catch (error) {
        if (hooks.onCallbackError) hooks.onCallbackError(error);
      }
    }
  };

  const run = async () => {
    if (method !== 'GET' && method !== 'POST' && method !== 'HEAD') throw Object.assign(new Error('method not allowed'), { code: 'egress-blocked' });
    let url = await assertEgressAllowed(rawUrl);
    const headers = {};
    for (const [k, v] of Object.entries(opts.headers || {})) {
      if (v != null) headers[String(k)] = String(v);
    }
    const hasHeader = (name) => Object.keys(headers).some((k) => k.toLowerCase() === name);
    let body;
    if (method !== 'GET' && method !== 'HEAD') {
      if (opts.body !== undefined && opts.body !== null) {
        if (typeof opts.body === 'object' && !Buffer.isBuffer(opts.body) && !(opts.body instanceof ArrayBuffer) && !ArrayBuffer.isView(opts.body)) {
          body = JSON.stringify(opts.body);
          if (!hasHeader('content-type')) headers['Content-Type'] = 'application/json';
        } else {
          body = opts.body;
        }
      } else if (opts.form !== undefined && opts.form !== null) {
        const params = new URLSearchParams();
        for (const [k, v] of Object.entries(opts.form)) {
          if (v === undefined || v === null) continue;
          params.append(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
        }
        body = params.toString();
        if (!hasHeader('content-type')) headers['Content-Type'] = 'application/x-www-form-urlencoded';
      } else if (opts.formData !== undefined && opts.formData !== null) {
        const fd = new FormData();
        for (const [k, v] of Object.entries(opts.formData)) {
          if (v === undefined || v === null) continue;
          if (Buffer.isBuffer(v) || v instanceof Uint8Array) fd.append(k, new Blob([v]), 'blob');
          else fd.append(k, String(v));
        }
        body = fd;
      }
    }

    let response;
    let redirects = 0;
    for (;;) {
      response = await fetch(url.toString(), {
        method,
        headers,
        body: method === 'GET' || method === 'HEAD' ? undefined : body,
        redirect: 'manual',
        signal: controller.signal,
      });
      if (response.status >= 300 && response.status < 400 && response.headers.get('location')) {
        if (redirects >= MAX_REDIRECTS) throw Object.assign(new Error('too many redirects'), { code: 'egress-blocked' });
        redirects += 1;
        const next = new URL(response.headers.get('location'), url).toString();
        url = await assertEgressAllowed(next);
        try { await response.body?.cancel(); } catch { /* ignore */ }
        continue;
      }
      break;
    }

    const raw = Buffer.from(await response.arrayBuffer());
    if (raw.length > MAX_BODY) throw Object.assign(new Error('response too large'), { code: 'too-large' });
    const ct = response.headers.get('content-type') || '';
    let text;
    if (/gbk|gb2312|gb18030/i.test(ct)) {
      try { text = new TextDecoder('gbk').decode(raw); } catch { text = raw.toString('utf8'); }
    } else {
      text = raw.toString('utf8');
    }
    let parsed = text;
    try { parsed = JSON.parse(text); } catch { /* keep text */ }
    const hdrObj = {};
    response.headers.forEach((v, k) => { hdrObj[k] = v; });
    const respObj = {
      statusCode: response.status,
      statusMessage: response.statusText || '',
      headers: hdrObj,
      bytes: raw.length,
      raw,
      body: parsed,
    };
    done(null, respObj, parsed);
  };

  run().catch((err) => {
    const error = err?.name === 'AbortError' ? Object.assign(new Error('response_timeout'), { code: 'timeout' }) : err;
    done(error, null, null);
  });

  return () => { try { controller.abort(); } catch { /* ignore */ } };
}
