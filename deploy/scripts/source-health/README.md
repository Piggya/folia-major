# Folia 未登录音源健康巡检（服务器本地运行 · 7A）

本目录脚本部署在服务器的 `/opt/folia/scripts/source-health/` 下，由**服务器 root crontab** 调度（服务器时区 `Asia/Shanghai`，CST +0800，即北京时间）。

## 1. 定时任务（crontab -l）

```
# BEGIN Folia source-health (managed, 7A)
# 服务器时区 Asia/Shanghai (CST +0800)，即北京时间 05:30；绝不 exec 进生产容器
30 5 * * * /usr/bin/flock -n /tmp/folia-source-health-cron.lock bash /opt/folia/scripts/source-health/run-inspection.sh light >/dev/null 2>&1
30 5 * * 1 /usr/bin/flock -n /tmp/folia-source-health-cron.lock bash /opt/folia/scripts/source-health/run-inspection.sh full >/dev/null 2>&1
# END Folia source-health
```

- 每日 **05:30** 轻量巡检（`light`）：仅宿主机 `python3` + HTTP 请求 `127.0.0.1:18080`（及只读 `docker inspect` 元数据），约 1 分钟。
- 每周一 **05:30** 全量巡检（`full`）：在轻量基础上追加洛雪逐脚本隔离测试与酷狗公开链路核查，约 4–8 分钟。
- **硬红线**：任何探针都不使用 `exec` 打进生产 sidecar（lx-api / anonymous-api / netease-api 等）。逐脚本隔离测试只通过一次性容器执行：
  `docker run --rm -i --memory 384m --memory-swap 384m --pids-limit 256 --network folia_folia-egress --entrypoint node folia-lx-source:1.0.0 --input-type=module`。

## 2. 手动触发

```bash
# 手动跑一次轻量（与 crontab 完全同一条命令）
/usr/bin/flock -n /tmp/folia-source-health-cron.lock bash /opt/folia/scripts/source-health/run-inspection.sh light

# 手动跑一次全量
bash /opt/folia/scripts/source-health/run-inspection.sh full

# 查看最新报告
ls -1t /opt/folia/scripts/source-health/runs/*.md | head -5
```

## 3. 维护铁律：换源 / 改配置后必跑一次轻量

只要发生以下任一变更，**必须手动跑一次轻量巡检**（涉及洛雪脚本增删或顺序调整时跑一次全量）并与上一份基线 diff：
- 改 `.env` 中 `FALLBACK_AGG_ENABLED` / `FALLBACK_AGG_BASE` / `FALLBACK_AGG_FALLBACK_BASE` 或洛雪相关开关；
- 改 `platform-best-order.json`（增删脚本或调序）、增删 `/opt/folia/lx-api/scripts/*.js`；
- 改 `compose*.yaml`、后端 `/opt/folia/pickup-backend/pickup/*.mjs`（`playback.mjs` / `search.mjs` / `upstream.mjs` / `catalog.mjs` / `util.mjs` / `routes.mjs`）后重建对应容器。

## 4. 判据口径与磁盘保护

- **测试集**：5 首经官方核实的网易云真 ID（`186016` 晴天、`185709` 稻香、`28815250` 平凡之路、`25706282` 夜空中最亮的星、`418603077` 告白气球）+ **真实 `durationMs`**（绝不传 `durationMs:0` 绕过试听拦截）。
- **完整曲判据**：HTTP 200/206 + 音频魔数 + 非 `preview` + 按 `Content-Range` 总字节 ÷ 真实曲长折算码率 **≥80 kbps**。
- **双口径**：同时统计「模拟受限原唱行 API 完整曲率」与「搜索首行同名行实际原唱完整曲率」以及「`auth-required` 误报次数」。
- **磁盘保护**：结果写入 `/opt/folia/scripts/source-health/runs/`；每次结束自动只保留最近 **20 份** `json/md/log`、清理 **14 天前**产物及超时 `.tmp` 目录；脚本互斥锁防并发重入。

## 5. 脚本清单

- `probe-host.py`：宿主机只读探针（Python 3.6 兼容，输出 `###JSON###`）。
- `run-inspection.sh`：轻量/全量调度、汇总 JSON+MD、告警判定、日志与结果保留策略。
- `probe-lx-scripts.mjs`：洛雪逐脚本隔离测试（由 `run-lx-probe.sh` 内嵌到一次性容器执行；同时统计 order 启用脚本与镜像内全部脚本，便于前后对比）。
- `run-lx-probe.sh`：一次性容器启动器（`docker run --rm --memory 384m`）。
- `probe-kugou-lane.sh`：酷狗公开取流风控核查（宿主机 `curl` + `python3`，复用收尾轮已加固版本）。
- `install-source-health.sh`：幂等安装目录权限与 crontab 标记块（不影响宝塔与 acme.sh 原有条目）。
