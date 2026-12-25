# 拾音 PickUp 第四轮用户反馈 9 条 — 评估报告（2026-12-25）

- 站点：https://music.xyspace.asia
- 分支：`feat/pickup-shell`（HEAD `2227a84`，评估开始时工作区干净；**本报告只做评估，未改任何产品代码、未 build、未部署、未提交**）
- 线上只读排查：2026-12-25 20:10–20:32 用 Playwright（headless Chrome，`--mute-audio`）只读打开线上站点，采集切歌时序、灰框采样、AGPL 几何、玻璃计算样式、播放页 DOM；**未改配置、未重启容器、未改凭据、未动数据库**
- 证据来源：
  - 上一轮已落盘探针 `pickup-work/r4-assess/probe.mjs` → `r4_probe_out.json`（切歌 110 帧时间线、`likedFlash` 210 帧采样、`geometry`、`glass`、`player`）
  - 本次补充只读探针 `pickup-work/r4-assess/supplement.mjs` → `r4_supplement_out.json`、`supplement2.mjs` → `r4_supplement2_out.json`（各容器/按钮 `getComputedStyle` 实测值、`liked` 页按钮清单与 flash 计算样式）
  - 仓库源码：`src/components/pickup/*`（`pickupTheme.css`、`pickupStore.ts`、`pickupAudioEngine.ts`、`StandardPlayerPage.tsx`、`FloatingDock.tsx`、`QueueDrawer.tsx`、`PickUpShell.tsx`、`PickUpPages.tsx`、`PickUpShared.tsx`、`ImmersiveClassicPage.tsx`）、`deploy/docker/backend/pickup/routes.mjs`
  - 构建产物：`dist/assets/PickUpShell-CtsQgnM8.css`（80,817 B，与源码规则逐条核对一致）、`dist/assets/PickUpShell-D7lzs4rx.js`（161,057 B）

> 行号说明：本报告所有 `pickupTheme.css` / `pickupStore.ts` 行号均以 Node 逐行读取源码树文件核对（LF 行尾）；`.tsx` 行号同法核对。`dist/assets/PickUpShell-*.css` 是压缩产物，仅用于确认线上实际生效的规则先后与值，不用于行号引用。

---

## 0. 结论速览

| 分类 | 条目 | 数量 |
|---|---|---|
| 真根因（一处根因横跨多条） | `.pk-root button` 重置规则压过所有单类按钮样式（连带 ①②⑥⑨）；嵌套渐变 `linear-gradient(…, var(--glass-sheen) …)` 非法致卡片底色整条失效（①②） | 2 个根因 → 影响 4 条 |
| 小改（文案 / 删除 / 几何 / 像素） | ③ 灰框闪、④ 右上角多余按钮、⑤ AGPL 上移、⑦「队列」→「列表」、⑧ 沉浸按钮文案与 I 徽标 | 5 |
| 中改（组件结构 / 状态） | ① 分层玻璃、⑥ 歌词偏移三档向上菜单、⑨ 来源可点 + 播放页收起 + 悬停 | 3 |
| 大改（播放内核） | ② 切歌方向一（双 deck 预取 + 淡化交接 + 「正在切换」提示） | 1 |
| 待用户拍板 | Q1 玻璃质感档位、Q2 「正在切换」提示呈现、Q3 播放页收起方式、Q4 偏移按钮是否显示当前值、Q5 偏移菜单点选后是否保持打开、Q6 沉浸按钮可见文字 | 6 |

整体工作量：**一轮做完全部 9 条 ≈ 2.8~3.6 人日**（含 build、部署、`/source/` 重打、真实出声回归 ≈ 3.4~4.4 人日）。**建议拆 3 批**（见第五部分）：先把「按钮重置 + 嵌套渐变」这个 CSS 根因连同 ③④⑤⑦⑧ 快改一起修掉（根因不修，⑥⑨ 的新按钮/下划线同样无效），再叠 ① 玻璃、⑥⑨ 交互，最后单独一批动播放内核（② 风险最高，需独立回归真实出声）。

> 一句话给 Bunny：9 条里 ③④⑤⑦⑧ 是低风险快改；①⑥⑨ 共享同一个 CSS 根因（`.pk-root button` 的 specificity + 非法嵌套渐变），必须打包先修；② 在现有 `pickupStore.ts` 状态机里**行得通**，但要新增「待切换」意图态、把 `playSongAt` 里"先改 index 再取流"拆成"取流就绪才提交 index"，并把单 `<audio>` 引擎扩成双 deck 才能做到"旧声不断 + 淡化交接"。

---

## 第一部分 · 线上只读实测：切歌时序（② 的证据）

### 1.1 实测方法

`probe.mjs`：搜索「周杰伦 晴天」→ 点首行《刀马旦》等其播到 3.3s → 点 Dock 的「下一首」→ 每 ~60ms 采一次 `audio[data-pickup-audio="main"]` 的 `src/currentTime/readyState/duration/buffered/paused` 与 Dock/播放页标题、时间、播放图标，共 110 帧（`r4_probe_out.json` → `song2.timeline`、`song2.net`、`song2.summary`）。

### 1.2 时间线（点击「下一首」为 t0）

| dt (ms) | Dock 标题 | audio.src（尾段） | currentTime | readyState | duration | 说明 |
|---|---|---|---|---|---|---|
| 点击前 | 刀马旦 | `…IZKVom9HKiRrxtzKI…` | 3.37 | 4 | 192.7 | 旧曲正常播 |
| **117** | **晴天** | 旧 `…IZKV…` | 3.49 | 4 | 192.7 | **标题已切新曲，声音仍是旧曲** |
| 276 | 晴天 | 旧 `…IZKV…` | 3.65 | 4 | 192.7 | 旧声继续 |
| 500 | 晴天 | 旧 `…IZKV…` | 3.87 | 4 | 192.7 | 旧声继续 |
| 583 | 晴天 | 旧 `…IZKV…` | 3.95 | 4 | 192.7 | 旧声最后一次推进 |
| **690** | 晴天 | **新 `…DLpWgmzwmi0…`** | 0 | 0 | 0 | **换 src，旧声被硬切**（比新声出声早 309ms） |
| 769 | 晴天 | 新 | 0 | 0 | 0 | Dock 时间变 `00:00`（`positionSec=0`） |
| 842 | 晴天 | 新 | 0 | 0 | 0 | 空窗 |
| 916 | 晴天 | 新 | 0.03 | 3 | 116.3 | canplay |
| **999** | 晴天 | 新 | 0.11 | 4 | 116.3 | **新曲首次出声**（首采样） |
| 1077 | 晴天 | 新 | 0.19 | 4 | 116.3 | buffered 0–62.4 |
| 1146 | 晴天 | 新 | 0.26 | 4 | 116.3 | buffered 0–116.3（整首可播） |

网络（`song2.net`）：`POST /api/pickup/playback/resolve` start **+71ms** → end **+626ms**（耗时 555ms，200）；`GET /api/pickup/stream` start **+690ms** → resp **+888ms**（206，`audio/mpeg`，1,862,181 B）。

### 1.3 实测结论（量化）

| 指标 | 实测值 | 用户体感对应 |
|---|---|---|
| 点击 → 标题切新 | **117ms** | "状态栏已切下一首" |
| 点击 → 旧声被硬切（换 src） | **690ms** | "声音还是上一首"（旧曲在播到 3.95s 时被切断） |
| 旧声最后推进 → 新声可播（readyState=3） | 583 → 916ms，**226ms 空窗** | "1–3s 缓冲"（本次 resolve 仅 555ms、stream 198ms；网络慢时 resolve 1–3s 会把空窗拉长到 1–3s） |
| 点击 → 新声首次出声 | **999ms** | 体感"卡一下" |
| 标题提前于新声 | **882ms** | 状态栏口径错位 |
| 进度条 | 769ms 起显示 `00:00`（新曲 0） | 旧曲在播但进度条已归零 |

> 本次是"网络较快"的一次采样（resolve 555ms、stream 198ms）；用户遇到的 1–3s 缓冲对应 resolve 或 stream 更慢的情况，但**错位结构完全一致**：标题在 117ms 就切了，旧声在换 src 时被切断，中间没有任何过渡。

---

## 第二部分 · 两条横跨多条反馈的公共根因（先看这两条）

### 根因 A · `.pk-root button` 的重置规则压过了所有单类按钮样式

**代码定位**：`pickupTheme.css:194-201`
```css
.pk-root button, .pk-root input { font: inherit; color: inherit; background: none; border: 0; outline: none; }
```
- 选择器 `.pk-root button` 的 specificity = (0,1,1)；而 `.pk-pill-btn`、`.pk-im-entry`、`.pk-play-main`、`.pk-p-play-big`、`.pk-btn-primary`、`.pk-btn-outline`、`.pk-offset-btn`、`.pk-chip-btn`、`.pk-icon-btn.pk-bordered` 等全部是单类 = (0,1,0)。
- 源码里重置规则在前（`:194`）、单类规则在后（`:391+`），作者以为后者会覆盖；**但 specificity 高者胜，与顺序无关** → 线上所有 `<button>` 的 `background`（含 `background-image`）、`border`、`color`、`font` 全部被重置为 `none/0/inherit`。
- 产物核对：`dist/assets/PickUpShell-CtsQgnM8.css` 中 `.pk-root button,.pk-root input{…background:0 0;border:0…}` 位于偏移 4987，`.pk-im-entry{…}` 位于 40116 —— 确实在同一层（`@layer` 计数 = 0），后写的单类规则仍输。

**线上计算样式实证**（`r4_supplement_out.json`，Chrome headless 1440×900）：

| 元素 | `background-color` | `border` | `color` | 应有值（源码意图） |
|---|---|---|---|---|
| `.pk-pill-btn`（播放页「队列」按钮） | `rgba(0,0,0,0)` | `0px none` | 继承 `rgb(244,244,246)` | `--glass-card-bg` `rgba(28,30,40,.40)` + 1px `--glass-rim` |
| `.pk-im-entry`（沉浸歌词按钮） | `rgba(0,0,0,0)` | `0px none` | 继承 | `--glass-dock-bg` `rgba(30,32,42,.72)` + 1px rim + 渐变高光 |
| `.pk-offset-btn`（−0.1s/+0.1s/归零） | `rgba(0,0,0,0)` | `0px none` | 继承 | `--glass-panel-bg` + 1px `--glass-rim-subtle` |
| `.pk-p-play-big`（播放页大播放键） | `rgba(0,0,0,0)` | `0px none` | 继承 `rgb(244,244,246)` | `background: var(--text-1)` `#f4f4f6` + `color: var(--bg-canvas)` 深色图标 |
| `.pk-btn-outline`（「查看我的歌单与全部」） | `rgba(0,0,0,0)` | `0px none` | 继承 | `--glass-panel-bg` + 1px `--glass-rim` + inset 高光 |
| `.pk-quick-card`（首页快捷卡） | `rgba(0,0,0,0)` | `0px none` | 继承 | `--glass-card-bg` + 1px rim |
| `.pk-platform-pill`（右上平台胶囊） | `rgba(0,0,0,0)` | `0px none` | 继承 | `--glass-card-bg` + 1px rim |
| `.pk-chip-btn` | `rgba(0,0,0,0)` | `0px none` | 继承 | 透明底 + 1px 透明边（此项本来就是无底） |
| `.pk-icon-btn.pk-bordered`（双类 (0,2,0) > (0,1,1)，所以底色侥幸保住） | `rgba(28,30,40,.40)` ✅ | `0px none` ❌（`border-color` 生效但 `border-width` 被重置为 0） | — | 底色保留、边框仍丢失 |

**结论**：这就是 ①「拟态玻璃只有哑亚克力感」和 ⑥⑨ 新控件"像没做样式"的直接原因之一 —— 首页三张快捷卡、右上平台胶囊、播放页全部按钮（队列、沉浸、偏移、大播放键）、「查看我的歌单与全部」按钮、`播放全部` 主按钮（`background: var(--accent-fill)` 也被重置成透明，白字白底不可见）在线上全部是**透明底、无边框、无主色**的裸文字。

**修法（二选一，推荐 A）**：
- **A（推荐）**：把 `:194-201` 的 `.pk-root button, .pk-root input` 拆成两段：属性重置只保留 `font: inherit; outline: none; cursor: pointer; -webkit-tap-highlight-color: transparent;`，**删掉 `background: none; border: 0; color: inherit`**；真正需要"裸按钮"的地方（`.pk-icon-btn`、`.pk-chip-btn`、`.pk-p-link`、`.pk-offset-btn` 等）已在各自规则里显式写了 `background: transparent`（若没有就补一条 `.pk-root .pk-icon-btn { background: transparent; border: 1px solid transparent; }`）。工作量 ≈ 15 行 CSS，**一次修复 ①⑥⑨ 的按钮底色与边框**。
- **B（兜底）**：保留重置，把全部单类按钮规则改写成 `.pk-root .pk-xxx` 提高 specificity —— 要改 30+ 处，不推荐。
- 修完必须回归第三轮已验收的「搜索框聚焦无黑框」（`:219-233` 依赖 `background: transparent` 的 input 规则）、`focus-visible` 焦点环（`:213-217` 用 `box-shadow`，不受影响）。

### 根因 B · 卡片 `background` 里嵌套了 `var(--glass-sheen)`（非法值 → 整条声明失效）

**代码定位**：`pickupTheme.css:83`（暗）与 `:142`（亮）把 `--glass-sheen` 定义成**整段 `linear-gradient(...)`**：
```css
--glass-sheen: linear-gradient(125deg, rgba(255,255,255,.18) 0%, rgba(255,255,255,.05) 36%, rgba(255,255,255,0) 62%, rgba(255,255,255,.09) 100%);
```
但 `:495`（卡片基础组合）、`:1163`（`.pk-offset-bar`）、`:1266`（`.pk-artist-card`）却写成**把渐变塞进另一个渐变的色标位置**：
```css
background: linear-gradient(130deg, var(--glass-sheen) 0%, transparent 100%), var(--glass-card-bg);
```
`linear-gradient()` 的色标只能是颜色，不能是另一个渐变 → 浏览器判定该 `background` 整条**解析失败**（不是只丢第一层）。实测：

| 元素 | `background-image` | `background-color` | 说明 |
|---|---|---|---|
| `.pk-song-table`（歌曲表） | **`none`** | `rgba(0,0,0,0)` | `:495` 整条失效；表容器完全透明，只剩 `backdrop-filter` 在糊背景 |
| `.pk-offset-bar` | **`none`** | `rgba(0,0,0,0)` | `:1163` 整条失效 |
| `.pk-quick-card` | `none`（但 `::before` 有 `var(--glass-sheen)` ✅） | `rgba(0,0,0,0)` | `:495` 底色失效，仅 `::before` 铺了一层高光渐变 + 根因 A 把底色也清了 |
| `.pk-bottombar`（Dock） | `none`（`::before` 有 sheen ✅） | `rgba(30,32,42,.72)` ✅ | Dock 是 `footer` 不中根因 A，且底色单独写在 `:726`，所以它是**唯一**接近设计意图的玻璃 |
| `.pk-search-box` | `none` | `rgba(28,30,40,.40)` ✅ | 不走 `:495`，底色单独写 `:412` |

**修法（推荐 C）**：
- **C（推荐）**：把 `--glass-sheen` 从"整段渐变"改成"**只有色标的渐变体**"不行（CSS 变量不能拼进函数参数，语法上做不到）；正确做法是**给 `:495/:1163/:1266` 改成两层合法声明**：
  ```css
  background-color: var(--glass-card-bg);
  background-image: var(--glass-sheen);
  ```
  或保留 `linear-gradient(130deg, rgba(255,255,255,.14) 0%, rgba(255,255,255,0) 46%), linear-gradient(180deg, rgba(255,255,255,.06), rgba(255,255,255,0) 38%)` 这类**字面量双层高光**叠在底色上。这样卡片同时得到：底色（`--glass-card-bg`）+ 斜向高光（`--glass-sheen`）+ 顶部内高光边（`--glass-inset`）+ 外阴影（`--glass-shadow`）。
- 同时删掉 `.pk-quick-card::before`（`:502`）与 `.pk-bottombar::before`（`:740`）里重复铺的 sheen（避免高光叠两层过亮），或保留其一。

> 这两条根因是 ① 的"半壁江山"：**玻璃感不明显不是因为 blur 不够，而是因为 7 个容器里 5 个底色/高光根本没生效，3 个 button 容器底色边框被清空**。blur 28px / saturate 170% 第三轮已调过，继续堆 blur 只会更糊，不会更有质感。

---

## 第三部分 · 9 条逐条评估

### ① 拟态玻璃只有哑亚克力感，缺拟态质感

**① 现状与代码定位（实测值，全部来自 `r4_probe_out.json → glass` 与 `r4_supplement_out.json`）**

| 容器 | `backdrop-filter` | 实际底色 | 实际边框 | 实际阴影 | 问题 |
|---|---|---|---|---|---|
| `.pk-song-table` `:494-499` | `blur(28px) saturate(1.7)` | **无**（根因 B） | 1px `rgba(255,255,255,.28)` | `inset 0 1px 0 rgba(255,255,255,.44)`, `inset 0 -1px 0 rgba(255,255,255,.05)`, `0 18px 44px -14px rgba(0,0,0,.50)`, `0 4px 14px -6px rgba(0,0,0,.30)` | 只有 1px 内高光 + 外阴影，无底色无高光层 → 背后光斑直接透成灰雾 |
| `.pk-quick-card` `:501-503` | 同上 | **无**（根因 A+B） | **无**（根因 A） | 同 `--glass-inset`+`--glass-shadow` | 同上 |
| `.pk-bottombar` `:720-740` | 同上 | `rgba(30,32,42,.72)` | 1px `.28` | `inset 0 1px 0 rgba(255,255,255,.62)`, `inset 1px 0 0 .10`, `inset 0 -1px 0 .08`, `0 26px 64px -18px rgba(0,0,0,.62)`, `0 10px 26px -10px rgba(0,0,0,.38)` + `::before` sheen | **最接近设计意图**，但 `:72%` 底色偏实、sheen 是单向 125deg 线性渐变，无"边缘折射" |
| `.pk-search-box` `:408-424` | 同上 | `rgba(28,30,40,.40)` | 1px `.28` | 同 `--glass-inset`+`--glass-shadow` | 只有单层底色 + 单层内高光 |
| `.pk-sidebar` `:274-281` | 同上 | `rgba(18,20,27,.42)` | 无（只有 `border-right` 1px divider） | 只有 `inset -1px 0 0 rgba(255,255,255,.06)` | 无 rim 无外阴影 |
| `.pk-pill-btn` / `.pk-im-entry` / `.pk-offset-btn` | 同上（`backdrop` 仍生效） | **无**（根因 A） | **无**（根因 A） | 阴影在，但无底无边 → 阴影贴在透明玻璃上像"漂浮文字" | 按钮全部如此 |

**token 现状**（`pickupTheme.css:47-88` 暗 / `:130-147` 亮）：
- `--glass-blur: 28px`、`--glass-sat: 170%`、`--glass-radius: 24px`、`--glass-radius-dock: 28px`（`:47-50`）
- 暗：`--glass-card-bg: rgba(28,30,40,.40)`（`:71`）、`--glass-dock-bg: rgba(30,32,42,.72)`（`:76`）、`--glass-rim: .28`（`:77`）、`--glass-specular: .44`（`:80`）、`--glass-specular-strong: .62`（`:81`）、`--glass-sheen`（`:83`）、`--glass-shadow`（`:84`）、`--glass-shadow-hover`（`:85`）、`--glass-dock-shadow`（`:86`）、`--glass-inset`（`:87`）、`--glass-inset-strong`（`:88`）
- 亮：`--glass-card-bg: rgba(255,255,255,.46)`（`:130`）、`--glass-rim: .78`（`:136`）、`--glass-sheen`（`:142`）、`--glass-inset`（`:146`）、`--glass-inset-strong`（`:147`）
- 背景光斑：`.pk-glow-orb` 4 颗（`PickUpShell.tsx:227-233` 渲染，`pickupTheme.css:262-271`），暗色 `blur(72px)`、透明度 `.34/.36/.30/.28`，亮色 `blur(60px)`、`.60/.63/.58/.50`；**全是静态定位，无位移/呼吸动画**；播放页另有 `.pk-p-blob` 3 颗（`:782-785`，`blur(90px)`、`opacity .36/.22`，有 `pkBlobFloat1/2` 缓慢漂移）。

**② 改动方案（Bunny 已定「分层玻璃」：内高光边 ＋ 内外双阴影厚度 ＋ 边缘折射高光 ＋ 背景光斑层次，不再堆 blur）**

**不改 `--glass-blur: 28px` / `--glass-sat: 170%`**（第三轮已定）。改的是"层次"：

1. **先修根因 A + B**（见第二部分）——这一步做完，卡片底色/高光/边框立刻回来一半。
2. **新增"玻璃边缘"变量（暗/亮各一组）**，集中写在 `.pk-root[data-theme=…]`：
   - 暗：`--glass-edge-refract: rgba(255,255,255,.20)`；`--glass-rim-bottom: rgba(255,255,255,.07)`；`--glass-thickness: rgba(0,0,0,.38)`
   - 亮：`--glass-edge-refract: rgba(255,255,255,.85)`；`--glass-rim-bottom: rgba(255,255,255,.40)`；`--glass-thickness: rgba(56,62,86,.12)`
3. **内高光边升级为"上亮下暗"的双边**（`:87-88` / `:146-147`）：
   - `--glass-inset: inset 0 1px 0 var(--glass-specular), inset 0 -1px 0 var(--glass-rim-bottom), inset 0 0 0 1px rgba(255,255,255,.04)`（顶部 1px 高光 + 底部 1px 折光 + 全周 1px 极淡内描边）
   - `--glass-inset-strong` 保持顶部 `.62`（暗）/`1`（亮）+ 左右 1px 折光，并加底部 `inset 0 -1px 0 var(--glass-rim-bottom)`。
4. **外阴影升级为"贴地影 + 远投影"两层**（`:84-86`）：
   - 暗 `--glass-shadow: 0 2px 4px -1px rgba(0,0,0,.30), 0 18px 44px -14px rgba(0,0,0,.50)`（新增第一层"贴地影"做厚度）
   - `--glass-dock-shadow: 0 3px 6px -1px rgba(0,0,0,.34), 0 26px 64px -18px rgba(0,0,0,.62), 0 10px 26px -10px rgba(0,0,0,.38)`
   - 亮色同步加 `0 2px 4px -1px rgba(56,62,86,.08)` 贴地影。
5. **边缘折射高光**：给卡片基础组合（`:494`）与 Dock（`:720`）的 `::after` 加一条"沿顶边弯折"的高光：
   ```css
   .pk-quick-card::after, .pk-song-table::after, .pk-bottombar::after {
     content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none;
     background: linear-gradient(100deg, transparent 12%, var(--glass-edge-refract) 24%, transparent 34%, transparent 66%, var(--glass-edge-refract) 78%, transparent 90%);
     opacity: .55; mix-blend-mode: screen;
   }
   ```
   （即左右两道 45° 斜向反光带，模拟玻璃棱边折射；亮色用 `mix-blend-mode: normal; opacity: .35`）。需要给 `.pk-song-table` 等补 `position: relative; overflow: hidden`（现在没有）。
6. **背景光斑层次**：`.pk-glow-orb` 从 4 颗静态 → 加**缓慢漂移**（只动 `transform`，`24s/28s/32s ease-in-out infinite alternate`，位移 ±40~60px、`scale(1→1.06)`），并把 `pk-orb-4` 的径向停靠点从 `0→68%` 收成 `0→48%→72%`（更"光斑"而非"大雾"）；播放页 `.pk-p-blob` 已动，保持。`prefers-reduced-motion` 下 `animation: none`（`:1120-1129` 已有全局规则）。
7. **Dock 与卡片区分度**：`--glass-dock-bg` 暗 `.72` 偏实（看起来像塑料），降到 `.60`，让 Dock 后面光斑能透出一点；卡片 `--glass-card-bg` `.40` 保持（再低会丢可读性）。

**③ 工作量与风险**：**中改**（CSS 约 60~80 行：修根因 A/B + 新增 6 个 token + 4 处 `::after` 折射 + 光斑动画）。风险：
- 根因 A 的修法会影响全站按钮，**必须浅/深双主题各截一次图**核对：主按钮（`播放全部`、`登录`）重新变白底黑字、`pk-icon-btn.pk-bordered` 重新有边框；
- 折射 `::after` 叠在文字上层要 `pointer-events: none` 且不能挡点击；`mix-blend-mode: screen` 在亮色主题下会过曝 → 亮色单独用 `normal`；
- 新增 `::after` 给 `.pk-song-table` 要补 `position: relative; overflow: hidden`，否则可能溢出圆角；
- 性能：4 颗 `filter: blur(72px)` 光斑加 `transform` 动画对中低端机有压力 → 用 `will-change: transform`，并在 `prefers-reduced-motion` 下停掉；不动 `backdrop-filter` 数量。
- 需 build + 部署 + `/source/` 重打。

**④ 待用户拍板**：Q1（玻璃质感档位：克制 / 明显）。

---

### ② 切歌/播歌单有 1–3s 缓冲；缓冲期仍放上一首但状态栏已切下一首，要过渡感

**① 现状与代码定位（根因链）**

1. `StandardPlayerPage`/`FloatingDock` 的标题来自 `selectCurrentSong(s)`（`pickupStore.ts:1457-1468`）：**直接读 `queue[currentQueueIndex]`**。
2. `playSongAt`（`pickupStore.ts:1153-1161`）在**点击瞬间**就 `set({ currentQueueIndex: idx, currentUid, currentSongId, durationSec: song.sec, positionSec: 0, isPlaying: true, lyricData: null, activeLineIndex: -1, qualityLevels: [], playVia: '', playKbps: 0 })`，然后才 `void doResolveAndPlay(song, token)`（`:1160`）。
   - 这一 `set` 就是实测 117ms 标题切新、769ms 进度条归零、`durationSec` 变成新曲时长的来源。
   - `syncFoliaPlayerState(true)`（`:1159`）也在这里就置"在播"。
3. `doResolveAndPlay`（`:551-660`）：`set({ isLoadingTrack: true, lyricStatus: 'loading' })`（`:552`）→ `await resolvePlayback(song, wanted)`（`:557`，实测 555ms）→ 成功后才 `set({ queue, currentUid, currentSongIndex…, lyricData, isLoadingTrack: false })`（`:594-602`）→ `engine.loadSource(result.url, true)`（`:637`）。
4. 音频引擎 `pickupAudioEngine.ts` 是**单 `<audio>`**（`:22` `readonly el`，`:50` `document.createElement('audio')`）：`loadSource(url, autoplay)`（`:138-153`）直接 `this.el.src = url; this.el.load()` → **旧声立刻断**，新声要等 `canplay`（`:219-223`）才 `tryPlay()`。实测 690ms 换 src、916ms readyState 3、999ms 出声。
5. `nextSong`（`:1247-1257`）与 `prevSong`（`:1258-1268`）都是 `playSongAt(...)` → 同样路径；`onEnded`（`:1421-1434`）走 `s.nextSong()`。
6. `togglePlay`（`:1226-1246`）判断"是否已加载"用 `engine.el.getAttribute('src')`（`:1228`），单 deck 改双 deck 时这里要同步改。
7. `seekTo`（`:1269-1273`）、`playFromQueue`（`:1370-1374`）也假设"当前 `queue[currentQueueIndex]` 就是正在响的那首"。

**② 现有状态机是否撑得住 Bunny 定的口径？**

Bunny 口径：**预取期间状态栏显示「正在切换 →《下一首》」，旧曲进度条保持不动（不做假进度），淡化交接完成后进度条才切到新曲。**

**结论：行得通，但不能直接复用现有字段，要加一个"待切换意图态"。** 理由与改法：

| 口径要素 | 现有字段能否表达 | 需要做什么 |
|---|---|---|
| 预取期间显示「正在切换 →《下一首》」 | ❌ `currentQueueIndex` 一改，全站（Dock 标题、播放页标题、歌词、播放态行 `playing`）全跟着切 | 新增 `pendingSwitch: { song: PickUpSong; targetIndex: number; token: number; startedAt: number } \| null`；**`currentQueueIndex`/`currentUid`/`durationSec`/`lyricData` 在预取期间一律不动** |
| 旧曲进度条保持不动 | ✅ 只要 `positionSec` 不被清 0，且 `engine.el` 仍是旧曲在播，`onTimeUpdate` 照常推进旧曲 | `playSongAt` 里 `positionSec: 0`、`durationSec: song.sec`、`lyricData: null` 这几行**从"点击时"挪到"交接提交时"** |
| 淡化交接完成后进度条才切新曲 | ✅ 提交时一次 `set({ currentQueueIndex, currentUid, durationSec, positionSec: 0, lyricData })` | 提交时机 = 新 deck `canplay` 且旧 deck 淡出完成（或旧 deck 播完） |
| 「正在切换」轻提示 1.5s 后才出现 | ✅ 纯 UI 定时器 | `pendingSwitch.startedAt` + `setTimeout(1500ms)` → `switchingHintVisible: true`（或组件内 `useEffect` 计时）；预取 <1.5s 时直接交接、**提示不闪** |

**关键约束**：`selectCurrentSong` 在预取期间仍返回旧曲 → 全站 UI（Dock/播放页/歌词/高亮行）保持旧曲不动，只由 `pendingSwitch` 驱动一个轻提示条。这样最符合"旧声不断、UI 不跳"的体感，也不破坏任何依赖 `currentSong` 的组件。

**③ 改动方案（方向一：点歌即预取、旧声不断、淡化交接 250–350ms）**

**A. 音频引擎扩成双 deck（`pickupAudioEngine.ts`）**
- 新增第二个隐藏 `<audio data-pickup-audio="deck-b">`（`:49-59` 构造器里建，与主 `el` 同配置），加 `activeDeck: 'a' | 'b'`、`standbyDeck`、各自 `GainNode`（WebAudio 图已是 `source → gain → destination`，`:76-82`；把单一 `gainNode` 拆成 `gainA/gainB`，两个 source 都接 `analyser` 以保持频谱）。
- 新增 API：
  - `preloadOnStandby(url): Promise<{ ok: boolean }>`：把 URL 写到 standby deck，`preload='auto'`，等 `canplay`（或 `loadeddata`）后 resolve；不播放。
  - `crossfadeToStandby(ms = 300): Promise<void>`：standby `play()` 成功 → 用 `linearRampToValueAtTime`（或 `el.volume` 阶梯）把 active gain `1→0`、standby `0→1`，`ms` 后把 active 暂停、交换 `activeDeck`。
  - `cancelStandby()`：快速切歌/取消时清 standby。
  - `getActiveDeck()` / `getActiveTime()`：`getCurrentTime()`、`lyricTime`、`onTimeUpdate`、`onEnded` 全部改读 active deck；`lyricTime` 的 MotionValue 只跟 active deck。
  - **`el` 兼容**：`readonly el`（`:22`）是公开属性，`pickupStore.ts:1228/1235` 与 `pickupBridge.ts` 注释依赖它 → 保留 `get el()` 返回 active deck（或返回固定主 deck 并在 store 里改用 `engine.isPlaying()`/`engine.hasSource()` 方法）。推荐**加方法、把 store 两处调用改掉**，`el` 保留给兼容。
- `loadSource(url, true)` 保留（用于"首次起播"与"失败回退"），新增 `fadeOutAndPause(ms)` 用于"预取失败时旧曲自然淡出？不——失败时旧曲应继续播，不淡出"。

**B. Store 状态机改造（`pickupStore.ts`）**
- 新增字段：
  - `pendingSwitch: { song: PickUpSong; targetIndex: number; token: number; startedAt: number } | null`
  - `switchingHint: boolean`（预取超过 1.5s 置 true；交接或失败置 false）
- 新增内部流程 `beginSwitch(song, list, targetIndex, playlistName, { immediate?: boolean })`：
  1. `token = ++playTokenSeq`；`set({ pendingSwitch: { song, targetIndex, token, startedAt: Date.now() }, switchingHint: false })`；**不动** `queue`（除非 `list` 变了——`playSongAt` 的入队语义保留：先把 `queue` 换新、`currentQueueIndex` 仍指旧曲在队列里的位置，`pendingSwitch.targetIndex` 记录新曲位置）。
  2. 若 `!engine.hasSource()`（当前没在播，如首启/空队列）→ **走老路径** `commitAndPlay`（无需过渡）。
  3. 启动 1.5s 定时器：若 `pendingSwitch?.token === token` 且尚未交接 → `set({ switchingHint: true })`。
  4. `const r = await pickupDataService.resolvePlayback(song, wanted)`（`:649` 已有，带 28s 超时 `:407`）。
  5. `token` 失效（用户又点了别的/取消）→ 丢弃。
  6. `r.ok` 且 `r.url` → `await engine.preloadOnStandby(r.url)` → 成功 → `engine.crossfadeToStandby(300)` 并 `commitSwitch(song, targetIndex, playlistName, r)`：
     - 一次 `set({ queue(updated), currentQueueIndex: targetIndex, currentUid: song.uid, currentSongId: song.id, currentPlaylistName, durationSec: 实测/result, positionSec: 0, isPlaying: true, lyricData, lyricStatus, quality, playVia, playKbps, qualityLevels, isLoadingTrack: false, pendingSwitch: null, switchingHint: false })`；
     - 异步 `probeQualities` 与 `backfillLyricAsync` 照旧（`:620-633`、`:640-642`）。
  7. 预取/取流失败 → 旧曲**继续播**（不 `stopAndClear`），`set({ pendingSwitch: null, switchingHint: false })`，`pushToast('这首歌暂时取不到音源，继续播放当前歌曲')`；VIP 无版权场景弹既有 `vipNotice`（`:561-579` 逻辑保留，但**不清旧曲**，由用户点掉后决定是否停）。
- `playSongAt`（`:1153`）与 `playSongs`（`:1162`）、`playPlaylist`（`:1176`）、`nextSong`（`:1247`）、`prevSong`（`:1258`）、`playFromQueue`（`:1370`）统一改调 `beginSwitch`。
  - `nextSong` 的 `loopMode==='one'`（`:1251`）重播当前曲：不需要预取，直接 `seekTo(0)`/重播（避免"单曲循环"每次都过渡）。
  - `prevSong` 的 `enginePos() > 3`（`:1261`）直接 `seekTo(0)`，保持。
  - `onEnded`（`:1421-1434`）改为 `prefetchNext()`：**在曲末前预取下一首**（见下 D）。
- `selectQuality`（`:1281-1293`）是"同一首换音质"：当前 `await doResolveAndPlay(cur, token, 0, id)` 会断旧声。可选优化：走同一套 `preloadOnStandby + crossfade`（从当前位置起播），但不是本轮用户点名项 → 列为**可选**，不改也不影响验收。
- `togglePlay`（`:1228` 读 `engine.el.getAttribute('src')`、`:1235` 读 `engine.el.paused`）→ 改为 `engine.hasSource()` / `engine.isPaused()`。

**C. UI 口径（状态栏「正在切换 →《下一首》」）**
- `FloatingDock.tsx:109-114`（`.pk-bb-title` / `.pk-bb-artist`）与 `StandardPlayerPage.tsx:302`（`.pk-p-song-title`）：当 `switchingHint === true` 且 `pendingSwitch` 存在时，在**原标题旁**（或 Dock 标题行下方 `.pk-bb-artist` 位置）显示轻提示「正在切换 →《晴天》」，**不改主标题文字**（主标题仍是旧曲，与声音一致）。推荐做成 Dock 内一行淡入的胶囊/文字（`opacity 0→1`，`--dur-2`），不用 toast（toast 会消失且位置远）。
- 进度条：`FloatingDock.tsx:141-147` 与 `StandardPlayerPage.tsx:464` 仍读 `positionSec/durationSec`（旧曲，预取期间自然不动/继续走旧曲）→ **零改动**即符合口径。
- 切换完成瞬间：标题、进度条、歌词同一次 `set` 切到新曲 → 与淡化交接同步（视觉切点 = 声音交叉点后 300ms）。

**D. 预取时机（把 1–3s 缓冲压到 0）**
- **自动下一首预取**：`onTimeUpdate` 中当 `durationSec - positionSec < 12s` 且 `loopMode !== 'one'` 且 `!pendingSwitch` → 后台 `resolvePlayback(next)` + `preloadOnStandby(next.url)`，把结果缓存在 `nextPrefetchRef`；`onEnded` 时若缓存就绪直接 `crossfadeToStandby(300)` 并提交，**无缝续播**（曲间 0 空窗）。
- 预取结果 30s 过期（ticket 是 AES-GCM 密文，后端 `routes.mjs:323-324` 只封装 URL 无 TTL 字段，但上游 CDN 直链可能过期；保守 30s 内有效）。
- 用户手动点下一首时若 `nextPrefetchRef` 命中 → 跳过 resolve，直接预载/交接，切换时间从 ~1s 降到 ~150–300ms。

**E. 参数汇总（可调）**

| 参数 | 建议值 | 说明 |
|---|---|---|
| `CROSSFADE_MS` | **300**（区间 250–350） | 用户/Bunny 定 250–350ms，取中值 |
| `SWITCH_HINT_DELAY_MS` | **1500** | 预取超过 1.5s 才显示「正在切换 →《下一首》」 |
| `PREFETCH_BEFORE_END_SEC` | **12** | 曲末前 12s 预取下一首（按常见 3–5s 缓冲 + 余量） |
| `PREFETCH_TTL_MS` | **30000** | 预取结果有效期 |
| 淡化曲线 | `linear`（音量交叉）或 `cubic-bezier(.4,0,.2,1)` 仅用于 UI | 音频 gain 用线性斜坡最稳 |

**④ 验收方式（真实出声为准）**
1. 脚本化：点下一首后 60ms 采样时间线，断言：标题在 0–150ms 内**不变**；`audio` 旧 deck 的 `currentTime` 持续推进直到交叉点；新 deck `readyState≥3` 后 300ms 内旧 deck `paused=true`、新 deck `paused=false` 且 `currentTime>0`；**标题切新时刻 ≥ 新声出声时刻 − 50ms**；从旧声停止到新声出声的**空窗 ≤ 50ms**（交叉淡化的重叠期不算空窗）。
2. 人工：耳机听 5 次手动切歌，确认无"咔"的硬切、无 1s 静音；预取慢时（可断网/限速模拟）能看到「正在切换 →《下一首》」在 1.5s 后出现，快时一闪而过。
3. 回归：`onEnded` 自动续播、单曲循环、随机播放、`prevSong` 3 秒规则、音质切换、失败时不静默换歌（`vipNotice` 仍在）。
4. `prefers-reduced-motion`：淡化是音频增益，不涉及动画；「正在切换」提示用 opacity，`reduced-motion` 下直接显隐。

**⑤ 工作量与风险**：**大改**（引擎 + store + 两个 UI 组件，约 350–500 行改动）。风险最高的一条：
- 双 `<audio>` + 双 `GainNode` 要小心 `createMediaElementSource` 只能调用一次（`:76`）→ 两个 deck 各建一个 source；
- `lyricTime`/`playTime` MotionValue 必须只跟 active deck，否则 `pickupBridge.ts:36` 读 `engine.lyricTime.get()` 会读到旧 deck 时间；
- `audioPower/audioBands` 接 `analyser` 要接 active deck（或两个都接、交接后切）；
- 自动播放策略：standby `play()` 必须在用户手势或已解锁的 AudioContext 内（已有 `ensureGraph` `:66-90`，首次手势已 resume → 一般没问题，但 headless/首次加载后直接点下一首需实测）；
- 与 `playTokenSeq` 竞态：连点 3 次下一首时，旧 token 的 `preloadOnStandby` 必须 `cancelStandby`，否则 standby 被后到的 URL 覆盖；
- `selectCurrentSong` 返回旧曲期间，`TrackTable` 的 `playing` 高亮行（`PickUpShared.tsx:243-246`）仍指旧曲 → 与声音一致，正确；但用户可能觉得"我点了怎么没高亮" → 可在 pending 行加一个"转圈/待切换"态（可选）。

**⑥ 待用户拍板**：Q2（「正在切换」提示呈现）。

---

### ③ 「我喜欢的音乐」页列表有灰框闪 1–2s

**① 现状与代码定位**

- 组件：`PickUpPages.tsx:351-366` `LibraryPage` 内 `const [likedFlash, setLikedFlash] = useState(false)`（`:355`）；`useEffect`（`:357-366`）在 `isLikedFocus`（`route.name==='library' && route.focusLiked`，`:356`）为真时 `setLikedFlash(true)`（`:362`）并 `setTimeout(..., 1600)` 后置回 false（`:363`）；`:393` 把 `flash` 类挂到 `#pk-liked-section` 容器：`className={`pk-liked-section ${likedFlash ? 'flash' : ''}`}`。
- 样式：`pickupTheme.css:1106-1107`
  ```css
  .pk-liked-section { scroll-margin-top: 12px; border-radius: var(--r-lg); transition: box-shadow var(--dur-3) var(--ease), background var(--dur-3) var(--ease); }
  .pk-liked-section.flash { box-shadow: 0 0 0 2px var(--glass-rim-hover), 0 0 0 6px var(--glass-panel-bg-hover); background: var(--glass-panel-bg); }
  ```
- 线上实测（`r4_probe_out.json → likedFlash`，`r4_supplement2_out.json`）：
  - 点击侧栏「我喜欢的音乐」后 rAF 采样 210 帧：带 `flash` 类的帧 **120 帧**，首次出现在 **33ms**，最后一次在 **1618ms**（= 1600ms 定时器 + 一帧）；`samplesWithFlashClass/samples = 120/210`。
  - 220ms 时计算样式：`box-shadow: rgba(255,255,255,0.34) 0 0 0 1.99px, rgba(255,255,255,0.086) 0 0 0 5.98px`；`background: rgba(255,255,255,0.043)`；`border-radius: 20px`。
  - 1.9s 后（无 flash）：`box-shadow: none`，`background: rgba(0,0,0,0)`。
  - 灰框是**包住整个「我喜欢的音乐」区块（含曲目表）的 20px 圆角矩形**：2px 白 34% 描边 + 6px 白 8.6% 外圈 + 4.5% 白底，进/出各 280ms 过渡（`--dur-3`）→ 实际可见 ~1.6–1.9s，与用户"灰框闪 1–2s"完全对上。

**② 根因**：这不是 bug，是第三轮 Q④「点我喜欢的音乐后高亮提示 1.6s」的**有意高亮**（`PickUpPages.tsx:358` 注释"只显示我喜欢的音乐区块并高亮提示"），但形态选错了 —— 用 `box-shadow` 大扩散圈 + 半透明底画在整个区块外框上，在浅/深主题下都表现为"灰框闪一下"。用户现在明确不想要它。

**③ 改动方案**

- **A（推荐）**：删掉高亮本身。
  - `PickUpPages.tsx`：删 `:355` `likedFlash` state、删 `:362-364` 的 `setLikedFlash`/`setTimeout`（`useEffect` 保留 `contentEl.scrollTop = 0` 那两行 `:360-361`），`:393` 的 className 改回固定 `"pk-liked-section"`。
  - `pickupTheme.css`：删 `:1107` 整条 `.pk-liked-section.flash`；`:1106` 的 `transition: box-shadow…, background…` 可一并删（不再有变化）。
  - `likedFocusSeq`（`pickupStore.ts:301/726/820`）**保留**：`PickUpShell.tsx:119` 的路由滚动复位依赖 `focusLiked`，与 flash 无关。
- **B（备选，不推荐）**：保留提示但改成"不画框"：只让 `.pk-section-title` 的「我喜欢的音乐」在 600ms 内 `color: var(--text-1)` 闪一下（`opacity .6→1`），不动容器背景与阴影。用户原话是"有灰框闪"，A 最干净；若用户希望保留"到了"的反馈，再选 B。

**④ 验收方式**：点侧栏「我喜欢的音乐」后 rAF 采样 2.5s：`#pk-liked-section` 的 `className` 恒为 `pk-liked-section`（不含 `flash`），`box-shadow` 恒为 `none`，`background-color` 恒为 `rgba(0,0,0,0)`；截图对比无灰框；页面滚动位置仍为顶部（`scrollTop=0`）。

**⑤ 工作量与风险**：**极小**（TSX 删 ~8 行 + CSS 删 2 行）。风险：第三轮验收脚本 `accept_round3_d.mjs:49`（`flashClass`）、`:58/81`（`back-all-library` 按钮）会因此失配 —— 那是**旧验收脚本的断言**，不是产品回归失败；第四轮验收脚本需按新口径改写。

**⑥ 待用户拍板**：无（用户已明确不要灰框；B 仅作备选）。

---

### ④ 「我喜欢的音乐」页右上角「查看我的歌单」「全部」多余（左侧栏已有「我的歌单」入口）

**① 现状与代码定位**

- `PickUpPages.tsx:408-429`：`isLikedFocus` 时渲染 `data-pk-page="library-liked"` 专用视图；`:411-419` `.pk-hero-row` 里：左侧 `.pk-eyebrow`「我的音乐」+ `h1.pk-hero-title`「我喜欢的音乐」（`:413-414`），右侧按钮：
  ```tsx
  <button type="button" className="pk-btn-outline" style={{ padding: '7px 15px', fontSize: 12 }} onClick={() => navigate({ name: 'library' })} data-pk-action="back-all-library">
      查看我的歌单与全部
  </button>
  ```
  （`:416-418`）。线上文案是「查看我的歌单与全部」（`r4_probe_out.json → likedFlash.pageAttrs.backAllText`、`texts.hasViewAll=true`、`texts.likedPageButtons = ["查看我的歌单与全部","播放全部",""]`），几何 x=1270, y=127, 138×31（`r4_supplement2_out.json → btnOutline`）。
- 其它入口：左侧栏 `PickUpShell.tsx:257-259` 已有「我的歌单」导航项（`pk-nav-item`，点击 `navigate({name:'library'})`）；`:251` 还有「我的歌单」分组标题 + `:252-263` 歌单列表。移动端（≤767.98px）侧栏隐藏（`pickupTheme.css:949`），但底部 Tab（`FloatingDock.tsx:209` 起 `pk-tabbar`）有「我的」→ `navigate({name:'library'})`。
- 该按钮是 `isLikedFocus` 视图里**唯一**的返回全量「我的歌单与喜欢」页入口，但如上，侧栏/底栏已有同类入口。

**② 改动方案**

- **A（推荐）**：删除 `PickUpPages.tsx:416-418` 整段按钮（`data-pk-action="back-all-library"` 随之消失）；`:411` 的 `.pk-hero-row` 保留（只有一个子元素时 `justify-content: space-between` 会把标题留在左侧，布局不破）。
- 顺带（可选，同条一并做）：focus 视图里标题出现两次 —— `h1`「我喜欢的音乐」（`:414`）与 `likedBlock` 内 `.pk-section-title`「我喜欢的音乐」（`:395`）重复；建议 focus 视图下把 `.pk-section-head` 里的 `.pk-section-title` 文案隐藏（只留右侧「播放全部」按钮），或把 `h1` 去掉只留区块标题。**二选一，属观感微调，默认建议保留 h1、隐藏区块内重复标题文字**（`isLikedFocus ? <span className="pk-sr-only">…` 或直接条件渲染）。
- **B（备选）**：仅把文案缩短为「返回全部」并保留按钮 —— 与用户"多余"判断相反，不推荐。

**③ 验收方式**：`[data-pk-page="library-liked"]` 内 `button` 只剩「播放全部」与空的心形按钮（无「查看我的歌单与全部」）；桌面点侧栏「我的歌单」回到 `data-pk-page="library"`；≤768px 点底栏「我的」回到 library；`document.body.innerText.includes('查看我的歌单与全部') === false`。

**④ 工作量与风险**：**极小**（删 3 行 JSX + 可选 2 行）。风险：第三轮验收脚本 `accept_round3_d.mjs:58/81` 依赖 `back-all-library`，同上只影响旧脚本；无其它依赖（全仓 grep `back-all-library` 仅 `PickUpPages.tsx:416` 一处）。

**⑤ 待用户拍板**：无（用户已明确要删）。

---

### ⑤ 左下角「基于 XXX 二次开发」上移约 0.3 字高（现在和播放栏贴太近）

**① 现状与代码定位**

- DOM：`PickUpShell.tsx:326-334` `<a className="pk-agpl-line" id="agplSourceLink" href="/source/" …>基于 Folia（AGPL-3.0）二次开发</a>`（`:333` 文案）。
- 样式：`pickupTheme.css:347-370`；关键行 `:350` `bottom: calc(var(--bb-h) + 14px);`、`:353` `font-size: 10px;`、`:354` `line-height: 1.3;`（= 13px 行盒）、`:349` `left: 14px`。
- 变量：`:53` `--bb-h: 88px`；`.pk-bottombar` `:720-725` `bottom: 14px; height: var(--bb-h)`（`:724-725`）。
- 移动端覆盖：`pickupTheme.css:986` `.pk-agpl-line { bottom: calc(var(--tabbar-h) + var(--mini-h) + 20px); left: 12px; font-size: 10px; line-height: 1.3; }`；移动端 `.pk-bottombar` `:977` `bottom: calc(var(--tabbar-h) + 18px); height: var(--mini-h)`（`:55` `--mini-h: 58px`、`:54` `--tabbar-h: 60px`）。
- **线上实测（`r4_probe_out.json → geometry`，1440×900）**：
  - AGPL `top=785.0, bottom=798.0, height=13.0, left=14.0`；Dock `top=798.0, bottom=886.0, height=88.0`；
  - **`gapAgplBottomToDockTop = 0.0px`** —— 文字底边与播放栏顶边**严丝合缝贴住**，这就是"贴太近"的实测依据。
  - 推导：Dock top = 900 − 14 − 88 = 798；AGPL bottom = 900 − (88 + 14) = 798 → 0 gap。
  - 移动端同法：Dock top = H − (tabbar-h + 18 + mini-h)；AGPL bottom = H − (tabbar-h + mini-h + 20) → gap = **2px**。

**② 改动方案**

- 桌面：`pickupTheme.css:350` `bottom: calc(var(--bb-h) + 14px)` → **`bottom: calc(var(--bb-h) + 18px)`**（gap 0 → **4px**；4px ÷ 行高 13px = **0.31 字高**，4px ÷ 字号 10px = 0.4 字高，落在用户说的"约 0.3 字高"）。
- 移动端：`:986` `bottom: calc(var(--tabbar-h) + var(--mini-h) + 20px)` → **`calc(var(--tabbar-h) + var(--mini-h) + 24px)`**（gap 2 → **6px**，同样上移 4px）。
- 可选清理：`:366` 给这个 10px 文本链接挂了 `backdrop-filter: blur(28px) saturate(170%)`，但它无背景、无底框，模糊完全不可见，只会每帧建一个 backdrop 合成层 → 建议删除（性能）。
- 不推荐改 `font-size/line-height`（第三轮刚定为 10px/1.3，用户这次只说"上移"）。

**③ 验收方式**：1440×900 下 `dock.top − agpl.bottom = 4.0 ± 0.5px`（原 0.0）；390×844 移动端视口下 gap = 6.0 ± 0.5px；截图确认文字不再贴住 Dock 圆角。

**④ 工作量与风险**：**极小**（CSS 2 行 + 可选删 1 行）。风险：无；`z-index: 38` 仍低于 Dock `40`，不遮挡；侧栏宽度 232px，文字宽 ~120px 不出界。

**⑤ 待用户拍板**：无（数值按 0.3 字高推导，4px 是唯一合理取整）。

---

### ⑥ 歌词偏移控件改小按钮「歌词偏移」，点击向上弹菜单，含 -0.1 / +0.1 / 归零，不要解释文字

> 已定决策（19:54）：播放页小按钮「歌词偏移」→ 向上弹出菜单 → 只有「+0.1」「-0.1」「归零」三档；不要 ±5s 快捷项、不要解释文字；偏移量语义与本机持久化保留。**已核实：当前代码里本来就没有 ±5s 快捷项**（全仓 grep `±5` / `5000` 仅 `pickupStore.ts:59-60` 的 `LYRIC_OFFSET_LIMIT_MS = 5000` 上限常量，没有任何快捷按钮），所以这条只需"收拢 UI"。

**① 现状与代码定位**

- 播放页（要改的）：`StandardPlayerPage.tsx:390-396`
  ```tsx
  <div className="pk-offset-bar" data-pk-lyric-offset-control="player" role="group" aria-label="歌词时间偏移">
      <span className="pk-offset-label">歌词偏移</span>
      <button … onClick={() => adjustLyricOffset(-100)} … data-pk-offset-action="minus">−0.1s</button>
      <span className="pk-offset-val pk-num" data-pk-offset-value="true">{formatOffsetSec(lyricOffsetMs)}</span>
      <button … onClick={() => adjustLyricOffset(100)} … data-pk-offset-action="plus">+0.1s</button>
      <button … onClick={resetLyricOffset} … data-pk-offset-action="reset">归零</button>
  </div>
  ```
  线上实测：整条 `.pk-offset-bar` 287.3×40.3，位于 (252.5, 628.8)（`r4_supplement_out.json → offsetBox`）；内部文字「歌词偏移 −0.1s 0.0s +0.1s 归零」（`r4_probe_out.json → player.offsetBar`）。即：**标签 + 当前值 + 三个按钮全部平铺**，占一整行 40px 高。
- 样式：`pickupTheme.css:1156-1184`（`.pk-offset-bar` `:1156-1167`，`.pk-offset-label` `:1168`，`.pk-offset-val` `:1169`，`.pk-offset-btn` `:1170-1181`，`.pk-offset-btn:hover` `:1182`，`:active` `:1183`，`.pk-offset-reset` `:1184`）。注意 `.pk-offset-btn` 的底色/边框同样被根因 A 清空（实测 `rgba(0,0,0,0)` / `0px none`）。
- 现有向上弹出菜单的**可复用样板**：音质菜单 `StandardPlayerPage.tsx:72-117`（Esc 关闭并还焦点、↑↓ 移动焦点、Enter 确认、pointerdown 外部关闭）+ `:363-386`（条件渲染）+ `pickupTheme.css:1014-1040`（`.pk-quality-wrap{position:relative}`、`.pk-quality-menu{position:absolute; bottom:calc(100% + 8px); left:50%; transform-origin:50% 100%; …; z-index:95; animation:pkMenuUp …}`、`@keyframes pkMenuUp`）。
- 状态与语义（**全部保留，不动**）：
  - `pickupStore.ts:56` `lyricOffsetMs: 'pickup_lyric_offset_ms'`；`:59-61` 上限 ±5000ms、步进 100ms；`:62-66` 读取时钳制并取整到 100ms；`:1307-1312` `setLyricOffsetMs`（写 localStorage + 调引擎）；`:1313-1315` `adjustLyricOffset`；`:1316` `resetLyricOffset`。
  - `pickupAudioEngine.ts:113-118` `setLyricOffsetMs`（只平移 `lyricTime`，不动音频轴/进度条）；`:120-123` `getLyricTime() = currentTime − offsetSec`；`:125-128` `audioSeekTargetForLyricTime`。
  - `StandardPlayerPage.tsx:499-503` `formatOffsetSec(ms)` → `+0.3s` / `0.0s` / `-0.3s`。
- 沉浸层面板（**不改**，用户只点名播放页）：`ImmersiveClassicPage.tsx:313-319` `.pk-im-offset-ctrl`（−0.1s / +0.1s / 归零）+ `pickupTheme.css:1186-1200`；它读同一个 `lyricOffsetMs`，改播放页 UI 不影响它。

**② 改动方案**

1. **触发按钮**（替换 `:390-396` 整块）：
   ```tsx
   <div className="pk-offset-wrap" data-pk-lyric-offset-control="player">
     <button type="button" className="pk-pill-btn pk-offset-trigger" onClick={() => setOffsetMenuOpen(v => !v)}
             aria-haspopup="menu" aria-expanded={offsetMenuOpen} data-pk-offset-trigger="true">
       歌词偏移<span className="pk-num pk-offset-trigger-val" data-pk-offset-value="true">{offsetMenuOpen || lyricOffsetMs !== 0 ? formatOffsetSec(lyricOffsetMs) : ''}</span>
     </button>
     {offsetMenuOpen && (
       <div className="pk-offset-menu" role="menu" aria-label="歌词偏移" data-pk-offset-menu="true" ref={offsetMenuRef}>
         <button type="button" role="menuitem" className="pk-offset-opt" onClick={() => adjustLyricOffset(100)} data-pk-offset-action="plus">+0.1</button>
         <button type="button" role="menuitem" className="pk-offset-opt" onClick={() => adjustLyricOffset(-100)} data-pk-offset-action="minus">−0.1</button>
         <button type="button" role="menuitem" className="pk-offset-opt pk-offset-opt-reset" onClick={resetLyricOffset} data-pk-offset-action="reset">归零</button>
       </div>
     )}
   </div>
   ```
   - 菜单项文案严格按决策：`+0.1`、`−0.1`、`归零`（**不带 "s" 后缀、不带 title 解释文字、无小标题**；`title` 属性也不写解释句，避免悬停又冒出一句解释）。图标可省略或仅 `归零` 配 `Ic id="refresh"`（默认建议纯文字，保持最小）。
   - 顺序按决策原文：+0.1 → −0.1 → 归零。
   - 点击 `+0.1` 调 `adjustLyricOffset(100)`（歌词延后），`−0.1` 调 `adjustLyricOffset(-100)`（歌词提前）—— 与现有语义一致，不翻符号。
2. **样式**（新增，放在 `pickupTheme.css` 末尾第三轮样式区之后，约 `:1185` 附近）：
   ```css
   .pk-offset-wrap { position: relative; display: inline-flex; margin-top: 14px; }
   .pk-offset-trigger { padding: 7px 13px; font-size: 12px; gap: 6px; }
   .pk-offset-trigger-val { font-size: 11px; color: var(--text-3); }
   .pk-offset-trigger-val:empty { display: none; }
   .pk-offset-menu {
     position: absolute; bottom: calc(100% + 8px); left: 50%; transform: translateX(-50%);
     transform-origin: 50% 100%; min-width: 116px; padding: 6px; display: flex; flex-direction: column; gap: 2px;
     border-radius: 14px; background: var(--glass-overlay-bg); border: 1px solid var(--glass-rim);
     box-shadow: var(--glass-inset-strong), var(--glass-shadow); z-index: 95;
     -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat)); backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat));
     animation: pkOffsetMenuUp var(--dur-in) var(--ease) both;
   }
   @keyframes pkOffsetMenuUp { from { opacity: 0; transform: translate(-50%, 8px) scale(.96); } to { opacity: 1; transform: translate(-50%, 0) scale(1); } }
   .pk-offset-opt { padding: 8px 12px; border-radius: 10px; font-size: 13px; font-weight: 500; color: var(--text-2); text-align: center; font-variant-numeric: tabular-nums; transition: background var(--dur-fast) var(--ease), color var(--dur-fast) var(--ease); }
   .pk-offset-opt:hover, .pk-offset-opt:focus-visible { background: var(--glass-panel-bg-hover); color: var(--text-1); }
   .pk-offset-opt-reset { color: var(--text-3); }
   .pk-offset-opt-reset:hover { color: var(--text-1); }
   ```
   - 旧的 `.pk-offset-bar / .pk-offset-label / .pk-offset-val / .pk-offset-btn / .pk-offset-reset`（`:1156-1184`）**整段删除**（无其它引用；`accept_round3_c*.mjs` 的旧选择器见风险）。
   - 高度/位置：触发按钮高 ≈ 32px（原 40.3px），仍在 `.pk-p-cover-col` 内 `.pk-p-action-row` 之后（原位置），下方 `.pk-p-hint` 自动上移 ~8px；`.pk-p-cover-col` 无 `overflow: hidden`（`:795`），菜单向上弹出不会被裁。
3. **交互逻辑**（照抄音质菜单 `:72-117` 的 4 件事）：
   - `const [offsetMenuOpen, setOffsetMenuOpen] = useState(false)` + `offsetMenuRef` / `offsetTriggerRef`；
   - Esc：`e.preventDefault(); e.stopImmediatePropagation(); setOffsetMenuOpen(false); offsetTriggerRef.current?.focus();`
   - ↑/↓：在 3 个 `role="menuitem"` 间移动焦点（`querySelectorAll('[role="menuitem"]')`，循环）；Enter 由原生 button 触发 click，不需要单独处理；
   - `pointerdown` capture：点在 `.pk-offset-menu` 与触发按钮之外 → 关闭；
   - **必须同步改 `PickUpShell.tsx:146`**：现在全局 Esc 处理是 `if (document.querySelector('[data-pk-quality-menu], [data-pk-panel="immersive-settings"]')) return;` —— 新菜单若不在这个选择器里，Esc 会先被 Shell 捕获并直接 `closePlayer()`（`:150`）。把 `[data-pk-offset-menu]` 加进该选择器（`PickUpShell.tsx:146`）。
4. **`data-pk-*` 契约保留**：外层 `data-pk-lyric-offset-control="player"`、菜单项 `data-pk-offset-action="plus|minus|reset"`、数值 `data-pk-offset-value`（挂在触发按钮内的 `span` 上，**即使空字符串也保留节点**，旧脚本 `querySelector(... [data-pk-offset-value])?.textContent` 才不会 null）。

**③ 验收方式**
1. 打开普通播放页 → 右上/操作区只有一个小按钮「歌词偏移」；`.pk-offset-bar` 不存在；页面无「−0.1s」「+0.1s」平铺按钮。
2. 点按钮 → 菜单在按钮**上方**出现（`menu.bottom <= trigger.top`），只有 3 个 `menuitem`，文案精确为 `+0.1` / `−0.1` / `归零`，无任何解释文字（`menu.innerText` 只有这三个词）。
3. 点 `+0.1` → `localStorage['pickup_lyric_offset_ms'] === '100'`，`[data-pk-offset-value]` 变 `+0.1s`；连点 3 次 → `300`；点 `−0.1` → 回 `200`；点 `归零` → `0`、`0.0s`；刷新页面后值仍在（持久化保留）。
4. 偏移仍真实生效：`+0.3s` 时同一歌词行的高亮时刻比 `0.0s` 晚 ~0.3s（沿用第三轮 `accept_round3_c*.mjs` 的测量法，但需先点开菜单再点项）。
5. Esc 只关菜单不关播放页；点菜单外关闭；键盘 Tab 聚焦触发按钮有焦点环。
6. 沉浸层面板 `[data-pk-lyric-offset-control="immersive"]` 原样可调，与播放页共享同一值。

**④ 工作量与风险**：**中改**（`StandardPlayerPage.tsx` 删 ~10 行 + 加 ~45 行；`pickupTheme.css` 删 ~30 行 + 加 ~25 行；`PickUpShell.tsx:146` 加 1 个选择器）。风险：
- 第三轮验收脚本 `accept_round3_c.mjs:104`、`accept_round3_c1.mjs:69`、`accept_round3_c2.mjs:40`、`accept_round3_im.mjs:152-166` 都是**直接点 `[data-pk-offset-action]` 而不先打开菜单** → 会找不到元素。这是**测试脚本需要更新**（先点 `[data-pk-offset-trigger]`），不是功能回归。
- 菜单在 `position:absolute` 的播放页浮层（`.pk-overlay-page` `z-index:60`）内部，`z-index:95` 只在浮层内比较；不涉及跨层。
- 移动端：`.pk-player-body` 单列（`:991`），`.pk-p-cover-col` 在顶部，按钮在封面下方，菜单向上弹会盖住歌名/封面，属正常；若视口很矮（<560px 高）菜单可能顶到浮层上沿被 `.pk-overlay-page` 裁掉 → 可加 `@media (max-height: 560px) { .pk-offset-menu { bottom: auto; top: calc(100% + 8px); } }` 兜底（可选）。
- 根因 A 不修的话，触发按钮和菜单项仍是透明底 → 本条与根因 A 同批做。

**⑤ 待用户拍板**：Q4（触发按钮是否显示当前值）、Q5（点选后菜单是否保持打开）。

---

### ⑦ 「队列」改名「列表」

**① 现状与代码定位（全部「队列」字样，共 9 处用户可见/可听 + 2 处注释）**

| # | 文件:行 | 现文案 | 性质 |
|---|---|---|---|
| 1 | `StandardPlayerPage.tsx:269` | `队列`（`<span className="pk-p-queue-txt">队列</span>`，右侧紧跟数量） | **播放页右上按钮可见文字**（≤1199.98px 被 `pickupTheme.css:990` 隐藏） |
| 2 | `StandardPlayerPage.tsx:484` | `title="播放队列" aria-label="播放队列"` | 播放页底部图标按钮 tooltip / 读屏 |
| 3 | `FloatingDock.tsx:137` | `title="播放队列（Q）" aria-label="播放队列"` | Dock 图标按钮 tooltip / 读屏 |
| 4 | `QueueDrawer.tsx:29` | `aria-label="播放队列"` | 抽屉读屏 |
| 5 | `QueueDrawer.tsx:34` | `播放队列`（`.pk-qd-title`，后跟数量） | **抽屉标题可见文字** |
| 6 | `QueueDrawer.tsx:36` | `title="随机打乱队列" aria-label="随机打乱队列"`（toast `已按随机顺序打乱当前队列`） | 抽屉按钮 tooltip + 提示 |
| 7 | `QueueDrawer.tsx:39` | `aria-label="关闭队列"` | 抽屉关闭按钮读屏 |
| 8 | `QueueDrawer.tsx:66` | `队列仅保存在当前浏览器会话` | **抽屉底部可见说明** |
| 9 | `QueueDrawer.tsx:67` | `清空队列` | **抽屉底部可见按钮** |
| — | `pickupStore.ts:226,973`、`FloatingDock.tsx:2-6`、`QueueDrawer.tsx:2` | 注释里的"队列" | 不可见，可顺手改可不改 |

**② 改动方案**：可见文字与 tooltip/aria 全部统一为「列表」（用户原话「队列」改名「列表」）：

| 位置 | 改为 |
|---|---|
| `StandardPlayerPage.tsx:269` | `列表` |
| `StandardPlayerPage.tsx:484` | `title="列表" aria-label="列表"` |
| `FloatingDock.tsx:137` | `title="列表（Q）" aria-label="列表"` |
| `QueueDrawer.tsx:29` | `aria-label="列表"` |
| `QueueDrawer.tsx:34` | `列表`（保留后面的数量 `pk-num`） |
| `QueueDrawer.tsx:36` | `title="随机打乱列表" aria-label="随机打乱列表"`；toast → `已按随机顺序打乱当前列表` |
| `QueueDrawer.tsx:39` | `aria-label="关闭列表"` |
| `QueueDrawer.tsx:66` | `列表仅保存在当前浏览器会话` |
| `QueueDrawer.tsx:67` | `清空列表` |

- **不改**：`queueOpen` / `setQueueOpen` / `QueueDrawer` 组件名 / `.pk-queue-drawer` / `data-pk-drawer="queue"` / `data-folia-sheet` / 快捷键 `Q`（`PickUpShell.tsx:176-179`）/ `pk-p-queue-txt` 类名 —— 全是内部标识与测试钩子，改了只会破坏回归脚本。
- 抽屉标题是否叫「列表」还是「播放列表」：用户只说「队列」改名「列表」，按字面用「列表」（两字，标题更短）；如 Bunny 觉得"播放列表"更顺，只是 `QueueDrawer.tsx:34` 一个词。

**③ 验收方式**：`document.body.innerText` 在打开抽屉 + 播放页时不含「队列」二字；播放页右上按钮文字为「列表 60」形态；抽屉标题为「列表 N」；`title`/`aria-label` 不含「队列」；`data-pk-drawer="queue"`、`.pk-queue-drawer`、按 Q 开关抽屉均不变。

**④ 工作量与风险**：**极小**（2 个文件 9 处字符串）。风险：无功能风险；若有旧脚本按文字找「播放队列」会失配（`accept_round3_*` 未按文字找队列，未发现依赖）。

**⑤ 待用户拍板**：无（字面执行）。

---

### ⑧ 沉浸歌词按钮文案改「一键进入沉浸动态歌词（快捷键 I）」，按钮上不显示 I 字母、不带 Folia/platform 字样

**① 现状与代码定位**

| 位置 | 现状 | 问题 |
|---|---|---|
| `StandardPlayerPage.tsx:271` | `title="一键进入 Folia classic 沉浸动态歌词（快捷键 I）"` | 含 `Folia classic` |
| `StandardPlayerPage.tsx:272-274` | `<Ic sparkle/>沉浸歌词` + `<Ic max/>` + `<span className="pk-im-kbd">I</span>` | **按钮上可见 "I" 徽标**（实测 `player.immersiveBtn.text = "沉浸歌词 I"`、`kbdBadge = "I"`） |
| `FloatingDock.tsx:191` | `title="一键进入 Folia 沉浸动态歌词（快捷键 I）"` | 含 `Folia` |
| `FloatingDock.tsx:192-193` | `<Ic sparkle/>` + `<span className="pk-im-txt">沉浸歌词</span>`（≤1199.98px 隐藏 `pickupTheme.css:941`） | 无 I 徽标 |
| `pickupTheme.css:716-717` | `.pk-im-kbd { … }` + light 分支 | 仅被 `StandardPlayerPage.tsx:274` 使用 |
| `PickUpShell.tsx:171-175` | 快捷键 `KeyI` 切换沉浸层 | 保留 |

产物核对（`dist/assets/PickUpShell-D7lzs4rx.js`）：`Folia` 仅 4 处 —— 上述 2 个 title + `PickUpShell.tsx:330` AGPL 链接的 title 与 `:333` 可见文案（"基于 Folia（AGPL-3.0）二次开发"，**必须保留**，AGPL 合规）。**`platform` 字样在拾音组件里零可见出现**（`title`/`aria-label`/toast 全查过，命中的都是变量名或 `PLATFORMS[...]` 平台中文名）。`dist/index.html` 的 `<meta name="description">` 里有一句「…支持多平台聚合搜索与 Folia 沉浸动态歌词」（非按钮、页面不可见，可选顺手删）。

**② 改动方案**

1. `StandardPlayerPage.tsx:271` `title` → **`一键进入沉浸动态歌词（快捷键 I）`**；删除 `:274` `<span className="pk-im-kbd">I</span>`。图标与文字保留：`<Ic id="sparkle" size={16} />沉浸歌词`（可见文字见 Q6）。
2. `FloatingDock.tsx:191` `title` → **`一键进入沉浸动态歌词（快捷键 I）`**（可见文字 `沉浸歌词` 不变）。
3. `pickupTheme.css:716-717` 删除 `.pk-im-kbd` 两条（无引用后是死样式）。
4. 可选：`dist/index.html` 的 meta description 去掉 `Folia` 字样（改为「…支持多平台聚合搜索与沉浸动态歌词」）。
5. 保留：`data-pk-action="enter-immersive"` / `dock-immersive`、`.pk-im-entry` / `.pk-im-entry-lg`、`KeyI` 快捷键、`aria-label="沉浸动态歌词"`（`ImmersiveClassicPage.tsx:197`）、`pk-im-brand-tag`「拾音 · 沉浸歌词」（`:250`）。

**③ 验收方式**：播放页 `[data-pk-action="enter-immersive"]` 的 `title === '一键进入沉浸动态歌词（快捷键 I）'`，`innerText` 不含 `I`（`immersiveBtn.text.trim() === '沉浸歌词'` 或按 Q6 定案），`document.querySelector('.pk-im-kbd') === null`；Dock `[data-pk-action="dock-immersive"]` 的 `title` 同；全页 `body.innerText` 不含 `Folia`（AGPL 行除外，它在 `.pk-agpl-line`）与 `platform`；按 `I` 仍能进出沉浸层。

**④ 工作量与风险**：**极小**（2 个 TSX 各改 1 行删 1 行 + CSS 删 2 行）。风险：无；`.pk-im-entry::after` 流光动画与 `pkLgSheen`（`:712-714`）不受影响。

**⑤ 待用户拍板**：Q6（按钮可见文字是否保持「沉浸歌词」）。

---

### ⑨ 播放页左上角「正在播放 来自 xxx」的 xxx 可点击进歌单/专辑（类似歌手/专辑可点）；跳转后播放页要往下滑收起、不遮挡结果页；悬停反馈要更明显但克制

**① 现状与代码定位**

- 现状 DOM（`StandardPlayerPage.tsx:260-266`）：
  ```tsx
  <div className="pk-player-top-left">
      <button … onClick={closePlayer} title="收起播放页（Esc）" aria-label="收起播放页"><Ic id="chev-d" /></button>
      <span className="pk-ellipsis">正在播放 · 来自 <b style={{ color: 'var(--text-1)', fontWeight: 600 }}>{currentPlaylistName || '每日推荐'}</b></span>
  </div>
  ```
  - `xxx` 是一个**不可点的 `<b>`**（`<b>` 无 role/onClick/cursor）。线上实测：`topLeftText = "正在播放 · 来自 搜索「晴天 周杰伦」"`，`topLeftSourceTag = "B"`，`topLeftSourceClickable = false`（`r4_probe_out.json → player`）；`b` 几何 x=174.7,y=34.7,120.9×16（`r4_supplement_out.json → topLeft`）。
  - 对比：歌手/专辑已可点 —— `StandardPlayerPage.tsx:308-315`（`pk-p-link`，`data-pk-open-artist`，`onClick={() => openArtist(a, song.originSrc)}`）、`:324-331`（`data-pk-open-album`，`onClick={() => openAlbumFromSong(song)}`）。**样式参照 `.pk-p-link`（`pickupTheme.css:1140-1152`）**：`color: var(--text-2)`，`border-bottom: 1px solid transparent`，hover `color: var(--text-1); border-bottom-color: var(--glass-rim-hover)`（`.34` 白），`:active { transform: scale(.98) }`。
- **`currentPlaylistName` 从哪来（决定"能不能跳"）**：`pickupStore.ts:1169` `currentPlaylistName: playlistName || s.currentPlaylistName || '正在播放'`；`playSongAt` 调用方传的 `playlistName`（`PickUpShared.tsx:251/252/253` `TrackTable`、`:295/296` `MiniSongRow`、`:196/197` `ChartCard`）：
  | 入口 | playlistName 值 | 来源文件:行 | 是否可定位到"歌单/专辑/歌手/搜索" |
  |---|---|---|---|
  | 歌单详情 | `meta.name`（歌单名） | `PickUpPages.tsx:341` | ✅ 歌单 pid 就在路由里（`PlaylistPage` props `pid`，`:266`）→ 但**没传给 `TrackTable`**，只传了 `meta.name` |
  | 我喜欢的音乐 | `"我喜欢的音乐"` | `PickUpPages.tsx:403` | ✅ 特殊目标：`openLibraryLiked()`（`pickupStore.ts:815-823`） |
  | 搜索结果 | `` `搜索「${kw}」` `` | `PickUpPages.tsx:637` | ✅ 可回搜索页：`navigate({ name:'search', kw, tab })` |
  | 歌手页 | `` `${displayName}${platform ? `（${short}）` : ''}` `` | `PickUpPages.tsx:859` | ⚠️ 是拼接后的展示串，**没有结构化字段** |
  | 专辑筛选页 | `` `专辑「${title}」` `` | `PickUpPages.tsx:935` | ⚠️ 同上，title 在 `AlbumFilterPage` props（`:873`） |
  | 榜单卡预览 | `name`（榜单名） | `PickUpShared.tsx:196` | ⚠️ `ChartCard` props 有 `def.id`（`:161`）没传 |
  | 首页新歌/热歌 | `'新歌与热歌'` | `PickUpShared.tsx:295` | ❌ 无对应页面（首页两个面板混用同一个名字） |
  | 默认 | `'静听此刻'`（`pickupStore.ts:692`）/ `'每日推荐'`（`StandardPlayerPage.tsx:265` fallback） | — | ❌ 无目标 |
  → **结论：只有 3 个入口（歌单详情、我喜欢的音乐、搜索结果）能从现有字符串反推目标；歌手/专辑/榜单/首页新歌热歌要么是拼接串、要么没有 id。要"类似歌手/专辑可点"全量可点，必须把 `currentPlaylistName` 这个裸字符串升级为结构化"来源"对象，或在 `playSongAt` 增加一个可选 `source` 参数。**
- **跳转后不收起（现状）**：`openArtist`（`pickupStore.ts:824-828`）与 `openAlbumFromSong`（`:829-847`）都只调 `get().navigate(...)`；`navigate`（`:755-762`）只 `set({ route, history })`，**不关 `playerOpen` / `immersiveOpen` / `queueOpen`**。线上实测：点歌手后 `afterArtistClick.overlayActive = true`（`r4_probe_out.json → player.afterArtistClick`），URL 已变 `?page=artist&name=周杰伦…` 但播放页浮层仍盖在最上层（`z-index:60`，`pickupTheme.css:779`）→ 结果页被完全遮挡。点专辑同理 `afterAlbumClick.overlayActive = true`（URL `?page=playlist&pid=al-ne%3A18909`）。
- **播放页浮层动画**：`.pk-overlay-page`（`pickupTheme.css:779-780`）`position:absolute; inset:0; z-index:60;` 离场 `opacity:0; transform: translate3d(0,5%,0) scale(.992); transition: opacity var(--dur-out) var(--ease), transform var(--dur-out) var(--ease), visibility 0s linear var(--dur-out)`，`--dur-out: 180ms`（`:38`）。**已有"往下滑 5% + 缩 0.992"的离场动作**，但只有 5% ≈ 45px（900px 高），不够"滑下去收起"的观感。

**② 改动方案**

**A. 来源结构化（让 xxx 可点且知道点去哪）**

推荐新增一个轻量结构（不动 `currentPlaylistName` 的显示用途，只加字段）：
```ts
// pickupTypes.ts 新增
export type PickUpPlaySource =
  | { kind: 'playlist'; pid: string; name: string }
  | { kind: 'album'; albumId?: string; title: string; platform?: PlatformId | '' }
  | { kind: 'artist'; name: string; platform?: PlatformId | ''; album?: string }
  | { kind: 'search'; kw: string; tab?: SearchTab }
  | { kind: 'liked' }
  | { kind: 'chart'; pid: string; name: string }
  | { kind: 'none' };
```
- `pickupStore.ts` 状态加 `playSource: PickUpPlaySource`（初值 `{ kind: 'none' }`）；`playSongAt(song, list, openPage, playlistName, source?)` 增加第 5 参（**可选**，不传时 `playSource = { kind:'none' }`，`currentPlaylistName` 照旧）→ 6 个调用方按上表补齐：
  - `PickUpPages.tsx:341` `PlaylistPage` → `<TrackTable … playlistName={meta.name} source={{ kind:'playlist', pid, name: meta.name }} />`（`TrackTable` props `:213` 加 `source?`，透传到 `playSongAt` `:251-253`；`PlaylistPage` 已有 `pid` props `:266`）；
  - `PickUpPages.tsx:403` → `source={{ kind:'liked' }}`；
  - `PickUpPages.tsx:637` → `source={{ kind:'search', kw, tab }}`；
  - `PickUpPages.tsx:859` `ArtistPage` → `source={{ kind:'artist', name: displayName, platform: platform || undefined, album: album || undefined }}`（`displayName` 即 `nameStr`）；
  - `PickUpPages.tsx:935` `AlbumFilterPage` → `source={{ kind:'album', albumId: albumId || undefined, title, platform: platform || undefined }}`（组件 props `:873` 已有）；
  - `PickUpShared.tsx:161/196` `ChartCard` → 透传 `source={{ kind:'chart', pid: def.id, name }}`（`ChartCard` props 加 `source?`，`PickUpPages.tsx:251-258` 调用处传）；
  - `PickUpShared.tsx:295` `MiniSongRow` 的 `'新歌与热歌'` → 默认 `{ kind:'none' }`（或 `home`；`kind:'home'` 可选，跳首页）；`pickupStore.ts:1256/1267/1373` 的 `nextSong/prevSong/playFromQueue` 保留原 `playSource` 不覆盖（需把 `playSongAt` 的"未传 source"语义定为"沿用旧值"而非清空 —— 用一个 `source === undefined ? s.playSource : source` 判断）。
- `openPlaySource(ps)` 新 store action（或在组件内直接 switch）：
  - `playlist` → `navigate({ name:'playlist', pid })`
  - `album` → 有 `albumId` 且 `/^al-(ne|qq):/` → `navigate({ name:'playlist', pid: albumId })`；否则 `navigate({ name:'albumFilter', title, platform })`（与 `openAlbumFromSong` `:835-846` 同逻辑）
  - `artist` → `navigate({ name:'artist', nameStr: name, platform, album })`
  - `search` → `navigate({ name:'search', kw, tab })`
  - `liked` → `openLibraryLiked()`
  - `chart` → `navigate({ name:'playlist', pid })`（榜单在 `chartsData` 里 id 即 playlist pid，走 `loadPlaylistDetail` `:1057`）
  - `none` → 不可点（渲染成普通 `<b>`，与现在一致）
- 播放页 `StandardPlayerPage.tsx:265`：
  ```tsx
  {playSource.kind !== 'none' ? (
    <button type="button" className="pk-p-link pk-p-source-link" onClick={() => { closePlayer(); openPlaySource(playSource); }}
            title={`查看来源：${currentPlaylistName}`} data-pk-open-source={playSource.kind}>{currentPlaylistName || '每日推荐'}</button>
  ) : (
    <b style={{ color: 'var(--text-1)', fontWeight: 600 }}>{currentPlaylistName || '每日推荐'}</b>
  )}
  ```
  注意 `<span className="pk-ellipsis">` 内放 `<button>` 合法（inline 元素），`display:inline` 需保证 `pk-p-link` 的 `padding: 0 1px 1px` 在行内不撑高；长歌单名仍由外层 `pk-ellipsis` 省略。

**B. 跳转后收起播放页（"往下滑收起、不遮挡结果页"）**

- `openArtist`（`:824-828`）与 `openAlbumFromSong`（`:829-847`）末尾都加 `get().closePlayer()`；`openPlaySource` 里也 `closePlayer()` 后再 `navigate`（顺序：先关浮层再切路由，或同一 tick 内都 `set`）。`closePlayer`（`:1356-1361`）已同时清 `immersiveOpen` 与 `queueOpen`，且若在浏览器全屏会 `exitFullscreen` —— 正合"收起"。
- **离场动画从"5% 下移"改成"整页下滑收起"**（`pickupTheme.css:779`）：
  ```css
  .pk-overlay-page { … transform: translate3d(0, 100%, 0); transition: opacity var(--dur-out) var(--ease), transform var(--dur-out) var(--ease), visibility 0s linear var(--dur-out); }
  ```
  即从 `translate3d(0, 5%, 0) scale(.992)` → `translate3d(0, 100%, 0)`（整页向下滑出，`--dur-out: 180ms` 可提到 `220ms` 让"滑下去"看得清，仍只用 transform/opacity，符合 13:01 约定）。**注意**：`.pk-overlay-page.active` `:780` 的 `transform: none` 不变；进场时从 100% 滑上来是否太重？可拆成"进场上滑 5% 缩放、离场整页下滑"→ 用两个不同 keyframe/或保留 `transform: translate3d(0, 100%, 0)` 只对离场生效需要分离 transition：建议 `.pk-overlay-page`（非 active）用 `translate3d(0, 100%, 0)` + `transition: transform var(--dur-out) var(--ease) 0s, opacity var(--dur-out) var(--ease), visibility 0s linear var(--dur-out)`，`.active` 用 `transform: none` + `transition: transform var(--dur-in) var(--ease), …`（进场 260ms 从下方 100% 滑上来也可接受，或进场用 8% 更轻 —— 二选一，写进 Q3）。
  - **`.pk-im-page` 不动**（沉浸层 `:826`，它是全屏层不是"播放页"）。
  - `prefers-reduced-motion`（`:1133`）已 `transform: none !important`，离场退化为淡出，安全。
- **收起与路由切换的时序**：`closePlayer()` 触发离场过渡 180–220ms，`.pk-overlay-page` 的 `pointer-events: none` 在失去 `.active` 时立即生效（`:779` 基础规则），所以结果页在过渡期间**已可点**、不被遮挡；`visibility: hidden` 延迟 `--dur-out` 后生效。实测 `afterArtistClick` 的 `overlayActive` 将变 `false`，`data-pk-page` 变 `artist`/`playlist` 且 `body.innerText` 不再被播放页盖住。

**C. 悬停反馈（Bunny 已定：1.04–1.06 缩放 ＋ 下划线，克制不夸张）**

- `.pk-p-link`（`pickupTheme.css:1140-1152`）现为：`hover` 只改颜色 + `border-bottom-color`，无缩放、下划线是 `--glass-rim-hover`（白 34%，很淡）且 `:active` 才缩放 → 实测"几乎看不出 hover"。
- 改为：
  ```css
  .pk-p-link { color: var(--text-2); text-decoration: underline; text-decoration-color: transparent; text-underline-offset: 3px; text-decoration-thickness: 1px; transition: color var(--dur-2) var(--ease), text-decoration-color var(--dur-2) var(--ease), transform var(--dur-2) var(--ease); display: inline-block; transform-origin: center; }
  .pk-p-link:hover, .pk-p-link:focus-visible { color: var(--text-1); text-decoration-color: var(--glass-specular-strong); transform: scale(1.05); }
  .pk-p-link:active { transform: scale(.98); }
  ```
  - 缩放取 **1.05**（区间 1.04–1.06 中值）；`display: inline-block` 才能 `transform`（行内元素 transform 无效 —— 这是现状即使加 transform 也不生效的坑）。
  - 下划线用 `text-decoration` + `text-decoration-color` 过渡（比 `border-bottom` 更贴合字形基线，且不改变布局高度）；默认 `transparent`，hover 变 `--glass-specular-strong`（暗 `.62` 白 / 亮 `1` 白；亮色下白线在白底看不见 → 亮色单独用 `var(--text-1)` 或 `rgba(25,27,33,.55)`，见下）。
  - 亮色主题覆盖：`.pk-root[data-theme="light"] .pk-p-link:hover { text-decoration-color: rgba(25,27,33,.55); }`。
  - 同一套规则自动作用于：歌名下的歌手/专辑（`:310`、`:326`）与新的来源按钮（`.pk-p-source-link`）→ 三处悬停反馈一致。
  - `prefers-reduced-motion`（`:1120-1129`）把 transition 压到 1ms，且 `.pk-root *` 的 `transition-duration: 1ms !important` 已覆盖 → 缩放瞬时生效，可接受；若想更严格可加 `@media (prefers-reduced-motion: reduce) { .pk-p-link:hover { transform: none; } }`。
- 其它可点文字（如 `pk-section-more` 查看全部）不在本次范围，不动。

**③ 验收方式**
1. 从歌单详情、我喜欢的音乐、搜索、歌手页、专辑页、榜单卡 6 个入口各播一首 → 播放页左上 `[data-pk-open-source]` 存在且 `cursor: pointer`；点它后 `document.querySelector('.pk-overlay-page.active') === null`（或过渡 220ms 后），`[data-pk-page]` 变为 `playlist|library-liked|search|artist|album-filter`，页面内容可见不被遮挡；音频不中断（`audio.paused === false` 且 `currentTime` 继续增长）。
2. 点歌手/专辑链接（`:314`/`:330`）同样收起播放页（现状 `overlayActive:true` → 应为 `false`）。
3. 离场观感：点来源后播放页整页向下滑出（`transform` 从 `none` → `translate3d(0,100%,0)`，180–220ms），结果页在其后已渲染可点。
4. 悬停：`getComputedStyle` 在 `:hover` 下 `transform` 为 `matrix(1.05, 0, 0, 1.05, 0, 0)`，`text-decoration-color` 从 `rgba(0,0,0,0)` 变 `rgba(255,255,255,.62)`（暗）；目检三处链接（来源、歌手、专辑）一致、不跳动（缩放中心居中，行高不变）。
5. `来源` 为 `none`（首页新歌热歌、默认「静听此刻」）时仍是不可点 `<b>`，不出现"点了没反应"。

**④ 工作量与风险**：**中改**（`pickupTypes.ts` 加类型；`pickupStore.ts` 加状态/action + 改 `playSongAt` 签名与 6 处调用；`PickUpPages.tsx` 5 处 + `PickUpShared.tsx` 2 处透传；`StandardPlayerPage.tsx` 顶部 DOM + 2 个 store 函数加 `closePlayer`；`pickupTheme.css` 离场 transform + `.pk-p-link` 重写 ≈ 120–160 行）。风险：
- `playSongAt` 签名从 4 参 → 5 参，**全部调用点都要对齐**（已列清单：`PickUpPages.tsx:77/91/110/113/304/307/397/828/925` 是 `playSongs` 不涉及；`PickUpShared.tsx:119/185` 是 `playSongs`；`pickupStore.ts:1205/1219/1231` 是 `playSongs`；真正 `playSongAt` 调用只有 `PickUpShared.tsx:196/197/251/252/253/295/296` 与 `pickupStore.ts:1256/1267/1373`）→ 漏传只会退化为不可点，不会崩。
- `navigate` 之后 `PickUpShell.tsx:110-119` 的滚动复位 effect 依赖 `route.name` 等 → 会正常复位 `contentRef.scrollTop = 0`，结果页从顶部开始，符合预期。
- 离场改成 `translate3d(0,100%,0)` 后，**打开播放页**若同样从 100% 滑上来会显得"整页盖上来"，比现在 5% 重 → 建议进场保持 5%（用 `.pk-overlay-page:not(.active)` 单独设 100% 的写法 CSS 做不到方向分离，需用两段 transition 或进场用 `@starting-style`；**最稳妥**：只把离场改为 `translate3d(0, 6%, 0) scale(.99)` + `opacity 0` 并 `--dur-out: 220ms`，观感是"往下沉一点收起"而不是"整页飞走" —— 见 Q3 两个档位）。
- 若用户在沉浸层里点来源？沉浸层没有"来源"入口（`ImmersiveClassicPage` 不显示 `currentPlaylistName`），不在本条范围。
- 亮色主题下白下划线不可见 → 已给亮色单独色值，需双主题截图核对。

**⑤ 待用户拍板**：Q3（收起动效：整页下滑 100% vs 下沉 6% + 淡出，推荐后者）。

---

## 第四部分 · 待用户拍板清单（6 项，含推荐与理由）

> 只列真正需要用户拍板的：① 的玻璃档位、② 的提示呈现、⑨ 的收起动效、⑥ 的两个菜单细节、⑧ 的按钮可见文字。③④⑤⑦ 用户已给明确指令，无分支；② 的方向（预取+淡化 250–350ms+1.5s 提示）与 ⑥ 的菜单内容（+0.1/−0.1/归零）已由用户 19:54 拍板，这里只问**呈现形态**。

| # | 议题 | 选项 | 推荐 |
|---|---|---|---|
| **Q1** | ① 分层玻璃做到哪一档（根因 A/B 修复是必做前置，两档都含） | **A. 明显档（推荐）**：根因 A/B 修复 + 内高光双边（上亮下折光）+ 贴地影 + 远投影 + 边缘折射 `::after`（左右 45° 反光带）+ 4 颗光斑缓慢漂移 + Dock 底色 `.72→.60`<br>B. 克制档：只做根因 A/B + 内高光双边 + 贴地影 + 光斑漂移，不加折射 `::after`、Dock 底色不动<br>C. 只在 A 基础上再把卡片底色 `.40→.34`、rim `.28→.32`（更透更亮，但亮色主题可读性风险高一档） | **A**（用户原话"只有哑亚克力感，缺拟态质感"——A 是"分层玻璃"四要素都到位的最小集合；B 仍会偏平；C 会牺牲文字对比度） |
| **Q2** | ② 预取超过 1.5s 时的「正在切换」轻提示放哪、长什么样 | **A. Dock 艺术家行位置（推荐）**：`.pk-bb-artist` 临时替换为「正在切换 →《下一首》」（淡入 `opacity 0→1` `--dur-2`，主标题 `.pk-bb-title` 仍是旧曲不动；播放页则复用 `.pk-p-src-note` 那行显示同样文字）<br>B. 主标题旁追加小字（「刀马旦 · 正在切换 →《晴天》」）<br>C. 顶部 toast 胶囊（`pushToast`，2.8s 自动消失） | **A**（不增高、不动主标题、和"状态栏口径"一致：标题=正在响的歌；B 会让标题行变长挤压省略；C 会消失且离 Dock 远，用户看不到状态栏变化） |
| **Q3** | ⑨ 跳转来源/歌手/专辑后，播放页"往下滑收起"用哪种幅度 | **A. 下沉 + 淡出（推荐）**：离场 `transform: translate3d(0, 6%, 0) scale(.99)` + `opacity 0`，时长 `--dur-out: 220ms`（观感"往下沉一点收起"，进场仍是 5% 上浮，对称、不重）<br>B. 整页下滑 100%：离场 `translate3d(0, 100%, 0)` 220ms（"整页滑走"，进场若同幅会显得很重，需单独处理进场方向） | **A**（既有 13:01 约定"只用 transform/opacity、统一时长"；A 不改进场、风险最小；B 视觉更"滑下去"但进场会变成整页盖上来，需要 `@starting-style` 或双 transition 才能拆开，复杂且老浏览器兼容差） |
| **Q4** | ⑥ 触发按钮「歌词偏移」上是否显示当前偏移值 | **A. 非 0 才显示（推荐）**：按钮 = `歌词偏移`，偏移 ≠ 0 时后面跟一个 `+0.3s` 小字（`--text-3`、11px）；为 0 时只有四个字<br>B. 始终显示（含 `0.0s`）<br>C. 从不显示，只有「歌词偏移」四字 | **A**（用户要"小按钮"；A 默认最干净，调过之后又能一眼看到当前值；B 会常驻一个 `0.0s` 显得啰嗦；C 调完不知道调了多少） |
| **Q5** | ⑥ 菜单里点「+0.1」/「−0.1」/「归零」后菜单是否保持打开 | **A. 保持打开（推荐）**：连续点 +0.1 多次不用重开；点菜单外或 Esc 关闭；「归零」后也保持（可立刻再点 +0.1）<br>B. 点任一档即关闭 | **A**（±0.1 是精细微调，用户往往要连点 2–5 次；B 每点一次都要重开，挫败） |
| **Q6** | ⑧ 播放页沉浸按钮的**可见文字**是否也改 | **A. 可见文字保持「沉浸歌词」（推荐）**：`title` 改为「一键进入沉浸动态歌词（快捷键 I）」，按钮上不显示 `I` 徽标；按钮文字仍 4 字「沉浸歌词」（原样）<br>B. 可见文字也改成「沉浸动态歌词」（6 字，按钮变宽）<br>C. 按钮只留 ✨ 图标 + title（极简，但失去文字可发现性） | **A**（用户原话"文案改「一键进入沉浸动态歌词（快捷键 I）」"正是现有 `title` 的格式——把 `Folia classic` 去掉即可；B 会让右上角按钮群变宽挤掉全屏键；C 用户明确没要求） |

---

## 第五部分 · 实施轮建议（分批、每批可独立验收）

### 5.1 建议分 3 批

| 批次 | 包含 | 改动面 | 为什么这样分 | 预估 |
|---|---|---|---|---|
| **批次 1 · CSS 根因 + 快改** | 根因 A（`.pk-root button` 重置）+ 根因 B（嵌套渐变）+ ① 分层玻璃（按 Q1）+ ③ 删灰框 + ④ 删右上按钮 + ⑤ AGPL 上移 4px + ⑦ 队列→列表 + ⑧ 沉浸按钮文案/去 I | `pickupTheme.css`、`PickUpPages.tsx`、`StandardPlayerPage.tsx`、`FloatingDock.tsx`、`QueueDrawer.tsx`、`PickUpShell.tsx`（仅 `:146` 除外，留到批 2） | 全是低风险快改 + 一个全站 CSS 根因；先修根因，批 2 的新按钮/链接才有正确底色 | 0.9–1.2 人日 |
| **批次 2 · 播放页交互** | ⑥ 歌词偏移小按钮 + 向上三档菜单（按 Q4/Q5）+ ⑨ 来源结构化可点 + 跳转收起（按 Q3）+ 悬停 1.05 缩放 + 下划线 | `StandardPlayerPage.tsx`、`pickupStore.ts`（`playSource`/`openPlaySource`/`closePlayer`）、`pickupTypes.ts`、`PickUpPages.tsx`、`PickUpShared.tsx`、`pickupTheme.css`、`PickUpShell.tsx:146` | 都动播放页，共享一次回归；⑥ 依赖根因 A 已修 | 0.8–1.0 人日 |
| **批次 3 · 播放内核（② 切歌方向一）** | 双 deck 引擎 + `pendingSwitch` 状态机 + 1.5s 提示（按 Q2）+ 曲末自动预取 + 交叉淡化 300ms | `pickupAudioEngine.ts`、`pickupStore.ts`、`FloatingDock.tsx`、`StandardPlayerPage.tsx` | 风险最高、独立一批；需真实出声 + 慢网模拟回归，不和其他改动混 | 1.1–1.4 人日 |
| **收尾（每批都做，单列）** | build → 备份 → 原子覆盖 dist → nginx `-s reload` → 外网真实出声回归 → `/source/` 重打并核对 `SOURCE_COMMIT`/`SHA256SUMS.txt` | — | 沿用第三轮流程 | 0.6–0.8 人日（3 批合计） |

**合计 ≈ 3.4–4.4 人日**（纯代码 2.8–3.6 人日 + 构建部署回归 0.6–0.8 人日）。

### 5.2 风险排序（高 → 低）

| 序 | 条目 | 风险点 | 缓解 |
|---|---|---|---|
| 1 | **② 切歌** | 播放内核从单 `<audio>` 改双 deck；真实出声、`lyricTime` 同步、自动播放策略、连点竞态 | 独立批次；先做"预取 + 直接切（无淡化）"跑通再叠交叉淡化；慢网（限速）与正常网各测；保留 `loadSource` 老路径做首启/回退 |
| 2 | **① 分层玻璃** | 根因 A 影响全站所有按钮；折射 `::after` 可能盖住点击/溢出圆角；亮色过曝 | 双主题截图核对主按钮/描边按钮/图标按钮；`::after` 必须 `pointer-events:none`；亮色用 `normal` 混合 |
| 3 | **⑨ 来源可点 + 收起** | `playSongAt` 签名 4→5 参、6 处透传；`closePlayer` 与 `navigate` 时序；离场动效影响进场 | 类型上 `source?` 可选，漏传只退化不可点；先关浮层再切路由；进场保持 5% |
| 4 | **⑥ 歌词偏移菜单** | Esc 捕获顺序（Shell 先注册，不把 `[data-pk-offset-menu]` 加进 `:146` 就会 Esc 直接关播放页）；旧验收脚本直接点 `data-pk-offset-action` 找不到 | `PickUpShell.tsx:146` 选择器加一项；旧脚本先点 trigger；保留 `data-pk-offset-value` 节点 |
| 5 | **③④⑤⑦⑧** | 仅旧验收脚本选择器/文案失配 | 第四轮脚本按新口径重写；产品侧无功能风险 |

### 5.3 需要用户本人配合 / 无需配合

- 无需用户本人操作：本轮 9 条全是前端与播放内核改动，不涉及登录、扫码、凭据、线上配置、容器重启。
- 仍待用户本人（与第四轮无关、遗留）：波点会员曲取流、各平台 VIP 真实账号取流、Dock 图标目检、阿里云公网带宽确认（见事项 context）。

---

## 第六部分 · 工作量与风险汇总表（9 条一览）

| 条目 | 关键文件:行 | 规模 | 工作量 | 风险 | 批次 |
|---|---|---|---|---|---|
| ① 分层玻璃 | `pickupTheme.css:47-88/130-147/194-201/262-271/494-503/720-740` | 中改（~70 行 CSS） | 0.5–0.7 人日 | 中（全站按钮 + 双主题） | 1 |
| ② 切歌过渡（方向一） | `pickupAudioEngine.ts:22/49-59/66-90/138-153/254-299`、`pickupStore.ts:551-660/1153-1183/1247-1268/1355-1374/1421-1434`、`FloatingDock.tsx:109-114`、`StandardPlayerPage.tsx:265/302/336-343` | 大改（~350–500 行） | 1.0–1.3 人日 | **高** | 3 |
| ③ 灰框闪 | `PickUpPages.tsx:355/357-366/393`、`pickupTheme.css:1106-1107` | 极小（删 ~10 行） | 0.05 人日 | 低 | 1 |
| ④ 右上角多余按钮 | `PickUpPages.tsx:411-419` | 极小（删 3 行） | 0.05 人日 | 低 | 1 |
| ⑤ AGPL 上移 0.3 字高 | `pickupTheme.css:350/986`（可选 `:366`） | 极小（2 行） | 0.05 人日 | 低 | 1 |
| ⑥ 歌词偏移三档向上菜单 | `StandardPlayerPage.tsx:390-396`、`pickupTheme.css:1156-1184`、`PickUpShell.tsx:146` | 中改（~70 行） | 0.3–0.4 人日 | 中低 | 2 |
| ⑦ 队列→列表 | `StandardPlayerPage.tsx:269/484`、`FloatingDock.tsx:137`、`QueueDrawer.tsx:29/34/36/39/66/67` | 极小（9 处字符串） | 0.05 人日 | 低 | 1 |
| ⑧ 沉浸按钮文案 | `StandardPlayerPage.tsx:271-274`、`FloatingDock.tsx:191`、`pickupTheme.css:716-717` | 极小（4 处） | 0.05 人日 | 低 | 1 |
| ⑨ 来源可点 + 收起 + 悬停 | `StandardPlayerPage.tsx:265/310-331`、`pickupStore.ts:824-847/1153-1161/755-762`、`PickUpPages.tsx:341/403/637/859/935`、`PickUpShared.tsx:161/196/251-253/295`、`pickupTheme.css:779-780/1140-1152`、`pickupTypes.ts:6-14` | 中改（~140 行） | 0.5–0.6 人日 | 中 | 2 |
| **合计** | — | — | **2.8–3.6 人日**（+ 构建部署回归 0.6–0.8） | — | — |

---

## 第七部分 · 踩坑预案（实施轮必读）

1. **lightningcss 压缩丢 `backdrop-filter`**（第二轮踩过）：CSS 里 `-webkit-backdrop-filter` 必须写在标准 `backdrop-filter` 之前；新增的 `.pk-offset-menu` 等带模糊的规则照此顺序。改完在 `dist/assets/PickUpShell-*.css` 里 grep 一次 `-webkit-backdrop-filter` 与 `backdrop-filter` 成对出现。
2. **specificity 陷阱（根因 A）**：`.pk-root button` (0,1,1) 压过任何单类按钮。修根因 A 后，凡是"要透明"的按钮必须在自己的规则里显式写 `background: transparent; border: 0`（`.pk-icon-btn`、`.pk-chip-btn`、`.pk-p-link` 已有；`.pk-heart-btn` 等请逐个用 computed style 复核 `backgroundColor` 不是意外的 UA 默认灰）。
3. **不要再用嵌套渐变**：`linear-gradient(…, var(--glass-sheen), …)` 是非法值（`--glass-sheen` 本身是整段渐变）。要叠高光就写 `background-color: var(--glass-card-bg); background-image: var(--glass-sheen);` 或字面量双层。
4. **`focus-visible` 的 box-shadow 优先级**：`.pk-root button:focus-visible`（`:213-218`，specificity 0,2,1）会覆盖 `.pk-offset-opt:focus-visible`（0,2,0）的 `box-shadow` → 菜单项的键盘焦点**不要靠 box-shadow**，用 `background`（已按此写）；若一定要外环，写 `.pk-root .pk-offset-opt:focus-visible`。
5. **Esc 捕获顺序**：`PickUpShell.tsx:136-152` 的 `window` capture `keydown` 在挂载时就注册；菜单/面板的 Esc 监听是打开时才注册 → **Shell 先跑**。所以必须把 `[data-pk-offset-menu]` 加进 `:146` 的 `document.querySelector(...)` 白名单，否则按 Esc 直接 `closePlayer()`（`:150`）而不是关菜单。音质菜单（`[data-pk-quality-menu]`）与沉浸设置面板（`[data-pk-panel="immersive-settings"]`）就是这么做的，照抄。
6. **`togglePlay` / `pickupBridge` 对单 `el` 的依赖**：`pickupStore.ts:1228`（`engine.el.getAttribute('src')`）、`:1235`（`engine.el.paused`、`engine.el.ended`）在双 deck 下会读到非 active deck 的状态 → 改成 `engine.hasSource()` / `engine.isPaused()` / `engine.isEnded()`；`pickupBridge.ts:36` 读 `engine.lyricTime.get()`，`pickupAudioEngine.ts:254-299` 的 RAF 必须只更新 active deck 的 `playTime/lyricTime`。`createMediaElementSource` 每个 `<audio>` 只能调一次（`:76`）。
7. **`selectCurrentSong` 在预取期间返回旧曲**：`TrackTable` 的 `playing` 行（`PickUpShared.tsx:243-248`）会继续高亮旧曲 —— 这是**正确**的（与声音一致），不要改成指向 `pendingSwitch.targetIndex`；如要提示"点了"，给 pending 行加单独的 `data-pk-pending` 样式，不抢 `playing`。
8. **连点竞态**：`playTokenSeq` 递增后，旧 token 的 `preloadOnStandby` 回来必须 `cancelStandby()`（清 standby deck 的 `src` 并 `load()`），否则 standby 被旧 URL 占住、新 URL 写不进去。`nextSong` 在 `loopMode==='one'`（`:1251`）时是"重播当前曲"，不要走过渡。
9. **旧验收脚本失配不是回归**：`accept_round3_c*.mjs`（直接点 `[data-pk-offset-action]`，不先开菜单）、`accept_round3_d.mjs:49/58/81`（`flashClass`、`back-all-library`）在本轮改动后必然失败 —— 第四轮验收脚本要按新 DOM 重写；不要把脚本失败当产品 bug，也不要去"兼容"旧脚本而保留旧 UI。
10. **`[data-pk-offset-value]` 节点必须始终存在**（即使文字为空串），旧/新脚本都靠它读值；Q4 选 A 时用 CSS `:empty { display:none }` 隐藏而不是条件不渲染。
11. **`.pk-p-source-link` 的省略**：它要 `display:inline-block` 才能 `transform: scale`，但外层 `.pk-ellipsis` 对 inline-block 子元素不生效 → 把 `pk-ellipsis` 类挂到按钮自身并加 `max-width: min(46vw, 420px); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; vertical-align: bottom`，否则长歌单名会被生硬裁断。
12. **离场动效不要改 `.pk-im-page`**（`:826`，沉浸层全屏）；`prefers-reduced-motion`（`:1120-1134`）已把 `.pk-overlay-page` 的 transform 置 `none !important`，离场退化为淡出，安全。
13. **亮色主题专项**：折射 `::after` 的 `mix-blend-mode: screen` 在亮色会过曝 → 亮色改 `normal` + `opacity: .35`；`.pk-p-link:hover` 下划线亮色用 `rgba(25,27,33,.55)`；`--glass-sheen` 亮色 `.62` 已很亮，别再加。
14. **移动端 AGPL 覆盖行**：`:986` 的 `bottom` 必须与桌面 `:350` 同一批改（`+20px → +24px`），否则移动端 gap 仍是 2px。
15. **根因 A 修复后回归点**：搜索框聚焦无黑框（`:221-233` 依赖 `input` 的 `background: transparent`）、`:focus-visible` 焦点环（`:213-218` 用 `box-shadow`）、`播放全部` 主按钮恢复白底黑字（`--accent-fill` `#f2f3f5` + `--on-accent` `#14151a`）、`.pk-icon-btn.pk-bordered` 恢复 1px 边框。
16. **部署侧**：线上 `dist/assets` 已累积大量旧 hash 文件（context 记 1387 个），本轮不动清理；覆盖时按第三轮流程原子替换 + `nginx -s reload`；`/source/` 需重打并同步 `SOURCE_COMMIT`/`SHA256SUMS.txt`（本轮改了 `src/components/pickup/*`，属 AGPL 修改版产物）。

---

## 附录 · 本次评估的只读性声明

- **未修改任何产品代码、样式、配置、凭据或数据库；未 build；未部署；未重启容器；未提交 git；未推送远端。**
- 仓库 `feat/pickup-shell` HEAD 仍为 `2227a84`（评估开始时 `git status --short` 为空）；**唯一新增文件是本报告 `deploy/pickup-acceptance/ROUND4_FEEDBACK_ASSESSMENT.md`（未跟踪、未提交）**。
- 本次只读动作：本地读取源码与 `dist/assets/PickUpShell-CtsQgnM8.css` / `PickUpShell-D7lzs4rx.js`；用既有 Playwright（headless Chrome，`--mute-audio`）**只读打开线上站点**做 DOM/计算样式/时序采样，产出写入本机 `pickup-work/r4-assess/`（`r4_probe_out.json` 为上一轮已落盘；本次补充 `supplement.mjs → r4_supplement_out.json`、`supplement2.mjs → r4_supplement2_out.json`、`lines.cjs`）；未执行任何写接口、未登录任何账号、未上传任何凭据。
- 证据文件（本机，不在仓库内）：`C:\Users\杨清\trackferry-upgrade\pickup-work\r4-assess\r4_probe_out.json`、`r4_supplement_out.json`、`r4_supplement2_out.json`、`probe.mjs`、`supplement.mjs`、`supplement2.mjs`、`lines.cjs`。

