# 拾音 PickUp 第三轮用户反馈 15 条 — 评估报告（2026-12-25）

- 站点：https://music.xyspace.asia
- 分支：`feat/pickup-shell`（HEAD `a0595b9`，评估开始时工作区干净；**本报告只做评估，未改任何产品代码、未 build、未部署、未提交**）
- 上游基线：`baseline/pre-pickup-shell` = `ec8b699`（`git merge-base` 一致），本报告所有 diff 口径以 `ec8b699..a0595b9`
- 线上只读排查：2026-12-25 通过既有 SSH 通道（`pickup-work/ssh_exec.py` + `id_ed25519`）执行只读命令（`sha256sum` / `docker logs` / `docker exec cat` / `curl GET`），**未改配置、未重启容器、未改凭据、未动数据库**
- 证据来源：仓库源码（`src/components/pickup/*`、`src/components/visualizer/classic/*`、`deploy/docker/backend/pickup/*`、`deploy/sidecar-bodian/*`）、线上容器内 `bodian-music-api@0.1.2` 包源码、网关 access log、`pickup-work/evidence/online/**`

> 术语纠正（避免实施轮找错目录）：上游 classic 沉浸歌词渲染器是 **`src/components/visualizer/classic/Visualizer.tsx`**（模式注册 `classic/entry.tsx`），**不在** `src/components/ponder/`（那是引导页）。`src/utils/lyrics/**`、`src/stores/**`、`src/components/panelTab/**` 在拾音分支上**零改动**，仍是原版。

---

## 0. 结论速览

| 分类 | 条目 | 数量 |
|---|---|---|
| 真 bug（改错/功能没接上） | 3 波点歌单同步、4 我喜欢的音乐整页抬高、8 登录提示语被删、12 歌词滚轮文案与实现不符 | 4 |
| 小改（视觉/文案/交互） | 1 首屏字号与波纹、2 删首页 banner、5 源标注统一、6 调节面板竖排、9 AGPL 备注变小、15 首屏跟随主题 | 6 |
| 中改（需要动状态/跨层） | 7 歌词时间偏移、10 歌手专辑可点、11 搜歌手、13 首屏汇聚过渡、14 玻璃观感 | 5 |
| 需用户拍板 | A banner 删留、B 偏移语义、C 歌手专辑跳转形态 | 3 |

整体工作量：**一轮做完全部 15 条 ≈ 3.5~5 人日**（含 build、部署、`/source/` 重打、回归）。**建议一次做完**：其中 3/4/8/12 是缺陷，越晚修越容易被误认为"新功能"；7/10/11 若拆成第二轮会让沉浸层与搜索两条链各动一次，回归成本反而更高。

---

## 第一部分 · 线上只读排查：波点歌单同步失败根因

### 1.1 结论（一句话）

**侧车和前端都实现了波点歌单接口，前端分支也正确；真正断在"登录态被上游判为失效"这一层 —— 上游 `service/playlist/userCreate`（自建歌单）与 `service/playlist/fond`（我喜欢的音乐）对当前浏览器携带的波点凭据返回 `code -101「登录失效」`，而侧车的 `/login/status` 却用一个"不需要登录"的接口探活、造成"已登录"假阳性，后端再用 `safe(..., [])` 把错误吞成空数组，于是前端只看到"没有歌单"、接口还返回 200。**

### 1.2 线上只读核对（基线可信）

| 检查 | 结果 |
|---|---|
| 线上侧车代码 vs 本地仓库 | **逐文件一致**：`/opt/folia/sidecar-bodian/server.mjs` `715f9879…4190` = 本地 `deploy/sidecar-bodian/server.mjs`；`web.mjs` `91ab2d8a…f9c` 一致；`lib/core.mjs` `46b3e412…58` 一致 |
| 线上后端胶水层 vs 本地 | **一致**：`upstream.mjs` `558d8b5e…416`、`catalog.mjs` `adabc91f…816`、`routes.mjs` `d9aa6fa4…56f`、`search.mjs` `7695a5e1…bf7` 全部与本地逐字节相同 |
| 容器状态 | `folia-bodian-api-1` running、`ReadOnly=true`、`Mem=64MiB`、RestartCount=0 |
| 侧车日志 | 仅一行 `[folia-bodian-source] stateless listening on 3000`，**无任何报错**（侧车不打印请求日志，也不打印凭据） |
| 网关 access log（今日） | `/api/pickup/auth/qr/start` 18 次、`/api/pickup/auth/qr/check` 28 次、`/api/pickup/library` **6 次**、其余为 home/search/playback |
| 凭据通道 | 浏览器 → `X-Pickup-Bodian` → 后端 `upstream.mjs:62` `cleanRaw('x-pickup-bodian')` → 内存转发 `X-Bodian-Session`（`upstream.mjs:646`）→ 侧车 `server.mjs:81` `sessionOf()` 单次请求内构造临时会话；**不落盘、不入库、不进 URL query、不写日志**（与既有验收 `evidence/online/final/acceptance-report.json` 的 `bodianIsolation` 一致） |

### 1.3 接口实现与返回结构（已确认存在，非"没实现"）

侧车 `deploy/sidecar-bodian/server.mjs`：

| 路由 | 行号 | 上游操作 | 返回结构 |
|---|---|---|---|
| `/user/playlists` | 463-483 | `user_playlists` | `{ items: [{ id, name, coverUrl, count }], total }` |
| `/user/liked-songs` | 485-493 | `liked_songs` | `{ items: [songJson] }` |
| `/playlist/tracks` `/album/tracks` `/artist/songs` | 509-528 | `playlist_tracks` / `album_tracks` / `artist_songs` | `{ items, total, hasMore }` |
| `/playlist/detail` `/album/detail` `/artist/detail` | 530-547 | 对应 detail | `{ id, type, name, coverUrl, trackCount }` |
| `/search` `/song` `/audio` `/lyric` `/cover` | 261-352 | — | 见源码 |

前端分支**存在且正确**：`pickupDataService.ts:190` 组 `X-Pickup-Bodian`，`:191-192` 组 client/device 头，`:480` `GET /api/pickup/library?platform=bodian`；`pickupStore.ts:953-965` `loadLibrary()` → 后端 `catalog.mjs:755-776` `myPayload('bodian', …)` → `upstream.mjs:692-701` `userPlaylists()` / `likedSongs()`。

### 1.4 根因链（证据到结论）

1. **上游要 `userId` 参数，侧车传对了。** 直连上游实测：
   - `service/playlist/fond` 不传 `userId` → `{"code":-1,"msg":"Required request parameter 'userId' … is not present"}`；
   - 传 `userId+fromUid+uid+token` → `{"code":200,"data":{}}`。
   → npm 包 `bodian-music-api@0.1.2` 的 `library.cjs` `paramsForUser()`（`userId`+`fromUid`）**与上游要求一致**，参数不是问题。
2. **需要登录的接口对当前凭据返回「登录失效」。** 侧车带伪造凭据（`X-Bodian-Session: uid=1; token=fake`）实测：
   - `GET /user/playlists` → `{"error":{"code":"invalid-response","message":"Bodian rejected the request (code -101)"}}`；
   - 直连上游 `service/playlist/userCreate` → `{"code":-101,"msg":"登录失效"}`（两种参数组合结果一致）→ **-101 是会话失效，不是参数错误**。
3. **「已登录」是假阳性。** 侧车 `/login/status`（`server.mjs:354-365`）拿 `liked_songs` 探活，而 `liked_songs` 的第一步 `fond` **不需要有效登录**（任意 uid 都返回 200）。实测伪造凭据 → `GET /login/status` 返回 `{"linked":true,"id":"1","name":"波点用户"}`。npm 包 README 自己也写明 `login_status` "只返回本地恢复的用户信息，**不声称进行了实时远端鉴权**"。
4. **错误被吞成空数组。** `catalog.mjs:759-762` `safe(() => up.bodian.userPlaylists(opts), [])` → -101 → `[]` → `playlists: []`、`likedSongs: []`，接口仍返回 200。
5. **线上实证吻合。** 今日真实浏览器（Chrome，非 Headless）09:10:18 与 09:10:21 两次 `GET /api/pickup/library` 响应体 **173 字节**；按本次实测的响应结构，173 字节 = `{ok:true, platform:"bodian", profile:{id:"79839171",…}, vip:false, playlists:[], likedSongs:[], likedIds:[], dailySongs:[]}`（uid 8 位时的精确长度）→ **波点已登录、profile 在、但歌单与红心全空**。09:10:47 的 `POST /api/pickup/auth/status` 返回 136 字节（含 bodian 账号）→ 与"假阳性已登录"完全一致。
6. **QQ 为什么可以。** QQ 分支走 `up.qq.userPlaylist(creds.qq, profile.id)`（`catalog.mjs:722`），网易云/酷狗各走各自接口，均不依赖波点这套"用 `fond` 探活 + `userCreate` 拉自建歌单"的组合。

### 1.5 为什么还剩"两种可能"要用户扫码才能分清

波点侧车在**扫码阶段**用的是**随机 deviceId**（`server.mjs:129` `crypto.randomBytes(16)`），而后续业务请求用的是浏览器稳定 deviceId（`X-Pickup-Bodian-Device` → `bodian:device_id`，`pickupDataService.ts:83-88`）；若上游把会话绑定设备/风控，就会"扫码成功、鉴权全挂"。同时波点 token 有有效期，**本项目没有任何续期机制**（扫码一次存 localStorage，之后只增不减）。这两种可能无法用伪造凭据区分，必须用户本人扫码复现一次。

### 1.6 修复方案与工作量

| # | 改动 | 文件 | 工作量 |
|---|---|---|---|
| F1 | **登录态探活真实化**：侧车 `/login/status` 改用 `user_playlists`（或 `userCreate`）判定；命中 `-101`/`11012` → 返回 `{linked:false, code:'session-expired'}` | `deploy/sidecar-bodian/server.mjs:354-365` | 小（≈20 行） |
| F2 | **错误不再吞**：`myPayload('bodian')` 区分"未登录 / 登录已失效 / 上游拒绝"，把原因回传前端 | `deploy/docker/backend/pickup/catalog.mjs:755-776` | 小 |
| F3 | **deviceId 一致性**：扫码上下文改用浏览器 `X-Bodian-Device-Id`，与后续请求同一设备 | `server.mjs:117-144` | 小 |
| F4 | **失效可自愈**：前端收到 `auth-required/session-expired` → 提示"登录已失效，请重新扫码"并弹登录窗；扫码成功后重拉 library | `pickupStore.ts`（auth 回调）、`pickupDataService.ts:604-640` | 小 |
| F5 | **昵称透传**（可选，只影响显示）：后端转发 `X-Bodian-Nickname` | `upstream.mjs:642-649` | 极小 |
| F6 | **可观测**（可选）：侧车对上游错误码打一行**不含凭据**的结构化日志（`code`/`route`），便于下次定位 | `server.mjs:550-552` | 极小 |

**总工作量：中**（F1~F4 必做；涉及 1 个侧车文件 + 2 个后端文件 + 2 个前端文件）。
**是否影响第二轮已验收行为**：不影响取流/歌词/音质/沉浸层；只影响波点账号歌单与红心的取数与提示。
**是否需重新 build 与部署**：**需要**（改到 `deploy/docker/backend/pickup/*` 与 `deploy/sidecar-bodian/*` → 重建两个镜像 → `--no-deps --force-recreate backend bodian-api`；**不改 dist 前端产物则前端侧可免 build**，若 F4 也做则前端需 build）。
**是否触发 AGPL `/source/` 重打**：**是**。侧车 `server.mjs`/`web.mjs` 与后端胶水层均属 AGPL-3.0 二次开发产物，随 `/source/` 包分发；任何一处改动都需重新打包并同步 `SOURCE_COMMIT` 与 `SHA256SUMS.txt`。
**仍需用户本人配合**：用真实波点账号扫码一次（确认 -101 是否消失）；这一步**无法由评估方代做**。

---

## 第二部分 · 15 条逐条评估

### ① 首屏：豆包 A 版方向、文字不协调、「拾音」字号太大、右侧波纹圆要动起来

**① 现状与代码定位**

两块 DOM 同时存在，且**内容重复**：

| | 首屏 splash | 首页内容区 banner |
|---|---|---|
| DOM | `index.html:220-258` `#app-splash`（`.pickup-splash-rings` SVG `index.html:221-248`、`.pickup-splash-card` `index.html:249-258`） | `src/components/pickup/PickUpPages.tsx:67-102` `.pk-hero-cover[data-pk-region="hero-cover"]` |
| 样式 | `index.html:30-167`（内联） | `src/components/pickup/pickupTheme.css:480-544` |
| 站名 | `.pickup-splash-brand`：`clamp(68px,10.4vw,148px)` / 800 / `line-height:1` / `letter-spacing:clamp(6px,1vw,18px)`（`index.html:118-126`） | `.pk-hero-brand`：`clamp(46px,5.4vw,68px)` / 800 / `ls:clamp(6px,.7vw,12px)`（`pickupTheme.css:527-536`） |
| slogan | `.pickup-splash-sub`：`clamp(17px,1.9vh,26px)` / `ls:clamp(10px,1.5vw,22px)`（`index.html:141-147`） | `.pk-hero-slogan`：`clamp(14px,1.35vw,19px)` / `ls:clamp(7px,.95vw,14px)`（`pickupTheme.css:540`） |
| 波纹圆 | 右侧 `right:-6vw; min(72vw,860px); opacity:.5` + 左侧 `left:-16vw; min(56vw,640px); opacity:.28`；`stroke rgba(255,255,255,.22)`；**无任何 animation**（`index.html:54-71`） | `.pk-hero-rings`：`right:-90px; 420×420; opacity:.8;` **只有入场** `pkRingsIn 900ms var(--ease) both`（`pickupTheme.css:508-509`），无持续动效 |
| 玻璃卡 | `backdrop-filter: blur(28px) saturate(150%)`，底 `rgba(26,27,38,.52)` + 白 10% 斜向渐变，描边 `rgba(255,255,255,.20)`（`index.html:87-104`） | `blur(26px) saturate(150%)`，底 `var(--glass-card-bg)`，描边 `var(--glass-rim-hover)`（`pickupTheme.css:510-524`） |
| 主题 | **写死深色**（见第 15 条） | 有 `.pk-root[data-theme="light"]` 分支（`pickupTheme.css:501-507`） |

**关键事实（影响决策）**：`#app-splash` 是**加载遮罩**，由 `src/components/AppSplashGate.tsx:9-11` 在 React 首个 effect 里调 `hideAppSplash()`（`src/utils/appSplash.ts:9-16`，`FADE_OUT_MS=320`）移除 → **用户实际看到的"首屏"是 `.pk-hero-cover`，不是 splash**。用户 17:22 说的"首屏文字不协调/字号太大/波纹要动"与"首页顶部大 banner 要删"**指向的是同一块 DOM**。

**② 改动方案（含具体数值）**

推荐把"品牌首屏"职责统一到 **splash**（它是用户真正看到的第一眼），首页 banner 降级/删除（见第 ② 条），splash 侧做三件事：

1. **字号**（splash 站名）：`clamp(68px,10.4vw,148px)` → **`clamp(44px,6.2vw,86px)`**；`font-weight:800` → `700`；`letter-spacing:clamp(6px,1vw,18px)` → `clamp(4px,.6vw,10px)`；`padding-left` 补偿同步改为 `clamp(4px,.6vw,10px)`。
2. **文字排布**：`PickUp` 与「静听此刻」之间补 `margin-top:clamp(6px,1vh,12px)`，`.pickup-splash-rule` 高度 1px → 保持，宽度 `clamp(44px,5vw,72px)` → `clamp(36px,4vw,56px)`，上下 margin `clamp(14px,2.2vh,22px)/clamp(12px,1.9vh,18px)` → `clamp(10px,1.6vh,16px)/clamp(8px,1.4vh,12px)`；slogan `clamp(17px,1.9vh,26px)` → `clamp(14px,1.5vh,20px)`、字距 `clamp(10px,1.5vw,22px)` → `clamp(6px,.9vw,14px)`。**字距过大是"文字不协调"的主因**（18px 字距配 26px 字高，视觉断裂）。
3. **波纹圆动起来**：给两个 `.pickup-splash-rings` 加持续动画（只动 transform/opacity）：
   `animation: pkSplashRingsSpin 28s linear infinite`（`rotate(0→360deg)`，右侧）与 `pkSplashRingsBreath 6s cubic-bezier(.4,0,.2,1) infinite alternate`（`scale(.96)→scale(1.04)` + `opacity .5→.68`，左侧）；
   首页 `.pk-hero-rings` 若保留则用 `pkRingsSpin 32s linear infinite` + `pkRingsBreath 5s ease-in-out infinite alternate`。
   全部在 `prefers-reduced-motion: reduce` 下 `animation: none`（`index.html:162-168` 已有该块，`pickupTheme.css:1198-1213` 也有）。

**③ 工作量与风险**：**小改**。只动 `index.html` 的内联 CSS（+ 首页 rings 的 keyframes），不动组件结构、不动数据链路。风险：splash 是内联在 `index.html`，改淡出时长需 **同步** `index.html:45` 的 `transition: opacity 320ms` 与 `src/utils/appSplash.ts:6` 的 `FADE_OUT_MS`（两处不一致会闪白/闪黑）。**需重新 build**（index.html 进 dist）。**会触发 `/source/` 重打**（index.html 属前端产物，随源码包分发）。

**④ 待用户拍板**：见第 ④ 条（Q1）。

---

### ② 首页顶部大「拾音」banner 栏要删

**① 现状与代码定位**

`src/components/pickup/PickUpPages.tsx:67-102`，`.pk-hero-cover`，仅在 `route.name==='home'` 时渲染（`PickUpShell.tsx:279`）。内含：
- 大字标 `PickUpPages.tsx:82` `<h1 className="pk-hero-brand">拾音</h1>`
- `PickUpPages.tsx:83` `.pk-hero-en` 「PickUp」、`:84` `.pk-hero-rule`、`:85` `.pk-hero-slogan`「静听此刻」
- `:68-80` 波纹 SVG（`.pk-hero-rings`）
- `:87-89` `.pk-hero-cover-side`（左下角 `profName.homeTag` 或「好歌正在路上」）
- `:90-101` `.pk-hero-cover-actions`（右上角「随便听听」按钮，`:94-97` 播放 `hotSongs`）
- 样式：`pickupTheme.css:480-544`

**② 改动方案**

- **删除整块**（`:67-102`），首页内容区顶部改为一行标题（复用已有 `.pk-hero-row`/`.pk-hero-title` 模式，`pickupTheme.css:546-549`），字号 `--fs-hero`(36px) → **28px**、`--fs-body`(14px) → 13px、颜色 `--text-2`；文案建议「今天听点什么」或直接用问候语 + 日期。
- **保住两个功能**：①「随便听听」→ 在该行右侧放一枚 28px 高的小胶囊按钮（`.pk-hero-btn` 现为 `padding:8px 15px; font-size:12px`，改 `padding:6px 12px; font-size:12px`）；② `homeTag`（如"晚安，xxx"）→ 放到该行标题下方 `--fs-xs`(11px)/`--text-3`。
- 首页其余内容（快捷卡 `:104+`、推荐位、榜单）上移一屏。

**③ 工作量与风险**：**小改**（删 36 行 + 补一行标题）。风险：
- **删除后"首屏站名"将只剩 splash，而 splash 目前只是加载遮罩** → 必须与第 ①/⑬ 条合并做（否则首屏会没有站名）。
- `.pk-hero-cover` 的深/浅色双主题样式（`pickupTheme.css:501-507`）成为死代码，建议一并清理（不影响功能）。
- 不影响第二轮已验收项（歌单广场封面、搜索、音质菜单、沉浸层）。
- **需重新 build + 部署**；**触发 `/source/` 重打**。

**④ 待用户拍板**：Q1（推荐"删 banner + 把 splash 做成真正开场封面"）。

---

### ③ 波点歌单同步不了（QQ 可以）

**① 现状与代码定位**：见**第一部分**（线上只读排查）。代码定位要点：
- 前端：`pickupDataService.ts:146-192`（`X-Pickup-Bodian` 组装）、`:480` `GET /api/pickup/library?platform=bodian`；`pickupStore.ts:953-965` `loadLibrary()`
- 后端：`deploy/docker/backend/pickup/catalog.mjs:755-776`（波点分支）、`:759-762` `safe(..., [])` 吞错；`deploy/docker/backend/pickup/upstream.mjs:692-701` `userPlaylists()/likedSongs()`
- 侧车：`deploy/sidecar-bodian/server.mjs:463-493` `/user/playlists`、`/user/liked-songs`；`:354-365` `/login/status`（**假阳性根因**）；`:117-144` 扫码上下文（**随机 deviceId 不一致**）
- 界面：`PickUpShell.tsx:179-186` 侧栏歌单区（空态文案"正在同步你的歌单…" / "还没有自己的歌单"）

**② 改动方案**：见 1.6 的 F1~F6。

**③ 工作量与风险**：**中**（涉及侧车 + 后端 + 前端三处）。不改变取流/歌词/音质链路，风险集中在波点账号歌单与红心。不影响 QQ/网易云/酷狗。需重建两个镜像 + 部署 + `/source/` 重打。**必须用户本人扫码复现才能最终确认。**

**④ 待用户拍板**：Q5（是否授权先修"探活语义 + 错误透传 + deviceId 一致"这三项确定缺陷，再由用户扫码复测）。

---

### ④ 点「我喜欢的音乐」整页抬高，且不刷新回不来

**① 现状与代码定位**

- 入口：`PickUpShell.tsx:225-227`（侧栏）、`PickUpPages.tsx:146-159`（首页快捷卡）→ `openLibraryLiked`
- 动作：`pickupStore.ts:719-726`：置 `route={name:'library', focusLiked:true}`、`likedFocusSeq+1`、`loadLibrary()`
- 滚动：`PickUpPages.tsx:374-387` → `setTimeout(60ms)` → `el.scrollIntoView({behavior:'smooth', block:'start'})` + `likedFlash`（1.6s）
- 容器：`PickUpShell.tsx:278` `<main className="pk-content">`（`pickupTheme.css:456-464`，`overflow-y:auto`）
- **缺陷 1（整页抬高）**：`scrollIntoView` 把整个 `.pk-content` 平滑滚到"我喜欢的音乐"区块；且 `pickupStore.ts:676-694` `navigate()` **不复位 `contentRef.scrollTop`**（全仓库 `scrollTop` 只出现在 `PickUpShell.tsx:167` 读值处）→ 从长列表页跳过来时沿用旧偏移，视觉上就是"整页被抬起"。
- **缺陷 2（双重抖动）**：路由切换重新挂载 `.pk-page` → `pkPageIn`（`pickupTheme.css:468-469`，260ms，opacity+translate3d+scale）+ `.pk-page > *` 的 `pkBlockIn` stagger（`:471-477`，22ms/级）→ 与 60ms 后的 `scrollIntoView(smooth)` 叠加。
- **缺陷 3（不刷新回不来）**：`focusLiked`/`likedFocusSeq` 只在内存（`pickupStore.ts:237,648`），`initialRoute()`（`:131-140`）只认 `page=playlist|search|explore|charts|library`，**不含 `liked`** → 刷新回到首页。（数据本身是持久化的：`pickup_liked_song_ids` / `pickup_liked_songs`，`pickupStore.ts:47-48,352-359`。）
- **附带缺陷 4**：`focusLiked` 设 true 后**从不复位**，而 `PickUpShell.tsx:222` 用 `!(route.name==='library' && route.focusLiked)` 判侧栏高亮 → 点过一次"我喜欢的音乐"后，"我的歌单"入口**永久不再高亮**。

**② 改动方案**

1. **不再滚整页**：`focusLiked` 为真时，`LibraryPage` **只渲染"我喜欢的音乐"区块**（把该区块提到最前并隐藏"我的歌单与喜欢"标题区），删掉 `scrollIntoView` 调用 → 一举消除"整页抬高"。
2. **路由切换复位滚动**：`PickUpShell.tsx` 监听 `route.name` 变化 → `contentRef.current.scrollTop = 0`（`useEffect`）。
3. **可刷新回来**：URL 写 `?page=library&liked=1`（`pickupStore.ts` `navigate` 拼 query、`initialRoute()` 解析），刷新后仍停在"我喜欢的音乐"。
4. **复位 `focusLiked`**：滚动/进入完成后置回 false（或改用 `likedFocusSeq` 单独驱动高亮，不污染 route）。
5. 保留 1.6s 高亮闪烁（`.pk-liked-section.flash`，`pickupTheme.css:1176`）作为"你到了"的提示。

**③ 工作量与风险**：**小改**（前端 3 个文件，store + shell + pages）。不影响已验收的"喜欢/收藏"功能本身，只改入口的跳转与滚动。不需改后端。需 build + 部署 + `/source/` 重打。

**④ 待用户拍板**：无（方案 1 明显优于现状，直接做即可；若用户希望"进入我的歌单页后仍能滚动浏览全部区块"，则保留 scrollIntoView 但改为"仅在区块已在视口内时不滚"，属变体 B）。

---

### ⑤ 音频源标注统一只写「聚合通道」（不要「免费通道 · 洛雪」）

**① 现状与代码定位（界面文案 vs 内部标识）**

**界面文案（用户可见，共 4 处）**

| 位置 | 现文案 |
|---|---|
| `src/components/pickup/StandardPlayerPage.tsx:380` | `if (via === 'aggregate') return '免费通道 · 聚合';` |
| `src/components/pickup/StandardPlayerPage.tsx:381` | `if (via === 'lx') return '免费通道 · 洛雪';` |
| `src/components/pickup/StandardPlayerPage.tsx:382` | `if (via === 'free') return '免费通道';` |
| `src/components/pickup/FloatingDock.tsx:44` | `const viaText = playVia && playVia !== 'account' ? ' · 免费通道' : '';` |

消费点：`StandardPlayerPage.tsx:233`（`已切换来源：… · {viaLabel} · {kbps}kbps`）与 `:235`（`播放来源：…`）；`FloatingDock.tsx:45` 切换提示。

**内部标识（不可改，是接口字段/常量）**

| 位置 | 内容 | 性质 |
|---|---|---|
| `pickupStore.ts:212-213` | `playVia: string;`（`account \| aggregate \| lx \| free`） | 状态字段 |
| `pickupStore.ts:530,537` | 注释 + `playVia: result.via \|\| (result.tier==='free'?'free':'account')` | 赋值逻辑 |
| `pickupDataService.ts:377-379` | `tier?: 'account'\|'free'`、`via?: string` | 接口字段 |
| `StandardPlayerPage.tsx:233,235` | `data-pk-play-via={playVia \|\| 'free'}` | DOM data 属性（测试用，非可见） |
| `PickUpPages.tsx:3`、`pickupStore.ts:826` 等 | "公共聚合/兜底"字样 | 注释 |

**易误改区（同词但与音源标注无关，勿动）**：`src/i18n/locales/zh-CN.ts:4978/5005/5032`（Folia 音源模组引导文案）、`src/utils/lyrics/awlrcContainer.ts`（洛雪 awlrc 歌词格式）、`src/utils/lyrics/adapters/LocalFileLyricAdapter.ts:18`、`src/services/onlineMusic/UPSTREAMS.md:16`（洛雪脚本索引）、以及全仓大量通用中文"兜底"注释。

**精确计数（`src/**/*.{ts,tsx,css,json}`）**：`聚合通道` **0 处**（该词目前完全不存在）；`免费通道` 7 处（4 界面 + 3 注释）；`洛雪` 15 处（1 界面 + 14 注释/i18n/歌词格式）；`公共聚合` 4 处（**全部是注释，零界面**）。

**② 改动方案**

- `StandardPlayerPage.tsx:378-384` `viaLabel()` 收口：
  ```
  'aggregate' | 'lx' | 'free'  → '聚合通道'
  'account'                     → '账号取流'
  ```
- `FloatingDock.tsx:44` → `' · 聚合通道'`（`playVia !== 'account'` 时）。
- 保留 `data-pk-play-via` 原值（回归脚本靠它判断实际通道），只是**不再显示**内部名。
- 建议同时把播放页那行文案从 `已切换来源：网易云 · 聚合通道 · 320kbps` 调整为 `来源：聚合通道 · 320kbps`（去掉重复平台名），字号保持 12px（`.pk-p-src-note`，`pickupTheme.css:648`）。

**③ 工作量与风险**：**小改**（2 个文件、5 行）。不改任何接口字段 → **不影响**四段取流（账号/骨架/聚合/免费）判定、VIP 回退与第二轮"会员曲走聚合"已验收行为。需 build + 部署 + `/source/` 重打。

**④ 待用户拍板**：无（用户已明确"统一只写聚合通道"）。仅需确认是否把 `account` 也统一写成"账号取流"（本方案保留"账号取流"，属如实标注）。

---

### ⑥ 沉浸式歌词调节弹窗字号过大甚至竖排

**① 现状与代码定位**

- 组件：`src/components/pickup/ImmersiveClassicPage.tsx:264-373`（`data-pk-panel="immersive-settings"`），触发按钮 `:243-253`（"调节"）
- 面板样式：`pickupTheme.css:1131-1152`：`width:304px`、`max-width:calc(100vw - 32px)`、`max-height:calc(100vh - 170px)`、`padding:14px 16px 14px`、`border-radius:24px`、`background:rgba(22,22,32,.78)`、`blur(30px) saturate(160%)`
- 行/标签/按钮：`pickupTheme.css:1157`（`.pk-im-set-row` flex + `justify-content:space-between` + `gap:12px`）、`:1158`（`.pk-im-set-label` `font-size:12.5px` + **`white-space:nowrap`**）、`:1159`（数值 `em` 11px）、`:1160`（`.pk-im-seg` inline-flex，**无 `flex-shrink:0`**）、`:1161`（`.pk-im-seg-btn` `font-size:12px; padding:4px 11px`，**无 `white-space:nowrap`、无 `line-height`**）
- 字号档位：`ImmersiveClassicPage.tsx:53` `FONT_SCALE_STOPS=[0.85,1.0,1.15,1.3,1.4]`；标签映射 `:298` `v<=0.85?'小':v>=1.3?'特大':v>=1.15?'大':'标准'` → **1.3 与 1.4 都显示"特大"（两个同名按钮）**
- 移动端：`pickupTheme.css:1190` `top:62px; right:12px; left:12px; width:auto; max-height:56vh`
- 歌词实际字号（上游渲染）：`src/components/visualizer/classic/Visualizer.tsx:146` `clamp(2.25×scale rem, 6×scale vw, 4.5×scale rem)` → scale=1.4 时上限 **100.8px**，1.0 时 72px

**② 改动方案（含数值）**

**竖排根因（算术可复现）**：面板净宽 = 304 − 32(padding) − 2(border) = **270px**；字号行 = 标签「字号 140%」(≈60px，`nowrap` 不可压) + gap 12 + 5 个按钮（`小`34 + `标准`46 + `大`34 + `特大`46 + `特大`46 + gap 8 + 内 padding 6 + border 2 ≈ **222px**）= **294px > 270px** → `.pk-im-seg` 被压缩 → 按钮内中文按字断行 → **竖排**。`writing-mode`/`word-break` 在 `pickupTheme.css` 与 `src/components/visualizer/**` 全域**无命中**，可排除其它成因。

修复（三选一，建议 A+B 同时做）：
- **A（最小）**：`pickupTheme.css:1161` `.pk-im-seg-btn { white-space: nowrap; line-height: 1.4; }`；`:1160` `.pk-im-seg { flex-shrink: 0; }`
- **B（治拥挤）**：面板 `width:304px` → **`340px`**（`max-width:calc(100vw - 32px)` 保留）；`.pk-im-set-row` 允许换行 `flex-wrap: wrap`；`.pk-im-seg-btn` `padding:4px 11px` → **`4px 9px`**；档位文案 `:298` 去掉重名 → 改为 `['小','标准','大','特大','超大']`（1.3=特大、1.4=超大）或直接 **合并为 4 档 `[0.85,1.0,1.15,1.3]`**
- **C（治"字号过大"）**：`FONT_SCALE_STOPS` 上限 `1.4` → **`1.3`**（`pickupStore.ts:77,1149` 的 clamp 同步），并把 `classic/Visualizer.tsx:146` 的 `4.5×scale rem` 上限系数调到 **4.0**（scale=1.3 → 83.2px；scale=1.0 保持 72px 不动）。若用户嫌大的是"面板本身在手机上占屏"，则用 `max-height:56vh` → `46vh`、`padding:14px 16px` → `12px 14px`、标题 `14px` → `13px`、标签 `12.5px` → `12px`、按钮 `12px` → `11.5px`。

**③ 工作量与风险**：**小改**（CSS 6 行 + 一处 TS 常量）。**风险点**：`FONT_SCALE_STOPS` 与 `pickupStore` 的 clamp 是两处，若只改一处会导致"面板显示 1.4 但实际生效 1.3"（表现为"点了没反应"）→ 必须同改。字号档位是第二轮已验收项（`r2-10-immersive-fontscale-*.png` 记录 0.85→61.2px / 1→72 / 1.15→82.8 / 1.3→93.6 / 1.4→100.8），**下调上限会改变已验收数值** → 需在回归里复核并更新证据；`auto/left/center/right` 对齐三态**不受影响**。需 build + 部署 + `/source/` 重打。

**④ 待用户拍板**：Q2（"字号过大"具体指面板文字还是歌词字号 → 决定走 C 的哪一档）。

---

### ⑦ 需要歌词相对音频前后微调（时间轴偏移，约零点几秒到几秒）

**① 现状与代码定位（含上游结论）**

- **上游 Folia 原版已经有两套时间偏移控件**（此前"上游没有"的判断不成立）：
  - 逐曲「时间轴偏移」Stepper，**步进 250ms**，按歌曲记忆（`src/components/panelTab/LyricTimelineOffsetControl.tsx:18-50`；`src/stores/usePlaybackStore.ts:69,106,142,166`；`src/utils/lyrics/lyricOffsetMemory.ts:15` `localStorage['lyric_timeline_offsets']`；挂载点 `src/components/panelTab/SourceTab.tsx:100`）
  - 全局「全局时间偏移」校准弹窗，**步进 50/10/1ms、±2000ms 上限**（`src/components/modal/settings/GlobalLyricOffsetModal.tsx:13-25,47-54`；`src/stores/useLyricSettingsStore.ts:20,24` `global_lyric_timeline_offset_ms`；入口 `src/components/modal/settings/pages/LyricsPage.tsx:37,162-164`）
  - 上游合并点 `src/App.tsx:567` `effectiveLyricTimelineOffsetMs = 逐曲 + 全局`，在 `src/components/app/playback/bridges/usePlaybackVisualizerBridge.ts:334` 从音频时钟里减去 → 写入**独立歌词时钟** `lyricCurrentTime`（`src/stores/motionSignals.ts:30-34` 注释明写"歌词时钟与音频时钟分开，承载逐曲偏移"）
- **但拾音壳没有接这套链**：拾音用自己的时钟
  - 逐词高亮时间源：`src/components/pickup/pickupAudioEngine.ts:23` `lyricTime: MotionValue`；写入点 `:242`（主 RAF，`this.lyricTime.set(t)`，`t = el.currentTime`）、`:122/:163/:177/:198/:208`
  - 逐句命中：`src/components/pickup/pickupBridge.ts:34-40` `findLatestActiveLineIndex(ls.lyricData.lines, t)`（t = 原始音频位置，无偏移，80ms 节流）
  - 逐词高亮判定在上游渲染器内：`src/components/visualizer/GlowWord.tsx:53-61`（`currentTime` 与 `word.startTime - wordLookahead` 比较，状态 `waiting/active/passed`），词时间数据形状 `src/types.ts:30-35` `Word{text,startTime,endTime}`（秒，绝对时间轴），行 `Line{words,startTime,endTime}`（`src/types.ts:~47+`）
  - 拾音用 `parseLRC/parseYRC` 解析（`src/components/pickup/pickupLyrics.ts:47-69`）→ **有真实逐词时间戳**（不是只有行级）
- 数据形状意味着：**整体平移只需给 `Line.startTime/endTime` 与 `Word.startTime/endTime` 加同一个 Δ**，逐句与逐词自动同步。

**② 改动方案（推荐：拾音壳内建一个统一偏移，不改上游）**

1. **状态**：store 新增 `lyricOffsetMs: number`（默认 0，范围 **−5000 ~ +5000**，步进 **100ms**），持久化 `localStorage['pickup_lyric_offset_ms']`；语义与上游一致：**正数 = 歌词更晚出现**（上游 `zh-CN.ts:5673`）。
2. **注入点（2 处，必须同改）**：
   - `pickupAudioEngine.ts:242`：`this.lyricTime.set(this.getCurrentTime() - offsetSec)`（`:177/:198/:208` 走同一 helper）；
   - `pickupBridge.ts:35-40`：把 `findLatestActiveLineIndex(lines, t)` 的 `t` 改为读 **同一个** `engine.lyricTime.get()`，让逐句与逐词**共用一条已偏移的轴**，从此不可能不一致。
   - **不要**去改 `Line/Word` 的时间戳：那会让"点击歌词跳转"（`ImmersiveClassicPage.tsx:96-99` `handleSeekLyric`、`pickupLyrics.ts:112` `lineSeekSeconds`）落到偏移后的错误秒数，除非同步反向补偿。
3. **UI**：沉浸层「调节」面板（`ImmersiveClassicPage.tsx:264-373`）新增一行「歌词微调」：`-0.1s` 按钮 / 当前值（`+0.3s`）/ `+0.1s` 按钮 / 「归零」按钮；值域 ±5s；显示建议 12px（同 `.pk-im-set-label`）。
4. **可选**：普通播放页也放一个小的 `±0.1s` 入口（用户反馈是在"播放页"语境提的）。

**③ 工作量与风险**：**中改**（store + 引擎 + bridge + 面板 + 持久化，5 处；但都是小编辑）。**对已验收行为的影响**：
- **逐词高亮**：整体平移，命中顺序与"逐字符点亮"的相对关系不变（`GlowWord.tsx` 的 `charStartTime/charEndTime` 与 `currentTime` 同轴平移）→ **不破坏**；
- **对齐三态（自动/左/中/右）**：只改 `justifyContent`/`alignItems`（`classic/Visualizer.tsx:172-177`），与时间无关 → **不受影响**；
- **字号档位**：只改 `fontSize` → **不受影响**；
- **逐句命中**：与逐词同轴平移 → 三者一致。
- **不建议偏移音频**（会连带错位）：进度条/剩余时间（`pickupAudioEngine.ts:15` `onTimeUpdate` → `positionSec`）、`seek()` 的 clamp（`:169-179`）、试听片段 `clipStart` 二次叠加、HiFi/external 路由的独立时钟（上游 `usePlaybackVisualizerBridge.ts:309,321`）、以及"移了音频但逐词相对关系不变 = 什么都没校准"。
- 需 build + 部署 + `/source/` 重打。

**④ 待用户拍板**：Q3（偏移是全局一个值 / 每首歌各存一份；是否要在普通播放页也放入口）。

---

### ⑧ 登录弹窗元素过大无排版（**保留**一句提示「登录状态只保存此设备浏览器 凭据仅在内存短暂过手、即转即丢」）

**① 现状与代码定位**

- 组件：`src/components/pickup/LoginModal.tsx`（166 行）
- 样式：`pickupTheme.css:925-979`
  - 遮罩 `.pk-modal-backdrop:925`（`rgba(5,6,10,.42)` + `blur(10px)`）
  - 容器 `.pk-modal:927`：**`width:560px`**、`max-height:calc(100vh - 48px)`、`padding:34px 36px 30px`、`radius:28px`、`blur(30px) saturate(160%)`
  - 标题 `.pk-modal-title:933`：**`font-size:28px`** / 700 / `line-height:1.25` / `margin:16px 0 8px`
  - 平台网格 `.pk-plat-grid:938`：`grid-template-columns:1fr 1fr; gap:12px`
  - 平台卡 `.pk-plat-card:939`：`padding:15px 14px`、`gap:14px`、`radius:var(--r-md)=14px`
  - 平台图标 `.pk-plat-mark:942-944`：**44×44**；平台名 `.pk-plat-name:963` **15px/700**；昵称 `.pk-plat-benefit:964` 12px/1.45
  - 二维码框 `.pk-qr-frame:974`：**204×204**、`radius:24px`、`padding:12px`
  - 状态行 `.pk-qr-status:978` 14px/600；页脚 `.pk-modal-foot-note:972` 12px（但 JSX `:169` 用内联 `style={{marginTop:6, fontSize:13}}` **覆盖**了字号）
  - 跳过按钮 `.pk-btn-skip:970-971` 14px/600、`padding:12px`、全宽
  - 移动端 `:1070-1072`：网格单列、`.pk-modal{padding:26px 20px 24px}`、标题 **23px**
- **关键缺陷**：用户 17:22 要求**保留**的那句提示语**当前代码里不存在**（第二轮按 12:57「删描述句」约定删掉了，文件头 `LoginModal.tsx:2,6` 写明"文案精简，去掉所有描述性/补充性说明句"）。全 `src` grep `只保存此设备|即转即丢|内存短暂|登录状态` **零命中**。语义相近但不在弹窗内的文案：`pickupStore.ts:437` toast「已登录 {平台}（凭据仅保存在本机浏览器）」、`:826`「已清除本机浏览器中的登录凭据与账号缓存」、`PickUpPages.tsx:459-482`「登录态与本地数据」卡片（在"我的歌单"页）。**CSS 里还留着已废弃的 `.pk-privacy-box` 样式**（`pickupTheme.css:965`）可直接复用。

**② 改动方案（含数值）**

| 元素 | 现值 | 建议值 |
|---|---|---|
| 容器宽 | 560px | **460px**（`max-width: 100%` 保留；移动端 `calc(100vw - 32px)`） |
| 容器内距 | `34px 36px 30px` | **`26px 26px 22px`** |
| 标题 | 28px / 1.25 | **21px / 1.35**（移动端 19px） |
| 副标题 | `--fs-md` 13px / 1.6 | **12px / 1.6** |
| 平台网格 | 1fr 1fr / gap 12px | **1fr 1fr / gap 10px** |
| 平台卡 | `padding:15px 14px` / gap 14px | **`12px 12px`** / gap 10px |
| 平台图标 | 44×44 | **36×36**，圆角 12px |
| 平台名 | 15px | **13.5px** |
| 昵称 | 12px | **11.5px** |
| 二维码框 | 204×204 | **176×176**，`radius:20px`，`padding:10px` |
| 状态行 | 14px | **12.5px** |
| 跳过按钮 | 14px / padding 12px | **13px / padding 10px** |
| **新增提示语** | 缺失 | 插在 `.pk-plat-grid` 之后、`#app-splash` 无关；样式：`.pk-privacy-box`（`pickupTheme.css:965`）复用，**字号 12px / line-height 1.6 / `--text-3` / 左右对齐 / max-width 34em**；文案逐字为「登录状态只保存此设备浏览器　凭据仅在内存短暂过手、即转即丢」 |

**③ 工作量与风险**：**小改**（`LoginModal.tsx` 1~2 处 JSX + `pickupTheme.css` 约 12 处数值）。风险：与第二轮"文案精简"验收项（`r2-report-A.json` `hasPrivacyBox/hasFootNote/hasModalSub` 全为 false）**直接冲突** —— 这是用户 17:22 明确推翻的决定（"与 12:57『删描述句』相反，以本条最新为准"），需在回归里把该断言改为"提示语存在且仅此一句"。不影响取流与登录协议。需 build + 部署 + `/source/` 重打。

**④ 待用户拍板**：无（用户已明确"保留"）。可在实施时确认该句是放在平台选择页还是扫码页（建议放平台选择页底部，扫码页不重复）。

---

### ⑨ 左下角「基于 Folia（AGPL-3.0）二次开发」再小一点、更紧凑、不显眼

**① 现状与代码定位**

- DOM：`src/components/pickup/PickUpShell.tsx:289-297` `<a className="pk-agpl-line" id="agplSourceLink" href="/source/">基于 Folia（AGPL-3.0）二次开发</a>`（`.pk-root` 直系子元素，不在侧栏内）
- CSS：`pickupTheme.css:348-373`：`position:absolute; left:18px; bottom:calc(var(--bb-h) + 22px); z-index:38; font-size:12px; line-height:1.4; font-weight:400; letter-spacing:.2px; color:var(--agpl-color); white-space:nowrap;`
- 颜色 token：暗 `--agpl-color:#8a8f99`（`:114`）／亮 `#5f6675`（`:173`）
- 移动端：`pickupTheme.css:1053` `bottom:calc(var(--tabbar-h) + var(--mini-h) + 30px); left:14px; font-size:12px`
- 另有一份 Folia 原生提示（`index.html:217-219` + `:173-207`），**仅 `html.folia-legacy-ui` 显示**（`?legacy=1` 回退模式），与拾音这条互斥

**② 改动方案（含数值）**

- `font-size:12px` → **`10px`**（= 既有 token `--fs-2xs`）
- `line-height:1.4` → **`1.3`**；`letter-spacing:.2px` → **`.1px`**
- `left:18px` → **`14px`**；`bottom:calc(var(--bb-h) + 22px)` → **`calc(var(--bb-h) + 14px)`**（更贴底、更不占视觉）
- 颜色：暗 `#8a8f99` → **`#6b7280`**；亮 `#5f6675` → **`#8a90a0`**（降低存在感但保持可读）
- 移动端同样降到 10px、`left:12px`
- **不可动**：必须保留可点击（AGPL §13 修改版源码获取途径）与可辨识性 → 建议保留 `title` 提示（`PickUpShell.tsx:293`）并在 hover 时提亮（现 `:373` `color: var(--text-2)` 已有）

**③ 工作量与风险**：**小改**（CSS 6 行）。无功能风险。AGPL 文本仍可点击可达 → 不构成合规回退。需 build + 部署 + `/source/` 重打。

**④ 待用户拍板**：无。

---

### ⑩ 播放页歌名下的歌手与专辑名可点（去歌手页/专辑页）

**① 现状与代码定位**

- 渲染：`src/components/pickup/StandardPlayerPage.tsx:230-231`
  ```
  <div className="pk-p-song-title">{song.title}</div>
  <div className="pk-p-song-sub">{song.artist}{song.album ? ` · ${song.album}` : ''} <TagBadge tag={song.tag} /></div>
  ```
  → **纯文本，无 `onClick`、非 button/a、无 `cursor:pointer`**（`pickupTheme.css:869` `.pk-p-song-sub{font-size:var(--fs-body); color:var(--text-2); margin-top:8px}`），且歌手与专辑被拼在**同一个字符串**里，没有独立节点。
- 数据可用性：`src/components/pickup/pickupTypes.ts:29-53` `PickUpSong` —— ✅ `albumId?`(`:47`)、`albumAudioId?`(`:48`)、`mediaId?`(`:46`)、`sources[]`(`:51`)；❌ **没有 `artistId`**，`artist` 只是展示字符串(`:36`)。后端 `deploy/docker/backend/pickup/search.mjs:330-354` 返回字段同样**无 artistId**。
- 后端**已有**专辑详情能力：`deploy/docker/backend/pickup/catalog.mjs:685-688` `albumRoutePayload(id,…)`（`__album_ne__` 前缀走网易云专辑，其余走歌单详情），`routes.mjs` 已注册对应路由；前端已有专辑 id（`al-ne:<id>` / `al-qq:<mid>` 形式，见 `catalog.mjs:666-681`）。

**② 改动方案**

见第 C 节（两方案对比与推荐）。方案 A 的具体做法：
- `StandardPlayerPage.tsx:231` 拆成两个可点元素：`<button className="pk-p-link" onClick={() => openArtist(song)}>{song.artist}</button>` + `<span className="pk-p-dot">·</span>` + `<button className="pk-p-link" onClick={() => openAlbum(song.albumId)}>{song.album}</button>`；
- 样式新增 `.pk-p-link { color: var(--text-1); font-size: var(--fs-body); border:0; background:none; padding:0; cursor:pointer; border-bottom:1px solid transparent; transition: color var(--dur-2) var(--ease), border-color var(--dur-2) var(--ease); }` + `:hover{ color: var(--text-1); border-bottom-color: var(--glass-rim-hover); }`
- 歌手跳转：**先不加 `artistId`**，用"歌手名 + 平台"过滤当前聚合搜索结果（详见 C 节）

**③ 工作量与风险**：**中改**（方案 A；含路由 + 列表页 + 过滤逻辑）。风险：需新增一个路由（`route.name` 联合类型 `pickupTypes.ts` / `pickupStore.ts` 都要改），会影响 `initialRoute()` 的 URL 解析与 `history` 栈；不触碰取流与歌词。需 build + 部署 + `/source/` 重打。

**④ 待用户拍板**：Q4（C 方案 A/B 取舍 + 同名歧义展示口径）。

---

### ⑪ 搜索栏要能搜歌手

**① 现状与代码定位（接口是否支持按艺人过滤）**

- UI：`PickUpShell.tsx:255-264` 输入框，`placeholder="搜索歌曲、歌手或歌单"`；`:252-254` 放大镜按钮；回车 → `doSearch()`；`/` 快捷键聚焦（`:121-126`）
- store：`pickupStore.ts:710-717` `doSearch` → `:978-1001` `runSearch` 按 tab 分派
- dataService：`pickupDataService.ts:495-500`（songs）`:502-506`（playlists）`:508-512`（albums）
- 后端路由：`deploy/docker/backend/pickup/routes.mjs:289-295`（songs）`:297-302`（playlists）`:304-308`（albums）
- 后端实现：`deploy/docker/backend/pickup/search.mjs:268-358` `searchSongs({ keyword, creds, loggedPlatforms, signal })`
- **参数名：只有 `keyword`**（前端 `JSON.stringify({keyword})`；后端 `String(req.body?.keyword||'').trim().slice(0,80)`）。**没有 `type`、没有 `artist`、没有 `limit`**（各平台 limit 硬编码在 `search.mjs:49/57/65/74/84/297`，最终 `ranked.slice(0,60)`）
- 返回结构：`{ ok:true, items:[…], total, platforms:[…], queried:[…] }`，item 字段见第 ⑩ 条
- 前端 tab：`SearchTab = 'song'|'playlist'|'album'`（`pickupTypes.ts:14`），`SearchPage` 三个 tab（`PickUpPages.tsx:545-549`）—— **没有 artist 类型**
- **已有的"近似能力"**：`search.mjs:193-266` `rankEntries` 会把关键词按空格/逗号切分成 artist token，命中歌手名时加权 **+3000（≥3 字）/ +2000**，原唱再 +1200，artist 完全相等再 +150，并排除"周杰伦♚"这类装饰符号搬运号 → **搜"晴天 周杰伦"能把周杰伦原唱排前，但这是排序加权，不是过滤**
- **上游 Folia 搜索契约**：`src/types/onlineMusic.ts:378-388` `searchSongs(query, limit, offset, context?)`、`ProviderSearchContext` 只有 `session?`(`:371-373`)；`src/services/onlineMusic/omni.ts:754-763` `getProviderSearchKinds()` 只有 `song|album|playlist`；`crossSource.ts:72` `CrossSourceFeature = 'search'|'metadata'|'lyrics'` → **上游 provider 契约里同样没有 artist 维度**
- 边界提醒：**拾音的搜索不走 Folia 的 `omni.ts`/`providerRegistry`**，走自建后端 `/api/pickup/search`；Folia 的 crossSource 在拾音里只用于歌词兜底

**② 改动方案**

- **过渡方案（零后端成本，可先落地）**：搜索结果页加"仅看该歌手"的筛选 chip（用 `items[].artist` 字符串匹配）→ 满足"能搜到歌手"的即时体感。
- **正式方案（跨层，4 个落点）**：
  1. `routes.mjs:289-295` 读 `req.body.artist`（可选参数）；
  2. `search.mjs:268` 签名加 `artist`，在 `rankEntries` 里加**硬过滤**（`normArtist(e.artist)` 包含传入值）或**高分加权**（建议加权而非硬过滤，避免同名/多歌手写法漏召回）；
  3. `pickupDataService.ts:495-500` 透传 `artist`；
  4. `pickupStore.ts:985` `runSearch` 传参；`SearchTab` 增加 `'artist'`（`pickupTypes.ts:14`）+ `PickUpPages.tsx:545-549` 加 tab + 后端加 `/api/pickup/search-artists`（仿 `search-playlists`）
- **建议**：先做"歌手筛选页"（第 ⑩ 条方案 A）——它同时满足 ⑩ 和 ⑪，且不需要新后端接口；"独立搜歌手 tab"可作为后续增强。

**③ 工作量与风险**：**中改**（跨前端 3 处 + 后端 2 处）。风险：新增请求参数需与既有 `keyword` 语义兼容（`artist` 为空时行为不变）；`search.mjs` 的排序是第二轮已验收的"原唱优先 + 去重"逻辑，加权项必须复用 `normArtist` 以免破坏去重与来源标签。需重建后端镜像 + build 前端 + 部署 + `/source/` 重打。

**④ 待用户拍板**：Q4（与 C 合并拍板：歌手页是"搜索筛选页"还是"独立详情页"）。

---

### ⑫ 播放页歌词不能用滚轮上下滑动

**① 现状与代码定位**

- DOM/事件：`src/components/pickup/StandardPlayerPage.tsx:286-291` `<div ref={viewportRef} className="pk-p-lyrics-viewport" onWheel={handleWheel} data-pk-lyrics-viewport="true">`
- CSS：`pickupTheme.css:872-883` `.pk-p-lyrics-viewport { position:relative; height:min(540px,64vh); overflow:hidden; mask-image:linear-gradient(transparent 0%,#000 18%,#000 82%,transparent 100%); }`；`:873` `.pk-p-lyrics-track { will-change:transform; transition:transform var(--dur-4) var(--ease); }`
- 事件：`StandardPlayerPage.tsx:152-155` `handleWheel` **只做两件事** —— `userUntilRef = Date.now()+2600`（暂停自动跟随 2.6s）、`setShowBackCurrent(true)`（显示"回到当前行 ↓"按钮，`:344`）；**没有 `preventDefault`，也没有任何滚动实现**。位移完全由 JS 写 `track.style.transform = translate3d(0, ty, 0)`（`:121-129` `centerTrack`）
- 移动端：`pickupTheme.css:1063` `height:auto; flex:1; min-height:120px`
- **文案与实现不符**：`:283` 提示写「点击歌词跳转 · **滚轮浏览**后可一键回到当前行」，但滚轮并不浏览

**② 改动方案**

**这是用户 17:22 的诉求（要能滚轮滑动），因此按"恢复滚轮浏览"实现：**
- `pickupTheme.css:872`：`overflow:hidden` → **`overflow-y:auto; overscroll-behavior:contain; scrollbar-width:thin;`**；保留 `mask-image` 渐隐（与 `mask-image` 兼容滚动容器，需实测；必要时改为给 `.pk-p-lyrics-track` 加上下渐变遮罩替代）。
- `StandardPlayerPage.tsx:289` 的 `handleWheel` 改为：**不 preventDefault**（让原生滚动发生），只保留"暂停自动跟随 2.6s + 显示回到当前行"；并监听 `viewportRef.current` 的 `scroll` 事件，在用户手动滚动时把 `transform` 交还给 `scrollTop`（避免 JS 与原生滚动打架 → 需把"跟随模式"与"手动模式"拆开：手动时用 `scrollTop`，跟随时用 `transform`）。
- 更稳的替代实现（**推荐**）：保持 `overflow:hidden`，在 `handleWheel` 里累加一个 `manualOffsetPx`，写入 `track.style.transform = translate3d(0, ty + manualOffset, 0)`（**只动 transform/opacity**，符合用户的动画约定），2.6s 后或点"回到当前行"时归零。改动小、与现有 transform 架构一致、不与 mask 冲突。
- 同时修正文案：若采用"不滚"的方案，必须把 `:283` 的"滚轮浏览"删掉（**当前状态就是文案撒谎**）。
- `touch-action`：歌词视口补 `touch-action: pan-y`（移动端手势滚动歌词，与桌面滚轮对齐）。

**③ 工作量与风险**：**小改**（CSS 2 行 + TS 约 15 行）。风险：与"自动跟随当前行"逻辑互斥 → 必须实现"手动 2.6s 后恢复跟随"的切换（现有 `userUntilRef` 已有这套时间轴，照抄即可）。不影响第二轮已验收的"点击歌词跳转"。需 build + 部署 + `/source/` 重打。

**④ 待用户拍板**：无（用户明确"要能滚轮滑动"，按推荐实现）。

---

### ⑬ 首屏 PPT 式平滑汇聚过渡（追加）

**① 现状与代码定位**

- splash 淡出：`index.html:45` `transition: opacity 320ms cubic-bezier(0.22,1,0.36,1)`；`:48-51` `.is-hiding{opacity:0; pointer-events:none}`；`src/utils/appSplash.ts:9-16` 加 class 后 320ms 移除；`src/components/AppSplashGate.tsx:9-11` 首帧 effect 触发
- splash 入场：`index.html:83` `animation: app-splash-in 520ms cubic-bezier(0.22,1,0.36,1) 140ms forwards`；`:155-160` `opacity 0→1 + translateY(10px) scale(0.985)→none`
- 首页入场：`pickupTheme.css:468-469` `.pk-page{animation:pkPageIn var(--dur-in) var(--ease) both}`（260ms，opacity+translate3d+scale）；`:471-477` `.pk-page > *` 逐块 `pkBlockIn` stagger（22ms/级，最多 4 级）
- 现状问题：**splash 淡出与首页入场是两段各自独立的动画，中间没有"汇聚"**；且 splash 在 React 挂载即消失（几乎无停留时间）

**② 改动方案（只动 transform/opacity，符合 12:57 动画约定）**

1. **让 splash 有存在感**：把移除时机从"React 挂载"改为"首页首屏数据就绪"（`PickUpShell.tsx:72-76` 的 `loadHome` 完成后触发），并保证最短停留 **≥ 520ms**（避免秒开时闪烁）。淡出时长 `320ms → 420ms`（**`index.html:45` 与 `appSplash.ts:6` 必须同步**）。
2. **汇聚过渡（三段，总 640ms）**：
   - **0–160ms**：玻璃卡 `scale(1 → 1.035)` + `opacity(1 → 0)`，缓动 `cubic-bezier(.4,0,.2,1)`（ease-in）；
   - **80–640ms**：波纹环 `scale(.96 → 1.18)` + `opacity(.5 → 0)`，缓动 `cubic-bezier(.22,1,.36,1)`；
   - **320–640ms**：首页 `.pk-page` 由 `opacity 0→1` + `translate3d(0,10px,0)→none`（复用现有 `pkPageIn`，只调 stagger：`.pk-page > *` 的 `--stagger:22ms` → **12ms**，最多 4 级 → 6 级）
   - 站名字标可额外做 `letter-spacing` 收拢（`clamp(6px,1vw,18px) → clamp(4px,.6vw,10px)`）的 300ms 过渡，与"汇聚"方向一致（**注意：letter-spacing 属重排/重绘属性，用户约定"只用 transform/opacity"，若严格执行则改为 `scale` + `opacity` 表达**）
3. **兜底**：`prefers-reduced-motion: reduce` 时全部改为 `opacity` 单段 160ms（或直接不动画），`index.html:162-168` 与 `pickupTheme.css:1198-1213` 两处都要覆盖。
4. **可选**：用 View Transitions API（`document.startViewTransition`）做真正的"元素从 splash 位置汇聚到首页标题"，但需处理 Safari/微信内置浏览器兼容，**建议本轮不用**，用上面的纯 CSS 版本。

**③ 工作量与风险**：**中改**（`index.html` 内联 CSS + `appSplash.ts` + `AppSplashGate`/`PickUpShell` 的触发时机 + `pickupTheme.css` 的 stagger）。风险：
- 改 splash 移除时机会让**首屏可见时间变长**（用户可能觉得"打开慢"）→ 用"最短 520ms + 数据就绪即走"平衡；
- 服务端渲染/首屏无 JS 场景下 splash 可能不消失 → 必须保留超时兜底（`setTimeout` 强制移除，≥2s）；
- 与 ⑮（首屏跟随主题）同在 `index.html`，建议合并一次改。

**④ 待用户拍板**：Q1（与 splash/ banner 的取舍绑定）。

---

### ⑭ 液态玻璃观感不明显（追加）

**① 现状与代码定位**

- token：`pickupTheme.css:47-50` `--glass-blur:20px`、`--glass-sat:150%`、`--glass-radius:22px`、`--glass-radius-dock:26px` —— ⚠️ **`--glass-blur/--glass-sat` 全站只有 `.pk-plat-card`（`:939`）在用**，其余 13 处 `backdrop-filter` 都写死字面量：
  `blur(26px) saturate(150%)`（`:521` hero 卡）、`blur(14px)`（`:542,548,639`）、`blur(12px)`（`:648,858`）、`blur(24px) saturate(160%)`（`:833`）、`blur(16px)`（`:900`）、`blur(6px)`（`:912`）、`blur(28px) saturate(160%)`（`:914,927,1145`）、`blur(10px)`（`:925`）、splash `blur(28px) saturate(150%)`（`index.html:102-103`）
- 玻璃色板（暗）：`:71-88` `--glass-card-bg:rgba(28,30,40,.52)`、`--glass-panel-bg:rgba(255,255,255,.045)`、`--glass-rim:rgba(255,255,255,.20)`、`--glass-specular:rgba(255,255,255,.34)`、`--glass-sheen`（白 .11/.02/0/.05 斜向渐变）、`--glass-shadow:0 16px 40px -14px rgba(0,0,0,.42),0 4px 14px -6px rgba(0,0,0,.26)`、`--glass-inset/inset-strong`
- 亮色同构：`:130-147`（`--glass-card-bg:rgba(255,255,255,.55)`、`--glass-rim:rgba(255,255,255,.7)`、`--glass-specular:rgba(255,255,255,.86)`、阴影 `rgba(56,62,86,.14)`）
- 弥散光晕：`:256-271` `.pk-ambient` + `.pk-glow-orb{filter:blur(60px)}`（亮色 50px），暗色 orb 1–4 尺寸 680/780/760/540，色 `rgba(186,110,130,.26)` / `rgba(98,142,208,.28)` / `rgba(192,134,96,.24)` / `rgba(96,158,166,.20)`，径向 0→34%→70%；亮色透明度 .52/.55/.50/.42。DOM：`PickUpShell.tsx:192-199`
- 卡片通用组合：`:557-560` `background: linear-gradient(130deg, var(--glass-sheen) 0%, transparent 100%), var(--glass-card-bg); border:1px solid var(--glass-rim); box-shadow: var(--glass-inset), var(--glass-shadow);`

**② 改动方案（"加强玻璃感"的具体数值）**

1. **token 化（一处调全站）**：把上表 13 处字面量替换为 `var(--glass-blur)` / `var(--glass-sat)`，再调 token。
2. **建议数值**：
   - `--glass-blur: 20px` → **`28px`**；`--glass-sat: 150%` → **`170%`**
   - 暗色 `--glass-card-bg: rgba(28,30,40,.52)` → **`rgba(28,30,40,.40)`**（底色更透 → 背后光晕透出更多）
   - 暗色 `--glass-rim: rgba(255,255,255,.20)` → **`.28`**；`--glass-specular: .34` → **`.44`**；`--glass-specular-strong: .52` → **`.62`**
   - `--glass-sheen` 白档 `.11/.02/0/.05` → **`.18/.05/0/.09`**（斜向高光更明显）
   - `--glass-shadow`：`0 16px 40px -14px rgba(0,0,0,.42)` → **`0 18px 44px -14px rgba(0,0,0,.50)`**（悬浮感）
   - 亮色同步：`--glass-card-bg: rgba(255,255,255,.55)` → **`.46`**；`--glass-rim: .70` → **`.78`**；`--glass-specular: .86` → **`.92`**；`--glass-sheen` `.55/.14/0/.22` → **`.62/.18/0/.28`**
   - 弥散光晕透明度：暗色 orb `.26/.28/.24/.20` → **`.34/.36/.30/.26`**；亮色 `.52/.55/.50/.42` → **`.58/.60/.56/.48`**；`filter: blur(60px)` → **`blur(72px)`**（暗）/ `blur(50px)` → **`blur(60px)`**（亮）；orb 尺寸整体 **×1.12**（如 680→760、780→860、760→840、540→620）
   - `--glass-radius: 22px` → **`24px`**；`--glass-radius-dock: 26px` → **`28px`**（更圆润 = 更"液态"）
3. **补"玻璃厚度"**：`.pk-quick-card/.pk-chart-card/.pk-panel-card/.pk-song-table/…`（`:557-560`）加第二层内高光 `inset 0 -1px 0 rgba(255,255,255,.06)` 已有，保留；再加 `box-shadow` 第三层 `0 1px 0 rgba(255,255,255,.10) inset`
4. **注意**：第二轮修过"lightningcss 压缩丢标准 `backdrop-filter` 导致毛玻璃失效"（必须保持 **`-webkit-backdrop-filter` 在前、标准属性在后**的书写顺序），否则改完会回退。

**③ 工作量与风险**：**中改**（CSS 集中改，约 30 行 + 14 处 token 化替换）。风险：光晕加强会**降低文字对比度**（尤其亮色主题下卡片文字）→ 需在浅/深两主题各截一次图核对；`backdrop-filter` 性能：全站 14 处 + 4 个大 blur 光晕，移动端可能掉帧 → 建议光晕用 `filter: blur()` 的静态层（已是），避免给大面积容器加 `backdrop-filter`。需 build + 部署 + `/source/` 重打。

**④ 待用户拍板**：Q2 可一并确认"玻璃加强"的力度（保守 / 明显）。

---

### ⑮ 首屏跟随明暗主题（追加）

**① 现状与代码定位**

- 拾音主题：`pickupStore.ts:37` `PickupThemeMode = 'dark'|'light'`；`:102-107` `readInitialTheme()` —— 优先级 **URL `?theme=light|dark` > `localStorage['pickup_theme_mode']` > 默认 `'dark'`**；`:667-673` `setTheme`；`:674` `cycleTheme`；切换按钮 `PickUpShell.tsx:268-270`
- 应用到 DOM：`PickUpShell.tsx:189` `data-theme={theme}`（`.pk-root`）；`PickUpShell.tsx:96-98` `document.documentElement.dataset.pickupTheme = theme`
- **关键空挂载点**：全 `src` grep `[data-pickup-theme]` **零命中** → 这个 `<html>` 级属性**没有任何 CSS 消费者**，正好可作为 splash 跟随主题的钩子
- splash **写死深色**：`index.html:27` `html,body{background-color:#0b0c11}`；`:38-42` 背景固定 `linear-gradient(160deg,#12111a 0%,#0b0c11 52%,#0e0d16 100%)` + 三层暗色 radial（`.20/.22/.18`）；`:44` `color:#f4f4f6`；`:124` `#f6f6f8`；`:222,242` 波纹 `rgba(255,255,255,.22)`；`index.html:8` `<meta name="theme-color" content="#0b0c11">`
- 结果：**浅色主题下首屏仍是全黑遮罩，splash 淡出瞬间出现"黑 → 浅"的闪变**
- 附带：拾音主题**不跟随系统**（无 `prefers-color-scheme` 参与）；Folia 原生主题另有 `useAppPreferences.ts:77` / `useThemeSettingsStore.ts:27`，拾音未接入

**② 改动方案**

1. **CSS 分支**：在 `index.html:24-169` 的内联 `<style>` 内加
   ```
   html[data-pickup-theme="light"] #app-splash { background: <浅色三团光晕 + linear-gradient(160deg,#f7f8fb,#eef0f6 52%,#f6f4f8)>; color:#1b1d23; }
   html[data-pickup-theme="light"] #app-splash .pickup-splash-brand { color:#191b21; text-shadow: 0 2px 18px rgba(255,255,255,.7), 0 10px 30px rgba(40,44,60,.16); }
   html[data-pickup-theme="light"] #app-splash .pickup-splash-en,
   html[data-pickup-theme="light"] #app-splash .pickup-splash-sub { color: rgba(25,27,33,.72); }
   html[data-pickup-theme="light"] #app-splash .pickup-splash-rings g { stroke: rgba(25,27,33,.20); }
   html[data-pickup-theme="light"] #app-splash .pickup-splash-card { background: linear-gradient(...rgba(255,255,255,.55)...), rgba(255,255,255,.46); border-color: rgba(255,255,255,.7); }
   ```
   浅色光晕建议：`rgba(244,184,196,.38)` / `rgba(172,208,250,.42)` / `rgba(248,206,166,.36)`（与 `.pk-root[data-theme="light"] .pk-hero-cover` 的 `:503-505` 同一组色，保持首屏与首页同源）
2. **属性写入时机提前**：现在 `PickUpShell.tsx:96-98` 写 `document.documentElement.dataset.pickupTheme` 发生在 React 挂载后 —— splash 期间该属性**还没写**。→ 在 `index.html:259-276` 的内联脚本里先读一次 `localStorage.getItem('pickup_theme_mode')`（与 `pickupStore.ts:105-106` 同一键）与 `?theme=`，命中即写 `document.documentElement.dataset.pickupTheme`；`PickUpShell.tsx:96-98` 保留为权威写入。
3. **`<meta name="theme-color">`**：`index.html:8` 硬编码 `#0b0c11` → 随主题改（浅色 `#f1f2f5`），否则移动端浏览器地址栏仍是黑的。
4. **顺带**：首屏"跟随系统"可选项 —— 若用户希望"未手动切过时跟随系统"，则 `readInitialTheme()`（`pickupStore.ts:102-107`）加 `matchMedia('(prefers-color-scheme: light)')` 作为第二优先级（需在 `index.html` 内联脚本里也用同样逻辑，否则首屏与首页会不一致）。

**③ 工作量与风险**：**小改**（`index.html` 内联 CSS + 内联脚本，`pickupStore.ts` 1 行可选）。风险：**首屏与首页主题必须同源**——若 splash 判定为浅色而首页是深色（或反之）会闪色 → 内联脚本与 store 的判定逻辑必须一致（同一优先级链）。不改功能。需 build + 部署 + `/source/` 重打。

**④ 待用户拍板**：Q1 附带（是否"跟随系统"）。

---

## 第三部分 · A / B / C 三件事的明确结论

### A. 首屏 splash 与首页顶部站名 banner：两块 DOM 的区分与删留建议

**① 两块 DOM 的确凿区分**

| | ① 首屏 splash | ② 首页内容区顶部 banner |
|---|---|---|
| DOM | `index.html:220-258` `#app-splash` | `PickUpPages.tsx:67-102` `.pk-hero-cover` |
| 样式 | `index.html:30-167`（内联在 index.html） | `pickupTheme.css:480-544` |
| 出现时机 | **仅 React 挂载前的加载窗口**（`AppSplashGate.tsx:9-11` → `appSplash.ts:9-16`，320ms 后移除） | 进入首页后**长期可见**，内容区第一块 |
| 站名字号 | `clamp(68px,10.4vw,148px)` | `clamp(46px,5.4vw,68px)` |
| 波纹圆 | 右 `min(72vw,860px)` + 左 `min(56vw,640px)`，**无动画** | 右 `-90px/420px`，只有入场 900ms |
| 主题 | 写死深色 | 跟随 `data-theme` |
| 用户看到的是它吗 | **基本看不到**（几百毫秒） | **这才是用户说的"首屏"** |

**② 结论**：用户 17:22 的"首屏文字不协调/字号太大/右侧波纹要动"与"首页顶部大 banner 要删"**指向的是同一块 DOM（② `.pk-hero-cover`）**，不是两块。

**③ 推荐（需用户确认后执行）**：**保留 splash 作为真正的开场封面 + 删除首页 banner**
- 删 `PickUpPages.tsx:67-102` 整块，首页内容区顶部改为一行 28px 标题（保住"随便听听"按钮与问候语）；
- 把 splash 从"加载遮罩"升级为"品牌开场页"：延长停留（≥520ms / 数据就绪即走）、做 PPT 式汇聚过渡（⑬）、跟随明暗主题（⑮）、字标降到 `clamp(44px,6.2vw,86px)`、字距收敛、波纹环持续动效（①）；
- 结果：**站名只出现一次且是第一眼**，首页不再有重复大标题，恰好同时满足"用豆包 A 版方向"与"删首页 banner"。

**④ 备选（保守）**：保留两块，只把 ② 的站名降到 28–34px、修字距、加波纹动效，splash 维持现状当遮罩。代价是站名仍然出现两次。

### B. Folia 原 classic 沉浸页是否已有歌词时间偏移/校准控件

**① 确认：上游原版已经有两套**（此前"上游没有"的判断不成立）

| 控件 | 位置 | 步进/范围 | 存储 |
|---|---|---|---|
| 逐曲「时间轴偏移」 | `src/components/panelTab/LyricTimelineOffsetControl.tsx:18-50`（`STEP_MS=250`），挂 `SourceTab.tsx:100` | **250ms 步进**（Stepper 无上下限） | `usePlaybackStore.lyricTimelineOffsetMs` + `localStorage['lyric_timeline_offsets']`（按歌曲记忆，`lyricOffsetMemory.ts:15`） |
| 全局「全局时间偏移」校准 | `src/components/modal/settings/GlobalLyricOffsetModal.tsx:13-25`（`STEPS_MS=[50,10,1]`），入口 `LyricsPage.tsx:37,162-164` | **50/10/1ms 步进，±2000ms 上限**（`useLyricSettingsStore.ts:24`） | `localStorage['global_lyric_timeline_offset_ms']` |

上游合并于 `src/App.tsx:567` `effectiveLyricTimelineOffsetMs = 逐曲 + 全局`，在 `usePlaybackVisualizerBridge.ts:334` 从音频时钟减去，写入**独立歌词时钟** `lyricCurrentTime`（`motionSignals.ts:30-34` 注释明确"与音频时钟分开，承载逐曲偏移"）。

**② 但拾音壳没有接这套链**：拾音有自己的 `pickupAudioEngine.lyricTime`（`:23`，写于 `:242`）与自己的逐句命中（`pickupBridge.ts:34-40`）。所以"上游有控件"≠"拾音页面上有控件"。

**③ 实现方案（推荐：拾音壳内建一个统一偏移，2 处注入）**
1. store 新增 `lyricOffsetMs`（−5000~+5000，步进 **100ms**），持久化 `localStorage['pickup_lyric_offset_ms']`；语义 **正数 = 歌词更晚出现**（与上游 `zh-CN.ts:5673` 一致）
2. `pickupAudioEngine.ts:242`：`this.lyricTime.set(this.getCurrentTime() - offsetSec)`（`:177/:198/:208` 走同一 helper）
3. `pickupBridge.ts:35-40`：逐句命中改读 **`engine.lyricTime.get()`** → 与逐词共用同一条已偏移的轴，从此不可能不一致
4. 沉浸层「调节」面板加「提前 / 延后 / 归零」（±0.1s 步进、±5s），普通播放页可另加小入口

**④ 与逐词高亮的关系**：整体平移歌词时间轴（等价于平移"歌词时钟"），**逐词高亮与逐句命中同时平移**，相对关系不变 → **不破坏**第二轮已验收的逐词高亮；**对齐三态（自动/左/中/右）只改 `justifyContent/alignItems`、字号档位只改 `fontSize`，都与时间无关 → 完全不受影响**。

**⑤ 平移"歌词时间轴" vs 偏移"音频"的取舍**
- **平移歌词轴（推荐）**：只动比较基准；点击歌词跳转（`ImmersiveClassicPage.tsx:96-99`、`pickupLyrics.ts:112`）仍按原始秒数 seek；进度条/剩余时间不变；试听片段 `clipStart` 不会被二次叠加。
- **偏移音频（不推荐）**：会连带错位 —— ① 进度条与剩余时间（`pickupAudioEngine.ts:15` `onTimeUpdate` → `positionSec`）；② `seek()` 的 clamp（`:169-179`）；③ 试听片段起点二次叠加；④ HiFi/external 路由用 mpv/第三方播放器**自己的**时钟，HTMLAudio 偏移对它们无效；⑤ 逐字符点亮的 `charStartTime/charEndTime` 与音频一起移，**相对关系不变 = 什么都没校准**；⑥ 会截掉开头/结尾各 5s。

### C. 歌手/专辑点击目标：两方案与推荐

**方案 A（推荐）：复用搜索做「按该歌手/专辑筛选的聚合歌曲列表页」**
- 新增路由 `artist`（参数：歌手名 + 平台 + 可选专辑）；页面 = 一张聚合歌曲列表（跨网易云/QQ/酷狗/波点合并、复用现有搜索排序与去重）
- 专辑：已有 `albumId`（`pickupTypes.ts:47`、后端 `search.mjs:336`）与后端专辑详情能力（`catalog.mjs:685-688` `albumRoutePayload`）→ 专辑可直接跳已有的专辑详情/歌单详情页
- 歌手：**没有 `artistId`**（前端 `pickupTypes.ts` 与后端 `search.mjs:330-354` 都没有）→ 先用"歌手名 + 平台"作为筛选键
- **改动**：前端 3–4 个文件（store 路由 + dataService + 播放页拆分 + 新列表页）+ 搜索结果复用；**后端可零改动**（先做前端本地过滤），或加一个可选 `artist` 参数（4 处跨层）
- **工作量**：小改 ~ 中改；**风险**：低（不碰取流/歌词）；**同名歧义**：靠"平台徽章 + 专辑名 + 歌手名全串 + 结果数量"区分

**方案 B：新建独立艺人/专辑详情页**
- 需要后端补数据：艺人档案（简介/头像/热门歌曲）、专辑详情（曲目列表、发行时间）
- 需要各平台艺人 id：当前聚合结果**不含** artistId → 要在 `search.mjs` 的各平台适配里补 `artistId`（网易云/QQ/酷狗/波点各一套），波点侧还要接 `artist_detail`/`artist_songs`（侧车已有 `:530-547`，但 `web.mjs`/后端胶水尚未把 artist 能力接到搜索结果）
- **工作量**：大改（后端 4+ 文件 + 前端 2 个新页面 + id 映射与消歧）；**风险**：中高（同名艺人、跨平台 id 不通用、回归面大）

**推荐：方案 A**。理由：① 用户诉求是"点歌手/专辑能到该歌手/专辑的歌"，方案 A 直接满足；② 现有数据链**已有 albumId、缺 artistId**，方案 A 恰好绕开这个缺口；③ 方案 B 需要给四个平台补 artist 档案与 id 映射，且要处理同名艺人合并，工作量与风险都高出一档；④ 若后续用户明确要"艺人百科页"，再从方案 A 的列表页升级到 B。

**同名歧义处理（方案 A 内必须做）**
1. 列表页头部写全：**「歌手名」· 平台徽章（网易云/QQ/酷狗/波点）· 命中歌曲数**
2. 歌曲行展示 **歌名 · 专辑名**（专辑名参与区分同名歌手）
3. 筛选键用 **歌手名 + 来源平台** 双条件，不做跨平台同名合并
4. URL 带参（`#/artist?name=…&platform=…`）→ 可分享、可刷新回来
5. 歌手名做 `trim + 全角/半角 + 空格归一`（复用 `search.mjs` 的 `normArtist`），避免"周杰伦 "与"周杰伦"命中不同

---

## 第四部分 · 待用户拍板选项（5 项，含推荐）

| # | 议题 | 选项 | 推荐 |
|---|---|---|---|
| **Q1** | 首屏 splash 与首页 banner 怎么取舍（连带 ①⑬⑮） | **A. 删首页 banner + 把 splash 做成真正开场封面（停留 ≥520ms、汇聚过渡、跟随主题、字标降到 44–86px）**<br>B. 保留两块，只把首页 banner 缩小（28–34px）并修字距/加波纹动效<br>C. 只删首页 banner，splash 维持现状遮罩 | **A**（一次解决"站名只出现一次 + 豆包 A 版方向 + 删 banner + 汇聚过渡 + 跟随主题"，且用户当前看到的"首屏"本就是首页 banner） |
| **Q2** | "字号过大"指哪个字号、玻璃加强到多大力度（连带 ⑥⑭） | **A. 弹窗面板字号（标题 28→21px、平台名 15→13.5px、二维码 204→176px、容器 560→460px）+ 歌词档位上限 1.4→1.3 + 玻璃中等加强（blur 20→28px、saturate 150→170%、光晕透明度 +.08）**<br>B. 只改弹窗面板，不动歌词档位<br>C. 玻璃加强到明显档（底色再降 .08、光晕再 +.10） | **A**（六项都对应用户原话"字号过大""观感不明显"；且 1.4→1.3 会改变第二轮已验收的字号数值，需同步更新证据） |
| **Q3** | 歌词时间偏移的形态（连带 ⑦ / B） | **A. 拾音壳内建统一偏移：±5s、0.1s 步进、一键归零、持久化到本机；沉浸层面板 + 普通播放页各一个入口**<br>B. 只在沉浸层面板放入口<br>C. 全局一个值不持久化（刷新即失效） | **A**（0.1s 步进正是上游逐曲 250ms 达不到的精度；持久化避免每次重调；普通播放页也放可减少"进沉浸层才能调"的挫败感） |
| **Q4** | 歌手/专辑点击的形态与搜歌手的实现层次（连带 ⑩⑪ / C） | **A. 方案 A：复用搜索做「按该歌手/专辑筛选的聚合列表页」+ 专辑跳已有专辑详情；歌手用「名 + 平台」消歧；后端零改动先落地**<br>B. 方案 B：新建独立艺人/专辑详情页，后端补 artistId 与艺人档案 | **A**（数据链缺 artistId，方案 B 要给四个平台补 id 映射与档案，工作量与风险高一档；A 可先上线，B 后续按需升级） |
| **Q5** | 波点这轮怎么排（连带 ③） | **A. 先修三处确定缺陷（登录态探活真实化 / 错误不再吞 / 扫码 deviceId 一致），部署后由用户本人扫码复测；不修则「已登录」假阳性与「无歌单」空态会持续**<br>B. 等用户扫码复现出稳定复现路径后再统一修 | **A**（三处缺陷与"用户凭据是否有效"无关，改了必然改善；同时保留用户扫码这一唯一无法代做的验证） |

---

## 第五部分 · 实施轮建议（供派单参考）

1. **批次 1（缺陷批）**：③ 波点三处缺陷 + ④ 我喜欢的音乐 + ⑧ 登录提示语与弹窗排版 + ⑫ 歌词滚轮 → 后端 2 镜像重建 + 前端 build + 部署 + `/source/` 重打 + 回归
2. **批次 2（视觉批）**：①⑤⑥⑨⑭⑮（+Q1 决定后的 ②⑬）→ 前端 build + 部署 + `/source/` 重打 + 浅/深双主题截图核对
3. **批次 3（功能批）**：⑦ 歌词偏移 + ⑩⑪ 歌手/专辑页 → 前端 build + 部署 + `/source/` 重打 + 沉浸层三态回归
4. **每批都必须**：备份 → 原子覆盖 dist → 不重启 dockerd → nginx `-s reload` → 外网真实出声回归 → `/source/` 重打并核对 `SOURCE_COMMIT` / `SHA256SUMS.txt`
5. **需要用户本人配合**：波点真实账号扫码（两个 Profile 各扫一次，确认不串号且歌单可同步）；VIP 会员曲真实账号取流

---

## 附录 · 本次评估的只读性声明

- 未修改任何产品代码、样式、配置、凭据或数据库；未 build；未部署；未提交 git（仓库 `feat/pickup-shell` 仍停在 `a0595b9`，**唯一新增文件是本报告**）；未推送远端
- 线上只读命令仅限：`sha256sum`、`ls`、`docker ps/inspect/logs`、`docker exec ... cat`（只读读取容器内文件）、只读 `curl GET`（含对第三方上游 `bd-api.kuwo.cn` 的 5 次诊断性 GET，用于判定 -101 语义）、`find`（只读查找）
- 仓库内新增文件：`deploy/pickup-acceptance/ROUND3_FEEDBACK_ASSESSMENT.md`（本文件，**未提交**）
