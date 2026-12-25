#!/usr/bin/env bash
# 一次性容器逐脚本探针启动器（用法：run-ephemeral-lx-probe.sh <image> <out.json>）
# 硬红线：只用 docker run --rm --memory 384m，绝不 docker exec 进任何生产容器。
set +e
IMAGE="${1:-folia-lx-source:1.0.0}"
OUT="${2:-/tmp/lx-probe-baseline.json}"
DIR="$(cd "$(dirname "$0")" && pwd)"
TMP_JSON="${OUT}.tmp.$$"
timeout 900 docker run --rm -i \
  --network folia_folia-egress \
  --memory 384m --memory-swap 384m --pids-limit 256 \
  --entrypoint node "$IMAGE" --input-type=module \
  > "$TMP_JSON" 2>"${OUT}.err" <<'PROBE_EOF'
// 巡检探针 B（PK-P43/PK-P44 修正版 v2）：洛雪通道「逐脚本」隔离可用性测试
// 运行位置：一次性容器（`docker run --rm --memory 384m`，复用 folia-lx-source:1.0.0 镜像内的 scripts/lib）
// 硬红线：绝不 exec 进入任何生产 sidecar（只在本一次性容器内运行）；不携带任何 cookie / token / 会话凭据。
// 修正要点：
//   1) 脚本清单取 scripts-manifest.json 全集（23 个），同时标注每个脚本是否在 platform-best-order.json 启用竞速位，
//      从而同一次运行同时给出「当前启用脚本整体可用率」与「镜像内全部脚本可用率」（6A 前后同口径可比）。
//   2) 测试平台优先取脚本声明且启用的平台，其次脚本声明的其它平台（移出 order 的脚本也能被测到）。
//   3) 平台搜不到免费候选（no-free-candidate）只说明该平台匿名池为空，不计为脚本失败（单列 skipped）。
//   4) 完整曲体量（PK-P44）：按 Content-Range 总字节 ÷ 候选曲长估算码率 >= 80 kbps 记 fullTrack（剔除 20–60s 试听片段）。
//   5) 脚本沙箱里留了 interval，结束时必须显式 process.exit(0)。

import { readFile, readdir } from 'node:fs/promises';
import crypto from 'node:crypto';
import { ScriptInstance } from '/app/lib/runtime.mjs';
import { mapToPlatform, buildMusicInfo } from '/app/lib/mapping.mjs';
import { detectAudio } from '/app/lib/racer.mjs';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const PLATFORMS = ['kw', 'wy', 'kg', 'mg', 'tx'];

const out = { probe: 'lx-per-script', version: 2, at: new Date().toISOString(), scripts: [], pools: {}, sandboxAsyncErrors: [] };
// 探针进程级隔离（仅一次性探针容器）：旧镜像未修 4A 时，第三方脚本未捕获异常不应让探针进程中途死亡；记录证据继续测。
process.on('uncaughtException', (err) => {
  out.sandboxAsyncErrors.push({ type: 'uncaughtException', message: String(err?.message || err).slice(0, 200), at: new Date().toISOString() });
});
process.on('unhandledRejection', (reason) => {
  out.sandboxAsyncErrors.push({ type: 'unhandledRejection', message: String(reason?.message || reason).slice(0, 200), at: new Date().toISOString() });
});
const nowMs = () => Number(process.hrtime.bigint() / 1000n) / 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function probeStream(url, timeoutMs = 15000) {
  const started = nowMs();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { 'User-Agent': UA, Range: 'bytes=0-65535' },
      redirect: 'follow',
      signal: ctrl.signal,
    });
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    const cr = res.headers.get('content-range') || '';
    const cl = res.headers.get('content-length');
    let totalSizeBytes = null;
    const m = /\/(\d+)\s*$/.exec(cr);
    if (m) totalSizeBytes = Number(m[1]);
    else if (res.status === 200 && cl) totalSizeBytes = Number(cl);
    const chunks = [];
    let read = 0;
    let ttfbMs = null;
    const reader = res.body?.getReader();
    if (reader) {
      while (read < 65536) {
        const r = await reader.read();
        if (r.done) break;
        if (r.value?.length) {
          if (ttfbMs === null) ttfbMs = nowMs() - started;
          chunks.push(Buffer.from(r.value));
          read += r.value.length;
        }
      }
      try { await reader.cancel(); } catch { /* ignore */ }
    }
    const totalMs = nowMs() - started;
    const buf = Buffer.concat(chunks, read);
    const det = detectAudio(buf);
    const sizeOk = totalSizeBytes !== null ? totalSizeBytes >= 32768 : read >= 16384;
    const playable = det.magic && sizeOk && (res.status === 200 || res.status === 206)
      && !/text\/html|application\/json|text\/xml/.test(ct);
    return {
      playable, status: res.status, contentType: ct || null, totalSizeBytes, bytesRead: read,
      ttfbMs: ttfbMs === null ? null : Math.round(ttfbMs), totalMs: Math.round(totalMs),
      audioFormat: det.format, audioMagic: det.magic,
      error: playable ? null : (!det.magic ? 'no audio magic' : (sizeOk ? 'non-audio content-type' : 'too small (preview/error page)')),
    };
  } catch (error) {
    return {
      playable: false, status: null, contentType: null, totalSizeBytes: null, bytesRead: 0,
      ttfbMs: null, totalMs: Math.round(nowMs() - started), audioFormat: null, audioMagic: false,
      error: error?.name === 'AbortError' ? 'timeout' : String(error?.message || error).slice(0, 160),
    };
  } finally {
    clearTimeout(timer);
  }
}

const POOL_KEYWORDS = ['音乐', '爱', '心', '夜', '青春', '海', '光', '雨', '风', '时间'];

async function buildPool(platform) {
  const pool = [];
  const seen = new Set();
  for (const kw of POOL_KEYWORDS) {
    if (pool.length >= 3) break;
    try {
      const mapped = await mapToPlatform(platform, { title: kw, artist: '', durationMs: 0 });
      if (!mapped || mapped.__error) continue;
      if (mapped.restrictedOnly) continue;
      if (!mapped.id || seen.has(mapped.id)) continue;
      seen.add(mapped.id);
      pool.push({
        id: mapped.id, title: mapped.title, artist: mapped.artist, album: mapped.album,
        durationMs: mapped.durationMs, raw: mapped.raw || {}, keyword: kw,
      });
    } catch { /* 平台搜索失败换下一个关键词 */ }
    await sleep(150);
  }
  return pool;
}

function summarize(list) {
  const tests = list.reduce((a, s) => a + (s.total || 0), 0);
  const ok = list.reduce((a, s) => a + (s.ok || 0), 0);
  const fullTrackOk = list.reduce((a, s) => a + (s.fullTrackOk || 0), 0);
  const skipped = list.reduce((a, s) => a + (s.skipped || 0), 0);
  const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : null);
  return {
    scripts: list.length,
    loadable: list.filter((s) => s.status === 'ready').length,
    tests, ok, rate: pct(ok, tests),
    fullTrackOk, fullTrackRate: pct(fullTrackOk, tests),
    skipped,
  };
}

async function main() {
  const orderRaw = JSON.parse(await readFile('/app/platform-best-order.json', 'utf8'));
  const order = orderRaw.platforms || orderRaw;
  const manifest = JSON.parse(await readFile('/app/scripts-manifest.json', 'utf8'));
  const files = await readdir('/app/scripts');
  const available = new Set(files.filter((f) => f.endsWith('.js')));

  const activeIds = new Set();
  const orderChains = new Map();
  for (const [platform, chain] of Object.entries(order)) {
    for (const entry of chain) {
      const id = entry.id;
      activeIds.add(id);
      if (!orderChains.has(id)) orderChains.set(id, []);
      orderChains.get(id).push(platform);
    }
  }

  const allIds = [];
  for (const m of manifest) {
    const id = String(m.file || '').replace(/\.js$/, '');
    if (id && !allIds.includes(id)) allIds.push(id);
  }
  for (const id of activeIds) if (!allIds.includes(id)) allIds.push(id);

  out.scriptFileCount = files.filter((f) => f.endsWith('.js')).length;
  out.manifestCount = manifest.length;
  out.activeScriptIds = [...activeIds].sort();
  out.orderPlatforms = Object.fromEntries(Object.entries(order).map(([p, c]) => [p, c.length]));

  const poolFull = new Map();
  for (const p of PLATFORMS) {
    const pool = await buildPool(p);
    poolFull.set(p, pool);
    out.pools[p] = pool.map((x) => ({ id: x.id, title: x.title, artist: x.artist, durationMs: x.durationMs, keyword: x.keyword }));
    await sleep(200);
  }

  for (const id of allIds) {
    const rec = {
      id, fileName: `${id}.js`, present: available.has(`${id}.js`),
      inActiveOrder: activeIds.has(id),
      orderPlatforms: orderChains.get(id) || [],
      tests: [], ok: 0, fail: 0, skipped: 0, fullTrackOk: 0,
    };
    out.scripts.push(rec);
    if (!rec.present) {
      rec.loadError = 'script file missing in /app/scripts';
      rec.status = 'missing';
      continue;
    }

    let inst = null;
    const tLoad = nowMs();
    try {
      const code = await readFile(`/app/scripts/${id}.js`, 'utf8');
      const sha256 = crypto.createHash('sha256').update(code).digest('hex');
      inst = new ScriptInstance({ id, fileName: `${id}.js`, code, sha256, log: () => {} });
      await inst.ensureReady(16000);
      rec.loadMs = Math.round(nowMs() - tLoad);
      rec.status = inst.status;
      rec.name = inst.meta?.name || '';
      rec.version = inst.meta?.version || '';
      rec.declaredPlatforms = Object.keys(inst.declared || {});
    } catch (error) {
      rec.loadMs = Math.round(nowMs() - tLoad);
      rec.status = 'failed';
      rec.loadError = String(error?.message || error).slice(0, 160);
      continue;
    }

    const declared = new Set(rec.declaredPlatforms || []);
    // 优先：在 order 链里且已声明的平台；其次：脚本已声明的其余平台；最多 2 个（与原探针样本量一致）
    const activeFirst = rec.orderPlatforms.filter((p) => declared.has(p));
    const restDeclared = PLATFORMS.filter((p) => declared.has(p) && !activeFirst.includes(p));
    const targets = [...activeFirst, ...restDeclared].slice(0, 2);

    for (const platform of targets) {
      const pool = poolFull.get(platform) || [];
      if (!pool.length) {
        rec.tests.push({ platform, result: 'no-free-candidate', skipped: true, reason: '该平台搜不到非受限免费候选（平台搜索不可用或全受限）' });
        rec.skipped += 1;
        continue;
      }
      const picks = pool.slice(0, 2);
      for (const cand of picks) {
        const t = { platform, song: cand.title, artist: cand.artist, candidateId: cand.id, durationMs: cand.durationMs || 0 };
        const info = buildMusicInfo(platform, { title: cand.title, artist: cand.artist, durationMs: cand.durationMs }, cand);
        const t0 = nowMs();
        try {
          const raw = await inst.musicUrl(platform, info, '128k', 8000);
          t.musicUrlMs = Math.round(nowMs() - t0);
          if (!raw || typeof raw !== 'string') { t.result = 'no-url'; t.reason = 'musicUrl 返回空'; rec.fail += 1; rec.tests.push(t); continue; }
          const url = raw.replace(/^http:\/\//, 'https://');
          t.urlHost = (() => { try { return new URL(url).host; } catch { return ''; } })();
          t.stream = await probeStream(url, 15000);
          t.result = t.stream.playable ? 'ok' : 'unplayable';
          t.reason = t.stream.error || null;
          if (t.stream.playable) {
            rec.ok += 1;
            const durSec = (t.durationMs || 0) / 1000;
            const totalBytes = t.stream.totalSizeBytes || 0;
            const kbps = durSec > 0 && totalBytes > 0 ? (totalBytes * 8) / durSec / 1000 : 0;
            t.kbpsVsDur = Math.round(kbps * 10) / 10;
            // 完整曲体量：折算码率 >=80kbps（试听 20–35s 片段折算只有 8–20kbps）；未知总字节时不冒充完整曲
            t.fullTrack = kbps >= 80;
            if (t.fullTrack) rec.fullTrackOk += 1;
          } else {
            rec.fail += 1;
          }
        } catch (error) {
          t.musicUrlMs = Math.round(nowMs() - t0);
          const msg = String(error?.message || error).slice(0, 160);
          t.result = /restricted|会员|vip|付费|版权/i.test(msg) ? 'restricted' : 'error';
          t.reason = msg;
          rec.fail += 1;
        }
        rec.tests.push(t);
        await sleep(200);
      }
    }
    rec.total = rec.ok + rec.fail;
    rec.rate = rec.total ? Math.round((rec.ok / rec.total) * 1000) / 10 : null;
    rec.fullTrackRate = rec.total ? Math.round((rec.fullTrackOk / rec.total) * 1000) / 10 : null;
    inst.dispose();
  }

  out.summary = summarize(out.scripts);
  out.activeSummary = summarize(out.scripts.filter((s) => s.inActiveOrder));
  out.removedSummary = summarize(out.scripts.filter((s) => !s.inActiveOrder));
}

try {
  await main();
} catch (error) {
  out.fatal = String(error?.message || error).slice(0, 300);
}

console.log('###JSON###' + JSON.stringify(out));
process.exit(0);

PROBE_EOF
rc=$?
echo "ephemeral rc=$rc"
if [ -s "$TMP_JSON" ] && grep -q '###JSON###' "$TMP_JSON"; then
  mv -f "$TMP_JSON" "$OUT"
  python3 -c "import json,sys; raw=open(sys.argv[1]).read(); d=json.loads(raw[raw.find('###JSON###')+10:]); print('summary', d.get('summary')); print('activeSummary', d.get('activeSummary')); print('removedSummary', d.get('removedSummary')); print('orderPlatforms', d.get('orderPlatforms'))" "$OUT"
else
  echo "probe failed, stderr:"; head -c 600 "${OUT}.err"; rm -f "$TMP_JSON"
fi
docker ps -a --filter status=exited --format '{{.Names}} {{.Status}}' | grep -v '^$' || echo "no exited containers left"
