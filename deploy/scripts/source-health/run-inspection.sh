#!/usr/bin/env bash
# Folia 未登录音源定时巡检入口（服务器 crontab 直调）
# 用法：
#   bash /opt/folia/scripts/source-health/run-inspection.sh light   # 每日 05:30 轻量巡检（纯宿主机 python3 + HTTP，零容器执行）
#   bash /opt/folia/scripts/source-health/run-inspection.sh full    # 每周一 05:30 全量巡检（含一次性容器逐脚本测试，绝不 docker exec）
# 硬红线：
#   1) 绝不用 docker exec 打进生产 sidecar（本脚本非注释行不含 docker exec）；
#   2) 逐脚本隔离测试只用一次性容器 docker run --rm --memory 384m（见同目录 run-lx-probe.sh）；
#   3) 只读线上状态，不改 .env / compose / 不重启任何容器 / 不带任何 Cookie 或 Token。
# 磁盘保护：
#   - 结果与日志统一写入 /opt/folia/scripts/source-health/runs/（文件名带时间戳与模式前缀）；
#   - 每次结束清理：仅保留最近 20 份 summary JSON、20 份报告 md、20 份运行日志；删除 14 天前的产物与残留 .tmp 文件。
set +e
export LANG=en_US.UTF-8
export LC_ALL=en_US.UTF-8
export TZ=Asia/Shanghai

MODE="${1:-light}"
if [ "$MODE" != "light" ] && [ "$MODE" != "full" ]; then
  echo "usage: $0 [light|full]" >&2
  exit 2
fi

BASE_DIR="/opt/folia/scripts/source-health"
RUN_DIR="${BASE_DIR}/runs"
mkdir -p "$RUN_DIR"

# 互斥锁：防止 cron 与手动触发重叠执行
exec 9>"${BASE_DIR}/.inspect.lock"
if command -v flock >/dev/null 2>&1; then
  if ! flock -n 9; then
    echo "$(date '+%F %T %z') another inspection is running, skip ${MODE}"
    exit 0
  fi
fi

TS="$(date '+%Y%m%d-%H%M%S')"
STAMP_HUMAN="$(date '+%Y-%m-%d %H:%M:%S %Z%z')"
LOG_FILE="${RUN_DIR}/${MODE}-${TS}.log"
JSON_OUT="${RUN_DIR}/${MODE}-${TS}.json"
MD_OUT="${RUN_DIR}/${MODE}-${TS}.md"
TMP_DIR="$(mktemp -d "${RUN_DIR}/.tmp-${MODE}-${TS}-XXXXXX")"

cleanup_tmp() {
  rm -rf "$TMP_DIR"
}
trap cleanup_tmp EXIT

exec >>"$LOG_FILE" 2>&1
echo "================================================================"
echo "Folia source-health ${MODE} inspection started at ${STAMP_HUMAN}"
echo "host timezone: $(date +%Z%z) | kernel: $(uname -r)"
echo "red-line check: zero exec into production sidecars; ephemeral docker run --rm --memory 384m only"
echo "================================================================"

# 0. 巡检前内存与磁盘快照（只读）
free -m || true
df -h /opt /tmp || true

# 1. 宿主机只读探针（轻量也跑；全量额外带 --full）
HOST_ARGS=()
if [ "$MODE" = "full" ]; then HOST_ARGS+=(--full); fi
timeout 300 python3 "${BASE_DIR}/probe-host.py" "${HOST_ARGS[@]}" > "${TMP_DIR}/host.raw" 2>"${TMP_DIR}/host.err"
HOST_RC=$?
echo "probe-host.py rc=${HOST_RC} bytes=$(wc -c < "${TMP_DIR}/host.raw")"
if [ -s "${TMP_DIR}/host.err" ]; then head -c 800 "${TMP_DIR}/host.err"; echo; fi

# 2. 全量模式追加：一次性容器逐脚本隔离探针（复用 run-lx-probe.sh，内部 docker run --rm --memory 384m）
LX_JSON="${TMP_DIR}/lx-scripts.txt"
if [ "$MODE" = "full" ]; then
  echo "--- running per-script lx probe in ephemeral container (384m cap) ---"
  bash "${BASE_DIR}/run-lx-probe.sh" "folia-lx-source:1.0.0" "${TMP_DIR}/lx-raw.json" || true
  if [ -s "${TMP_DIR}/lx-raw.json" ]; then
    cp "${TMP_DIR}/lx-raw.json" "$LX_JSON"
  fi
  echo "--- kugou upstream lane check via host curl/python3 (no exec) ---"
  timeout 120 bash "${BASE_DIR}/probe-kugou-lane.sh" > "${TMP_DIR}/kugou-lane.txt" 2>&1 || true
  tail -n 25 "${TMP_DIR}/kugou-lane.txt" || true
fi

# 3. 汇总成机读 JSON 与人读 Markdown
python3 - "$MODE" "${TMP_DIR}/host.raw" "${LX_JSON}" "${TMP_DIR}/kugou-lane.txt" "$JSON_OUT" "$MD_OUT" "$STAMP_HUMAN" <<'PY_SUMMARY'
import io, json, os, sys

mode, host_raw_path, lx_path, kg_path, json_out, md_out, stamp = sys.argv[1:8]

def extract_json(path):
    if not path or not os.path.exists(path):
        return None
    raw = io.open(path, 'r', encoding='utf-8', errors='replace').read()
    idx = raw.find('###JSON###')
    try:
        return json.loads(raw[idx + 10:] if idx >= 0 else raw)
    except Exception:
        return None

host = extract_json(host_raw_path) or {}
lx = extract_json(lx_path)
kg_text = io.open(kg_path, encoding='utf-8', errors='replace').read() if os.path.exists(kg_path) else ''

alerts = []
s = host.get('summary') or {}
if s:
    if (s.get('canonicalApiRate') or 0) < 80:
        alerts.append('修正后 5 首真 ID 原唱 API 完整曲率 %.1f%% < 80%% 告警线' % (s.get('canonicalApiRate') or 0))
    if (s.get('authRequiredFalseAlarms') or 0) > 0:
        alerts.append('出现 %s 次 auth-required 误报' % s.get('authRequiredFalseAlarms'))
for c in host.get('containers') or []:
    if c.get('health') not in ('healthy', 'none'):
        alerts.append('容器 %s 健康状态异常：%s' % (c.get('name'), c.get('health')))
if host.get('healthz'):
    for k, v in host['healthz'].items():
        if not v.get('ok'):
            alerts.append('健康端点 %s 探测失败 http=%s' % (k, v.get('http')))

doc = {
    'schema': 'folia-source-health-server/2',
    'mode': mode,
    'at': stamp,
    'timezone': 'Asia/Shanghai (CST +0800)',
    'redLine': 'zero exec into production containers; lx scripts tested via ephemeral docker run --rm --memory 384m only; no credentials',
    'summary': s,
    'alerts': alerts,
    'host': host,
    'lxScripts': ({
        'summary': lx.get('summary'),
        'activeSummary': lx.get('activeSummary'),
        'removedSummary': lx.get('removedSummary'),
        'sandboxAsyncErrors': lx.get('sandboxAsyncErrors'),
        'scripts': [{
            'id': x.get('id'), 'name': x.get('name'), 'inActiveOrder': x.get('inActiveOrder'),
            'status': x.get('status'), 'tests': x.get('total'), 'ok': x.get('ok'), 'rate': x.get('rate'),
            'fullTrackOk': x.get('fullTrackOk'), 'fullTrackRate': x.get('fullTrackRate'),
        } for x in (lx.get('scripts') or [])],
    } if lx else None),
    'kugouLaneRawTail': kg_text[-2000:] if kg_text else None,
}
io.open(json_out, 'w', encoding='utf-8', newline='\n').write(json.dumps(doc, ensure_ascii=False, indent=2))

md = []
md.append('# Folia 未登录音源%s巡检 · %s' % ('轻量' if mode == 'light' else '全量', stamp))
md.append('')
md.append('- 时区：Asia/Shanghai（CST +0800）')
md.append('- 口径：官方核实 5 首真 ID + 真实 durationMs（无 durationMs:0 绕过）+ Content-Range 折算码率 >=80kbps 判完整曲')
md.append('- 红线：全程不 exec 进生产容器；凭据零携带')
md.append('')
md.append('## 核心指标')
md.append('')
if s:
    md.append('| 指标 | 结果 |')
    md.append('| --- | --- |')
    md.append('| 5 首官方真 ID 原唱（模拟受限行）API 完整曲 | %s/%s (%s%%) |' % (s.get('canonicalApiFullTrackOk'), s.get('canonicalApiTotal'), s.get('canonicalApiRate')))
    md.append('| 搜索首行同名行 → 原唱完整曲 | %s/%s (%s%%) |' % (s.get('firstExactOriginalFullTrackOk'), s.get('firstExactTotal'), s.get('firstExactRate')))
    md.append('| 聚合 sidecar 直取（gksm/qijieya）完整曲 | %s/5 |' % s.get('aggregateSidecarFullTrackOk'))
    md.append('| auth-required 误报次数 | %s |' % s.get('authRequiredFalseAlarms'))
if lx and lx.get('activeSummary'):
    a = lx['activeSummary']
    b = lx.get('summary') or {}
    md.append('| 洛雪启用脚本（order 内 %s 个）可用率 | %s/%s = %s%%（完整曲体量 %s%%） |' % (a.get('scripts'), a.get('ok'), a.get('tests'), a.get('rate'), a.get('fullTrackRate')))
    md.append('| 洛雪镜像内全部 %s 脚本可用率（对照） | %s/%s = %s%% |' % (b.get('scripts'), b.get('ok'), b.get('tests'), b.get('rate')))

md.append('')
md.append('## 5 首明细（API 受限原唱口径 vs 搜索首行同名行）')
md.append('')
md.append('| 歌曲 | 真 ID | 期望曲长 | API 胜出分支 | API 完整曲 | API 折算码率 | 首行同名行来源/时长 | 首行实际完整原唱 | 错误码 |')
md.append('| --- | --- | --- | --- | --- | --- | --- | --- | --- |')
by_title = {}
for r in (host.get('searchFirstExact') or []):
    by_title[r.get('title')] = r
for r in (host.get('e2eCanonical') or []):
    f = by_title.get(r.get('title')) or {}
    fe = f.get('firstExactTitle') or {}
    rr = f.get('resolveOfFirstExact') or {}
    st = r.get('stream') or {}
    md.append('| %s | %s | %.1fs | %s | %s | %s kbps | %s / %ss | %s | %s |' % (
        r.get('title'), r.get('mediaId'), (r.get('durationMs') or 0) / 1000.0,
        r.get('branch') or '—', '✅' if r.get('fullTrackOk') else '❌', st.get('kbps') or '—',
        fe.get('originSrc') or '—', ('%.1f' % (fe['durationMs'] / 1000.0)) if fe.get('durationMs') else '—',
        '✅' if f.get('originalFullTrackOk') else '❌(%s)' % (rr.get('code') or 'not-full'),
        rr.get('code') or '—'))

md.append('')
md.append('## 容器只读快照（docker inspect，不 exec）')
md.append('')
md.append('| 容器 | RestartCount | StartedAt | OOMKilled(历史标记) | Health |')
md.append('| --- | --- | --- | --- | --- |')
for c in (host.get('containers') or []):
    md.append('| %s | %s | %s | %s | %s |' % (c.get('name'), c.get('restartCount'), c.get('startedAt'), c.get('oomKilled'), c.get('health')))

md.append('')
if alerts:
    md.append('## ⚠️ 告警项')
    for a in alerts:
        md.append('- %s' % a)
else:
    md.append('## 告警项：无（所有健康端点正常，未触发阈值告警）')
md.append('')
io.open(md_out, 'w', encoding='utf-8', newline='\n').write('\n'.join(md))
print('WROTE_JSON=' + json_out)
print('WROTE_MD=' + md_out)
print('SUMMARY=' + json.dumps(s, ensure_ascii=False))
print('ALERTS=' + json.dumps(alerts, ensure_ascii=False))
PY_SUMMARY
SUM_RC=$?
echo "summary build rc=${SUM_RC}"
date '+finished at %Y-%m-%d %H:%M:%S %Z%z'

# 4. 保留策略：只保留最近 20 份 .json / .md / .log，并删除 14 天前产物与 2 小时前的 .tmp 残留
cd "$RUN_DIR" || exit 0
for ext in json md log; do
  ls -1t *.${ext} 2>/dev/null | tail -n +21 | xargs -r rm -f
done
find "$RUN_DIR" -maxdepth 1 -type f \( -name '*.json' -o -name '*.md' -o -name '*.log' \) -mtime +14 -delete 2>/dev/null || true
find "$RUN_DIR" -maxdepth 1 -name '.tmp-*' -mmin +120 -exec rm -rf {} + 2>/dev/null || true
echo "kept files count in runs/: $(ls -1 "$RUN_DIR" | wc -l)"
exit 0
