# 拾音 PickUp（基于 Folia v0.8.3 / commit `69dc5296` 修改版）构建与部署说明

- 许可协议：GNU Affero General Public License v3.0（AGPL-3.0，与上游 Folia 相同）。
- 上游仓库：`https://github.com/chthollyphile/folia-major`（提交 `69dc5296`）。
- 修改版源码基线快照提交：`ec8b699`（在上游 `69dc5296` 基础上叠加最小自部署调整），工作分支 `feat/pickup-shell`；对应源码包由该分支指定提交经 `git archive` 导出（精确完整提交哈希见压缩包根目录 `SOURCE_COMMIT` 文件，避免在受 git 跟踪的文档中硬编码 HEAD 哈希产生自引用变更）。
- 对应源码获取地址：`https://music.xyspace.asia/source/`（本目录 `BUILD_AND_DEPLOY.md` 同步放入各源码包）。

## 1. 包含内容

| 文件 | 内容说明 |
|---|---|
| `frontend-source.tar.gz` | 完整对应源码（`git archive` 自分支 `feat/pickup-shell` 指定提交，精确哈希见根目录 `SOURCE_COMMIT`）：拾音界面 `src/components/pickup/*`（含双 deck 音频引擎、pendingSwitch 切歌意图态、分层玻璃主题）、`src/components/visualizer/classic/{Visualizer.tsx,tuning.ts}` 与 `settingsPanels.tsx`（classic 歌词对齐档位）、`index.html`（首屏液态玻璃封面）、`public/{icon.svg,favicon.ico,favicon-16x16.png,favicon-32x32.png,favicon-48x48.png,apple-touch-icon.png,icon-192.png,icon-512.png,icon-maskable-512.png}`、`vite.config.ts`、`dev/build/pickupPrecachePlugin.mjs`、`deploy/docker/backend/`（`/api/pickup/*` 后端：受限曲走聚合与洛雪通道、音质探测接口、封面高清处理）、`LICENSE`、`public/licenses/` 等；不含 `node_modules` 与 `dist` |
| `frontend-changes.patch` | 相对本地基线提交 `ec8b699` 的统一 diff（`git diff --binary ec8b699 <对应提交>`），逐个文件列出全部修改与新增（可用 `git apply` 或 `patch -p1` 应用） |
| `backend-pickup-source.tar.gz` | 线上运行的后端接入代码 `/opt/folia/pickup-backend/`（`server.mjs` + `pickup/*.mjs`）、日志脱敏预加载脚本 `/opt/folia/pickup-sanitize/pickup-log-sanitize.mjs`、未登录音源巡检脚本 `/opt/folia/scripts/source-health/`，以及后端镜像其余运行文件 `backend-inner/`（`package.json`、`package-lock.json`、`shared/`） |
| `sidecar-bodian.tar.gz` | 线上运行的波点 sidecar 目录 `/opt/folia/sidecar-bodian/`（`server.mjs`、`web.mjs`、`lib/core.mjs`、`Dockerfile`、`package.json`、`package-lock.json`、`LICENSE`、`NOTICE`） |
| `sidecar-anonymous.tar.gz` | 公共聚合与匿名并联音源 sidecar（上游公共镜像 + 酷狗/酷我/咪咕并联），与运行容器内 `/app` 代码一致 |
| `sidecar-lx-api.tar.gz` | 洛雪（LX Music）自定义源聚合 sidecar 胶水源码（含 `lib/process-guard.mjs` 进程护栏、`runtime-disabled-scripts.json` 停用脚本记录、`NOTICE.md`、`scripts-manifest.json`；与运行容器内 `/app` 代码一致，不含第三方脚本本体 `scripts/*.js`） |
| `licenses-and-notices.tar.gz` | bodian-music-api 与 LX 相关 `LICENSE` / `NOTICE` 文本，以及 `lx-api` 的 `scripts-manifest.json` 副本（便于直接审阅） |
| `third-party-bodian-music-api.tar.gz` | 第三方依赖 `bodian-music-api` 原样分发的源码包、`LICENSE` 与 `NOTICE`（AGPL-3.0） |
| `compose-overrides.tar.gz` | 服务器实际使用的 Docker Compose 编排文件（`compose.yaml` 及 6 个覆盖文件）和 `pickup-log-sanitize.mjs`（不含 `.env`、不含任何密钥或会话文件） |
| `BUILD_AND_DEPLOY.md` | 本构建与部署说明文档（同时附于各源码压缩包根目录） |

## 2. 自行构建前端

```bash
# 解压 frontend-source.tar.gz 后进入目录（需 Node 20+，推荐 Node 24）
npm ci
npm run build
# 类型检查：npx tsc --noEmit
# 构建产物位于 dist/：
# - index.html title 为「拾音 PickUp · 静听此刻」
# - sw.js precache 经 dev/build/pickupPrecachePlugin.mjs 裁剪（入口闭包 + classic 歌词层 + 拾音 favicon/PWA 图标）
```

前端产物发布注意事项：

- `/opt/folia/dist` 在 compose 中通过目录 bind（`compose.custom-ui.yaml`）挂载到 `folia-gateway-1:/usr/share/nginx/html:ro`。
- **不要 `mv` 掉 `/opt/folia/dist` 目录本身**（inode 变化会导致 gateway 容器仍指向旧目录）。应保持 `dist` 目录 inode 不变：先把新的 `assets/`（带 hash）复制进去并保留旧 hash 文件，再用同目录临时文件 + `os.replace`/`mv` 原子替换顶层文件，最后替换 `sw.js` 与 `index.html`。
- 部署前务必备份：`cp -a /opt/folia/dist /opt/folia/dist.bak-$(date +%Y%m%d-%H%M%S)`，并备份 `/www/server/panel/vhost/nginx/music.xyspace.asia.conf`。
- `index.html` 内联样式与注释若发生变化，务必通过 `npm run build` 重新生成 `sw.js`（Workbox 会同步更新 `index.html` 的预缓存 revision），否则已注册旧 Service Worker 的浏览器可能继续命中旧的预缓存 `index.html`。

## 3. 构建与运行 sidecar

- 波点 sidecar（无状态版）：
  ```bash
  tar -xzf sidecar-bodian.tar.gz
  cd sidecar-bodian
  docker build -t folia-bodian-source:1.0.0 .
  ```
  会话处理：`server.mjs` 不读写任何会话文件，浏览器凭据通过请求头 `X-Bodian-Session`（`uid=..; token=..`）传入，单次请求内构造临时会话对象；扫码未确认句柄在纯内存 Map 中按 `clientId` 隔离（TTL 10 分钟），确认后立即把 `uid/token` 放进响应体交给浏览器 `localStorage`，内存回执 20 秒后清零删除。
- 匿名 sidecar：解压后在其 Dockerfile 所在目录执行 `docker build -t folia-anonymous-source:1.0.0 .`。
- LX sidecar：先按包内 `scripts-manifest.json` 把第三方脚本以 `<shortHash>.js` 放入 `scripts/` 并核对 sha256，再执行 `docker build -t folia-lx-source:1.0.0 .`。`Dockerfile` 会把 `runtime-disabled-scripts.json` 与 `lib/` 一并复制进镜像。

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

重建后端或 sidecar 后的必要步骤：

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

## 4.1 界面与交互改动

- **首屏品牌开场页**：`index.html` 内联 `#app-splash` 为品牌开场页（字标 `clamp(44px,6.2vw,86px)`、收敛字距、右侧声波环 28s 旋转 + 左侧 6s 呼吸、`<head>` 内联脚本首帧前写入 `<html data-pickup-theme>` 跟随明暗主题）；最短停留 580ms、首页数据就绪后经 `src/utils/appSplash.ts` 做 480ms 平滑汇聚退场（只动 transform/opacity，`prefers-reduced-motion` 降级纯淡入淡出，2600ms 强制兜底）。首页原 `.pk-hero-cover` 大 banner 已移除，改为 28px 标题行「今天听点什么」（保留问候语与「随便听听」），站名在首屏只出现一次。
- **登录弹层**：`PickUpShell.tsx` 在开场页汇聚退场后首次调用 `openLogin`（不早于进站 1000ms、与 splash 错开时序）；`LoginModal.tsx` 采用紧凑面板布局（容器宽 460px、标题 21px、平台卡图标 36px、二维码框 176px），保留唯一一句提示「登录状态只保存此设备浏览器 凭据仅在内存短暂过手、即转即丢」（`[data-pk-privacy-note]`）。
- **侧边栏**：`PickUpShell.tsx` 的 `sideLists` 只取当前登录平台账号歌单（`libraryData.playlists`）或本机收藏歌单（`collectedItems`），未登录/无歌单显示简洁空态，不出现「精选歌单/推荐」。
- **我喜欢的音乐**：`openLibraryLiked` 进入专用 `focusLiked` 视图，`LibraryPage` 只渲染「我喜欢的音乐」区块（不再 `scrollIntoView` 滚整页），并短暂高亮 1.6s；`navigate`/`doSearch`/`openLibraryLiked` 通过 `history.pushState` 写 URL（`?page=library&liked=1`、`?page=artist&name=…&platform=…` 等），`initialRoute` 解析 URL 刷新可还原，路由切换时复位 `.pk-content.scrollTop=0`。
- **Logo 与 favicon**：左上角 Logo 36px（`.pk-brand-logo`），字标与副标间距适配；`public/` 下提供拾音自有 `icon.svg`、`favicon.ico`、`favicon-16/32/48`、`apple-touch-icon.png`、`icon-192/512.png`、`icon-maskable-512.png`，`index.html` 与 `manifest.webmanifest` 引用这些图标。
- **VIP 曲走聚合/免费通道**：`deploy/docker/backend/pickup/playback.mjs` 的 `resolveAudio` 第③段不对 `restricted/VIP` 曲短路，会员曲同样并发竞速 `aggregate`（gksm/qijieya）、`aggregate-search`、`lx`（洛雪 23 脚本）、`anon`；只有 ①②③ 全部失败才返回 `subscription-required`；结果新增 `via`（account/aggregate/lx/free）、`freeLane`、`bitrateKbps`、`audioFormat`，前端统一标注「聚合通道」（账号通道显示「账号取流」，内部字段 `via`/`playVia` 与 `data-pk-play-via` 值不变）。
- **过渡动画**：`pickupTheme.css` 统一 `--dur-in: 260ms / --dur-out: 180ms / --ease: cubic-bezier(.22,1,.36,1)`，只动 transform/opacity，相邻元素错开 ≤168ms；`@media (prefers-reduced-motion: reduce)` 关闭非必要动画。
- **广场封面清晰**：后端 `util.mjs` 新增 `coverHd`（网易云封面统一 `?param=500y500`，QQ `T002R300→R500`，酷狗 `{size}→500`），`catalog.mjs` 全量套用；前端 `pickupDataService.hdCover` 兜底并清空旧 `home_v2` 缓存（升为 `home_v3`）；`CoverArt` 加载完成后 280ms 淡入高清图，避免空白跳动。
- **搜索框焦点样式**：`pickupTheme.css` 取消输入框 `:focus-visible` 的深色 `outline: 2px solid var(--accent)`，改为 2px 半透明浅色外发光 + 极淡内高光（`--focus-halo`），鼠标点击无描边、键盘 Tab 可见。
- **歌单卡直接播放**：`pickupStore.playPlaylist(pid)` 先取 `/api/pickup/playlist` 详情拿 `tracks` 再入队；区分「歌单为空」与「加载失败」提示；`PlaylistCard` 播放按钮绑定 `playPlaylist` 并显示 pending 转圈。
- **音质切换**：新增 `POST /api/pickup/playback/qualities`（按 standard/high/lossless 重新取流并以真实码率比较，单档时 `levels.length===1` 前端不显示按钮）；`StandardPlayerPage.tsx` / `FloatingDock.tsx` 采用向上展开的液态玻璃下拉菜单（Esc/外部点击关闭、↑↓ 选择、Enter 确认，选中后按该档重新取流并提示「已切换音质：XX」）。
- **沉浸层可调项**：`ImmersiveClassicPage.tsx` 的「调节」面板包含：歌词对齐（自动/左/中/右，经 `ClassicTuning.lyricAlign` 传入 Folia classic `Visualizer.tsx` 影响 `justifyContent`）、字号（四档 0.85/1.0/1.15/1.3 = 小/标准/大/特大，`pickupStore` 上限同步为 1.3）、字体（黑/宋/等宽）、歌词微调（歌词偏移）、逐字旋转、排版模式、呼吸浮动、单词间距、防止文字重叠，以及动效强度、副字幕、字重、封面柔光浓度、背景动画开关与和声字幕开关；面板按「歌词 ｜ 副字幕 ｜ 背景」三页签收纳，宽 300px、右侧选项 11px、左侧标签 12px。

## 4.2 登录会话、歌词与取流改动

- **波点会话、失效透传与扫码一致性**：
  1. 侧车 `deploy/sidecar-bodian/server.mjs` `/login/status` 不用免登录的 `fond`（`liked_songs`）探活，改用包内签名客户端 `createBodianClient` 直连 `service/playlist/userCreate` 真实鉴权；命中 `-101`/`11012` 或 `auth-required` 返回 `{linked:false, code:'session-expired', message:'登录已失效，请重新扫码'}`；`/user/liked-songs` 也先探活再拉红心，避免空数组冒充正常。
  2. `-101` 透传：侧车对会话失效统一返回结构化 `code:'session-expired'`，并对上游拒绝打不含凭据的结构化日志（`route`/`code`/`upstreamCode`）；前端 `pickupDataService.getLibrary('bodian')` 与 `verifyAllLocalLogins` 直连同源网关 `/bodian/*`（透传至侧车），绕过 backend 的 `safe(..., [])` 默认空值处理，遇到 `session-expired` 抛 `PickupSessionError`，store 从 `verifiedPlatforms` 移除、弹出提示「登录已失效，请重新扫码」并打开波点扫码页；扫码确认成功后自动重拉 `library` 与首页。
  3. deviceId 一致：侧车 `qrApiFor(clientId, deviceId)` 使用请求头 `X-Bodian-Device-Id`（与业务请求同一个浏览器稳定 32 位 hex）创建扫码实例，一个扫码上下文内复用同一 `createBodianApi` 实例（包内 `qrSessions` 闭包绑定实例，不能中途重建），避免扫码设备号与业务设备号不一致。另透传 `X-Bodian-Nickname` 显示昵称。
- **歌词时间偏移**：store 新增 `lyricOffsetMs`（−5000~+5000ms、步进 100ms、`localStorage['pickup_lyric_offset_ms']` 持久化；正数 = 歌词更晚出现）。两处注入共用一条平移后的歌词轴：`pickupAudioEngine.ts` 统一 `lyricTime.set(getLyricTime())`（= 音频 `currentTime - offsetSec`，覆盖 RAF / seek / seeked / loadedmetadata / `setLyricOffsetMs`），`pickupBridge.ts` 逐句命中读 `engine.lyricTime.get()`。不改 Line/Word 原始时间戳、不动音频时钟，进度条与 `seek` 不受影响；点击歌词跳转经 `audioSeekTargetForLyricTime(startTime)` 换算，使落点仍在该行。入口为播放页「歌词偏移」按钮菜单（+0.1 / −0.1 / 归零）与沉浸层调节面板「歌词微调」行。
- **播放页歌词滚轮滑动**：采用 `overflow:hidden` + `mask-image` + `translate3d` 架构，在 `.pk-p-lyrics-viewport` 注册 `passive:false` 原生 wheel 监听并 `preventDefault()/stopPropagation()`（不带动背后页面滚动），累加 `manualOffsetPx` 写入轨道位移；2.6s 无操作或点「回到当前行」自动归零恢复当前行跟随；移动端补 `touch-action:pan-y` 与触摸滑动支持。
- **歌手/专辑可点与搜歌手**：`StandardPlayerPage` 歌手与专辑拆为独立按钮 `.pk-p-link`；专辑有可用 `albumId`（网易云/QQ）直接 `navigate({name:'playlist', pid:'al-ne:…'/'al-qq:…'})` 进专辑详情页，无可用 id 进按专辑筛选的聚合歌曲列表 `AlbumFilterPage`；歌手进 `ArtistPage`（`route.name='artist'`，URL `?page=artist&name=…&platform=…`），列表头显示歌手名 + 平台徽章 + 命中歌曲数，提供平台筛选 chip，同名歌手不做跨平台合并。搜索栏支持「搜歌手」：`SearchTab` 增加 `'artist'` 标签（复用聚合 `/api/pickup/search` 结果按「歌手名归一 + 平台」分组生成歌手卡，单曲结果顶部另有「相关歌手」chip），后端接口契约保持仅有 `keyword`。
- **AGPL 备注**：`.pk-agpl-line` 字号 10px、行高 1.4→1.3、字距 .1px、`left:14px`、`bottom:calc(var(--bb-h) + 14px)`，颜色暗 `#6b7280` / 亮 `#8a90a0`；点击在新浏览器标签页打开 `/source/`，不中断当前播放。
- **液态玻璃参数**：`--glass-blur:28px`、`--glass-sat:170%`、圆角 24/28px，暗色卡底 .40、rim .28、specular .44、亮色卡底 .46、rim .78；弥散光晕 `blur` 72px / 60px；各面板 `backdrop-filter` 统一收敛为 `var(--glass-blur)`/`var(--glass-sat)`（遮罩层 6px/10px 除外），保持 `-webkit-backdrop-filter` 在前、标准属性在后。

## 4.3 视觉样式与播放内核改动

- **按钮与玻璃样式基础**：`.pk-root button` 只重置 `font-family: inherit; outline: none; cursor: pointer`（避免 `font` 简写或 `background` 重置压过单类按钮样式），裸按钮由 `.pk-root .pk-icon-btn` 等显式 `background: transparent` 维持；`--glass-sheen` 本身是完整 `linear-gradient()`，卡片背景拆为 `background-color: var(--glass-card-bg); background-image: var(--glass-sheen);` 两层合法声明。
- **分层玻璃样式**：暗/亮主题各设 `--glass-edge-refract` / `--glass-rim-bottom` / `--glass-thickness`；`--glass-inset`/`-strong` 为「上亮下折光 + 全周内描边」双边内高光；`--glass-shadow`/`-hover`/`--glass-dock-shadow` 叠加贴地影与远投影；`.pk-quick-card`/`.pk-song-table`/`.pk-chart-card`/`.pk-panel-card`/`.pk-bottombar` 的 `::after` 加左右两道斜向反光带（`pointer-events:none`、`border-radius:inherit`）；4 颗 `.pk-glow-orb` 加 `pkOrbFloatA/B/C`（24s/28s/32s 只动 `transform`，`prefers-reduced-motion` 下静止）；`.pk-bottombar` 使用专属玻璃底色（暗 `.46` / 亮 `.48`）、`blur 34px`、`saturate 180%` 与专属弱 sheen（暗 `.06` / 亮 `.26`），不修改全局 `--glass-dock-bg` token。
- **切歌内核**：`pickupAudioEngine.ts` 采用双 deck 架构（`data-pickup-audio` 标记跟随活跃 deck：活跃恒为 `main`、备用恒为 `deck-b`），`preloadOnStandby()` 静音预载 → `crossfadeToStandby(300ms)` 双 GainNode `linearRampToValueAtTime` 交叉淡化 → 交换 deck；`abortCrossfade()`/`cancelStandbyIfSrc()` 处理连续切歌；`pickupStore.ts` 使用 `pendingSwitch` 意图态（预取期间 `currentQueueIndex/currentUid/durationSec/lyricData/positionSec` 不动，标题/进度仍为旧曲）、`SWITCH_HINT_DELAY_MS=1500` 定时置 `switchingHint`、`PREFETCH_BEFORE_END_SEC=12` 曲末后台预取（TTL 30s）、`commitSwitch` 一次性提交新曲（含随流歌词）；`loopMode='one'` 重播与上一首 3 秒规则不走过渡；失败时旧曲继续播放。
- **「正在切换」提示**：`switchingHint && pendingSwitch` 时 Dock `.pk-bb-artist` 临时替换为「正在切换 →《下一首》」（`.pk-switching-text` opacity 0→1 `--dur-2` 220ms 淡入），主标题 `.pk-bb-title` 保持旧曲不动；普通播放页复用 `.pk-p-src-note` 来源行显示同文案；DOM 节点带 `[data-pk-switching-hint="dock"]` / `[data-pk-switching-hint="player"]` 及 `data-pk-switching-visible/-pending/-target/-text` 属性。
- **界面细节**：「我喜欢的音乐」聚焦视图不渲染额外灰框闪烁高亮；AGPL 行在桌面位于 `calc(var(--bb-h) + 18px)`、移动端 `calc(var(--bb-h) + 24px)`；「队列」抽屉可见文案统一为「列表」（组件名与快捷键不变）；播放页沉浸按钮可见文字为「沉浸歌词」、`title="一键进入沉浸动态歌词（快捷键 I）"`。
- **歌词偏移控件**：播放页小按钮「歌词偏移」+ 向上三档菜单（`+0.1` / `−0.1` / `归零`）；偏移为 0 时按钮只显示「歌词偏移」四字（`[data-pk-offset-value]` 节点为空时由 `:empty{display:none}` 隐藏），非 0 时显示 `+0.1s` 数值小字；点选后菜单保持打开；按钮置于歌词区右下角、歌词 viewport 外部的 `.pk-offset-wrap-lyrics` 中，右对齐使用专用 `.pk-align-right` keyframe 避免居中位移动画拉回；`PickUpShell.tsx` 的 Esc 放行白名单包含 `[data-pk-offset-menu]`，Esc 只关菜单不关播放页。
- **来源可点与播放页收起**：`pickupTypes.ts` 定义 `PickUpPlaySource`（playlist/album/artist/search/liked/chart/none），`pickupStore.ts` 提供 `playSource`/`openPlaySource`，`playSongAt` 支持 `source` 参数并在各播放入口透传；播放页来源在可定位时渲染 `[data-pk-open-source]` 链接，点来源/歌手/专辑均先 `closePlayer()` 再 `navigate`；`.pk-overlay-page` 离场为 `transform: translate3d(0, 6%, 0) scale(.99)` + `opacity 0`、`--dur-player-out: 220ms`（进场为 5% 上浮 260ms），失去 `.active` 即 `pointer-events:none`，不遮挡结果页。

## 4.4 未登录音源链路与巡检（后端 / sidecar / 巡检脚本）

以下为未登录状态下的音源链路处理要点：

- **酷狗 20028 归类与开关**：`deploy/docker/backend/pickup/upstream.mjs` 对 `errcode=20028` 归类 `reason:'upstream-blocked'`（不归为需登录）；`playback.mjs` 默认不挂 `kugou-public` 分支（保留 `kugouPublicFreeAudio` 函数本体），仅当环境变量 `PICKUP_KUGOU_PUBLIC_ENABLED === 'true'` 时恢复；`anonymous-api/server.mjs` 在公开聚合无可用地址时返回 `not-playable`，`playback.mjs` 的 `anonymousFreeAudio` 把匿名侧 `auth-required` 归一为 `no-url`，仅「已登录账号分支会话失效」才报需登录。
- **版本与时长匹配**：`catalog.mjs` 酷狗歌曲名拼接 `Suffix`（含 `othername`/`trans_param.songname_suffix` 兼容）；`lx-api/lib/mapping.mjs` 与 `server.mjs` 搜酷狗补齐后缀、`encodeId` 透传平台 `nativeId`（酷我 `DC_TARGETID`、酷狗 `hash`、咪咕 `songId`、网易云 `id`）使 `/lx/audio` 直接取流、`pickBest` 采用时长差硬门槛 `max(4.5s, 目标时长*3%)`；`search.mjs` 采用严格版本词匹配与搜索短版/非原版降权。
- **试听不短路**：`deploy/sidecar-anonymous/lib/aggregate.mjs` 遇到 `freeTrialInfo` 试听片段时不立即短路返回，而是继续请求备选源 qijieya 尝试 320k 完整曲，仅在备选源也无完整曲时回退返回试听地址（`preview:true`），并在响应中附带 `via` 与 `fallbackFrom` 字段。
- **lx-api 进程护栏与竞速预算**：`deploy/sidecar-lx-api/lib/process-guard.mjs` 在 `server.mjs` 启动时安装，捕获未处理的 Promise rejection 与未捕获异常并输出脱敏、限频日志，避免单个第三方脚本异常导致进程退出；沙箱 `lib/runtime.mjs` 对定时器/`setImmediate`/`queueMicrotask` 回调加 try/catch，重复 `updateAlert` 幂等 resolve；`lib/racer.mjs` 支持本家 `nativeId` 直取与本组竞速预算（`budgetMs` / `maxBatches`）后跨源映射接力；`fish_music` 等 7 个不稳定脚本移出 `platform-best-order.json` 竞速位但保留 `scripts-manifest.json` 记录，`runtime-disabled-scripts.json` 记录停用原因并随包分发。
- **公益镜像与巡检**：公共聚合使用 `neteaseapi.gksm.store` 与 `api.qijieya.cn/meting/` 备选；`deploy/scripts/source-health/` 提供巡检探针（`probe-host.py`、`run-inspection.sh`、`probe-lx-scripts.mjs`、`run-lx-probe.sh`、`probe-kugou-lane.sh`、`install-source-health.sh`），可安装到服务器 `/opt/folia/scripts/source-health/` 并配置 crontab（每日 05:30 轻量、每周一 05:30 全量，`flock` 防重入，探针一律在一次性容器 `docker run --rm --memory 384m` 或宿主机中执行，不 exec 进生产容器）。同时提供纯 Python 标准库编写的打包脚本 `deploy/agpl/package_public_source.py`（内部验收文档、日志与临时文件统一由排除规则过滤，不进入任何公开压缩包）。

## 5. 凭据与许可证边界

- 所有音乐平台凭据（cookie、token、uid 等）只存于用户自己浏览器的 `localStorage`（键名 `online_provider:<platform>:cookie` / `online_provider:bodian:*` 等），仅在请求转发时经自定义请求头（`X-Pickup-*`）在服务端内存中转发给 `folia-internal` 内网 sidecar，不落盘、不入库、不进 URL query。
- sidecar 预加载 `pickup-log-sanitize.mjs` 对 stdout/stderr 中的 `cookie=`、`token=`、`MUSIC_U=` 等值强制替换为 `<redacted>`。
- 波点 sidecar `web.mjs` 与后端胶水代码为本项目按 AGPL-3.0 编写；其包装的上游 npm 依赖 `bodian-music-api@0.1.2`（Mintcolour）同为 AGPL-3.0，原 `LICENSE` 与 `NOTICE` 随包原样分发，未删改上游版权头。
