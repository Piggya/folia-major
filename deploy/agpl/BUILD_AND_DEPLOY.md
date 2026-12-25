# 拾音 PickUp（基于 Folia v0.8.3 / commit `69dc5296` 修改版）构建与部署说明

- 许可协议：GNU Affero General Public License v3.0（AGPL-3.0，与上游 Folia 相同）。
- 上游仓库：`https://github.com/chthollyphile/folia-major`（提交 `69dc5296`）。
- 本地源码基线快照提交：`ec8b699`（仅包含自部署调整基线），工作分支 `feat/pickup-shell`；对应源码包由该分支指定提交经 `git archive` 导出（精确完整提交哈希见压缩包根目录 `SOURCE_COMMIT` 文件，避免在受 git 跟踪的文档中硬编码 HEAD 哈希产生自引用变更）。
- 对应源码获取地址：`https://music.xyspace.asia/source/`（本目录 `BUILD_AND_DEPLOY.md` 同步放入各源码包）。

## 1. 包含内容

| 文件 | 内容说明 |
|---|---|
| `frontend-source.tar.gz` | 完整对应源码（`git archive` 自分支 `feat/pickup-shell` 分支 `feat/pickup-shell` 指定提交（精确哈希见根目录 `SOURCE_COMMIT`），含第二轮用户反馈 15 条修正）：拾音新壳 `src/components/pickup/*`、`src/components/visualizer/classic/{Visualizer.tsx,tuning.ts}` 与 `settingsPanels.tsx`（classic 歌词对齐档位）、`index.html`（首屏液态玻璃封面）、`public/{icon.svg,favicon.ico,favicon-16x16.png,favicon-32x32.png,favicon-48x48.png,apple-touch-icon.png,icon-192.png,icon-512.png,icon-maskable-512.png}`、`vite.config.ts`、`dev/build/pickupPrecachePlugin.mjs`、`deploy/docker/backend/`（含 `/api/pickup/*` 后端：VIP/受限曲走聚合+洛雪、音质探测接口、封面高清归一）、`LICENSE`、`public/licenses/` 等；不含 `node_modules` 与 `dist` |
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
# - sw.js precache 经 dev/build/pickupPrecachePlugin.mjs 裁剪为 128 条（入口闭包 + classic 歌词层 + 拾音 favicon/PWA 图标；统计口径按 revision: 计数）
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

## 4.1 第二轮用户反馈修正要点（提交 ef5153a 及后续修正）

- **首屏封面**：`index.html` 内联 `#app-splash` 改为豆包 CLI 生成方案 B（居中液态玻璃卡片 + 超大「拾音」字标 + PickUp + 静听此刻 + 声波环）；首页 hero 区（`PickUpPages.tsx` `.pk-hero-cover`）落地同一版式。
- **登录弹层**：`PickUpShell.tsx` 在挂载后 `setTimeout(1000)` 才首次调用 `openLogin`；`LoginModal.tsx` 删除所有描述性/补充性说明句，仅保留平台按钮、扫码提示、状态与报错。
- **侧边栏**：`PickUpShell.tsx` 的 `sideLists` 只取当前登录平台账号歌单（`libraryData.playlists`）或本机收藏歌单（`collectedItems`），未登录/无歌单显示简洁空态，不再出现「精选歌单/推荐」。
- **我喜欢的音乐**：`pickupStore.openLibraryLiked` 改为 `likedFocusSeq` 自增 + `route.focusLiked`，`LibraryPage` 监听后滚动到 `#pk-liked-section` 并高亮。
- **Logo 与 favicon**：左上角 Logo 24→36px（`.pk-brand-logo`），字标/副标间距重调；`public/` 下新增拾音自己的 `icon.svg`、`favicon.ico`、`favicon-16/32/48`、`apple-touch-icon.png`、`icon-192/512.png`、`icon-maskable-512.png`（由豆包图标方案 1 提取图形重绘，去水印），`index.html` 与 `manifest.webmanifest` 正确引用。
- **VIP 曲走聚合/免费通道**：`deploy/docker/backend/pickup/playback.mjs` 的 `resolveAudio` 第③段不再对 `restricted/VIP` 曲短路，会员曲同样并发竞速 `aggregate`（gksm/qijieya）、`aggregate-search`、`lx`（洛雪 23 脚本）、`anon`；只有 ①②③ 全部失败才返回 `subscription-required`；结果新增 `via`（account/aggregate/lx/free）、`freeLane`、`bitrateKbps`、`audioFormat`，前端如实标注「免费通道」。
- **过渡动画**：`pickupTheme.css` 统一 `--dur-in: 260ms / --dur-out: 180ms / --ease: cubic-bezier(.22,1,.36,1)`，全部只动 transform/opacity，相邻元素错开 ≤168ms；`@media (prefers-reduced-motion: reduce)` 关闭非必要动画。
- **广场封面清晰**：后端 `util.mjs` 新增 `coverHd`（网易云封面统一 `?param=500y500`，QQ `T002R300→R500`，酷狗 `{size}→500`），`catalog.mjs` 全量套用；前端 `pickupDataService.hdCover` 兜底并清空旧 `home_v2` 缓存（升 `home_v3`）；`CoverArt` 加载完成后 280ms 淡入高清图，避免空白跳动。
- **搜索框黑框**：`pickupTheme.css` 取消 `:focus-visible` 的深色 `outline: 2px solid var(--accent)`，改为 2px 半透明浅色外发光 + 极淡内高光（`--focus-halo`），鼠标点击无描边、键盘 Tab 可见。
- **歌单卡直接播放**：`pickupStore.playPlaylist(pid)` 先取 `/api/pickup/playlist` 详情拿 `tracks` 再入队；区分「歌单为空」与「加载失败」提示；`PlaylistCard` 播放按钮绑定 `playPlaylist` 并显示 pending 转圈。
- **音质切换**：删除装饰性 `cycleQuality` 循环；新增 `POST /api/pickup/playback/qualities`（按 standard/high/lossless 重新取流并以真实码率比较，单档时 `levels.length===1` 前端不显示按钮）；`StandardPlayerPage.tsx` / `FloatingDock.tsx` 改为向上展开的液态玻璃下拉菜单（Esc/外部点击关闭、↑↓ 选择、Enter 确认，选中后按该档重新取流并提示「已切换音质：XX」）。
- **沉浸层可调项**：`ImmersiveClassicPage.tsx` 新增「调节」面板：歌词对齐（自动/左/中/右，经 `ClassicTuning.lyricAlign` 传入 Folia classic `Visualizer.tsx` 真正影响 `justifyContent`）、字号（0.85–1.4）、字体（黑/宋/等宽）、逐字旋转、排版模式（自适应/旧版）、呼吸浮动、单词间距、防止文字重叠；`tuning.ts`/`settingsPanels.tsx`/`zh-CN.ts` 同步补齐。

- **外网回归中补抓并修复的细节**：① `pickupStore.toggleLike` 补全搜索结果/首页/榜单等曲对象查找来源并以 `likedSongs` 推导 `likedIds`，修复搜索结果页点喜欢后「角标 1、列表 0」的问题；② `PickUpShell.tsx` 全局 Escape 让位给已打开的音质下拉菜单与沉浸层调节面板（按 Esc 先关子层而不退出底层播放页或沉浸层，子层关闭后再按 Esc 才关闭底层页）；③ 音质当前标签与探测档位标签保持一致（避免菜单当前勾选丢失、按钮显示与菜单不一致）；④ `pickupTheme.css` 清除第 541 行字面量 `\n` 残留；⑤ 音质菜单键盘 ↑↓ 使用 ref 避免 useEffect 重置焦点、Dock 菜单上移 40px 不压播放条；⑥ `backdrop-filter` 统一 `-webkit-` 在前、标准属性在后，确保 lightningcss 压缩后 Chrome 毛玻璃生效。

## 5. 凭据与许可证边界

- 所有音乐平台凭据（cookie、token、uid 等）只存于用户自己浏览器的 `localStorage`（键名 `online_provider:<platform>:cookie` / `online_provider:bodian:*` 等），仅在请求转发时经自定义请求头（`X-Pickup-*`）在服务端内存中转发给 `folia-internal` 内网 sidecar，不落盘、不入库、不进 URL query。
- sidecar 预加载 `pickup-log-sanitize.mjs` 对 stdout/stderr 中的 `cookie=`、`token=`、`MUSIC_U=` 等值强制替换为 `<redacted>`。
- 波点 sidecar `web.mjs` 与后端胶水代码为本项目按 AGPL-3.0 编写；其包装的上游 npm 依赖 `bodian-music-api@0.1.2`（Mintcolour）同为 AGPL-3.0，原 `LICENSE` 与 `NOTICE` 随包原样分发，未删改上游版权头。
