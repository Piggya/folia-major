# 拾音 PickUp 第二轮用户反馈 15 条修正 — 上线与复验记录（2026-12-25）

- 站点：https://music.xyspace.asia
- 分支：`feat/pickup-shell`（本地无 remote，提交保留在分支上待用户提供 GitHub fork 地址）
- 代码提交：`c359cac`（第二轮补修，`c359cac1b093df2b24f3de43d0f79de523aac7bb`）；本轮提交链 `ef5153a → 95ef603 → 8047ffb → 6a21b4a → 3cf569f → 0e751c3 → c359cac`。其后提交仅新增本验收记录与摘要（精确 HEAD 以 `git rev-parse HEAD` 及线上源码包内 `SOURCE_COMMIT` 为准）
- 验收环境：外网真实浏览器（HeadlessChrome / Playwright，1440×900），不 mock 接口；证据目录 `pickup-work/evidence/online/round2/`

## 1. 部署与线上核对
- 部署时间：2026-12-25 15:24:22–15:24:25 CST（服务器本地时间；HTTP `Last-Modified: Fri, 25 Dec 2026 07:24:25 GMT` 与服务器 mtime 一致，本机/服务器时钟差已排除）。
- 备份：`/opt/folia/backup-pre-pickup-round2f-20261225-152422/`（`dist/`、`baota-vhost.conf`、`gateway-before.txt`、`dockerd-before.txt`）；记录于 `/opt/folia/.pickup-backup-round2f-current`。
- 覆盖方式：只原地原子覆盖 `/opt/folia/dist`（inode 不变），未重启任何容器，nginx 仅 `-s reload`；`/assets` 保持 `public, max-age=31536000, immutable`，`index.html`/`sw.js` 保持 `no-cache`，`runtime-config.js` 为 gateway 动态 `no-store`。
- 线上加载链路（与本地 `c359cac` 构建逐字节一致）：
  - `index.html` 9438 B sha256 `d3d73304f8a0331ef2a57132e92f06316b099d9688ea74e266b8285bc285ce83`
  - `assets/main-CE1SW9ZU.js` 34558 B sha256 `f8f9af9e02d9824fa07e87025918c9335822f0aca359746b937259c7e9fbc15c`
  - `assets/bootstrap-2j3xATK0.js` 2609313 B sha256 `238fc577e3116c0738399d686f916b0bcaaf8fe52a805362adfb75f56272c07a`
  - `assets/PickUpShell-38OvUBqd.js` 138439 B sha256 `0dc6bb7e0828a46dae23c2d69025756bc137759cdc1630170a36b48deced31aa`
  - `assets/PickUpShell-DFywb5Nz.css` 76984 B
  - `sw.js` 8515 B sha256 `85ef936d7f2fd847546eeab97ba4215b3d244b2b4f4bb4a23e42d3d3769721b6`，precache `revision:` 128 条，包含以上全部新 chunk。
- 真实浏览器加载（带 Service Worker）响应体 SHA256 全部 `allMatchLocalBuild: true`（`r2-report-D.json` 的 `browserChunkCheck.checks`）；`netFetchHashes` 的 index/sw 与本地一致。

## 2. 本轮两处补修复验（`r2-report-D.json`）
| 项 | 结果 | 实测 |
|---|---|---|
| 播放页音质菜单 Esc 只关菜单 | 通过 | 按 Esc 后 `menuOpen=false, playerStillOpen=true`；再按 Esc `playerStillOpen=false` |
| 菜单项 active 与按钮 label 一致 | 通过 | 《晴天》QQ 04:29：切 high 后按钮「无损 1647k」、菜单 high active=true 带「· 当前」、standard 无勾选；重探测后按钮仍「无损」 |
| 沉浸层调节面板 Esc 不连带关页 | 通过 | 第一下 `panelOpen=false, immersiveActive=true, opacity=1, visibility=visible`，音频 `t=5.95, paused=false`；第二下 `immersiveActive=false` |
| Dock 音质菜单 Esc | 通过 | `menuOpen=false, queueOpen=false, loginOpen=false`，音频 `t=9.111, paused=false` 继续播放 |

## 3. 15 条用户反馈回归结论（当前线上 `c359cac`）
| # | 反馈项 | 结论 | 实测数据 / 证据 |
|---|---|---|---|
| 1 | 首屏封面 | 通过 | `r2-report-A.json` `coverAndShell.splash`：品牌「拾音」148px / PickUp / 静听此刻 / `cardBackdrop: blur(28px) saturate(1.5)` / 圆角 44px；`r2-01-splash.png` |
| 2 | 登录弹层 1 秒后出且文案精简 | 通过 | `modalAt=3291ms`（splash 2.2s + 1s），`hasPrivacyBox/hasFootNote/hasModalSub/hasBadge` 均 false，文案仅平台按钮 +「暂不登录，直接听歌」；`r2-01-login-modal.png` |
| 3 | 个人侧栏只留用户歌单 | 通过 | 未登录仅「我的歌单」+ 空态，无「精选/推荐/公共聚合/兜底」；`r2-02-home-hero.png` |
| 4 | 我喜欢的音乐可点 | 通过 | 搜索《刀马旦》点喜欢 → 跳转 library「我喜欢的音乐 1」1 行、`pk-liked-section flash` 高亮；`r2-03-liked-music.png` |
| 5 | logo 与 favicon 用拾音自己的 | 通过 | logo 36×36；`/icon.svg`、`/favicon-32x32.png`、`/favicon-16x16.png`、`/favicon.ico`、`/apple-touch-icon.png` 全 200 |
| 6 | VIP 会员曲走聚合/免费通道 | 通过 | QQ VIP《晴天》04:29 走免费通道（洛雪）`currentTime` 0.731→1.945→3.159→4.374→5.584、206 `audio/mpeg`、readyState=4；酷狗 VIP 无同版本免费直链时如实回退 VIP 提示不换歌；`r2-07-vip-free-*.png` |
| 7 | 过渡动画丝滑 | 通过 | 仅 `opacity, transform, visibility` + `cubic-bezier(0.22, 1, 0.36, 1)`；reduced-motion 下 0.001s；`r2-11-transition-explore.png` |
| 8 | 广场封面清晰 | 通过 | 广场卡 `?param=500y500`、natural 500×500、无 140 缩略图、`objectFit: cover`；`r2-05-explore-covers.png` |
| 9 | 搜索框无黑框且保留键盘焦点环 | 通过 | 鼠标聚焦 `hasDarkRing=false`、boxShadow 浅色高光；键盘 Tab `inputFocusVisible=true`；`r2-04-search-focus-*.png` |
| 10 | 歌单卡播放真实出声 | 通过（补跑） | 首卡「欧美热播2025」首曲 VIP → `subscription-required` 按规则拦截且无假「无曲目」；第 2 卡「轻松通勤路」走洛雪 `currentTime` 1.283→2.395→3.513→4.624、206 `bytes 0-3237350/3237351`；`r2-report-B2-playlist.json`、`r2-08b-playlist-card-play.png` |
| 11 | 音质下拉菜单（多音质才显示、向上展开、选中重取流提示） | 通过 | 菜单向上（`gapAboveBtn=40`、`clearsQualityButton=true`）、键盘 ↑↓ 焦点 standard→high→standard、选中 toast「已切换音质：无损」并重新出声；单音质《刀马旦》无按钮；`r2-09-quality-menu.png`、`r2-09b-single-quality-no-button.png` |
| 12 | 沉浸层可调项与歌词对齐 | 通过 | 对齐 left→`flow-start`（词 x 267–1060）、center→`center`（360–1144）、right→`flow-end`（447–1234）；字号 0.85→61.2px / 1→72px / 1.15→82.8px / 1.3→93.6px / 1.4→100.8px；三字体切换生效；逐词高亮随音频 48.722s→51.96s 推进；`r2-10-immersive-*.png` |
| 13 | 多平台真实出声 | 通过 | 网易云→QQ《刀马旦》0.502→5.355；QQ《晴天》01:56 0.514→5.361；酷狗《海阔天空》03:48 1.091→5.96；均 readyState=4、无 error、206 `audio/mpeg` |
| 14 | 音质/菜单键盘与 Esc 分层 | 通过 | 见第 2 节 |
| 15 | 液态玻璃毛玻璃（backdrop-filter 声明顺序） | 通过 | `heroBackdrop: blur(26px) saturate(1.5)`；`splash: blur(28px) saturate(1.5)`；`r2-09-quality-menu.png` 菜单 `blur(28px) saturate(1.6)`；`r2-report-A2-supplement.json` |

## 4. AGPL /source/（按最新 HEAD 重打，精确提交见包内 SOURCE_COMMIT）
- `frontend-source.tar.gz`：含根目录 `SOURCE_COMMIT`（打包时 `git rev-parse HEAD` 的完整 40 位哈希 + `branch: feat/pickup-shell`）、根目录 `BUILD_AND_DEPLOY.md`（与树内 `deploy/agpl/BUILD_AND_DEPLOY.md` 字节一致）与 `frontend-changes.patch`（`ec8b699..同一 HEAD`）；不含 `node_modules` 与 `dist`。为避免「文档写死 HEAD 哈希→提交后哈希又变」的自引用循环，本摘要不硬编码提交号与包哈希，**以包内 `SOURCE_COMMIT` 与线上 `https://music.xyspace.asia/source/files/SHA256SUMS.txt` 为准**。
- `/source/` 页面同步标注精确提交哈希；`verify_source_public.py`：10 个文件全部 HTTP 200 且 SHA256 与 `SHA256SUMS.txt` 匹配（`ALL_SOURCE_FILES_VERIFIED = True`）；`verify_agpl_round2g.py` 下载线上包核对：包内 `SOURCE_COMMIT` == 本地 HEAD、包内 `pickupStore.ts`/`PickUpShell.tsx`/`frontend-changes.patch` 与 HEAD 逐字节一致、含 Esc 让位与音质 label 修复特征（证据 `round2/verify_agpl_round2g.json`）。

## 5. 证据文件（`pickup-work/evidence/online/round2/`）
- 机读报告：`r2-report-A.json`、`r2-report-A2-supplement.json`、`r2-report-B.json`、`r2-report-B2-playlist.json`、`r2-report-C.json`、`r2-report-D.json`、`verify_live_chunk_round2f.json`、`verify_agpl_round2g.json`
- 截图：`r2-01-splash.png`、`r2-01-login-modal.png`、`r2-02-home-hero.png`、`r2-03-liked-music.png`、`r2-04-search-focus-*.png`、`r2-05-explore-covers.png`、`r2-06-*.png`、`r2-07-vip-*.png`、`r2-08b-playlist-card-play.png`、`r2-09-quality-*.png`、`r2-09b-single-quality-no-button.png`、`r2-10-immersive-*.png`、`r2-11-*.png`、`r2-d-*.png`

## 6. 待用户本人处理
- 波点真实账号扫码（两个 Profile 各扫一次）与 VIP 会员曲真实账号取流；GitHub fork 地址（提供后 `git remote add fork <url> && git push fork feat/pickup-shell`）；Dock 播放/暂停图标目检（`final-03c-dock-playing.png`）；阿里云公网带宽实际值确认。
