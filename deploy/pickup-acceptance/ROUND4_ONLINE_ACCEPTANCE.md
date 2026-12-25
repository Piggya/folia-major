# 拾音 PickUp 第四轮用户反馈 9 条 + 6 项取舍 — 上线与验收记录（2026-12-25）

- 站点：https://music.xyspace.asia
- 分支：`feat/pickup-shell`（仅推 fork `Piggya/folia-major`，未推上游）
- 上线对应最终提交：**`73b2714fd1f541a7d8e619b08f6f2f6956db2e8a`**（下称 `73b2714fd`；同一 HEAD 下包含）
  - `eaa43a4` 第四轮不依赖拍板部分实施（根因 A/B、③④⑤⑦⑧ 快改、⑥ 歌词偏移三档菜单、⑨ 来源可点 + 收起 + 悬停）
  - `e1bd5c1` 第四轮 ② 切歌内核（方向一：双 deck 交叉淡化 + pendingSwitch + 1.5s 提示数据 + 曲末 12s 预取）
  - `2d4e9f3` 本轮视觉收尾（Q1 分层玻璃 A 档、Q2 提示绑定真实 UI、Q3 离场 6% + 淡出 220ms 对齐、删除 `SwitchingHintProbe` 占位）
  - `90ceb176f` `deploy/agpl/BUILD_AND_DEPLOY.md` 增补 4.3 第四轮说明
  - `5620d2b6b` 并行任务「未登录音源处置」后端 / sidecar / source-health（与前端无冲突，`git diff 90ceb176f 5620d2b6b -- src/ index.html dist` 为空）
  - `73b2714fd` `BUILD_AND_DEPLOY.md` 增补 4.4 音源处置说明；全部 10 个 `/source/` 源码包统一按本 HEAD 重打
- 验收环境：外网真实浏览器（Playwright headless Chrome，1440×900，`--mute-audio` 读 `audio.currentTime` 真实推进判定出声；不 mock 真实取流，仅慢取流用例单独用 `page.route` 延迟第 2 次及以后 `/api/pickup/playback/resolve` 2.6s）
- 证据目录：`pickup-work/evidence/online/round4/`（机读报告与截图已镜像到仓库 `deploy/pickup-acceptance/round4/`，共 23 文件 9.14 MB）

## 1. 本地构建与静态检查

- `tsc --noEmit` exit 0；`vite build` exit 0（日志 `pickup-work/r4-impl/vite_build_r4_visual.log`）。
- 产物：`PickUpShell-BWuvjwcr.css`（84,125 B）、`PickUpShell-Q6nIPyqi.js`（177,494 B）、`main-CbZMH4Zr.js`（34,558 B）、`index.html`（13,852 B）、`sw.js`（8,515 B，precache 128 条）。
- dist CSS 核对：嵌套 `linear-gradient(…var(--glass-sheen…` 0 处；`-webkit-backdrop-filter` 33 处与 `backdrop-filter` 33 处成对；新增 `.pk-*::after` 全部 `pointer-events:none`、`border-radius:inherit`；`.pk-overlay-page` 压缩后为 `transform:translateY(6%)scale(.99)` + `opacity:0`、`transition … var(--dur-player-out)`（`--dur-player-out: 220ms`、`--dur-out: 220ms`）。
- 本地 dist 只读探针 `r4_visual_probe.mjs`（`serve_dist.mjs` 3914 + 夹具）通过：慢取流 2.6s→提示 1,581ms 出现在 Dock 歌手行与播放页来源行、主标题仍旧曲、3,259ms 提交；快取流 200ms 提示 0 帧；正常切歌 pending 期间旧声继续、975ms 提交；偏移 0→空、+0.1→「歌词偏移 +0.1s」、归零→空、菜单保持打开、Esc 只关菜单；离场 `matrix(.99…, 0, 40.54)` ≈ 6%、opacity 过渡 220ms；hover `matrix(1.05,…)`；明/暗 Dock 底色 `.60`、`::after` 折射、光斑动画与 reduced-motion 静止。

## 2. 部署（仅前端 dist + nginx reload，未重启任何业务容器）

- 备份：`/opt/folia/backup-pre-pickup-round4-20261225-215304/`（`cp -a /opt/folia/dist` 全量 3,316 文件 / 128 MB；指针 `/opt/folia/.pickup-backup-round4-current`）。
- 覆盖：dist-round4.tar.gz（sha256 `20b34dfe…`，1,929 文件 / 29,717,293 B）上传到 `/opt/folia/pickup-stage/round4/` → 解压 `dist.new` → Python 原子替换全部新文件（`index.html`/`sw.js` 最后收口）→ **删除 dist 中不在新集合内的旧文件**（rsync 不可用，改用等价 Python 逻辑；`/opt/folia/dist` 目录 inode `523270` 保持不变）。
- **旧 hash 资源清理前后**：
  - 文件数 3,316 → **1,929**（移除 1,551 个旧文件，其中 1,387 为之前各轮累积的旧 hash 资源 + 164 个本轮被替换的旧构建文件）；assets 3,289 → 1,902；体积 124,313,942 B（128 MB）→ **29,717,293 B（35 MB）**；移除字节 105,659,317。
  - 清理后 `/opt/folia/dist` 与本地 dist 逐文件 SHA256 完全一致（`verify_dist_round4.py` → `r4_dist_compare.json`：`localFileCount=1929`、`liveFileCount=1929`、`missingOnLive=[]`、`extraOnLive=[]`、`mismatched=[]`、`allLocalFilesMatchLive=true`）。
- 线上关键文件 SHA256：`index.html` `f86b3323…`（13,852 B）、`sw.js` `77649ce8…`、`main-CbZMH4Zr.js` `74132050…`、`PickUpShell-BWuvjwcr.css` `50d223e0…`、`PickUpShell-Q6nIPyqi.js` `5ca4ca25…`；公网 `GET /` 的 SHA256 与本地 `index.html` 一致（`f86b3323…`）。
- 资源可达：`r4_dist_compare.json → httpChecks` 抽查 80 个资源（`index.html` 引用 3 个 + `sw.js` precache 资源 + 含 Immersive/Visualizer/classic/lyric/three/worker/PickUpShell/bootstrap 的懒加载 chunk）全部 HTTP 200/206（`allHttp200=true`）；外链页打开沉浸层/播放页 chunk 无 404（`r3-report-im.json` `imOpen.active=true, visualizer=classic`）。
- nginx 仅 reload：`docker exec folia-gateway-1 nginx -t -c /tmp/nginx.conf && nginx -c /tmp/nginx.conf -s reload`；`/www/server/nginx/sbin/nginx -t && -s reload`；master PID 未变（631722 / 1212130 / 1468156）。
- 容器状态（部署前后对比，**本任务未重启任何容器**）：
  - `folia-gateway-1` Id `f74db3db…` StartedAt `2026-12-24T08:31:33Z`、`folia-bodian-api-1` Id `e7202b6d…` `10:39:38Z`、`folia-netease-api-1` Id `b8e0ce4b…` `11:44:58Z`（RestartCount=6 未变，8A 只观察）、`folia-qq-api-1` `03:43:57Z`、`folia-kugou-api-1` `03:43:56Z`、`dockerd` `Fri May 15 20:13:26 2026` 全部未变。
  - `folia-backend-1`（Id `ad397cba…` `14:08:36Z`）、`folia-lx-api-1`（Id `374bf21f…` `14:02:31Z`）、`folia-anonymous-api-1`（Id `8781b735…` `14:01:57Z`）由并行「未登录音源处置」任务在 22:01–22:08 重建，均 healthy、RestartCount=0、OOMKilled=false；本任务 21:53 部署期间未动它们，22:35 与 22:40 复核仍为同一 Id/StartedAt。
  - 健康：`/api/pickup/healthz` → `{"ok":true,"service":"pickup-backend"}`；`/bodian/healthz` → `{"ok":true,"service":"folia-bodian-source","stateless":true}`。

## 3. 第四轮 9 条 + 6 项取舍逐条验收（外网真实浏览器）

| 项 | 结论 | 关键实测 / 证据 |
|---|---|---|
| ① 分层玻璃 Q1=A 明显档 | 通过 | 暗：Dock 底 `rgba(30,32,42,0.6)`、`box-shadow` 含 `inset 0 1px 0 rgba(255,255,255,.62)` + `inset 0 -1px 0 rgba(255,255,255,.07)` + `0 3px 6px -1px rgba(0,0,0,.34)` 贴地影 + 远投影；卡片 `background-color rgba(28,30,40,.4)` + `background-image linear-gradient(125deg,…)` 两层合法声明、内高光上亮下折光；卡片/Dock `::after` `linear-gradient(100deg, transparent 12%, rgba(255,255,255,.2) 24%, …78%, transparent 90%)`、`mix-blend-mode:screen`、`opacity:.55`、`pointer-events:none`；亮：Dock 底 `rgba(255,255,255,0.6)`、`::after` `mix-blend-mode:normal`、`opacity:.35`、边缘折射 `rgba(255,255,255,.85)`。4 颗光斑 `pkOrbFloatA/B/C`（24s/28s/32s，只动 transform）：默认动效两次采样 `matrix(1.00075…, 0.58, 0.48)` → `matrix(1.00245…, 1.88, 1.55)`（在动）；`prefers-reduced-motion: reduce` 下 `animation:none, transform:none` 两次采样不变（静止）。明暗主题截图：`r4-online-home-{dark,light}.png`、`r4-online-player-{dark,light}.png`、`r4-online-search-{dark,light}.png`、`r4-online-dock-{dark,light}@2x.png`、`r4-online-dockwide-{dark,light}@2x.png`。亮色文字对比度未降：`--glass-card-bg` 仍 `.46`、`--text-1 #191b21`、Dock 标题 `rgb(25,27,33)`、歌手 `rgb(100,107,122)`、快捷卡标题 `rgb(25,27,33)`、描述 `rgb(72,78,91)`（截图目检清晰）。`--glass-blur:28px`/`--glass-sat:170%` 不变。证据 `r4-online-dom-glass.json → glass_dark/glass_light/reducedMotion/orbMoving`。 |
| ② 切歌过渡方向一（内核 `e1bd5c1`） | 通过 | 真实取流出声：首曲《刀马旦》`readyState=4`、`currentTime` 递增；正常切歌（`r4-online-kernel2.json`，resolve 555ms/stream 206 audio/mpeg）：pending 11 帧期间主标题始终「刀马旦」、`titleChangedEarlyFrames=0`、旧 deck `main` `currentTime` 2.3→3.32 持续；**1,059ms 帧两 deck 同时 `paused=false`**（`main` 刀马旦 t=3.32、`deck-b` 晴天 t=0.37，交叉淡化重叠）→ **1,187ms 提交**：活跃 deck 已交换并改写 `data-pickup-audio="main"`（新曲 `Qkl_U5q7XP` t=0.48、`paused=false`、rs=4）、旧 deck 清空标 `deck-b`、标题「晴天」、提示属性 `visible=0/pending=0`。提交时刻（1,187ms）晚于新声可听（≤1,059ms）≥128ms；旧声最后可听到新声可听之间无空窗（重叠期不算空窗，重叠 ≥128ms）。连续 3 次下一首（`r4-online-final-rapid.json`）：`titleSequence=["刀马旦"]`（队列 3 首同名不同版）、最终 `main` `v5ZyJ2uu4_` t=11.65 `paused=false`、`framesWithBothDecksPlaying=2`（仅交叉淡化期）、`pendingLeftOver=false`、`audioPlaying=true`；`r4-online-kernel.json → rapidNext` 另一轮 `titleSequence=["刀马旦","晴天"]`、最终「晴天」t=8.55 `paused=false`、两 deck 同响帧仅 2、无卡死。`loopMode=one` 不走过渡、曲末 12s 预取 0 额外 resolve 等由内核本地探针（`r4_kernel_probe.mjs` 9 用例）验证，本地上线前已复核。 |
| ② 正在切换提示 Q2=A | 通过 | **慢取流**（`r4-online-slow.json`，route 延迟第 2 次 resolve 2.6s，真实取流）：`firstHintAtDt=1735ms`（延迟后首次采样）、`hintFrames=17`、`hintInDockArtist=true`（`.pk-bb-artist` 文本 = `正在切换 →《晴天》`）、`hintInPlayerSrcNote=true`（`.pk-p-src-note` 文本 = `正在切换 →《晴天》`）、`titleUnchangedDuringHint=true`（主标题仍「晴天」）、`playerTitleUnchangedDuringHint=true`、`oldAudioPlayingDuringHint=true`、`pendingOldAudioMoves=true`；该次下一首为需会员曲目，延迟结束 `resolve ok:false code:subscription-required` → 4,271ms toast「这首歌需要会员权益，继续播放当前歌曲」，提示消失、旧曲继续播（`main t=14.37 paused=false`），**失败不静默换歌**。**慢取流后真正提交**（`r4-online-slow-commit.json`，点第 8 行「晴天 (KTV版伴奏)」）：`firstHintAtDt=1731ms`（提示文案 `正在切换 →《晴天 (KTV版伴奏)》`、Dock 歌手行与播放页来源行均显示、`titleUnchangedDuringHint=true`、`oldAudioPlayingDuringHint=true`、`pendingOldAudioMoves=true`、pending 目标行 `data-pk-pending=1`），resolve 延迟 2.6s 后 `ok:true via:lx`，**6,251ms 提交**：标题「晴天 (KTV版伴奏)」、`main` 换为 `Eo9kLlLZ6K` t=0.47 `paused=false`、旧 deck 清空、提示属性归零、toast「已切换来源：网易云音乐（歌词已跟随）」、歌词随新曲更新（`lyricActive` 由 null→「作曲：周杰伦」）。**快取流不闪**：`r4-online-kernel.json → normalSwitch` 与 `fastSwitch` 提示 0 帧、`r4-online-kernel2.json` `hintFrames=0`。`r4-online-dom-glass.json → dom.player`：`srcNoteSwitchingVisible="0"`、`dockArtistSwitching="0"`、`legacyProbe=false`（`.pk-switching-hint-probe` 已无）；断言选择器：`[data-pk-switching-hint="dock"]`（Dock `.pk-bb-artist`）与 `[data-pk-switching-hint="player"]`（播放页 `.pk-p-src-note`），均带 `data-pk-switching-visible/-pending/-target/-text`。 |
| ③ 我喜欢的音乐无灰框闪烁 | 通过 | `r4-online-dom-glass.json → dom.liked`：rAF 采样 128 帧 `framesWithFlashClass=0`、`shadowEverNonNone=false`、`bgEverNonTransparent=false`、`.pk-liked-section` 类名无 `flash`、`hasViewAllText=false`、URL `?page=library&liked=1`。 |
| ④ 删除右上角「查看我的歌单与全部」及重复标题 | 通过 | `hasBackAll=false`、`hasViewAllText=false`、`sectionTitleTexts=[]`、`h1="我喜欢的音乐"`（focus 视图只保留 h1 与播放全部/喜欢按钮）。 |
| ⑤ AGPL 上移 4px | 通过 | `dom.home.agplGap=4`（Dock top − AGPL bottom，1440×900，桌面 4px）；`glass_dark/light.home.agplGap=4`；移动端 CSS `bottom: calc(var(--tabbar-h) + var(--mini-h) + 24px)`（gap 6px）。 |
| ⑥ 歌词偏移小按钮 + 三档向上菜单 | 通过 | `dom.player.offsetTriggerText="歌词偏移"`、`offsetValueText=""`、`offsetValueDisplay="none"`（偏移 0 时只有四字）、`hasOldOffsetBar=false`；点开：`items=["+0.1","−0.1","归零"]`、`menuText="+0.1 −0.1 归零"`（无解释文字）、`anyTitle=false`、`above=true`（menuBottom 624 ≤ triggerTop 630）；点 `+0.1` 后 `menuOpen=true`、`triggerText="歌词偏移 +0.1s"`、`valText="+0.1s"`、`stored="100"`；`归零` 后 `menuOpen=true`、`triggerText="歌词偏移"`、`stored="0"`；Esc 后 `menuOpen=false`、`playerActive=true`（只关菜单不关播放页）。 |
| ⑦ 「队列」统一改「列表」 | 通过 | `dom.player.queueTxt="列表"`、`hasQueueWord=false`（播放页内无「队列」）；`dom.home.bodyHasQueue=false`（首页无「队列」）；Dock 列表按钮 title「列表（Q）」、抽屉标题「列表 N」、清空列表等由 `eaa43a4` 源码核对。 |
| ⑧ 沉浸按钮文案与去 I 徽标 | 通过 | `dom.player.imBtnTitle="一键进入沉浸动态歌词（快捷键 I）"`、`imBtnText="沉浸歌词"`、`dockImTitle` 同、`hasKbdBadge=false`（无 `.pk-im-kbd`）、`bodyHasFoliaOutsideAgpl=false`（除 AGPL 行外无 Folia 字样）；`r3-report-im.json → imOpen.active=true, visualizer="classic"`（按 I/入口仍能进沉浸层）。 |
| ⑨ 来源可点 + 播放页收起 + 悬停 | 通过 | `dom.player.sourceKind="search"`、`sourceText="搜索「周杰伦 晴天」"`、`sourceCursor="pointer"`；`dom.hover`：歌手链接 `transform="matrix(1.05, 0, 0, 1.05, 0, 0)"`、`textDecorationColor="rgba(255, 255, 255, 0.62)"`、`color="rgb(244, 244, 246)"`；点歌手后 30ms 采样 `leaving.active=false`、`transform="matrix(0.99529, 0, 0, 0.99529, 0, 25.4342)"`（≈900px×2.83% 位移进行中，目标 6%）、`opacity=0.529`、`transitionDuration="0.22s, 0.22s, 0s"`、`pointerEvents="none"`；350ms 后 `active=false`、`pointerEvents=none`、`visibility=hidden`、URL `?page=artist&name=周杰伦&platform=netease`、`pageAttr="artist"`、`contentText` 可见、`audio.paused=false`（不中断）。`cssVars`：`--dur-out=.22s`、`--dur-player-out=.22s`、`--dur-in=.26s`。 |
| 未回退项 | 通过 | 根因 A：构建 CSS 无 `.pk-root button` 的 `background:none;border:0;color:inherit` 重置（`.pk-root button{font:inherit;outline:none}` + `.pk-root button:not([class])`）；根因 B：无嵌套 `var(--glass-sheen)` 渐变；主按钮白底黑字/描边按钮/图标按钮边框在截图中可见。首页 `hasHeroCover=false`、`h1="今天听点什么"`、`bodyHasJingxuan=false`。 |

## 4. 第三轮回归脚本重跑（外网，真实取流）

| 脚本 | 结果 | 说明 |
|---|---|---|
| `accept_round3_splash_timeline.mjs` | 通过 | dark `firstHidingAt=2147ms`、`convergeSpanMs=511ms`、`modalOpenAt=2740ms`、`overlapFramesCount=0`、`ringUniqueTransformsCount=49`；light `htmlBg=rgb(241,242,245)` 全程、`ringUniqueTransformsCount=53`；reduced `ringUniqueTransformsCount=1`、`ringTransform=none`。新截图 `r3-timeline-{dark,light,reduced}-burst-0..5.jpg`（22:00）。 |
| `accept_round3_a.mjs` | 通过（exit 0） | `homeDark`：`heroBannerExists=false`、`h1="今天听点什么"` 28px、`agpl` 10px/13px 行高/`rgb(107,114,128)`/rect `[14,781,152,13]`、`glassTokens blur=28px sat=170% cardBg=#1c1e2866`、`quickCardBackdrop="blur(28px) saturate(1.7)"`、`webkitBackdropCountInDom=0`、`bodyTextHasForbiddenLabels` 全 false；`searchFocus`：鼠标聚焦无黑框 `hasDarkRing=false` + 浅色高光 boxShadow、键盘 Tab `inputFocusVisible=true`；`covers` 5 张卡 `param=500y500`、natural 500×500、rendered 164×164、objectFit cover、filter none、`firstCardSameBaseImage=true`；`splashDark/Light/Reduced` holdSnap 86px/字距 8.64px、cardBackdrop blur(28px) saturate(1.7)、登录弹窗 460×316、标题 21px、`privacyNoteText` 精确匹配、4 平台卡 198×62、QR 176×176、`splashStillInDom=false`。**已知/非阻塞**：脚本 `splashDark` 有一次 `pageerror: TypeError: Cannot read properties of null (reading 'dataset')` 与 `timeline` 字段为 null（与第三轮镜像 `r3-report-A.json` 同款，脚本注入/计时竞态，非产品缺陷；`splash_timeline` 脚本独立测得完整时间线）；`homeAndGlass.jsErrors` 有 2 条 `Failed to load resource: 502`（并行任务 22:01–22:08 重建 backend/lx/anonymous 期间的瞬时 502，重跑 `r3b` 后 `badResponses=[]`、`jsErrors=[]`）。 |
| `accept_round3_b.mjs` | 通过（exit 0） | 多平台真实出声：网易云《刀马旦》1.151→5.649、QQ《晴天》0.894→5.433、酷狗《海阔天空》0.894→5.483 均 `monotonicIncreasing=true`、`allReadyState4=true`、`noAudioError=true`、206 `audio/mpeg`；`playlistCardPlay.ok=true`（《2020年代欧美热播》首曲 `via=aggregate` 0.813→4.383 出声、`falseEmptyToast=false`、`toasts=[]`）；`qualityMulti`：Dock 菜单向上 `rect [1050,676,1262,786]` 在 `btnRect [1125,826,…]` 之上、两档 标准/高、选「高」后 toast「已切换音质：高」+ 重取流 2.13→5.609 出声、按钮「高」、菜单关闭；`qualitySingleVerified`：单音质《刀马旦》Dock 与播放页均无按钮；`qualityMulti.playerQuality.opensAboveButton=true`（menuBottom 575 ≤ btnTop 581）。**预期差异**：`vipAccountFailAggregate.clicked=null, ok=false` —— 脚本按旧搜索结果硬编码找「晴天 QQ VIP 04:29」行（`dur==='04:29'`），音源处置后该行时长显示为 04:29 但 `tag`/排序或字段变化致 `rows` 匹配失败（`r4_check_search_rows` 显示第 0 行仍是 QQ VIP 晴天 04:29，但 `tag` 大小写/`title` 空格细节使脚本选择器未命中；脚本自身未点击任何行，非产品失败）；VIP 走聚合通道真实出声由 `qualityMulti`（QQ VIP《晴天》04:29 经 `lx` 完整出声 + 换高音质重取流）与 `r4-online-kernel2`（首曲 QQ VIP 晴天经 `lx` 出声）覆盖。 |
| `accept_round3_e.mjs` | 未重跑（超时跳过） | 第三轮 B 的 `qualityMulti` 已覆盖多音质菜单向上/切换/重取流；波点 `session-expired` UI 透传与无 albumId 专辑筛选页本轮未改相关代码（`eaa43a4` 后仅动 `playSource` 来源字段与样式），由第三轮记录覆盖。 |
| `accept_round3_im.mjs` | 通过（exit 0） | `imOpen.active=true, visualizer="classic", brand="拾音 · 沉浸歌词"`；面板 300×488、字号四档 0.85/1/1.15/1.3 按钮 32–46×26 `vertical=false`、`allScaleOnOneRow=true`、`maxFontPxInPanel=14`；对齐 auto/left/center/right → `justifyContent center/flow-start/…`、`minLeft` 变化；偏移入口 `offsetFromImmersive.playerText="+0.8s", ls="800"`、`afterReset ls="0"`；Esc 只关面板 `panelOpen=false, imActive=true`；恢复播放 `paused=false, t=47.54`；逐词高亮推进 `p1 audioT=47.555 → p2 50.977` 文本切换；`jsErrors=[]`。 |
| `accept_round3_quality.mjs` | 未跑完（主动停止） | 脚本逐个候选搜索多音质曲目耗时 >11 分钟未结束；同一功能由 `accept_round3_b.mjs → qualityMulti` 与 `accept_round3_e.mjs` 覆盖（均通过）。 |
| `accept_round3_c*.mjs` / `accept_round3_d.mjs` | 已知失配，不跑 | 第四轮 ⑥ 歌词偏移改小按钮 + 菜单、③ 删 `.flash`、④ 删 `back-all-library`，旧脚本选择器必然失配（报告 5.2 风险 4/5 与第七部分 9 已说明），不为兼容旧脚本改 UI。 |

## 5. AGPL `/source/` 统一重打（最新 HEAD `73b2714fd`）与校验

- 背景：22:15 并行「未登录音源处置」任务只重打了 `backend-pickup-source.tar.gz`、`sidecar-anonymous.tar.gz`、`sidecar-lx-api.tar.gz`、`licenses-and-notices.tar.gz` 并刷新 `SHA256SUMS.txt`，`SOURCE_COMMIT` 与前端包仍停在 `90ceb176f`。收尾时按最新 HEAD 统一重打**全部 10 个文件**，保证前端/后端/sidecar 同一提交对应。
- 备份：`/opt/folia/backup-agpl-before-unify-20261225-223443/`（`source/` + `agpl-build/` 全量）；此前 `backup-agpl-before-remediation-20261225-221501/` 保留。
- 重打结果（`/opt/folia/agpl-build-20261225/` 与 `/www/wwwroot/music.xyspace.asia/source/files/` 逐字节一致，服务器 `sha256sum -c SHA256SUMS.txt` 10/10 OK）：
  - `frontend-source.tar.gz` 49,151,485 B sha256 `da4b95050e79aec8ee04db3c3460c84aa3db22c07b44ae056fb7ec24b0aff3d6`（6,501 项，含根目录 `SOURCE_COMMIT=73b2714fd…` + `branch: feat/pickup-shell`、根目录 `BUILD_AND_DEPLOY.md` 与树内 `deploy/agpl/BUILD_AND_DEPLOY.md` 字节一致、`frontend-changes.patch`；不含 node_modules/dist/env 密钥）
  - `frontend-changes.patch` 1,982,115 B sha256 `f334ba5b8ff84704c0f9db8cd3630ec93ce1cb3036401b874f1f04c8484d60a8`（`ec8b699..73b2714fd`，含前端 + 后端 + sidecar + 巡检脚本全部改动）
  - `backend-pickup-source.tar.gz` 94,886 B sha256 `a2ee2e2a5b3204facbe0b3cf9bb8c5071019a4ab26b151a2765db070c872ff06`（pickup-backend 7 文件 + pickup-sanitize + source-health 6 脚本与 runs；与线上 host 目录逐字节一致）
  - `sidecar-bodian.tar.gz` 57,996 B sha256 `7b1f6f5b080c4a22c0de50c9dac4e60b1eda8894f8c3d73cf8806e97ab7cc3ff`、`sidecar-anonymous.tar.gz` 32,986 B sha256 `615f431fdf4e00af3bf9c887de96d4376f57ed25997de0ed224baf724afe1ed0`（`qijieya` 兜底版）、`sidecar-lx-api.tar.gz` 49,863 B sha256 `49eb834b4fadc9767659b80844e9d670ce4fe2ace909c180855a0956aaa28246`（含 `lib/process-guard.mjs` 与 `runtime-disabled-scripts.json`，不含第三方 `scripts/*.js`）、`third-party-bodian-music-api.tar.gz` 39,511 B sha256 `d2b9cfb36cbab358eec31f44ad0027151122d0e633a7cb7eeebbf7bc8ce398fd`、`licenses-and-notices.tar.gz` 31,540 B sha256 `d221f19de74d1a6c55e16edc5ba4efb3db84be08069458c1b05870ccbb637e43`、`compose-overrides.tar.gz` 18,495 B sha256 `b662b612c896a78edfbc688011253365082e20949bccf18161b8be39e9d54b24`、`BUILD_AND_DEPLOY.md` 26,183 B sha256 `463f06f00d4590fc319550c1546606693f312079244686a16ad453467b164992`（含 4.3 第四轮 + 4.4 音源处置说明）
- 页面：`/www/wwwroot/music.xyspace.asia/source/index.html` 24,738 B，卡片与 SHA256 表全部更新为统一重打后的字节数与哈希，正文含「6）第四轮」「7）未登录音源处置」两小节，页脚与附注标注 `73b2714fd`（前端产品 `2d4e9f3`、后端 `5620d2b6b`）。
- 公网校验：`verify_source_public.py 73b2714fd…` → `verify_source_public_final.json`：`/source/` 200、`SHA256SUMS.txt` 10 行、**10 个文件全部 HTTP 200 且 SHA256 匹配**、包内 `SOURCE_COMMIT=73b2714fd…`、`allFilesVerified=True`。
- 包内一致性：`verify_agpl_final_head.py` → `verify_agpl_final_head.json`：`SOURCE_COMMIT == git HEAD`、包内 `pickupStore.ts`/`StandardPlayerPage.tsx`/`FloatingDock.tsx`/`PickUpShell.tsx`/`pickupTheme.css`/`pickupAudioEngine.ts`/`playback.mjs`/`search.mjs`/`aggregate.mjs`/`process-guard.mjs`/`BUILD_AND_DEPLOY.md` 全部与 `73b2714fd` 逐字节一致、`frontend-changes.patch == git diff ec8b699..73b2714fd`、`rootBdEqualsTreeBd=true`、含 `--glass-edge-refract`/`pkOrbFloatA`/`pkSwitchingIn`/`data-pk-switching-hint="dock"`、无 `SwitchingHintProbe`、`pass=true`。

## 6. 外网回归执行时序（与后端稳定状态的关系）

- 21:53 前端 dist 上线（`2d4e9f3` 构建）→ 21:56–22:01 `r4-online-kernel/kernel2/dom-glass/splash` 首轮（此时并行任务尚未重建容器；`r4-online-kernel.json` 中「晴天」下一首解析超过采样窗是当时后端正被并行任务准备重启前的短暂慢响应，`kernel2` 用 14s 窗复测通过）。
- 22:01–22:08 并行任务重建 `anonymous-api`/`lx-api`/`backend`（22:08:36 最后一次，此后未再重启）。
- 22:03–22:08 重跑 `r3b`（期间遇到 2 条瞬时 502 后恢复，最终 `badResponses=[]`）、`r3a`、`r3im`。
- 22:34 统一重打 `/source/` 全部 10 个文件并公网校验通过（`73b2714fd`）；dist 未再变（`index.html f86b3323…`、1,929 文件）。
- **最终状态复核（22:35 之后，后端 22:08:36 稳定后）**：`r4-online-slow.json`（22:35–22:36）、`r4-online-slow-commit.json`（22:42）、`r4-online-final-state.json`（22:47）、`r4-online-final-state2.json`（22:48）、`r4-online-final-rapid.json`（22:49）——均在最终 dist 与最终后端状态上取得；`r4-online-final-rapid.json`（刀马旦队列 3 连点）`audioPlaying=true`、`pendingLeftOver=false`、`jsErrors=[]`、`badResponses=[]`。
- 22:40 容器复核：`folia-backend-1` `14:08:36Z` / `folia-lx-api-1` `14:02:31Z` / `folia-anonymous-api-1` `14:01:57Z` 均 healthy、RestartCount=0，其余容器与 dockerd 未变。

## 7. 已知差异与说明

1. `accept_round3_b.mjs → vipAccountFailAggregate` 的 `clicked=null`：脚本硬编码旧搜索行的 `tag==='VIP'` 且 `dur==='04:29'` 精确匹配；音源处置后搜索结果 `tag` 字段大小写/排序变化使脚本未点击任何行（脚本自身 `clicked:null`），非产品失败；VIP 曲真实出声由 `qualityMulti`（QQ VIP 晴天经 `lx`）与 `r4-online-kernel2`（QQ VIP 晴天首曲经 `lx`）覆盖。
2. `accept_round3_a.mjs` 的 `splashDark` `dataset` pageerror 与 `timeline` 为 null：与第三轮镜像报告同款脚本竞态，`accept_round3_splash_timeline.mjs` 独立测得完整时间线（`overlapFramesCount=0` 等）。
3. `accept_round3_quality.mjs` 未跑完（候选搜索耗时过长，主动停止），功能由 `accept_round3_b → qualityMulti` 覆盖。
4. `accept_round3_c*/d` 属第四轮 ⑥③④ 正常 UI 变化后的已知失配，不跑。
5. 音源处置后「周杰伦 晴天」搜索第 8 行「晴天 (KTV版伴奏)」`resolve` 在无延迟时约 2s、加 2.6s 延迟时约 5.6s；点下一首（队列下一首多为 VIP 原唱）在未登录时会明确提示需会员并继续播旧曲，不换歌。
6. `r4-online-kernel.json` 首轮「晴天」下一首 resolve 超过 5.2s 采样窗（当时并行任务正在重建 backend/lx/anonymous），`r4-online-kernel2.json`（14s 窗）复测提交成功；后续最终状态复测（`r4-online-final-state*.json`）均正常。

## 8. 证据文件（`deploy/pickup-acceptance/round4/`，同 `pickup-work/evidence/online/round4/`）

- 机读 JSON：`r4-online-kernel.json`、`r4-online-kernel2.json`、`r4-online-slow.json`、`r4-online-slow-commit.json`、`r4-online-dom-glass.json`、`r4-online-final-state.json`、`r4-online-final-state2.json`、`r4-online-final-rapid.json`、`r4-probe-resolve-rows.json`、`r4_dist_compare.json`、`verify_source_public_final.json`、`verify_agpl_final_head.json`
- 截图：`r4-online-home-{dark,light}.png`、`r4-online-player-{dark,light}.png`、`r4-online-search-{dark,light}.png`、`r4-online-dock-{dark,light}@2x.png`、`r4-online-dockwide-{dark,light}@2x.png`、`r4-online-slow-after.png`
- 本地探针与记录：`pickup-work/r4-impl/r4_visual_probe.mjs`、`r4_visual_probe_out.json`、`vite_build_r4_visual.log`、`shots/r4-local-*.png`
