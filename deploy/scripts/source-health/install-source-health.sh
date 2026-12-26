#!/usr/bin/env bash
set -euo pipefail
BASE_DIR="/opt/folia/scripts/source-health"
mkdir -p "$BASE_DIR/runs"
chmod 755 "$BASE_DIR" "$BASE_DIR/runs"
chmod 755 "$BASE_DIR"/*.sh
chmod 644 "$BASE_DIR"/*.py
echo "=== files in $BASE_DIR ==="
ls -la "$BASE_DIR"
bash -n "$BASE_DIR/run-inspection.sh"
bash -n "$BASE_DIR/run-lx-probe.sh"
bash -n "$BASE_DIR/probe-kugou-lane.sh"
python3 -m py_compile "$BASE_DIR/probe-host.py" && echo "py_compile OK"
rm -rf "$BASE_DIR/__pycache__"
echo "=== bash -n all OK ==="

# 配置 crontab（幂等：先剔除本任务旧的标记块，再追加标准块；保留宝塔/acme 原有条目不动）
MARK_BEGIN="# BEGIN Folia source-health (managed)"
MARK_END="# END Folia source-health"
TMP_CRON="$(mktemp /tmp/crontab-folia-XXXXXX)"
crontab -l 2>/dev/null | awk -v e="$MARK_END" '
  /^# BEGIN Folia source-health \(managed/ { skip=1; next }
  $0 == e { skip=0; next }
  !skip { print }
' > "$TMP_CRON" || true
cat >> "$TMP_CRON" <<'EOF'
# BEGIN Folia source-health (managed)
# 服务器时区 Asia/Shanghai (CST +0800)，即北京时间 05:30；绝不 docker exec 进生产容器
30 5 * * * /usr/bin/flock -n /tmp/folia-source-health-cron.lock bash /opt/folia/scripts/source-health/run-inspection.sh light >/dev/null 2>&1
30 5 * * 1 /usr/bin/flock -n /tmp/folia-source-health-cron.lock bash /opt/folia/scripts/source-health/run-inspection.sh full >/dev/null 2>&1
# END Folia source-health
EOF
crontab "$TMP_CRON"
rm -f "$TMP_CRON"
echo "=== crontab after install ==="
crontab -l
date '+server date now: %F %T %Z%z'
