// 洛雪（LX Music）自定义源脚本运行时模拟层（最小权限版）
// 每个第三方脚本一个独立 vm context；只暴露洛雪桌面版自定义源契约里必需的对象：
//   lx（EVENT_NAMES / request / on / send / utils.crypto / utils.buffer / utils.zlib / currentScriptInfo / version / env / platform / arch）
//   以及脚本常用的 Buffer / btoa / atob / URL / URLSearchParams / TextEncoder / TextDecoder / console / 定时器 / document.currentScript / navigator
// 不暴露 fetch / XMLHttpRequest / WebSocket / process / require / import —— 所有网络只能走 lx.request（经 lib/guard.mjs 出站校验）。
// 第三方脚本按「调用外部接口的胶水」对待，不当作自有源码分发。

import vm from 'node:vm';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { guardedRequest } from './guard.mjs';

const EVENT_NAMES = { request: 'request', inited: 'inited', updateAlert: 'updateAlert' };
const ALL_SOURCES = ['kw', 'kg', 'tx', 'wy', 'mg', 'local'];
const SUPPORT_QUALITYS = {
  kw: ['128k', '320k', 'flac', 'flac24bit'],
  kg: ['128k', '320k', 'flac', 'flac24bit'],
  tx: ['128k', '320k', 'flac', 'flac24bit'],
  wy: ['128k', '320k', 'flac', 'flac24bit'],
  mg: ['128k', '320k', 'flac', 'flac24bit'],
  local: [],
};
// 官方 preload 对非 local 源只放行 musicUrl；脚本歌词能力实测全部不可用（见扫描报告），这里不暴露 lyric/pic。
const SUPPORT_ACTIONS = { kw: ['musicUrl'], kg: ['musicUrl'], tx: ['musicUrl'], wy: ['musicUrl'], mg: ['musicUrl'], local: ['musicUrl', 'lyric', 'pic'] };

const toBuffer = (x) => {
  if (Buffer.isBuffer(x)) return x;
  if (x instanceof ArrayBuffer) return Buffer.from(x);
  if (ArrayBuffer.isView(x)) return Buffer.from(x.buffer, x.byteOffset, x.byteLength);
  return Buffer.from(String(x));
};

function parseScriptHeader(code) {
  const m = /^\s?\/\*[\s\S]+?\*\//.exec(code);
  const info = { name: '', description: '', author: '', homepage: '', version: '' };
  if (!m) return info;
  for (const line of m[0].split(/\r?\n/)) {
    const mm = /^\s?\*\s?@(\w+)\s(.+)$/.exec(line);
    if (mm && Object.prototype.hasOwnProperty.call(info, mm[1])) info[mm[1]] = mm[2].trim();
  }
  const maxLen = { name: 24, description: 36, author: 56, homepage: 1024, version: 36 };
  for (const k of Object.keys(maxLen)) if (info[k].length > maxLen[k]) info[k] = info[k].slice(0, maxLen[k]) + '...';
  return info;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class ScriptInstance {
  constructor({ id, fileName, code, sha256, log }) {
    this.id = id;
    this.fileName = fileName;
    this.code = String(code).replace(/^\uFEFF/, '');
    this.sha256 = sha256;
    this.log = log || (() => {});
    this.meta = parseScriptHeader(this.code);
    this.status = 'idle'; // idle | loading | ready | failed
    this.error = null;
    this.inited = false;
    this.declared = {}; // platform -> {actions, qualitys}
    this.requestHandler = null;
    this.isInited = false;
    this.isShowedUpdateAlert = false;
    this.timers = new Set();
    this.activeControllers = new Set();
    this.readyPromise = null;
    this.lastUsedAt = 0;
    this.stats = { calls: 0, ok: 0, fail: 0, lastError: null, lastMs: null };
  }

  /** 加载并等待 inited；返回 this。失败抛错。 */
  ensureReady(initTimeoutMs = 16000) {
    if (this.status === 'ready') return Promise.resolve(this);
    if (this.status === 'failed') return Promise.reject(this.error || new Error('script failed'));
    if (!this.readyPromise) this.readyPromise = this.#load(initTimeoutMs);
    return this.readyPromise;
  }

  async #load(initTimeoutMs) {
    this.status = 'loading';
    const started = Date.now();
    try {
      this.#buildSandbox();
      const script = new vm.Script(this.code, { filename: this.fileName });
      script.runInContext(this.context, { timeout: 8000 });
      const deadline = Date.now() + initTimeoutMs;
      while (!this.inited && Date.now() < deadline) await sleep(100);
      if (!this.inited) throw new Error(`inited timeout after ${initTimeoutMs}ms`);
      this.status = 'ready';
      this.log(`[lx] loaded ${this.id} (${this.meta.name || this.fileName} ${this.meta.version || ''}) in ${Date.now() - started}ms, platforms=${Object.keys(this.declared).join(',')}`);
      return this;
    } catch (error) {
      this.status = 'failed';
      this.error = new Error(String(error?.message || error).slice(0, 300));
      this.log(`[lx] load failed ${this.id}: ${this.error.message}`);
      throw this.error;
    }
  }

  #buildSandbox() {
    const self = this;
    const trackTimer = (fn, ms, kind) => {
      let handle;
      const wrapped = (...args) => {
        self.timers.delete(handle);
        if (self.status === 'disposed') return;
        // 4A：沙箱定时器回调里的同步异常只记入脚本实例，绝不抛成宿主 uncaughtException 打崩主进程
        try {
          fn(...args);
        } catch (error) {
          self.#recordAsyncError(error);
        }
      };
      handle = kind === 'interval' ? setInterval(wrapped, Math.max(50, Number(ms) || 50)) : setTimeout(wrapped, Math.max(0, Number(ms) || 0));
      self.timers.add(handle);
      if (self.timers.size > 200) {
        const first = self.timers.values().next().value;
        clearTimeout(first);
        clearInterval(first);
        self.timers.delete(first);
      }
      return handle;
    };
    const clearTimer = (h) => {
      clearTimeout(h);
      clearInterval(h);
      self.timers.delete(h);
    };

    const lxRequest = (rawUrl, opts, cb) => {
      if (typeof opts === 'function') {
        cb = opts;
        opts = {};
      }
      const cancel = guardedRequest(rawUrl, opts || {}, (err, resp, body) => {
        if (typeof cb !== 'function') return;
        try {
          cb.call(lx, err, resp, body);
        } catch (error) {
          self.#recordAsyncError(error);
        }
      }, {
        onDone: (controller) => self.activeControllers.delete(controller),
        onCallbackError: (error) => self.#recordAsyncError(error),
      });
      return cancel;
    };

    const lx = {
      EVENT_NAMES,
      request: lxRequest,
      send(eventName, data) {
        return new Promise((resolve, reject) => {
          if (!Object.values(EVENT_NAMES).includes(eventName)) return reject(new Error(`The event is not supported: ${eventName}`));
          if (eventName === EVENT_NAMES.inited) {
            if (self.isInited) return reject(new Error('Script is inited'));
            self.isInited = true;
            try {
              if (!data || typeof data !== 'object' || !data.sources || typeof data.sources !== 'object') throw new Error('init info.sources 缺失或非法');
              const declared = {};
              for (const source of ALL_SOURCES) {
                const us = data.sources[source];
                if (!us || us.type !== 'music') continue;
                const actions = Array.isArray(us.actions) ? us.actions : [];
                const qs = Array.isArray(us.qualitys) ? us.qualitys : [];
                if (!SUPPORT_QUALITYS[source]) continue;
                declared[source] = {
                  actions: SUPPORT_ACTIONS[source].filter((a) => actions.includes(a)),
                  qualitys: SUPPORT_QUALITYS[source].filter((q) => qs.includes(q)),
                };
              }
              self.declared = declared;
              self.inited = true;
            } catch (error) {
              self.error = error;
            }
            return resolve();
          }
          if (eventName === EVENT_NAMES.updateAlert) {
            // 4A（2026-12-25，PK-P41）：第三方脚本（如 fish_music）常在每次取流/checkUpdate 重复发 updateAlert
            // 且不 catch 返回的 Promise；重复调用改为幂等 resolve（告警本身服务端无需展示），避免 unhandledRejection。
            if (self.isShowedUpdateAlert) return resolve();
            self.isShowedUpdateAlert = true;
            return resolve();
          }
          reject(new Error(`Unknown event name: ${eventName}`));
        });
      },
      on(eventName, handler) {
        if (eventName !== EVENT_NAMES.request) return Promise.reject(new Error(`The event is not supported: ${eventName}`));
        self.requestHandler = handler;
        return Promise.resolve();
      },
      utils: {
        crypto: {
          aesEncrypt(buffer, mode, key, iv) {
            const cipher = crypto.createCipheriv(mode, key, iv);
            return Buffer.concat([cipher.update(toBuffer(buffer)), cipher.final()]);
          },
          rsaEncrypt(buffer, key) {
            buffer = toBuffer(buffer);
            if (buffer.length <= 128) {
              try {
                const padded = Buffer.concat([Buffer.alloc(128 - buffer.length), buffer]);
                return crypto.publicEncrypt({ key, padding: crypto.constants.RSA_NO_PADDING }, padded);
              } catch { /* fallthrough */ }
            }
            const pub = crypto.createPublicKey(key);
            const size = pub.asymmetricKeyDetails.modulusLength / 8;
            const padded = Buffer.concat([Buffer.alloc(Math.max(0, size - buffer.length)), buffer]);
            return crypto.publicEncrypt({ key, padding: crypto.constants.RSA_NO_PADDING }, padded);
          },
          randomBytes(size) { return crypto.randomBytes(size); },
          md5(str) { return crypto.createHash('md5').update(str).digest('hex'); },
          sha1(s) { return crypto.createHash('sha1').update(s).digest('hex'); },
          sha256(s) { return crypto.createHash('sha256').update(s).digest('hex'); },
        },
        buffer: {
          from(...args) { return Buffer.from(...args); },
          bufToString(buf, format) {
            try { return Buffer.from(buf, 'binary').toString(format); } catch { return Buffer.from(buf).toString(format); }
          },
        },
        zlib: {
          inflate(buf) {
            return new Promise((resolve, reject) => {
              zlib.inflate(toBuffer(buf), (err, data) => (err ? reject(new Error(err.message)) : resolve(data)));
            });
          },
          deflate(data) {
            return new Promise((resolve, reject) => {
              zlib.deflate(toBuffer(data), (err, buf) => (err ? reject(new Error(err.message)) : resolve(buf)));
            });
          },
        },
      },
      currentScriptInfo: {
        name: this.meta.name || 'lx_source',
        description: this.meta.description || '',
        version: this.meta.version || '',
        author: this.meta.author || '',
        homepage: this.meta.homepage || '',
        rawScript: this.code,
      },
      version: '2.12.0',
      env: 'desktop',
      platform: 'win32',
      arch: 'x64',
    };

    const sandbox = {
      lx,
      Buffer,
      URL,
      URLSearchParams,
      TextEncoder,
      TextDecoder,
      atob: (s) => Buffer.from(String(s), 'base64').toString('latin1'),
      btoa: (s) => Buffer.from(String(s), 'latin1').toString('base64'),
      setTimeout: (fn, ms, ...args) => trackTimer(fn, ms, 'timeout', args),
      clearTimeout: clearTimer,
      setInterval: (fn, ms, ...args) => trackTimer(fn, ms, 'interval', args),
      clearInterval: clearTimer,
      setImmediate: (fn, ...args) => setImmediate(() => {
        try { fn(...args); } catch (error) { self.#recordAsyncError(error); }
      }),
      clearImmediate,
      queueMicrotask: (fn) => queueMicrotask(() => {
        try { fn(); } catch (error) { self.#recordAsyncError(error); }
      }),
      console: {
        log() {}, info() {}, warn() {}, error() {}, debug() {},
      },
      document: { currentScript: { textContent: this.code } },
      navigator: {
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) lx-music-desktop/2.12.0 Chrome/130.0.0.0 Safari/537.36',
        platform: 'Win32',
        language: 'zh-CN',
        languages: ['zh-CN'],
        hardwareConcurrency: 4,
      },
      location: { href: 'data:text/html;charset=UTF-8,', protocol: 'data:', host: '', hostname: '' },
    };
    sandbox.window = sandbox;
    sandbox.self = sandbox;
    sandbox.globalThis = sandbox;
    sandbox.global = sandbox;
    sandbox.addEventListener = () => {};
    sandbox.removeEventListener = () => {};
    sandbox.dispatchEvent = () => true;
    this.context = vm.createContext(sandbox, { name: `lx:${this.id}`, codeGeneration: { strings: false, wasm: false } });
  }

  #recordAsyncError(error) {
    this.stats.lastError = String(error?.message || error).slice(0, 200);
  }

  /** 调脚本取流：返回直链字符串；失败抛错。 */
  async musicUrl(source, musicInfo, quality = '128k', timeoutMs = 7000) {
    if (this.status !== 'ready') throw new Error('script not ready');
    if (typeof this.requestHandler !== 'function') throw new Error('no request handler');
    const decl = this.declared[source];
    if (!decl || !decl.actions.includes('musicUrl')) throw new Error(`platform not declared: ${source}`);
    const type = decl.qualitys.includes(quality) ? quality : (decl.qualitys[0] || '128k');
    this.lastUsedAt = Date.now();
    this.stats.calls += 1;
    const t0 = Date.now();
    let timer;
    try {
      const p = Promise.resolve().then(() => this.requestHandler({ source, action: 'musicUrl', info: { type, musicInfo: JSON.parse(JSON.stringify(musicInfo)) } }));
      const value = await Promise.race([
        p,
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`call timeout ${timeoutMs}ms`)), timeoutMs); }),
      ]);
      let url = null;
      if (typeof value === 'string' && /^https?:\/\//i.test(value)) url = value;
      else if (value && typeof value === 'object' && typeof value.url === 'string' && /^https?:\/\//i.test(value.url)) url = value.url;
      if (!url) throw new Error(`bad url result: ${typeof value === 'string' ? value.slice(0, 80) : JSON.stringify(value)?.slice(0, 120)}`);
      this.stats.ok += 1;
      this.stats.lastMs = Date.now() - t0;
      return url;
    } catch (error) {
      this.stats.fail += 1;
      this.stats.lastError = String(error?.message || error).slice(0, 200);
      this.stats.lastMs = Date.now() - t0;
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  dispose() {
    this.status = 'disposed';
    for (const h of this.timers) { clearTimeout(h); clearInterval(h); }
    this.timers.clear();
    this.requestHandler = null;
    this.context = null;
  }
}
