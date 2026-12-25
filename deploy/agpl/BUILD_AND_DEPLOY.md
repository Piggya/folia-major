# 拾音 PickUp（基于 Folia v0.8.3 / commit `69dc5296` 修改版）构建与部署说明

- 许可协议：GNU Affero General Public License v3.0（AGPL-3.0，与上游 Folia 相同）。
- 上游仓库：`https://github.com/chthollyphile/folia-major`（提交 `69dc5296`）。
- 本地源码基线快照提交：`ec8b699`（仅包含自部署调整基线），新壳与第二段改动提交序列：`ec8b699` → `09daae3` → `73b0799` → `25bd8ae`。
- 对应源码获取地址：`https://music.xyspace.asia/source/`（本目录 `BUILD_AND_DEPLOY.md` 同步放入各源码包）。

## 1. 包含内容

| 文件 | 内容说明 |
|---|---|
| `frontend-source.tar.gz` | 完整对应源码（`git archive` 自分支 `feat/pickup-shell` 提交 `25bd8ae`）：含拾音新壳 `src/components/pickup/*`、`src/App.tsx`、`src/hooks/useAccountReads.ts`、`src/services/onlineMusic/omni.ts` 隔离改动、`index.html`、`vite.config.ts`、`dev/build/pickupPrecachePlugin.mjs`、`deploy/docker/backend/`（含 `/api/pickup/*` 后端路由 `server.mjs` 与 `pickup/*.mjs`）、`LICENSE`、`public/licenses/` 等；不含 `node_modules` 与 `dist` |
| `frontend-changes.patch` | 相对本地基线提交 `ec8b699`（上游 `69dc5296` + 自部署最小基线）的统一 diff，逐个文件列出全部修改与新增（可用 `git apply` 或 `patch -p1` 应用） |
| `backend-pickup-source.tar.gz` | **线上实际运行**的后端目录 `/opt/folia/pickup-backend/`（`server.mjs` + `pickup/*.mjs`）与 `/opt/folia/pickup-sanitize/pickup-log-sanitize.mjs`，与线上 bind mount 逐字节一致 |
| `sidecar-bodian.tar.gz` | **线上实际运行**的波点 sidecar 目录 `/opt/folia/sidecar-bodian/`（无状态按浏览器凭据转发版 `server.mjs`、`web.mjs`、`lib/core.mjs`、`Dockerfile`、`package.json`、`package-lock.json`、`LICENSE`、`NOTICE`） |
| `sidecar-anonymous.tar.gz` | 公共聚合 + 内部匿名兜底 sidecar（上游网易云公共镜像 + 酷狗/酷我/咪咕并联） |
| `sidecar-lx-api.tar.gz` | 洛雪（LX Music）自定义源聚合 sidecar 胶水源码与 `NOTICE.md`、`scripts-manifest.json`（不含第三方脚本本体） |
| `licenses-and-notices.tar.gz` | bodian-music-api 与 LX 相关 `LICENSE` / `NOTICE` 文本，以及 `lx-api` 的 `scripts-manifest.json` 原件副本（便于直接审阅） |
| `compose-overrides.tar.gz` | 服务器实际使用的全部 compose 文件（`compose.yaml` 及 6 个覆盖文件 + 新增的 `compose.pickup.yaml`）和 `pickup-log-sanitize.mjs`（不含 `.env`、不含任何密钥或会话文件） |

## 2. 自行构建前端

```bash
# 解压 frontend-source.tar.gz 后进入目录（需 Node 20+，推荐 Node 24）
npm ci
npm run build
# 若类型检查：npx tsc --noEmit
# 构建产物位于 dist/：
# - index.html title 为「拾音 PickUp · 静听此刻」，无外部 aistudiocdn importmap
# - sw.js precache 经 dev/build/pickupPrecachePlugin.mjs 裁剪为约 120 条（仅入口闭包 + classic 歌词层）
```

前端产物发布注意（踩坑手册 PK-P18）：
- `/opt/folia/dist` 在 compose 中通过目录 bind（`compose.custom-ui.yaml`）挂载到 `folia-gateway-1:/usr/share/nginx/html:ro`。
- **不要 `mv` 掉 `/opt/folia/dist` 目录本身**（inode 变化会导致 gateway 容器仍指向旧目录）。应保持 `dist` 目录 inode 不变：先把新的 `assets/`（带 hash）复制进去并保留旧 hash 文件，再用同目录临时文件 + `os.replace`/`mv` 原子替换顶层文件，最后替换 `sw.js` 与 `index.html`。
- 部署前务必备份：`cp -a /opt/folia/dist /opt/folia/dist.bak-$(date +%Y%m%d-%H%M%S)`，并备份 `/www/server/panel/vhost/nginx/music.xyspace.asia.conf`。

## 3. 构建与运行 sidecar

- 波点 sidecar（无状态版）：
  ```bash
  tar -xzf sidecar-bodian.tar.gz
  cd sidecar-bodian
  docker build -t folia-bodian-source:1.0.0 .
  ```
  会话处理：`server.mjs` 不读写任何文件，浏览器凭据通过请求头 `X-Bodian-Session`（`uid=..; token=..`）传入，单次请求内构造临时会话对象；扫码未确认句柄在纯内存 Map 中按 `clientId` 隔离（TTL 10 分钟），确认后立即把 `uid/token` 放进响应体交给浏览器 `localStorage`，内存回执 20 秒后清零删除。
- 匿名 sidecar：`docker build -t folia-anonymous-source:1.0.0 .`。
- LX sidecar：先按包内 `scripts-manifest.json` 把第三方脚本以 `<shortHash>.js` 放入 `scripts/` 并核对 sha256，再 `docker build -t folia-lx-source:1.0.0 .`。

## 4. 启动 / 更新后端与受管容器（不重启 Docker、不动 gateway 容器）

所有 bind 源文件必须**先就位**（Docker 若遇到不存在的宿主机文件 bind 源会自动创建空目录），再执行：

```bash
cd /opt/folia
# 假设线上实际运行文件已放在：
#   /opt/folia/pickup-backend/{server.mjs,pickup/*.mjs}
#   /opt/folia/sidecar-bodian/{server.mjs,web.mjs,lib/core.mjs}
#   /opt/folia/pickup-sanitize/pickup-log-sanitize.mjs
docker compose \
  -f compose.yaml \
  -f compose.netease.yaml \
  -f compose.custom-ui.yaml \
  -f compose.sources.yaml \
  -f compose.bodian.yaml \
  -f compose.lx.yaml \
  -f compose.pickup.yaml \
  up -d --no-deps --force-recreate backend bodian-api kugou-api netease-api qq-api
```

**必做收尾（踩坑手册 PK-P17）**：
gateway 容器内 nginx 对 `proxy_pass http://backend:3000` 等域名只在启动时解析一次 IP。上述 `force-recreate` 后容器内网 IP 可能重排，如果不刷新 gateway 的 nginx，外网 `/api/` 会被转到别的 sidecar 返回 `Cannot GET`。在不重启 gateway 容器的前提下执行：

```bash
docker exec folia-gateway-1 nginx -c /tmp/nginx.conf -s reload
curl -sk https://music.xyspace.asia/api/pickup/healthz   # 期望 {"ok":true,"service":"pickup-backend"}
```

宝塔 nginx 配置要求：
- `location = /` 与 `location = /index.html`：`Cache-Control: no-cache`，`proxy_cache off`。
- `location ^~ /assets/`：`Cache-Control: public, max-age=31536000, immutable`，`proxy_cache off`。
- `location = /sw.js` 与 `location = /runtime-config.js`：`no-cache`（`runtime-config.js` 由 gateway 动态生成音源模块列表）。
- `location ^~ /api/pickup/`：`proxy_cache off`（覆盖宝塔全局 `proxy.conf` 的 `proxy_cache cache_one`）、`proxy_buffering off`、`proxy_request_buffering off`、透传 `Range`、`access_log off`。
- `location ^~ /source/`：`alias /www/wwwroot/music.xyspace.asia/source/;`（独立于前端 SPA 与 `/opt/folia/dist`）。
- 修改后仅执行 `/www/server/nginx/sbin/nginx -t && /www/server/nginx/sbin/nginx -s reload`。

## 5. 凭据与许可证边界

- 所有音乐平台凭据（cookie、token、uid 等）只存于用户自己浏览器的 `localStorage`（键名 `online_provider:<platform>:cookie` / `online_provider:bodian:*` 等），仅在请求转发时经自定义请求头（`X-Pickup-*`）在服务端内存中转发给 `folia-internal` 内网 sidecar，不落盘、不入库、不进 URL query。
- sidecar 预加载 `pickup-log-sanitize.mjs` 对 stdout/stderr 中的 `cookie=`、`token=`、`MUSIC_U=` 等值强制替换为 `<redacted>`。
- 波点 sidecar `web.mjs` 与后端胶水代码为本项目按 AGPL-3.0 编写；其包装的上游 npm 依赖 `bodian-music-api@0.1.2`（Mintcolour）同为 AGPL-3.0，原 `LICENSE` 与 `NOTICE` 随包原样分发，未删改上游版权头。
