# 拾音 PickUp 第三轮用户反馈 15 条 + Q1–Q5 取舍 — 上线与复验记录（2026-12-25）

- 站点：https://music.xyspace.asia
- 分支：`feat/pickup-shell`（本地无 remote，提交保留在分支上待用户提供 GitHub fork 地址；未推送、未建公开仓库、未改全局 git 配置）
- 代码提交：`16da9f9`（`16da9f9f8401203fd81a519923881f49a597abfc`，第三轮 15 条反馈 + 5 项取舍一次实施）；父提交 `a0595b9`。其后提交仅新增本验收摘要与第三轮机读证据（精确 HEAD 以 `git rev-parse HEAD` 及线上源码包内 `SOURCE_COMMIT` 为准；线上运行代码对应产品提交 `16da9f9`）。
- 验收环境：外网真实浏览器（HeadlessChrome / Playwright，1440×900），不 mock 接口；证据目录 `pickup-work/evidence/online/round3/`（仓库内镜像 `deploy/pickup-acceptance/round3/`）。

## 1. 部署与线上核对（18:39 部署主体，本轮未重复部署）
- 备份：`/opt/folia/backup-pre-pickup-round3-20261225-183922/`（`dist/` 完整副本、`baota-vhost.conf`、`compose.pickup.yaml`、`sidecar-bodian-server.mjs`、`BUILD_AND_DEPLOY.md.pre-round3`、`containers-before.txt`、`containers-inspect-before.txt`、`dockerd-before.txt`）；指针 `/opt/folia/.pickup-backup-round3-current`。
- 覆盖方式：只原地原子覆盖 `/opt/folia/dist`（inode 不变；新 hash assets 先就位、旧 hash 保留、顶层文件 `sw.js` 后于资源、`index.html` 最后收口）；仅重建 `folia-bodian-api-1`（Id `e7202b6d8ed7…`，StartedAt `2026-12-25T10:39:38.090519373Z` = 18:39:38 CST，healthy，RestartCount=0，OOMKilled=false，`Mem=64MiB / MemSwap=96MiB / --max-old-space-size=48`，`ReadOnly=true`）；`folia-gateway-1`（Id `f74db3db7f01…` / StartedAt `2026-12-24T08:31:33Z`）、`folia-backend-1`、`folia-netease-api-1`、`folia-qq-api-1`、`folia-kugou-api-1`、`folia-lx-api-1`、`folia-anonymous-api-1` 全部 Id 与启动时间未变；`dockerd` 启动时间 `Fri May 15 20:13:26 2026` 未变；未 prune；Halo/MySQL/宝塔未碰。
- nginx 仅 `-s reload`：gateway 容器 master PID 1 不变、worker PID 37069 于 18:44:25 新起；宝塔 master PID 631722 不变、worker PID 2407420/2407421 与 cache manager 2407422 于 18:44:26 新起。
- 缓存头实测：`/assets/*` → `public, max-age=31536000, immutable`；`/`、`/index.html`、`/sw.js` → `no-cache`；`/runtime-config.js` → `no-store`（gateway 动态下发）。
- 健康：`/api/pickup/healthz` → `{"ok":true,"service":"pickup-backend"}`；`/bodian/healthz` → `{"ok":true,"service":"folia-bodian-source","stateless":true}`；`/bodian/login/status` 无会话 → `{"linked":false,"code":"not-logged-in"}`，假会话 → `{"linked":false,"ok":false,"code":"session-expired","message":"登录已失效，请重新扫码"}`。

## 2. dist 与本地构建逐文件 SHA256 核对
- `verify_dist_sha_r3.py` → `r3-dist-sha256-compare.json`：本地 1,929 个文件全部在线上存在且 SHA256 一致（`matchedCount=1929`、`missingOnLive=[]`、`mismatched=[]`、`allLocalFilesMatchLive=true`）；线上多出 1,387 个旧 hash 资源（部署脚本刻意保留）。
- 重点文件：`index.html` `c91a29b92592997a499dc3c542a8707aeeae9b3fe2be08ffa5e6320fd7199f52`（13,852 B）、`sw.js` `915aaf3eb3b72126bd14e9838fe74dd972c8a75dbbf1953f5437d6fed28be6f9`（8,515 B，precache 128 条，含 `main-B67bM9dT.js`、`bootstrap-DJILlVVB.js`、`PickUpShell-D7lzs4rx.js`、`PickUpShell-CtsQgnM8.css`）、`runtime-config.js` `2adb4a514fb1037e4b87aca3755039549fbee2396955faae8871b93ed3f5bff5`（三对全匹配）。
- 线上 `PickUpShell-CtsQgnM8.css`（80,817 B）：`backdrop-filter` 68 处、`blur(var(--glass-blur))` 64 处、`-webkit--webkit` 0 处。

## 3. 逐条对照（15 条用户反馈 + 5 项取舍；当前线上 `16da9f9` 构建）
| # | 反馈项 | 结论 | 改了什么 + 关键实测数据 / 证据 |
|---|---|---|---|
| 1 | 首屏豆包 A 版方向但文字不协调、「拾音」字号太大、右侧波纹圆要动起来 | 通过 | 品牌开场页字标 `clamp(44px,6.2vw,86px)`（实测 86px、字距 8.64px）、双环 `pkSplashRingsSpin 28s` + `pkSplashRingsBreath 6s`、`ringUniqueTransformsCount=54`；`r3-splash-dark-splash-hold.png`、`r3-report-A.json`、`r3-splash-timeline.json` |
| 2 | 首页顶部大「拾音」banner 栏要删 | 通过 | 删除 `.pk-hero-cover`；`heroBannerExists=false`、`h1Text=今天听点什么`（28px）、无第二个「拾音」大字；`r3-home-dark-no-banner.png`、`r3-home-light-theme.png` |
| 3 | 波点歌单同步不了（QQ 可以） | 用户本人实测通过（18:47）+ 自动回归结构验证 | 侧车 `/login/status` 改 `userCreate` 真实鉴权（假会话 `session-expired`、无会话 `not-logged-in`）；`-101` 透传 `session-expired`（前端直连 `/bodian/*`，`isEmptyArraySwallowed=false`；UI 报错「登录已失效，请重新扫码」+ toast + 弹窗 QR、`urlTokenLeak=false`）；扫码与业务同 `deviceId`/`clientId`（两 Profile `distinctDeviceIds/distinctClientIds/isolatedSessions=true`）；真实账号歌单同步由用户本人 18:47 扫码实测恢复正常；`r3-report-D.json`、`r3-report-E.json`、`r3-bodian-session-expired-ui.png`、`r3-bodian-expired-library-error.png`、`r3-bodian-expired-modal-and-toast.png` |
| 4 | 点「我喜欢的音乐」整页抬高且不刷新回不来 | 通过 | 专用 `focusLiked` 视图：点击前 `contentScrollTop=407` → 点击后 URL `?page=library&liked=1`、`pageAttr=library-liked`、`likedOnlyAttr=true`、`contentScrollTop=0`、`winScrollY=0`、`shellTop=0`、`secRect.top=166`、`bodyTransform=none`、1 行；刷新后同 URL/`library-liked`/标题「我喜欢的音乐」/1 行/`shellTop=0`；返回全部 `pageAttr=library`；`r3-liked-no-lift.png`、`r3-liked-after-reload.png`、`r3-report-D.json` |
| 5 | 音频源标注统一只写「聚合通道」 | 通过 | `playNetease/playQQ/playKugou` 的 `srcNote` 均为「来源：聚合通道 · …」；`vipAccountFailAggregate` `playVia=lx` 但界面 `srcNote=来源：聚合通道 · 1648kbps`、`hasFreeChannelWord=false, hasLxWord=false, hasAggregateWord=true`；正文扫描「免费通道/洛雪/精选歌单/系统推荐/公共聚合/兜底」均 false；`r3-report-A.json`、`r3-report-B.json`、`r3-06-*-player.png` |
| 6 | 沉浸式歌词调节弹窗字号过大甚至竖排 | 通过 | 面板 300×484、字号四档 0.85/1/1.15/1.3（按钮 32–46×26、`anyVerticalBtn=false`、`allScaleOnOneRow=true`、`maxFontPxInPanel=14`）；`r3-im-settings-panel.png`、`r3-im-fontscale-*.png`、`r3-report-im.json` |
| 7 | 歌词相对音频前后微调（±5s、0.1s 步进、一键归零、本机持久化，两处入口） | 通过 | 两处同轴注入：`pickupAudioEngine.ts` `lyricTime` + `pickupBridge.ts` 逐句命中；暂停锁死 47.432s 下 `+1.0s` 使 `lyricNow` 精确 −1.0s（47.399→46.432）、逐词从第 5 词 50.1% 回退到第 2 词 41.1%；补偿 +1.0s 回到 60.6% vs 基准 60.7%（0.1% 采样误差）；`-0.8s` 复原；±5.0s 钳制；刷新持久化 `+2.3s`；沉浸层入口 +0.8s 同步到普通播放页；`r3-report-C2.json`、`r3-offset2-player-plus10-comp.png`、`r3-offset-player-plus15.png`、`r3-im-settings-panel.png` |
| 8 | 登录弹窗元素过大无排版，且保留「登录状态只保存此设备浏览器 凭据仅在内存短暂过手、即转即丢」 | 通过 | 弹窗 460×310、标题 21px、提示语 12px 精确匹配、4 平台卡 198×60、QR 176×176、`splashStillInDom=false`、`overlapFramesCount=0`；`r3-splash-dark-login-modal.png`、`r3-splash-light-login-modal.png`、`r3-splash-dark-login-qr-bodian.png`、`r3-report-A.json` |
| 9 | 左下角「基于 Folia（AGPL-3.0）二次开发」更小更紧凑不显眼 | 通过 | 10px / lineHeight 13px / color `rgb(107,114,128)`（浅色 `rgb(138,144,160)`）/ rect `[14,785,152,13]`，在底栏之上且在侧栏外；`r3-home-dark-no-banner.png`、`r3-home-light-theme.png`、`r3-report-A.json` |
| 10 | 播放页歌名下的歌手与专辑名可点（歌手页/专辑页） | 通过 | 歌手按钮「李玟」「周杰伦」、专辑按钮「Promise」(`albumId=25475`)；点「李玟」→ `?page=artist&name=李玟&platform=netease`、`pageAttr=artist`、22 首；点「Promise」→ `?page=playlist&pid=al-ne%3A25475`、13 首、标题「Promise」；酷狗专辑无 albumId 走筛选页 `?page=album&title=我很忙&platform=kugou`、5 首全匹配、刷新仍 5 首；`r3-player-artist-album-links.png`、`r3-click-artist-list.png`、`r3-click-album-nav.png`、`r3-album-filter-page.png`、`r3-report-D.json`、`r3-report-E.json` |
| 11 | 搜索栏要能搜歌手 | 通过 | 单曲 tab 有 4 个平台歌手 chips；歌手 tab 4 张歌手卡（`hasJayChou=true`）；点入 `?page=artist&name=周杰伦&platform=netease`、18 首；`r3-search-song-artist-chips.png`、`r3-search-artist-tab.png`、`r3-artist-page-from-search.png`、`r3-report-D.json` |
| 12 | 播放页歌词不能用滚轮上下滑动 | 通过 | 真实滚轮 5 次 `manualOffset` 0→−120→−240→−360→−480→−600、轨道 `translate3d` Y 88→−32→−152→−272→−392→−512（每次 120px）；上滚回 −360；3.5s 自动归 0；`window.scrollY=0`；`r3-diag-wheel.json`、`r3-diag-wheel-after-down.png`、`r3-wheel-down-lyrics.png` |
| 13 | 首屏停留足够与 PPT 式汇聚过渡（连拍） | 通过 | dark `firstHidingAt=4874ms`、`convergeSpanMs=482.2ms`、`modalOpenAt=5569ms`、`overlapFramesCount=0`；light 全程 `rgb(241,242,245)`、环 61 种 transform；reduced 环 0 种、`splashRemovedAt=5159.5ms`；连拍 `r3-timeline-{dark,light,reduced}-burst-0..5.jpg` + hold 图；`r3-splash-timeline.json` |
| 14 | 明暗主题各一张且切换不闪白 | 通过 | 首帧预判：深色 `rgb(11,12,17)`、浅色 `rgb(241,242,245)`；主题切换 14 帧 `htmlBg` 全程 `rgb(241,242,245)`、无纯白帧、无暗帧回闪，`stageBg` 0.28s 平滑过渡，切回深色 `rgb(11,12,17)`；`r3-home-dark-no-banner.png`、`r3-home-light-theme.png`、`r3-theme-light-after-toggle.png`、`r3-theme-dark-after-toggle.png`、`r3-theme-check.json` |
| 15 | 液态玻璃加强 + 玻璃观感 | 通过 | token `--glass-blur: 28px`、`--glass-sat: 170%`、`--glass-card-bg: #1c1e2866`（dark）/ `rgba(255,255,255,.46)`（light）；`.pk-quick-card` / 登录窗 / 音质菜单 / 沉浸面板实测 `blur(28px) saturate(1.7)`；`webkitBackdropCountInDom=0`；CSS `-webkit--webkit` 0 处；`r3-quality-multi-dock-menu.png`、`r3-im-settings-panel.png`、`r3-report-A.json` |

### 3.1 第二轮既有约束复核（未回退）
| 项 | 结论 | 实测 / 证据 |
|---|---|---|
| ≥2 平台真实出声 | 通过 | 网易云《刀马旦》0.882→1.994→3.114→4.243→5.361、QQ《晴天》01:56 0.514→1.632→2.754→3.884→5.001、酷狗《海阔天空》03:48 0.941→2.059→3.181→4.301→5.42；均 readyState=4、无 error、206 `audio/mpeg`；`r3-06-{netease,qq,kugou}-{dock,player}.png`、`r3-report-B.json` |
| 会员曲账号取流失败后走聚合通道并真实出声 | 通过 | QQ VIP《晴天》04:29：带账号凭据头取流失败 → `resolve {ok:true, branch:"lx", via:"lx", freeLane:true, bitrateKbps:1647.5, audioFormat:"flac"}` → 真实出声 0.305→1.434→2.554→3.675→4.795（readyState=4、无 error、206 `bytes 0-55397038/55397039`、`audio/x-flac`）；`r3-07b-vip-account-fail-aggregate-{dock,player}.png`、`r3-report-B.json` |
| 歌单卡播放真实出声、无假「无曲目」 | 通过 | 「想哭就哭吧 | 用欧美旋律治愈破碎的心」先取 `/api/pickup/playlist` 详情再入队，1.251→2.383→3.501→4.624（readyState=4、无 error、206 `bytes 0-3516961/3516962`、`audio/mpeg`），`toasts=[]`、`falseEmptyToast=false`；`r3-08-playlist-card-play.png`、`r3-report-B.json` |
| 界面只出现「聚合通道」 | 通过 | 见第 3 节 #5 |
| 搜索框聚焦无黑框、保留 `:focus-visible` 环 | 通过 | 鼠标聚焦 `hasDarkRing=false`、`boxOutline=none 3px`、`boxBoxShadow` 浅色高光；键盘 Tab `inputFocusVisible=true`；`r3-search-focus-mouse.png`、`r3-search-focus-keyboard.png`、`r3-report-A.json` |
| 广场封面清晰（同图、不拉伸、不无谓模糊） | 通过 | 5 张卡 `?param=500y500`、natural 500×500、rendered 164×164、`objectFit=cover`、`filter=none`、无 140 缩略图、首卡与详情页同图；`r3-explore-covers.png`、`r3-explore-detail-cover.png`、`r3-report-A.json` |
| 音质菜单向上展开且单音质无入口 | 通过 | 多音质（波点《晴天 (KTV版伴奏)》探测 standard 128 / high 321 两档）：Dock 菜单 rect `[1055,677,1267,787]` 在 `dockTop=798`/`btnTop=827` 之上、两项选项、Esc 只关菜单不暂停、选 `high` 后 toast「已切换音质：高」、`resolve quality=high` 重取流 1.641→2.662→3.692→4.714（readyState=4、无 error）、按钮变「高」；播放页菜单 `menuBottom=573 ≤ btnTop=579` 向上展开、Esc 后 `menuOpen=false, playerStillOpen=true`；单音质《刀马旦》Dock 与播放页均无按钮；`r3-quality-menu-verified.json`、`r3-quality-multi-{btn-ready,dock-menu,player-menu,after-select}.png`、`r3-09b-single-quality-*.png`、`r3-report-B.json` |
| 沉浸层对齐三态 / 四档字号 / 逐词高亮推进 | 通过 | left/center/right → `flow-start/center/flow-end`、`minLeft` 272/359/444；0.85/1/1.15/1.3 → 61.2/72/82.8/93.6px；逐词高亮随音频推进 3.509s（文本切换）；`r3-im-align-{left,center,right}.png`、`r3-im-fontscale-{0.85,1.3}.png`、`r3-im-playing-highlight.png`、`r3-report-im.json` |
| 登录弹层 1 秒后出且不拦首屏 | 通过 | `modalOpenAt=5569ms`（splash 退场后）、`overlapFramesCount=0`；`r3-report-A.json`、`r3-splash-timeline.json` |

## 4. AGPL /source/（按 `16da9f9` 重打，精确提交见包内 SOURCE_COMMIT）
- `frontend-source.tar.gz`：48,828,779 B，sha256 `d75a777af9a25738fa12a20f443365e366084213f188ba769eb06ca67626a9ec`，6,448 项，含根目录 `SOURCE_COMMIT`（`16da9f9f8401203fd81a519923881f49a597abfc` + `branch: feat/pickup-shell`）、根目录 `BUILD_AND_DEPLOY.md`（与树内 `deploy/agpl/BUILD_AND_DEPLOY.md` 字节一致）与 `frontend-changes.patch`；不含 `node_modules` 与 `dist`、无 `.env` 密钥。
- `frontend-changes.patch`：1,402,037 B，sha256 `0d02caa9443812ba168cdcf686b6cb138dfa5d1856c972a32f9f4829e6fa95a0`（`ec8b699..16da9f9`）。
- `verify_source_public.py`：`/source/` 页面 200（20,051 B，含完整提交哈希）；`SHA256SUMS.txt` 10 行；10 个文件全部 HTTP 200 且 SHA256 匹配；包内 `SOURCE_COMMIT=16da9f9…`；`allFilesVerified=true`（`verify_source_public.json`）。
- `verify_agpl_round3_head.py`：线上包内 `pickupStore.ts`、`StandardPlayerPage.tsx`、`ImmersiveClassicPage.tsx`、`LoginModal.tsx`、`PickUpPages.tsx`、`pickupTheme.css`、`pickupAudioEngine.ts`、`deploy/sidecar-bodian/server.mjs`、`deploy/docker/compose.pickup.yaml`、`deploy/agpl/BUILD_AND_DEPLOY.md` 全部与 `16da9f9` 逐字节一致，`frontend-changes.patch` 与 `git diff ec8b699..16da9f9` 逐字节一致，`pass=true`（`verify_agpl_round3_head.json`）。
- 说明：本摘要不硬编码提交后 HEAD 哈希（避免「文档写死 HEAD→提交后哈希又变」的自引用循环），以包内 `SOURCE_COMMIT` 与线上 `https://music.xyspace.asia/source/files/SHA256SUMS.txt` 为准。

## 5. 证据文件（`pickup-work/evidence/online/round3/`，机读报告已镜像到 `deploy/pickup-acceptance/round3/`）
- 机读报告：`r3-report-A.json`、`r3-report-B.json`、`r3-report-C1.json`、`r3-report-C2.json`、`r3-report-D.json`、`r3-report-E.json`、`r3-report-im.json`、`r3-diag-wheel.json`、`r3-splash-timeline.json`、`r3-quality-menu-verified.json`、`r3-theme-check.json`、`r3-dist-sha256-compare.json`、`verify_source_public.json`、`verify_agpl_round3_head.json`、`r3-live-qualities-candidates.json`。
- 截图：`r3-splash-{dark,light,light-saved,reduced}-*.png`、`r3-timeline-{dark,light,reduced}-{hold.png,burst-0..5.jpg}`、`r3-home-dark-no-banner.png`、`r3-home-light-theme.png`、`r3-theme-{light,dark}-after-toggle.png`、`r3-liked-no-lift.png`、`r3-liked-after-reload.png`、`r3-search-focus-{mouse,keyboard}.png`、`r3-search-song-artist-chips.png`、`r3-search-artist-tab.png`、`r3-artist-page-from-search.png`、`r3-explore-covers.png`、`r3-explore-detail-cover.png`、`r3-player-artist-album-links.png`、`r3-click-artist-list.png`、`r3-click-album-nav.png`、`r3-album-filter-page.png`、`r3-06-{netease,qq,kugou}-{dock,player}.png`、`r3-07b-vip-account-fail-aggregate-{dock,player}.png`、`r3-08-playlist-card-play.png`、`r3-09b-single-quality-*.png`、`r3-quality-multi-*.png`、`r3-bd-source-song-{dock,player}.png`、`r3-bodian-session-expired-ui.png`、`r3-bodian-expired-library-error.png`、`r3-bodian-expired-modal-and-toast.png`、`r3-bodian-qr-profile-{A,B}.png`、`r3-offset-player-plus15.png`、`r3-offset2-player-plus10-comp.png`、`r3-wheel-down-lyrics.png`、`r3-diag-wheel-after-down.png`、`r3-im-*.png`。

## 6. 待用户本人处理 / 未实测项
- 波点会员曲取流（真实账号 token 下能否拿到直链播放；`bodianAudioEndpointProbe.realVipAccountStreamTested=false`，回归环境无真实波点会员账号 token）与各平台 VIP 会员曲真实账号取流：需用户本人手机扫码后验证（波点歌单同步已于 18:47 实测通过）。
- Dock 播放/暂停图标目检（`pickup-work/evidence/online/final/final-03c-dock-playing.png`）。
- 阿里云公网带宽实际值确认（3Mbps 为按规格推断）。
- GitHub fork 地址：提供后 `git remote add fork <url> && git push fork feat/pickup-shell`（本轮不推送、不建公开仓库、不改全局 git 配置或凭据文件）。
