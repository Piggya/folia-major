# 拾音 PickUp 第五轮前端改造 — 实施记录（工作包 1 / 2 / 3）

- 日期：2026-12-26
- 基线：`0fc4ccf00cff6c6ff6a6cccbc746fcaef990dabc`（第四轮上线验收报告提交）
- 本轮 3 个本地 commit（未 push、未部署）：
  - 工作包 1：`839a7945b2ac39086328e18155800a4019832041`
  - 工作包 2：`922732f55d987cd5ea72ce311894b20a0c99a6e1`
  - 工作包 3：见本文件所在 commit（`git log --oneline -1 -- deploy/pickup-acceptance/ROUND5_IMPLEMENTATION_LOG.md`）
- 依据：`deploy/pickup-acceptance/ROUND5_FEEDBACK_ASSESSMENT.md`（第五轮 12 条 + 移动端审美 M-01～M-13）与用户 2026-12-26 14:48 拍板组合：
  `Q2=B / Q3=A / Q4=A / Q5=A / Q6=A / Q7=A / Q8=A / Q9=A / QM1=A / QM2=A / QM3=C / QM4=A`

> 范围说明：本轮只改前端 `src/`、`index.html`（仅 `viewport-fit=cover` 与 splash 窄屏 CSS）与新增本实施记录。
> 未改 `deploy/docker/backend/**`、`deploy/docker/sidecar*/**`、`src/components/visualizer/**`（Folia 原版），未部署、未连接服务器、未 push。

---

## 1. 三个工作包的改动总览

### 工作包 1 · 公共根因 + 基础视觉与文案清理（`839a7945b`，9 文件 +253/−153）

| 项 | 拍板 | 落点 |
|---|---|---|
| 公共根因 | — | `pickupTheme.css`：`.pk-root button/input` 的 `font: inherit`（简写、specificity (0,1,1)）改为 `font-family: inherit`，消除全站按钮被压成 14px；补 `.pk-plat-card/.pk-pl-card/.pk-quick-card { font-size: inherit }` 防 UA 13.33px 回退；窄屏 `.pk-tag-cat/.pk-chip-btn/.pk-plat-filter-chip/.pk-artist-chip/.pk-im-pill` 同步补 `min-height` / 纵向 padding（踩坑 1 变矮连锁） |
| ① 虚线 | — | `.pk-state-box` / `.pk-side-empty` 去 `1px dashed`，改玻璃内高光白边；侧栏空态改纯文字 |
| ② Dock 玻璃 | Q2=B | 只改 `.pk-bottombar` 自身：暗 `rgba(30,32,42,.46)` / 亮 `rgba(255,255,255,.48)`，`-webkit-backdrop-filter` 与 `backdrop-filter` 成对 `blur(34px) saturate(180%)`，Dock 专属弱 sheen（暗 .06 / 亮 .26），次级字暗 `#cfd4df` / 亮 `#2f3440`；未动全局 `--glass-dock-bg` / `--glass-sheen` token |
| ③ `/source/` | Q3=A | 不属前端代码轮（由上线收尾轮按 `deploy/agpl/build_source_page.py` 生成公开页并重打 10 包；该脚本为未跟踪新增文件，按约定不并入本轮 commit） |
| ④ 文案精简 | Q4=A | `PickUpPages.tsx` / `PickUpShell.tsx` / `PickUpShared.tsx` / `StandardPlayerPage.tsx` / `QueueDrawer.tsx` / `FloatingDock.tsx` / `pickupStore.ts` 共 30+ 处说明性文案精简；VIP/无版权提示改纯前端 `vipNoticeCopy` 映射（需要会员 / 需要登录 / 暂时无法播放 / 暂无音源，`detail` 置空），**后端 `playback.mjs` 零改动**；保留登录弹窗唯一凭据句「登录状态只保存此设备浏览器 凭据仅在内存短暂过手、即转即丢」 |
| ⑤ 偏移按钮弱化 | Q5=A | `.pk-root .pk-offset-trigger` 去胶囊：透明底无边框，11px、常态 opacity .62，hover/focus/open 为 1，偏移非 0 时 .95 并显示数值 |
| ⑥ 删提示 | — | 删 `StandardPlayerPage.tsx` `.pk-p-hint` DOM 与 CSS；滚轮监听 / `manualOffsetRef` / 2.6s 恢复 / 「回到当前行」一行未动 |
| ⑦ 偏移按钮挪位 | Q6=A | 移到 `.pk-p-lyrics-col` 内、`.pk-p-lyrics-viewport` 外同级右下角 `.pk-offset-wrap-lyrics`；菜单 `.pk-align-right` + 专用 keyframe `pkOffsetMenuUpRight`（含 `prefers-reduced-motion` 覆写）；与音质菜单互斥（`setQualityMenuOpen(false)` / `setOffsetMenuOpen(false)`） |
| ⑧ 沉浸右侧字号 | Q7=A | `.pk-im-seg-btn` 11px、激活 600、`.pk-im-settings-reset` 11px；左侧标签 12px 与歌词四档 `0.85/1.0/1.15/1.3` 未动 |

### 工作包 2 · 沉浸性能地基 + 6 项调项 + 面板三页签 + 3.5s 隐身（`922732f55`，3 文件 +761/−175）

| 项 | 拍板 | 落点 |
|---|---|---|
| 性能地基（memo） | Q8=A 前置 | `ImmersiveClassicPage.tsx`：`<VisualizerRenderer>` 子树抽成 `React.memo` 子组件 `ClassicVisualizerLayer`；`theme` / `classicTuning` / `background` / `subtitleProps` / `subtitleFontScale` / `coverUrl` / `seed` / 回调全部 `useMemo`/`useCallback` 固定引用；`positionSec` 订阅下沉到 `React.memo` 子组件 `ImmersiveProgressBar`；导出组件本身也 `React.memo`；`data-pk-canvas-renders` 只写属性不触发状态更新（踩坑 10） |
| 6 项调项 | Q8=A | 字重 500/600/700（默认 700）；动效强度 平静/标准/灵动（窄屏默认 `calm`、桌面 `normal`、reduced-motion 强制 `calm`）；副字幕 仅译文 / 译文+下句 / 关闭（映射 `hideTranslationSubtitle` / `showSubtitleTranslation` / `subtitleOverlayLayout`，踩坑 12）；封面柔光浓度 `common.opacity` 35%/50%/75%（默认 50%）；背景动画开关用 `backgroundStaticMode`（只冻结背景层，踩坑 11）；和声字幕 `showHarmonySubtitle`（默认开）。全部经官方 props 传入，不改 `src/components/visualizer/**` |
| 持久化 | Q8=A | `pickupStore.ts` 新增独立 `STORAGE_KEYS` 与 setter/reset，「重置」同步恢复默认；不污染原版 `classic_tuning` |
| 面板三页签 | Q8=A | 「歌词 ｜ 副字幕 ｜ 背景」28px 行（歌词 8 行 / 副字幕 2 行 / 背景 5 行）；窄屏 ≤380px 不换行、不竖排；行距微调后 390/360 各页签 `needsScroll=false` |
| 全按钮隐身 | Q9=A | 顶栏左/右、进度条、底部按钮四组：静止 3.5s 后 `opacity:0` + `visibility` 延迟 `var(--dur-out)` 切 hidden + `pointer-events:none`（`tabIndex=-1` 双保险）；根容器 `.pk-im-page` 保持 `pointer-events:auto` 承接唤回；悬停控件 / 拖进度条 / 面板开着不隐；鼠标移出窗口或切后台立即隐藏；`pointermove`(60ms 节流) / `pointerdown` / `touchstart` / `keydown`(capture) 唤回；reduced-motion 下 1ms 切换不卡 visibility；不做 Url 嵌入 / 26 参数滤镜 / 其他渲染模式 / smartBeat / lyricRenderQuality / 全局 RAF 限帧 |

### 工作包 3 · 移动端专项 ⑪⑫ + M-01～M-13（P0+P1+P2，QM3=C）（本 commit，5 文件 +546/−9）

实际改动 5 个文件（LoginModal 只改窄屏 CSS、不动 JSX —— 其窄屏规则全部落在 `pickupTheme.css` 末尾段，`LoginModal.tsx` 本身无需改动）：

1. `index.html`（仅 `viewport-fit=cover` 与 splash 窄屏 CSS）
   - `<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />`（M-04）
   - splash 内联样式末尾新增 `@media (max-width: 767.98px)`：卡片 `padding: 32px 40px 28px`、`border-radius: 26px`、`min-width: min(264px, calc(100vw - 64px))`、显式 `box-sizing: border-box`（见 §4 踩坑）；字标 `clamp(52px, 14vw, 60px)`、`letter-spacing: 6px`；声波环放大到 `min(105vw, 460px)` / `min(88vw, 380px)`（M-10）。时长与曲线未动。
2. `src/components/pickup/PickUpShell.tsx`：`.pk-topbar` 内新增窄屏专用 `<span className="pk-m-brand">拾音</span>`（桌面 CSS 强制 `display:none`，不占 flex 位置，踩坑 20）。
3. `src/components/pickup/PickUpShared.tsx`：
   - `CoverArt` 占位 SVG 随高清图加载淡出（`opacity: showImg && loadedUrl === srcUrl ? 0 : 1` + 280ms 过渡），消除双层文字叠影；
   - `TrackTable` 歌名下方新增 `<div className="pk-st-artist-mobile">{s.artist}{s.album ? ' · ' + s.album : ''}</div>`（桌面默认 `display:none`，窄屏 12px 副行）；切源提示文案改「已切换至XX」。
4. `src/components/pickup/StandardPlayerPage.tsx`：激活歌词行内联样式去掉 `transform: 'scale(1.02)'`，`padding` 18→16px（M-11）。
5. `src/components/pickup/pickupTheme.css`：
   - 全端：`.pk-page` / `.pk-im-page` / `.pk-quick-card` 去常驻 `will-change`；`.pk-lyric-line` 去 `scale(.95)` 与 `transform-origin`、`.active` 去 `scale(1)`（M-11）；
   - 末尾追加约 490 行「第五轮 工作包 3 · 移动端专项」样式块（基础态 `.pk-st-artist-mobile{display:none}` / `.pk-m-brand{display:none}` + 全部窄屏/横屏规则），覆盖 ⑪⑫ 与 M-01～M-13。

---

## 2. 工作包 3 逐条完成情况（⑪⑫ + M-01～M-13，QM3=C）

> 实测数据来自本地 dist（`http://127.0.0.1:8788`，`server.mjs` 静态伺服本地构建产物、`/api/*` 只读转发线上同源接口）的最终回归 `probe-pkg3-final2.json`（errors=0），
> 视口：桌面 1440×900 / 1280×800 / 768×1024、窄屏 390×844 / 360×800 / 430×932，均暗/亮双主题；另测横屏 844×390（`pointer: coarse`）与 reduced-motion。

| 编号 | 级别 | 完成 | 落点与实测证据 |
|---|---|---|---|
| **⑪ QM1=A** 窄屏两行顶栏 + 通栏搜索框 | 拍板 | ✅ | 顶栏 `flex-wrap: wrap`、`height:auto`、`order` 1/2/3；390/360/430 顶栏高 113px；搜索框 **358×46 @x=16**（390）/ **328×46 @x=16**（360）/ **398×46 @x=16**（430），与快捷卡 100% 同宽同左边界；`border-radius:16px`、输入 `font-size:16px`（`height:100%` 吃满胶囊，防 iOS 聚焦缩放）；放大镜 32×32；`.pk-m-brand` 15px/700；顶栏 `row-gap:10px` |
| **⑫ QM2=A** mini 播放条 58→68px | 拍板 | ✅ | 窄屏 `.pk-root{--mini-h:68px}`；mini 条 68px 高、圆角 22px、`left/right: 12px`、`bottom: calc(var(--tabbar-h) + 8px + env(safe-area-inset-bottom, 0px))`；封面 42→**50px**；歌名 **15px/600**、歌手 **12px**；播放/下一首真实 40×40 + `::after` 左右各 2px/上下各 4px → 44×48 热区互不重叠；窄屏隐藏 mini 条左侧心形；Tab 栏 `height: calc(var(--tabbar-h) + env(safe-area-inset-bottom, 0px))`、`padding-bottom: env(...)`、Tab 字 **11px**（激活 600）；窄屏玻璃 `blur(24px) saturate(180%)`、底色保留 Q2 拍板 `.46/.48` |
| **M-01** 播放页歌词视口纵向溢出叠封面（P0 阻断） | P0 | ✅ | `.pk-overlay-page{overflow:hidden}`；`.pk-player-body` 窄屏 `grid-template-rows: auto minmax(0, 1fr)`（0 不可省）+ `flex:1 1 0` + `min-height:0`；`.pk-p-lyrics-col` flex 列 `height:100%; overflow:hidden`；`.pk-p-lyrics-viewport{flex:1 1 0; height:auto; min-height:0; max-height:none}`。实测歌词视口高 **375.4/376.8px（390）· 339–342px（360）· 457–480px（430）**，全部落在封面下方网格行内（coverCol.bottom 324.7 → lyricsCol.top 330.7），无溢出无叠字；JS `centerTrack` 一行未改自动恢复居中 |
| **M-02** `font: inherit` 按钮字号根因 | P0 | ✅ | 包 1 已修（见上）；本包窄屏对修复后变矮的控件同步补偿：`.pk-tab-btn` `min-width:48px; min-height:44px; padding:10px 10px 12px; font-size:14px`；`.pk-tag-cat` 40px 高/12px（实测 54×40）；`.pk-plat-filter-chip` 40px；`.pk-artist-chip` 36px；`.pk-im-pill` `min-height:38px; padding:8px 12px` + `::after` 外扩 3px |
| **M-03 / M-09** 窄屏列表补回歌手副行 + 列宽重分配 + 浮钮常显 | P0/P1 | ✅ | 窄屏隐藏 `.pk-st-head` 与 `.pk-st-num`；`.pk-st-row` 高 **58px**、列模板 `minmax(0,1fr) auto 32px`（实测 390: `241px 33px 32px`，360: `211px…`，430: `281px…`）；歌名 14px/500、`.pk-st-artist-mobile` 12px `--text-3` 单行省略（实测显示「周杰伦/温岚/吴宗宪 · 男女情歌对唱冠军全记录」）；缩略图 40px；`.pk-src-tag` 去药丸外框 11px 浅灰字、隐藏色点；`.pk-pl-play-fab{opacity:1; transform:none}` 触屏常显（实测 opacity=1） |
| **M-04** `viewport-fit=cover` + 安全区全家桶 + 横屏 | P0/P1 | ✅ | `index.html` viewport meta 加 `viewport-fit=cover`；窄屏 `.pk-topbar/.pk-player-top/.pk-im-top/.pk-im-bottom/.pk-bottombar/.pk-tabbar/.pk-agpl-line/.pk-queue-drawer/.pk-app-shell` 全部套 `env(safe-area-inset-*, 0px)` 公式（无刘海设备恒为 0，与原值数学相等）；横屏 `@media (max-height:500px) and (orientation:landscape) and (pointer:coarse)`：隐藏侧栏与 Tab 栏、顶栏单行 51px、搜索框 420×36/15px、mini 条 48px **且内部切为 mini 形态**（隐藏 `.pk-bb-center/.pk-bb-right`、显示 `.pk-bb-mini-controls`、封面 36px 居中不溢出、AGPL 小字保留在 mini 条上方）、`.pk-app-shell bottom: calc(70px + env(...))`；未命中桌面矮窗口（带 `pointer:coarse`，踩坑 18） |
| **M-05** 底部堆叠密度 | P1 | ✅ | `--mini-h` 68 联动：`.pk-app-shell bottom: calc(var(--tabbar-h) + var(--mini-h) + 56px + env(...))`（390 实测 660 → 内容区 660px）、`.pk-queue-drawer bottom: calc(var(--tabbar-h) + var(--mini-h) + 8px + 24px + env(...))`、`.pk-agpl-line bottom: calc(var(--tabbar-h) + var(--mini-h) + 12px + env(...))`；队列抽屉与 mini 条实测不重叠（drawerBottom 684 ≤ miniTop 708，390） |
| **M-06** 触控热区 ≥44×44 | P1 | ✅ | 返回钮 38×38（原被压成 20px）+ `::after` 左右 3/上下 4 → 44×46；心形 `::after` 四周 6px → 44×44（桌面 `afterTop:auto` 未扩，仅窄屏）；播放控制行 `.pk-p-btns-row gap:26px` + `.pk-ctrl-btn::after inset:-6px`；进度条容器 14→**28px**（视觉轨道 4px 不变，390 实测 28px）；AGPL 小字 `::after inset:-7px -8px`；mini 播放钮 40×40 + 伪元素 44×48；顶栏主题钮/登录胶囊 38×38；沉浸胶囊 `::after` 到 44px；搜索 Tab 48×44；分类胶囊 40px；登录关闭钮 34×34 + `::after` 4px → 42px；`.pk-btn-skip` 45px；`.pk-inline-filter input` 16px（防 iOS 缩放） |
| **M-07** 播放页顶栏挤压 | P1 | ✅ | `.pk-player-top` 安全区 padding + `align-items:center`；`.pk-player-top-left > .pk-ellipsis{display:none}`；返回钮 `width/height:38px; flex-shrink:0`；右组 `.pk-pill-btn` `padding:6px 10px; font-size:12px; min-height:38px`、`.pk-im-entry-lg` `padding:8px 12px; font-size:12px` 且隐藏尾图标（实测宽 96px）；390 实测 left 12..50 / right 171.9..378，`overlap=False` |
| **M-08** 竖屏沉浸层 | P1 | ✅ | `.pk-im-top/.pk-im-bottom` 安全区 padding；左上返回胶囊收窄为 38×38 图标钮（隐藏 `.pk-back-txt`）；classic 主舞台 `.pk-im-canvas div[class*="h-[70vh]"]{padding:12px 14px !important; height:62vh !important}`（实测 stagePadding `12px 14px`、stageH 500–582）；`.pk-im-settings` `top: calc(64px + env(safe-area-inset-top, 0px))` 与顶栏留缝（实测按钮 bottom 50 < 64）、`max-height: min(62vh, calc(100dvh - 170px - env(...)))`；配合包 2 页签后 390/360 各页签一屏全显；`wordsOutOfScreen=0`（6 组全过） |
| **M-10** Splash 小屏比例 + 登录弹窗 2×2 | P2 | ✅ | splash 卡片实测 **264×190（390）/ 263×186（360）**（原 198×190），字标 54.6px / 52px，声波环 `min(105vw,460px)`；登录弹窗 390 实测 **350×317**（原 472）、`gridCols: 150px 150px` 2×2、每卡 150×56、关闭钮 34×34 + 热区 4px、跳过钮 45px、不超屏（bottom 580 < 844）；凭据提示句原文保留 |
| **M-11** 字体锐度（去 scale / 去常驻 will-change） | P2 | ✅ | `StandardPlayerPage.tsx` 激活行去内联 `scale(1.02)`；CSS `.pk-lyric-line` 去 `scale(.95)` 与 `transform-origin`、`.active` 去 `scale(1)`（实测窄屏 `lyricLineTransform=none`）；`.pk-page` / `.pk-im-page` / `.pk-quick-card` 去常驻 `will-change`；`.pk-glow-orb` 保留（光斑无文字，踩坑 M-11） |
| **M-12** 深色小屏观感 | P2 | ✅ | 窄屏 `.pk-root[data-theme="dark"] .pk-ambient-dark{opacity:.70}`、亮 `.pk-ambient-light{opacity:.78}`；`.pk-glow-orb{filter:blur(48px)}`（亮 44px）；暗色 `.pk-song-table/.pk-chart-card/.pk-panel-card` `rgba(24,26,35,.54)` + `border-color: rgba(255,255,255,.13)`；`.pk-tabbar` 暗 `rgba(20,22,30,.88)` / 亮 `rgba(255,255,255,.90)` 与 mini 条同族色温；`.pk-quick-card` 暗 `.44` / 亮 `.62` + `blur(20px) saturate(1.5)` |
| **M-13** 桌面不受影响 | 回归 | ✅ | 1440/1280/768 亮暗 6 组全部核对：顶栏 68px 单行、`.pk-m-brand display:none`、搜索框 460×40（768 为 406×40）/13px/圆角 999px、三列快捷卡（3 张，120px 高）、Dock 88px 三栏、`.pk-tabbar display:none`、`.pk-bb-mini-controls display:none`、`.pk-bb-left > .pk-heart-btn display:flex`、列表无 `.pk-st-artist-mobile`、心形热区 `afterTop:auto`（原 32×32）、AGPL 位置不变、`docScrollW == innerW`；桌面播放页两列、偏移三档 +0.1s 生效、Esc 只关菜单不关播放页；桌面沉浸主歌词 72px（1440/1280）、768 为 46.08px（`6vw`） |

**补充核对（QM4=A）**：未整体降档字号；按钮回设计小字（11–12px），列表歌名 13→14px，歌手副行 12px，来源标签 11px，卡片标题/副句维持 17/13 与 12。

**横向滚动**：390/360/430 × 亮暗全部 `document.documentElement.scrollWidth === window.innerWidth`（无整页横滚）。

**reduced-motion**：窄屏偏移菜单 `opacity:1; transform:none; fits:true`；`.pk-offset-menu.pk-align-right` 在 `prefers-reduced-motion` 下 `transform:none !important` 不被 `translateX(-50%)` 拉偏。

---

## 3. 本地验证记录

### 3.1 静态检查与构建
- `tsc --noEmit`：exit 0（每轮补丁后均重跑）。
- `vite build`：exit 0（最终产物 `dist/assets/PickUpShell-*.css` 已确认：`-webkit-backdrop-filter` 与 `backdrop-filter` 成对 49/49、`--mini-h:68px`、`.pk-m-brand`、`.pk-st-artist-mobile`、`div[class*="h-[70vh]"]` 选择器原样保留、`calc(var(--tabbar-h) + env(safe-area-inset-bottom,0px))` 已产出）。

### 3.2 Playwright 回归（本地 dist + 只读转发线上接口；不写任何远端状态）
- 基建：`pickup-work/r5-impl/server.mjs`（静态伺服本地 `dist`，`/api/*` 只读转发 `https://music.xyspace.asia`）。
- 脚本：`probe-pkg3.mjs`（包 3 专项）→ 最终结果 `probe-pkg3-final2.json`（**errors: 0**）；包 1 结果 `probe-pkg1-final.json`（errors: 0，72 项）；包 2 结果 `probe-pkg2-verify.json`（errors: 0）。
- 截图：`pickup-work/r5-impl/shots/pkg3-final2/`（最终轮）与 `shots/pkg3/`、`shots/pkg3b/`、`shots/pkg1-final/`、`shots/pkg2-verify/`。
  - 桌面：`desk-1440x900-{dark,light}-01-home / -02-search-player / -03-immersive`、`desk-1280x800-*`、`desk-768x1024-*`（各 3 张 × 6 组 = 18 张）
  - 窄屏：`m-390x844-{dark,light}-00-splash`、`-01-home`、`-02-search-focus`、`-03-search-result`、`-04-explore`、`-05-player`、`-06-immersive`、`-07-immersive-panel`（390/360/430 × 亮暗）
  - 另有 `m390-{dark,light}-00-auto-login-modal`、`landscape-844x390-home`、`rm-390-player-offset-menu`
- 关键实测（最终轮）：见 §2 表内数值。窄屏沉浸 6 组：`animationIntensity: calm`、`subtitleFontScale: 0.85`、`fontWeight: 700`、`stagePadding: 12px 14px`、`wordsOutOfScreen: 0`；桌面沉浸 1440/1280 `maxFs: 72`、768 `46.08`。

### 3.3 已知非回归项 / 说明
- 最终轮 `probe-pkg3-final2.json` 唯一未归零的 error 类别已消除；历史轮次中出现的 `pageerror: Failed to load because no supported source was found.` 为测试曲音频源在本地 headless 环境下无法解码（无媒体源），与前端代码无关，且最终轮未再出现。
- 探针在包 2 Q9=A 生效后，进入沉浸层截图耗时可能超过 3.5s 导致按钮已隐身；最终探针改为「先记录 idle 态 → 点空白唤回 → 再点调节按钮」，6 组均通过（`immersive-idle` / `immersive-wake` 检查见 JSON）。
- 竖屏沉浸 `calm` 模式下已唱过的字仍带 Folia 上游 `passedRotate`（±22.5°）余晖倾斜：这是上游 `Visualizer.tsx` 既有行为，由「逐字旋转」开关（`enableWordRotation`，默认开）统一控制，不是本轮引入；窄屏用户可在面板关闭「逐字旋转」。**未改 Folia 原版文件**，记为遗留观察项。

---

## 4. 本轮施工中发现并修正的问题（踩坑记录）

1. **`index.html` 内联样式锚点不唯一**：补丁脚本原以 `    </style>` 为目标串，但 `index.html` 有 splash 内联样式与 legacy AGPL 样式两处闭合；改用带前文上下文的唯一锚点后落盘，并人工复核 diff 确认 `prefers-reduced-motion` 块闭合完整、新增窄屏 `@media` 独立成段。
2. **splash 卡片宽度跳变（346 → 264）**：主 CSS bundle（Tailwind preflight 的 `box-sizing: border-box`）在内联样式之后才加载，内联 `min-width: min(264px, …)` 在 preflight 生效前按 content-box 计算成 264+80+2=346px。已在窄屏 splash 规则显式补 `box-sizing: border-box`，复测宽度稳定 260→264（入场 scale 期间为 260）。
3. **横屏 844×390 mini 条内部仍是桌面三栏**：横屏宽度 >767.98 不命中窄屏断点，原横屏段只压了高度，导致 62px 播放大键溢出 48px 条外、AGPL 入口被 `display:none`。已补：隐藏 `.pk-bb-center/.pk-bb-right`、显示 `.pk-bb-mini-controls`（40×40 + 伪元素 44×44 不重叠）、封面 36px 居中、AGPL 小字保留在 mini 条上方；`.pk-app-shell bottom` 改 `calc(70px + env(...))`。复测：cover y=344..380 在 dock 338..386 内居中，miniControls=flex，AGPL y=323..336。
4. **进度条热区 26px → 28px**：与施工单 M-06 精确参数（28px）对齐；实测 `progressTrack.h = 28`。
5. **探针步骤顺序**：① 收起播放页后 `[data-pk-action="enter-immersive"]` 在 overlay 内不可见，改为先点 `.pk-bb-meta` 重新打开播放页；② 包 2 Q9 隐身导致「调节」按钮在截图后不可见，改为先记录 idle 再点空白唤回（同时验证触控唤回）再点调节。

---

## 5. 遗留项（不阻塞本轮交付）

1. **`/source/` 公开页与 10 个源码包重打**：`deploy/agpl/build_source_page.py`（未跟踪新增）已存在但按约定不并入本轮 commit；公开页生成、旧校验脚本 `verify_source_public.py` 的 `hasFullHead` 旧断言修正、10 包按最新 HEAD 统一重打与公网校验由上线收尾轮执行。
2. **窄屏沉浸 `calm` 下 `passedRotate` 余晖倾斜**：见 §3.3，属 Folia 上游既有行为，未改原版；如需在窄屏也关闭，可在后续轮讨论是否把「逐字旋转」窄屏默认改为关（当前保留默认开、用户可手动关）。
3. **真机 iOS 刘海 / home indicator 安全区**：本地 Playwright 桌面 Chrome 模拟 `env(safe-area-inset-*)` 恒为 0，公式已按施工单落齐并与 `viewport-fit=cover` 捆绑上线，真实刘海屏观感需上线后真机或 DevTools 设备模拟复核。
4. **本地验证服务器进程**：`server.mjs` 在 8788 端口后台运行中（任务收尾时按清理约定处理）；`debug-splash.mjs` / `debug-splash2.mjs` / `debug-rotate.mjs` 为临时诊断脚本。
5. **未部署、未 push、未建 PR**：三个本地 commit 在 `feat/pickup-shell` 上等待上线收尾轮处理。
6. **测试口径更新**：旧脚本中依赖 `.pk-p-hint` 存在、`.pk-offset-trigger` 带 `.pk-pill-btn` 等断言会因本轮用户新指令失效（踩坑 26，属预期，不是回归）。

---

## 6. 未触碰范围核对

- `deploy/docker/**`、`deploy/sidecar-anonymous/**`、`deploy/sidecar-bodian/**`、`deploy/sidecar-lx-api/**`、`src/components/visualizer/**`：`git diff --name-only 0fc4ccf00 -- <这些路径>` 为空。
- 未连接服务器、未部署、未改 nginx/crontab、未 push、未建 PR。
- 两个未跟踪文件 `deploy/agpl/build_source_page.py` 与 `deploy/pickup-acceptance/ROUND5_FEEDBACK_ASSESSMENT.md` 按约定未并入本轮 commit。
