// 并发竞速取流：按 platformBestOrder 对同一 (平台, 歌曲) 同时向多个脚本取链，谁先返回「真实可播」直链用谁。
// - 竞速窗口：同时启动前 N 个（默认 4）稳定脚本；窗口内全部失败则继续下一批
// - 每个返回的 URL 都要过 Range 校验（HTTP 200/206、非 HTML/JSON、音频魔数、体积合理）
// - 脚本级熔断（连续失败 3 次熔断 60s），避免死脚本拖慢
// - 播放地址缓存 4 分钟，失败缓存 45 秒

import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { ScriptInstance } from './runtime.mjs';
import { Breaker, TtlCache, toHttps } from './core.mjs';
import { mapToPlatform, buildMusicInfo } from './mapping.mjs';

const RACE_WINDOW = Math.max(1, Number(process.env.LX_RACE_WINDOW || 4));
const CALL_TIMEOUT_MS = Math.max(2000, Number(process.env.LX_CALL_TIMEOUT_MS || 6500));
const VERIFY_TIMEOUT_MS = Math.max(2000, Number(process.env.LX_VERIFY_TIMEOUT_MS || 5000));
const RACE_TOTAL_MS = Math.max(4000, Number(process.env.LX_RACE_TOTAL_MS || 12000));
const AUDIO_TTL_MS = Math.max(30_000, Number(process.env.LX_AUDIO_CACHE_TTL_MS || 240_000));
const FAIL_TTL_MS = Math.max(10_000, Number(process.env.LX_FAIL_CACHE_TTL_MS || 45_000));

const PLATFORM_ALIASES = { kuwo: 'kw', kugou: 'kg', migu: 'mg', netease: 'wy', qq: 'tx', kw: 'kw', kg: 'kg', mg: 'mg', wy: 'wy', tx: 'tx' };

export function detectAudio(buf) {
  if (!buf || buf.length < 4) return { format: 'too-short', magic: false };
  const head = buf.subarray(0, Math.min(buf.length, 65536));
  if (head.length >= 3 && head[0] === 0x49 && head[1] === 0x44 && head[2] === 0x33) return { format: 'mp3', magic: true };
  const tag = head.subarray(0, 4).toString('latin1');
  if (tag === 'fLaC') return { format: 'flac', magic: true };
  if (tag === 'OggS') return { format: 'ogg', magic: true };
  if (head.length >= 12 && tag === 'RIFF' && head.subarray(8, 12).toString('latin1') === 'WAVE') return { format: 'wav', magic: true };
  if (head.length >= 12 && head.subarray(4, 8).toString('latin1') === 'ftyp') return { format: 'm4a', magic: true };
  for (let i = 0; i + 4 < Math.min(head.length, 8192); i++) {
    if (head[i] === 0xFF && (head[i + 1] & 0xE0) === 0xE0 && (head[i + 1] & 0x06) !== 0) {
      const ver = (head[i + 1] >> 3) & 0x03;
      const layer = (head[i + 1] >> 1) & 0x03;
      if (ver !== 1 && layer !== 0) {
        for (let j = i + 4; j + 1 < Math.min(head.length, i + 6000); j++) {
          if (head[j] === 0xFF && (head[j + 1] & 0xE0) === 0xE0) return { format: 'aac', magic: true };
        }
      }
    }
  }
  return { format: 'unknown', magic: false };
}

/** 真实取流校验：Range GET 前 64KB，要求 200/206、非 HTML/JSON、有音频魔数、总大小 >= 32KB 或读取 >= 16KB 音频字节。 */
export async function verifyAudioUrl(rawUrl, timeoutMs = VERIFY_TIMEOUT_MS) {
  const url = String(rawUrl || '');
  if (!/^https?:\/\//i.test(url)) return { playable: false, error: 'not http url' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
        Range: 'bytes=0-65535',
      },
      redirect: 'follow',
      signal: controller.signal,
    });
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    const cr = res.headers.get('content-range') || '';
    const cl = res.headers.get('content-length');
    let total = null;
    const m = /\/(\d+)\s*$/.exec(cr);
    if (m) total = Number(m[1]);
    else if (res.status === 200 && cl) total = Number(cl);
    if (res.status !== 200 && res.status !== 206) {
      try { await res.body?.cancel(); } catch { /* ignore */ }
      return { playable: false, status: res.status, error: `HTTP ${res.status}` };
    }
    if (/text\/html|application\/json|text\/xml/.test(ct)) {
      try { await res.body?.cancel(); } catch { /* ignore */ }
      return { playable: false, status: res.status, error: `non-audio content-type ${ct}` };
    }
    const chunks = [];
    let read = 0;
    const reader = res.body?.getReader();
    if (reader) {
      const deadline = Date.now() + timeoutMs;
      while (read < 65536 && Date.now() < deadline) {
        const r = await reader.read();
        if (r.done) break;
        if (r.value?.length) { chunks.push(Buffer.from(r.value)); read += r.value.length; }
      }
      try { await reader.cancel(); } catch { /* ignore */ }
    }
    const buf = Buffer.concat(chunks, read);
    const det = detectAudio(buf);
    const sizeOk = total !== null ? total >= 32768 : read >= 16384;
    const playable = det.magic && sizeOk;
    return { playable, status: res.status, contentType: ct, totalSizeBytes: total, bytesRead: read, audioFormat: det.format, magic: det.magic, error: playable ? null : (!det.magic ? 'no audio magic' : 'too small (preview/error page)') };
  } catch (error) {
    return { playable: false, error: error?.name === 'AbortError' ? 'verify timeout' : String(error?.message || error).slice(0, 120) };
  } finally {
    clearTimeout(timer);
  }
}

export class LxRacer {
  constructor({ scriptsDir, orderPath, log }) {
    this.scriptsDir = scriptsDir;
    this.orderPath = orderPath;
    this.log = log || (() => {});
    this.order = null;
    this.scripts = new Map(); // id -> ScriptInstance
    this.breakers = new Map(); // id -> Breaker
    this.audioCache = new TtlCache(300);
    this.failCache = new TtlCache(300);
    this.mapCache = new TtlCache(300);
    this.outcomes = [];
    this.scriptLoads = new Map();
  }

  async init() {
    const raw = JSON.parse(await readFile(this.orderPath, 'utf8'));
    this.order = raw.platforms || raw;
    const files = await readdir(this.scriptsDir);
    this.availableFiles = new Set(files.filter((f) => f.endsWith('.js')));
    this.log(`[lx] order loaded: ${Object.entries(this.order).map(([p, l]) => `${p}=${l.length}`).join(' ')}; ${this.availableFiles.size} script files present`);
  }

  record(entry) {
    this.outcomes.unshift({ at: Date.now(), ...entry });
    if (this.outcomes.length > 60) this.outcomes.length = 60;
  }

  script(id) {
    if (this.scripts.has(id)) return this.scripts.get(id);
    if (!this.availableFiles.has(`${id}.js`)) return null;
    const inst = new ScriptInstance({ id, fileName: `${id}.js`, code: null, sha256: id, log: this.log });
    this.scripts.set(id, inst);
    return inst;
  }

  async loadScript(id) {
    if (this.scriptLoads.has(id)) return this.scriptLoads.get(id);
    const p = (async () => {
      const file = path.join(this.scriptsDir, `${id}.js`);
      const code = await readFile(file, 'utf8');
      const sha256 = crypto.createHash('sha256').update(code).digest('hex');
      const inst = new ScriptInstance({ id, fileName: `${id}.js`, code, sha256, log: this.log });
      this.scripts.set(id, inst);
      await inst.ensureReady(Number(process.env.LX_INIT_TIMEOUT_MS || 16000));
      return inst;
    })();
    this.scriptLoads.set(id, p);
    try { return await p; } catch (error) { return null; }
  }

  /** 预热：把 platformBestOrder 里的脚本按需加载（并发 4，不阻塞主流程） */
  async warmup() {
    const ids = [...new Set(Object.values(this.order || {}).flat().map((c) => c.id))];
    const queue = [...ids];
    const workers = Array.from({ length: 4 }, async () => {
      while (queue.length) {
        const id = queue.shift();
        try { await this.loadScript(id); } catch { /* logged in loadScript */ }
      }
    });
    await Promise.all(workers);
    const ready = [...this.scripts.values()].filter((s) => s.status === 'ready').length;
    this.log(`[lx] warmup done: ${ready}/${ids.length} scripts ready`);
    return { total: ids.length, ready };
  }

  platformOf(name) {
    return PLATFORM_ALIASES[String(name || '').toLowerCase()] || '';
  }

  /** 解析歌曲在目标平台上的 ID（带缓存）。 */
  async mapSong(platform, target) {
    const key = `map|${platform}|${target.title}|${target.artist}|${target.durationMs || ''}`;
    const hit = this.mapCache.get(key);
    if (hit !== undefined) return hit;
    let mapped = null;
    try {
      mapped = await mapToPlatform(platform, target);
    } catch (error) {
      this.record({ source: `map:${platform}`, state: error?.kind === 'timeout' ? 'timeout' : 'error', ms: 0, detail: String(error?.message || error).slice(0, 120) });
    }
    this.mapCache.set(key, mapped, mapped ? 10 * 60_000 : 45_000);
    return mapped;
  }

  /**
   * 并发竞速取流。返回 { url, platform, script, mapped, substituted? } 或抛错（error.kind: 'restricted' | 'no-audio' | 'unmapped' | 'timeout'）。
   * target: { title, artist, album, durationMs, interval, preferPlatform? }
   */
  async resolveAudio({ platform, target, quality = 'standard' }) {
    const p = this.platformOf(platform) || this.platformOf(target?.preferPlatform) || 'wy';
    const title = String(target?.title || '').trim();
    if (!title) throw Object.assign(new Error('title required'), { kind: 'no-audio' });
    const q = quality === 'high' ? '320k' : '128k';
    const nativeId = String(target?.nativeId || '').trim();
    const cacheKey = `audio|${p}|${nativeId}|${title}|${target.artist || ''}|${target.durationMs || ''}|${q}|r${target?.restricted ? 1 : 0}`;
    const cached = this.audioCache.get(cacheKey);
    if (cached) return cached;
    const failed = this.failCache.get(cacheKey);
    if (failed) throw Object.assign(new Error(failed.message), { kind: failed.kind });

    const chain = (this.order?.[p] || []);
    const candidates = chain.map((c) => c.id).filter((id) => this.availableFiles.has(`${id}.js`));
    if (!candidates.length) throw Object.assign(new Error(`no scripts for ${p}`), { kind: 'no-audio' });

    const started = Date.now();
    const attempts = [];
    const errors = [];
    let restrictedHint = 0;

    // budgetMs：本组候选总竞速预算；maxBatches：最多跑几批（本家直取最多前 2 批 5 秒，给跨源映射留足时间）
    const tryWithMapped = async (mapped, musicInfo, mappedRestricted, { budgetMs = 12000, maxBatches = 99 } = {}) => {
      const raceTryOne = async (id) => {
        const breaker = this.breakers.get(id) || this.breakers.set(id, new Breaker(id, { threshold: 3, cooldownMs: 60_000 })).get(id);
        if (!breaker.allow()) { attempts.push({ script: id, state: 'open', ms: 0 }); return null; }
        const t0 = Date.now();
        try {
          const inst = await this.loadScript(id);
          if (!inst || inst.status !== 'ready') throw new Error('script load failed');
          if (!inst.declared[p]) throw new Error(`not declared for ${p}`);
          const url = await inst.musicUrl(p, musicInfo, q, Math.min(CALL_TIMEOUT_MS, budgetMs));
          const fixed = toHttps(url);
          const v = await verifyAudioUrl(fixed);
          if (!v.playable) {
            if (/too small/i.test(v.error || '')) restrictedHint += 1;
            throw new Error(`verify failed: ${v.error || 'unplayable'}`);
          }
          breaker.success('ok', Date.now() - t0);
          attempts.push({ script: id, state: 'ok', ms: Date.now() - t0, format: v.audioFormat, size: v.totalSizeBytes });
          return { url: fixed, platform: p, script: id, mapped, verify: v, ms: Date.now() - t0, nativeDirect: Boolean(mapped.nativeDirect) };
        } catch (error) {
          const msg = String(error?.message || error).slice(0, 160);
          if (/restricted|会员|vip|付费|版权/i.test(msg)) restrictedHint += 1;
          if (!mapped.nativeDirect) breaker.failure('error', Date.now() - t0, msg);
          attempts.push({ script: id, state: 'fail', ms: Date.now() - t0, error: msg });
          errors.push(`${id}: ${msg}`);
          return null;
        }
      };

      const localStart = Date.now();
      let batches = 0;
      for (let i = 0; i < candidates.length && batches < maxBatches; i += RACE_WINDOW, batches += 1) {
        const elapsed = Date.now() - localStart;
        if (elapsed > budgetMs) break;
        const batch = candidates.slice(i, i + RACE_WINDOW);
        const remaining = budgetMs - elapsed;
        if (remaining < 1200) break;
        const w = await new Promise((resolve) => {
          let pending = batch.length;
          let settled = false;
          const timer = setTimeout(() => { if (!settled) { settled = true; resolve(null); } }, remaining);
          for (const id of batch) {
            raceTryOne(id).then((res) => {
              pending -= 1;
              if (res && !settled) { settled = true; clearTimeout(timer); resolve(res); }
              else if (pending === 0 && !settled) { settled = true; clearTimeout(timer); resolve(null); }
            });
          }
        });
        if (w) return w;
      }
      return { winner: null, mappedRestricted };
    };

    let finalWinner = null;
    let lastMappedRestricted = false;
    if (nativeId) {
      const m0 = {
        id: nativeId, title, artist: target.artist || '', album: target.album || '',
        durationMs: Number(target.durationMs) || 0, restricted: Boolean(target?.restricted),
        raw: target?.raw || null, nativeDirect: true,
      };
      const mi0 = buildMusicInfo(p, target, m0);
      const directTry = await tryWithMapped(m0, mi0, Boolean(target?.restricted), { budgetMs: 5000, maxBatches: 2 });
      if (directTry && directTry.url) {
        finalWinner = directTry;
      } else {
        this.log(`[lx] nativeId direct miss on ${p}, fallback to cross-platform map for "${title}"`);
      }
    }
    if (!finalWinner) {
      const mapped = await this.mapSong(p, target);
      if (mapped) {
        const mi = buildMusicInfo(p, target, mapped);
        const budgetLeft = Math.max(3500, 12500 - (Date.now() - started));
        const r = await tryWithMapped(mapped, mi, Boolean(mapped.restrictedOnly), { budgetMs: budgetLeft, maxBatches: 99 });
        if (r && r.url) finalWinner = r;
        else lastMappedRestricted = Boolean(r?.mappedRestricted);
      }
    }
    const winner = finalWinner;

    const totalMs = Date.now() - started;
    if (winner) {
      const result = { ...winner, totalMs, attempts };
      this.audioCache.set(cacheKey, result, AUDIO_TTL_MS);
      this.record({ source: `lx:${p}`, state: 'ok', ms: totalMs, detail: `${winner.script} ${winner.verify?.audioFormat || ''} ${winner.verify?.totalSizeBytes || ''}B` });
      return result;
    }

    // 全部失败：判断是否更像「需会员/无版权」还是「上游不可用」
    const kind = restrictedHint > 0 || target?.restricted || lastMappedRestricted ? 'restricted' : 'no-audio';
    const message = errors.slice(0, 4).join(' | ') || 'all scripts failed';
    this.failCache.set(cacheKey, { kind, message }, FAIL_TTL_MS);
    this.record({ source: `lx:${p}`, state: kind === 'restricted' ? 'restricted' : 'fail', ms: totalMs, detail: message.slice(0, 160) });
    throw Object.assign(new Error(message), { kind, attempts });
  }

  stats() {
    return {
      order: Object.fromEntries(Object.entries(this.order || {}).map(([p, l]) => [p, l.map((c) => c.id)])),
      scripts: [...this.scripts.values()].map((s) => ({ id: s.id, status: s.status, name: s.meta?.name || '', version: s.meta?.version || '', platforms: Object.keys(s.declared || {}), calls: s.stats.calls, ok: s.stats.ok, fail: s.stats.fail, lastMs: s.stats.lastMs, lastError: s.stats.lastError })),
      breakers: [...this.breakers.values()].map((b) => b.status()),
      outcomes: this.outcomes.slice(0, 30),
    };
  }
}
