# 拾音 PickUp 第五轮用户反馈 12 条 + 移动端审美 M-01～M-13 — 上线与验收记录（2026-12-26）

- 站点：https://music.xyspace.asia
- 分支：`feat/pickup-shell`（只推 fork `Piggya/folia-major`，未推上游、未建 PR）
- 上线对应代码提交：**`bba6d066eb29987c6cc376b7e90556158524b9e8a`**（下称 `bba6d066e`），其上为第五轮三个工作包
  - `839a7945b` 工作包 1 · 公共根因（`font: inherit` → `font-family: inherit`）+ Dock 玻璃 Q2=B + 文案精简 Q4=A + 偏移按钮 Q5/Q6 + 沉浸字号 Q7 + 去虚线描边
  - `922732f55` 工作包 2 · 沉浸性能地基（React.memo + useMemo 固定引用）+ 6 项调项 + 面板三页签 Q8=A + 3.5s 全按钮隐身 Q9=A
  - `bba6d066e` 工作包 3 · 移动端专项 ⑪⑫ + M-01～M-13（P0+P1+P2，QM1=A/QM2=A/QM3=C/QM4=A）
- 依据：`deploy/pickup-acceptance/ROUND5_FEEDBACK_ASSESSMENT.md` 与用户 2026-12-26 14:48 拍板组合
  `Q2=B / Q3=A / Q4=A / Q5=A / Q6=A / Q7=A / Q8=A / Q9=A / QM1=A / QM2=A / QM3=C / QM4=A`
- 验收环境：外网真实浏览器（Playwright + 系统 Chrome，1440×900 与窄屏 390×844，`--mute-audio`，读 `audio.currentTime` 推进判定真实出声；不 mock 取流）
- 证据目录：`pickup-work/evidence/online/round5/`（机读报告与截图已镜像到仓库 `deploy/pickup-acceptance/round5/`）

## 1. 本地构建与静态检查

- `tsc --noEmit` exit 0；`vite build` exit 0（2026-12-26 17:11:33 重建 dist，日志 `pickup-work/r5-impl/vite_build_r5_online.log`）。
- 产物：`dist` 共 1,929 文件 / 29,740,119 B；`dist/assets` 305 个文件。
- 产物核对：`dist/assets/PickUpShell-CAdYRYvi.css` 内含 `--mini-h:68px`、`.pk-m-brand`、`.pk-st-artist-mobile`、`h-[70vh]` 选择器、`env(safe-area-inset-bottom,0px)`；`dist/index.html` 含 `viewport-fit=cover`；`backdrop-filter` 与 `-webkit-backdrop-filter` 成对出现（98 处）。
- 上传包：`dist-round5.tar.gz`，13,087,196 B，sha256 `1c1d3277ca8c9ba2c9c01873c1c286403d3e8b44974a81eb69bf327fb518c1e0`（上传到 `/opt/folia/pickup-stage/round5/`）。

## 2. 部署（仅前端 dist + nginx reload，未重启任何业务容器）

- 备份：`/opt/folia/backup-pre-pickup-round5-20261226-171958/`（`cp -a /opt/folia/dist` 全量 + nginx vhost `music.xyspace.asia.conf`），指针 `/opt/folia/.pickup-backup-round5-current`。
- 覆盖方式：解压到 `/opt/folia/pickup-stage/round5/dist.new` → `apply_dist.py` 逐文件原子替换（同目录临时文件 + `os.replace`），先写带 hash 的资源、**`sw.js` 与 `index.html` 最后收口** → 再删除不在新集合内的旧文件 → 清理空目录。
- **目录 inode 前后均为 `523270`**（未变，`/opt/folia/dist` 仍 bind mount 到 `folia-gateway-1` 的 `/usr/share/nginx/html:ro`）。
- 替换结果：copied 1,929；removed 164（全部为旧 hash 资源，如 `assets/AbstractID3Parser-D5MvSq4B.js`、`assets/AiffParser-BDOdp_b-.js` 等）；missing 0、mismatched 0、failed 0；替换后线上与本地逐文件 SHA256 完全一致。
- 线上关键文件 SHA256：`index.html` `57d214cb48e7fb15794c6efee0e9579621a22045dc14e486d64a2e6ac23dd0a2`、`sw.js` `5623248b633760bf10157012adfe67dac032c17a76dad43e55973d66b2270ec1`；公网 `GET /` 的 SHA256 与本地 `index.html` 一致（`57d214cb…`）。
- nginx 只 reload：`docker exec folia-gateway-1 nginx -t -c /tmp/nginx.conf` + `-s reload`、`/www/server/nginx/sbin/nginx -t` + `-s reload` 均成功；master PID `631722 / 1212130 / 1468156` 前后不变。
- 容器状态（部署前后完全一致，**本轮未重启任何容器**）：
  | 容器 | StartedAt | RestartCount |
  |---|---|---|
  | folia-gateway-1 | 2026-12-24T08:31:33Z | 0 |
  | folia-backend-1 | 2026-12-25T14:08:36Z | 0 |
  | folia-bodian-api-1 | 2026-12-25T10:39:38Z | 0 |
  | folia-netease-api-1 | 2026-12-25T11:44:58Z | 6（8A 只观察，未变） |
  | folia-qq-api-1 | 2026-12-25T03:43:57Z | 0 |
  | folia-kugou-api-1 | 2026-12-25T03:43:56Z | 0 |
  | folia-anonymous-api-1 | 2026-12-25T14:01:57Z | 0 |
  | folia-lx-api-1 | 2026-12-25T14:02:31Z | 0 |
- 巡检 cron（每日 05:30 轻量、每周一 05:30 全量）未改动；未重启 Docker、未 prune、未停任何既有容器、未在服务器编译或改源码。

## 3. 外网真实回归（真实浏览器，真实出声）

机读报告：`r5-online-probe.json`（第一轮）、`r5-online-probe2.json`（第二轮）；截图见同目录 PNG。

| 项 | 结论 | 关键实测 |
|---|---|---|
| 真实出声 | 通过 | 网易云《刀马旦》`data-pickup-audio="main"`：`currentTime` 0 → **4.91s**（推进 4.9s）、`readyState=4`、`paused=false`、`error=null`、`currentSrc=/api/pickup/stream?ticket=…`；`/api/pickup/playback/resolve` 与 `/playback/qualities` 均 200。页面共 4 个 audio 元素（双 deck + 预取）。 |
| ② Dock 拟态玻璃 Q2=B | 通过 | 暗：底色 `rgba(30,32,42,0.46)`、`backdrop-filter: blur(34px) saturate(1.8)`、Dock 专属 sheen `125deg rgba(255,255,255,0.06)→0.016→0→0.03`；亮：底色 `rgba(255,255,255,0.48)`、sheen 起点 `rgba(255,255,255,0.26)`。未动全局 `--glass-dock-bg` / `--glass-sheen` token，桌面卡片与「沉浸歌词」按钮不受影响。 |
| ⑤⑥ 歌词偏移控件 Q5=A/Q6=A | 通过 | 触发按钮文本「歌词偏移」、`font-size:11px`、`opacity:0.62`、`background:rgba(0,0,0,0)`、`border:0px none`；菜单向上弹出（`menuBottom ≤ triggerTop`），菜单项恰为 `+0.1 / −0.1 / 归零`（无解释文字）；点 `+0.1` 后按钮文本变「歌词偏移+0.1s」，点「归零」后回到「歌词偏移」。 |
| ⑧⑨ 沉浸面板三页签与 6 项调项 Q8=A | 通过 | 面板 `.pk-im-settings` 三页签为 `歌词 / 副字幕 / 背景`；「歌词」页 8 行：对齐方式（自动/左/中/右）、字号（小/标准/大/特大）、字体（黑体/宋体/等宽）、**字重（细/中/粗）**、**动效强度（平静/标准/灵动）**、排版模式、自适应/旧版、逐字旋转、歌词微调（0.0s/−0.1s/+0.1s/归零）；右侧选项 11px。 |
| ⑨ 3.5s 控件全隐 Q9=A | 通过 | 鼠标静止 4.6s 后 `.pk-im-page` 出现 `pk-idle`、`data-pk-im-idle="1"`，四组控件 `.pk-im-top-left / .pk-im-top-right / .pk-im-bar / .pk-im-btns` 的 `opacity` 全为 **0**；移动鼠标后 class 清除、`data-pk-im-idle="0"`、四组 opacity 恢复 **1**（触控与按键唤回同路径）。 |
| ⑪ QM1=A 窄屏顶栏第二行通栏搜索框 | 通过 | 390×844：搜索框 `358×46 @ x=16`（与快捷卡同宽同左边界）、顶栏两行高 `113px`、`.pk-m-brand`「拾音」可见、`documentElement.scrollWidth === innerWidth === 390`（无整页横滚）。 |
| ⑫ QM2=A mini 播放条 68px | 通过 | 390×844：Dock/mini 条 `height=68px`、`x=12 w=366`（左右各留 12px）、Tab 栏字回 11px、Tab 栏高 `calc(var(--tabbar-h) + env(safe-area-inset-bottom))`。 |
| M-01 竖屏播放页歌词叠封面（阻断级） | 通过 | 390×844 播放页：封面 `top=112 bottom=374`，歌词视口 `top=380 bottom=752 h=372`，**歌词视口顶边 380 > 封面底边 374，无叠压**；`.pk-player-body` `grid-template-rows: auto minmax(0,1fr)` + `min-height:0` 生效。 |
| M-04 `viewport-fit=cover` + 安全区 | 通过 | `dist/index.html` 的 viewport meta 含 `viewport-fit=cover`；窄屏各层 `env(safe-area-inset-*)` 公式已落地（真机安全区数值需真机复核，见遗留）。 |
| `/source/` 公开页 | 通过 | `GET https://music.xyspace.asia/source/` → HTTP 200（内容与 10 个下载链接在下一节重打后再核）。 |
| 未回退项 | 通过 | 后端 `playback.mjs`、`deploy/docker/**`、`deploy/sidecar*/**`、Folia 原版 `src/components/visualizer/**` 本轮零改动（`git diff --name-only 0fc4ccf00..bba6d066e` 只含 `src/components/pickup/*`、`index.html` 与本文档）；第四轮已验收的切歌内核与「正在切换」提示、首页首屏、来源可点、列表/队列改名等未被触碰。 |

## 4. 本轮新增的踩坑（供下轮沉淀进记忆库）

1. **Playwright 浏览器不在 ms-playwright 缓存里**：本机 `%LOCALAPPDATA%\ms-playwright` 不存在，`chromium.launch()` 报「Executable doesn't exist … chrome-headless-shell.exe」。可复用的解法：`chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' })` 用系统 Chrome，不下载 Playwright 自带浏览器。
2. **`audio` 元素永远「不可见」**：判定出声时用 `locator.waitFor()` 会一直超时（audio 没有可视盒子）。要写 `waitFor({ state: 'attached' })`，再用 `page.evaluate` 读 `document.querySelectorAll('audio')` 的 `currentTime / readyState / paused`。
3. **播放页 overlay 默认不展开**：搜索结果点行只开始播放，`.pk-overlay-page` 仍隐藏，页面内的控件（如 `.pk-offset-trigger`）会判为 hidden。要先点 Dock 的 `.pk-bb-meta` 打开播放页。
4. **沉浸层隐身要测带 `pk-idle` 的四个选择器**：`.pk-im-page` 容器自身的 opacity 始终为 1，真正的隐藏目标是 `.pk-im-top-left / .pk-im-top-right / .pk-im-bar / .pk-im-btns`；判据用 `.pk-im-page` 的 `pk-idle` class 与 `data-pk-im-idle` 属性。
5. **服务器构建目录不是 git 仓库**：`/opt/folia/agpl-build-20261225` 无 `.git`，`SOURCE_COMMIT` 只是文本文件；重打源码包必须先把新提交的源码树同步到服务器再跑 `build_source_packages.py`。
6. **服务器 python3 只有 3.6.8**：`build_source_page.py` 用了 `from __future__ import annotations`（3.7+ 特性），不能在服务器 3.6 上跑；页面生成放本地（Python 3.14）做，再把生成的 `index.html` 上传。

## 5. 补测（2026-12-27 01:55–02:15，补齐完成标准中前两轮探针未覆盖项）

上线（`bba6d066e`）后，第一轮探针（`r5-online-probe.json`）的 `offset` 因播放页 overlay 未展开超时、`immersive.tabs` 为空（面板未打开），部分完成标准项只有间接证据。01:55–02:15 用同一套真实浏览器（系统 Chrome + `--mute-audio`，真实取流、不 mock 音频）补测，结果如下（证据 `r5-online-probe3.json` / `r5-online-probe4.json` / `r5-online-switch.json` 与同目录 PNG；脚本 `r5-online-probe3.mjs` / `r5-online-probe4.mjs` / `r5-online-switch-probe.mjs`）：

| 项 | 结论 | 关键实测 |
|---|---|---|
| 首页真实出声 | 通过 | 首页「今日热门」快捷卡（`.pk-quick-card` 第 1 个）起播：`currentTime` 0.91 → 0.93 → 1.92 → 2.87 → 3.79 → 4.73s（推进 3.8s）、`readyState=4`、`paused=false`、`error=null`、`/api/pickup/stream?ticket=…` 206 `audio/mpeg`；Dock 显示《醉红尘》00:05/03:31；截图 `r5-online-home-playing.png`。 |
| 播放页真实出声 | 通过 | 搜索《刀马旦》第 1 行起播 → 点 Dock 打开播放页：`currentTime` 5.18 → 7.40s、`readyState=4`、`paused=false`、无 error；歌词 45 行。 |
| 歌词滚轮上下滑动 + 回到当前行 | 通过 | 真实 `mouse.wheel`：`.pk-p-lyrics-viewport` `data-pk-manual-offset` 0 → −120 → −240 → −360 → −480（轨道 `translate3d` Y 207 → 87 → −33 → −153 → −273），上滚 −360；`window.scrollY` 全程 0；`backShown=true`、按钮文本「回到当前行 ↓」；点击后 `manual=0`、`backShown=false`；再滚 −120 后等 3.3s 自动归 0（`autoResumed=true`）。截图 `r5-online-wheel-browsed.png`。 |
| 歌词偏移三档（+0.1 / −0.1 / 归零）与 Esc | 通过 | 初始「歌词偏移」；点 `−0.1` → 文本「歌词偏移-0.1s」；再点 `+0.1` → 回「歌词偏移」；再点 `+0.1` → 「歌词偏移+0.1s」；菜单项恰为 `+0.1 / −0.1 / 归零`；点选后菜单保持打开；**Esc 只关菜单**（`menuOpenAfterEsc=false`、`playerStillOpenAfterEsc=true`、焦点回到触发按钮）；菜单关着再按 Esc 才收起播放页（`playerOpenAfterPlainEsc=false`）；归零后回「歌词偏移」。 |
| 切歌预取「正在切换」提示 + 延迟提交 | 通过 | 路由延迟第 2 次 `/api/pickup/playback/resolve` 2.6s（真实取流）：点击后 `1463ms` 首次出现提示、共 24 帧 `data-pk-switching-visible="1"`；Dock 歌手行 `.pk-bb-artist` = `正在切换 →《晴天 (Live)》`（`hintInDockArtist=true`）、`pendingDuringHint=true`；提示期间主标题仍「晴天」（`titleUnchangedDuringHint=true`）、旧声持续播放（`oldAudioPlayingDuringHint=true`、t 27.48→27.63s）；`5453ms` 提交：《晴天 (Live)》`t=0.48 paused=false readyState=4`、toast「已切换至网易云音乐」、终态 `t=2.21` 持续出声。另 3 次 VIP/暂无音源尝试均「提示出现 → 失败不换歌、旧曲继续播」（`r5-online-switch.json → attempts[0..2]`）。 |
| 沉浸调节面板三页签真实切换 | 通过 | 点 `歌词 / 副字幕 / 背景` 三个页签：`data-pk-panel-active-tab` 与 `data-pk-panel-body` 同步切换；歌词页 8 行、副字幕页 2 行（副字幕：仅译文/译文+下句/关闭；和声字幕）、背景页 5 行（封面柔光 35%/50%/75%、背景动画、呼吸浮动 1.00×、单词间距 0.70×、防止文字重叠）；截图 `r5-online-im-panel-subtitle.png` / `r5-online-im-panel-background.png`。 |
| 面板开着不隐身 / 关面板 3.5s 隐身 | 通过 | 面板开着静止 4.2s：`idleAttr=0`、`.pk-im-btns opacity=1`（不隐）；关面板后静止 4.4s：`pk-im-page` 带 `pk-idle`、`idleAttr=1`、`.pk-im-btns opacity=0`。 |
| 窄屏 390 无横向滚动 + 歌词不叠封面 | 通过 | 390×844：`innerW=scrollW=390`；搜索框 `358×46 @x=16`、顶栏 `390×113`、Dock `366×68 @x=12`、Tab 栏 `390×60`、输入字号 16px；播放页：封面 `top=58 bottom=322`、歌词视口 `top=328 bottom=704`、`gapCoverToLyrics=6px`、`lyricsOverlapCover=false`；仅背景装饰 `.pk-p-blob` 溢出（`overflow:hidden` 内，不产生滚动）。 |
| 窄屏 360 无横向滚动 + 歌词不叠封面 | 通过 | 360×800：`innerW=scrollW=360`；搜索框 `328×46 @x=16`、Dock `336×68 @x=12`、Tab 栏 `360×60`；播放页：封面 `top=58 bottom=315`、歌词视口 `top=321 bottom=660`、`gapCoverToLyrics=6px`、`lyricsOverlapCover=false`。截图 `r5-online-m360-home.png` / `r5-online-m360-player.png`。 |
| 本地↔线上逐文件 SHA256 | 通过 | 第五轮构建（`57d214cb…`）时：1,929 文件 / 29,740,119 B 逐文件比对 `onlyLocal=0 onlyRemote=0 diff=0`（`r5_dist_compare.json`）。并发 round6 上线后（`9143db8d…`）再次全量比对：1,929 文件 / 29,740,321 B 仍 `identical=true`（`r5_dist_compare_after_round6.json`）。 |

**说明（并发 round6，非本任务操作）**：补测期间（02:00–02:12）Bunny 主对话的收尾轮在本机并行完成了两处热修并上线——`3cbc422d7` 手机横屏（844×390）播放页歌词高度约束（`src/components/pickup/pickupTheme.css`）、`compose.netease.yaml` / `compose.pickup.yaml` 的 netease-api 内存 cgroup 96→192 MiB 与 V8 堆 52→96 MiB（仅重建 `folia-netease-api-1`，重建后 `RestartCount=0`，现 80 MiB/192 MiB）；`/opt/folia/dist` 以同一 inode `523270` 原子替换为 `PickUpShell-CgYcYvI7.css` / `PickUpShell-LUrPljOS.js`（index `9143db8d…`、sw `205b05a6…`，公网与线上一致），并新建 `/opt/folia/backup-pre-pickup-round6-20261227-020524/`（其 `dist/index.html` 即第五轮 `57d214cb…`）与 `/opt/folia/stage/`，`/source/` 亦按 `3cbc422d7` 重打（`SHA256SUMS.txt` 10 项 `sha256sum -c` 全 OK、`/source/files/` 目录仍 403、页面 12 个 `/source/files/…` 文件链接均为 200/206）。本补测 01:59–02:06 采集的页面为第五轮构建（`57d214cb…`），02:07 后的 `mobile390/360` 与 `switch` 采集时线上已是 round6 构建（`9143db8d…`），两版在这些项上行为一致。本任务未执行任何 round6 操作。

## 6. 遗留项（不阻塞）

1. 真机 iOS 刘海 / home indicator 的 `env(safe-area-inset-*)` 实际数值：本地桌面 Chrome 模拟恒为 0，公式已落齐并随 `viewport-fit=cover` 上线，需真机或 DevTools 设备模拟复核。
2. 窄屏 `calm` 模式下已唱歌词仍带 Folia 上游 `passedRotate` 余晖倾斜（上游既有行为，未改原版文件；用户可在面板里关「逐字旋转」）。
3. 本机误建目录 `C:\Users\<user>\trackferry-upgrade\folia-deploy\build\folia-major-69dc5296b825fa23b2e1673b5abe5a6fe`（写脚本时路径笔误，多出一份探针副本）：回收站删除被运行时策略拒绝（目标在工作区外），需手工删除。
4. `/source/` 的 10 个源码包与公开页：第五轮按 `20bbef9ee` 重打（`3ab9011d6`），并发 round6 又按 `3cbc422d7` 重打；当前公网 `/source/` 200、10 文件 + `SHA256SUMS.txt` 校验全 OK。
5. 第五轮实施与上线都在本机主对话完成（免费档额度见底，任务池连续三次被限流打断），任务记录、记忆库与清理在收尾阶段补齐。
6. netease-api 内存上限已由并发 round6 抬到 192 MiB / V8 堆 96 MiB，待 24–48h 观察是否零重启。
7. 本任务补测脚本 `r5_online_gap_probe*.mjs` / `r5_online_switch_probe.mjs` 归档为 `deploy/pickup-acceptance/round5/r5-online-probe3.mjs` / `r5-online-probe4.mjs` / `r5-online-switch-probe.mjs`；本地 `pickup-work` 同名脚本与 `r5_dist_manifest.py` 等为一次性工具，保留在 pickup-work 不入库。
