# 拾音 PickUp 第五轮用户反馈（12 条 + 移动端审美评估）— 评估报告（2026-12-26）

- 站点：https://music.xyspace.asia
- 分支：`feat/pickup-shell`（评估开始时 `HEAD = 0fc4ccf00cff6c6ff6a6cccbc746fcaef990dabc`，产品代码提交 `73b2714fd` / `5620d2b6b` / `2d4e9f32e` / `e1bd5c1` / `eaa43a4`，`git status --short` 为空；**本轮只做只读评估，未改任何产品代码、未 build、未部署、未 commit/push、未写记忆库**）
- 线上只读排查时间：2026-12-26 13:05–14:15（GMT+8）。使用本机既有 Playwright（`playwright-core` + Chrome 144+，`headless: true`）打开线上站点：
  - 桌面：1440×900，暗色与亮色双主题；
  - 移动端真实窄屏 viewport：`isMobile: true, hasTouch: true, deviceScaleFactor: 3`，尺寸 **390×844（iPhone 14）、360×800（常见安卓窄屏）、430×932（大屏 iPhone）**，亮/暗双主题各一套，另加横屏 844×390 检查。
  - **未 mock 任何接口、未拦截取流、未登录任何账号、未扫码、未写入任何远端状态**；只用真实搜索、真实点行播放、真实点收藏心形、真实键盘快捷键（`I`/`Esc`）和真实鼠标/触控移动做交互观测；对「我喜欢的音乐」的观测通过真实搜索后点曲目行心形实现（非塞 localStorage）。探针结束时曾短暂用 `localStorage.removeItem` 在**临时隔离 browser context** 内清理测试刚点出的喜欢记录，context 关闭即销毁，不影响线上或用户浏览器。
- 证据与探针落盘目录（本机，不在 git 仓库内）：`C:\Users\<user>\trackferry-upgrade\pickup-work\r5-eval\`
  - `r5_probe_out.json`（桌面明/暗计算样式、liked 页虚线 DOM 审计、偏移按钮/菜单/Esc/歌词滚轮基线、沉浸面板字号、沉浸 idle 4.2s 采样）、`r5_font_rootcause.json`（线上压缩 CSS `PickUpShell-BWuvjwcr.css` 片段与全站按钮实测字号）
  - `r5_mobile_probe_out.json`、`r5_mobile_supp_out.json`、`artist_album_mobile.json`、`diag_imm_pos.json`、`credits_rhythm.json`（窄屏 12 项审美指标、播放页歌词叠字根因、列表抽屉几何、竖屏沉浸、触控唤回、歌手/专辑/歌单详情页）
  - `dock_final_tiers.json` 与 `shots-dock-wcag/final-*.png`（第 2 条 Dock 各档位在 3 类背景上的真实像素 WCAG 对比度）
  - `source_live.html`、`source_live_text.txt`（线上 `/source/` 逐字原文快照）、`check_precache.py` 输出（线上 `sw.js` 128 条预缓存传输体积 9.59 MiB）
- 截图目录（共 250+ 张 PNG）：
  - 桌面：`r5-eval/shots/`（22 张）
  - 移动端窄屏：`r5-eval/shots-mobile/`（95 张，文件名格式 `{宽x高}-{dark|light}-序号-页面.png` 与 `-supp-` 补充复现）
  - Dock 对比度合成图：`r5-eval/shots-dock-wcag/`（`final-*` 为本报告最终拍板档位对照图，其余 `gs-*`/`dual-*`/`br-*` 为参数推导过程对照）
- 线上压缩 CSS 核对：线上当前样式文件为 `https://music.xyspace.asia/assets/PickUpShell-BWuvjwcr.css`（84,125 B）。已核对其中 `.pk-root button,.pk-root input{font:inherit;outline:none}`（偏移 5493）在 `.pk-im-seg-btn{…font-size:11.5px…}`（偏移 75509）、`.pk-offset-trigger{…font-size:12px}`（偏移 79066）、`.pk-im-pill{…font-size:var(--fs-sm)…}`（偏移约 52k）、`.pk-m-tab{…font-size:11px…}` 之前，且二者都不在 `@layer` 内——**后写的单类 `font-size` 因 specificity 低而全部失效**。

> 行号说明：本报告所有源码行号均用 Python/Node 逐行读取本地仓库文件核对（LF 行尾）；`pickupTheme.css` 与 `.tsx` 行号一一对应。`dist` 与线上压缩 CSS 只用于验证规则顺序与生效值，不用于行号引用。

> 口径遵守声明（本报告所有方案不得推翻以下已定口径）：
> - 过渡只用 `transform`/`opacity`（`visibility` 用 `0s` 延迟切换），统一时长与 `--ease` 曲线，尊重 `prefers-reduced-motion`。
> - 界面黑白灰为主、色彩交给封面与极淡光晕；界面不出现「精选/推荐/公共聚合/兜底」字样（歌词/歌单业务数据本身除外，界面自建标签不用），音频源统一标「聚合通道」。
> - 歌词偏移控件最终形态＝小按钮「歌词偏移」＋向上弹菜单「+0.1 / −0.1 / 归零」三档、无解释文字、偏移非 0 才显示数值（第四轮 Q4=A 已上线）、菜单点选后保持打开、Esc 只关菜单不关播放页；沉浸层面板内的「歌词微调」保持其既有三按钮形态，不擅自合并成播放页菜单（除非用户另定）。
> - 沉浸层「调节」面板保持窄面板宽 300px（桌面），歌词字号档位保持四档 `0.85 / 1.0 / 1.15 / 1.3`（第三轮 Q2=A 已定，**本轮任何字号修改都不得改动这四个值**）。
> - 登录弹层保留且**只保留一句**凭据提示：「登录状态只保存此设备浏览器 凭据仅在内存短暂过手、即转即丢」（第三轮 17:22 用户亲口定，优先级高于 12:57 的「删提示句」口径）。
> - 左下角 AGPL 备注「基于 Folia（AGPL-3.0）二次开发」小字、紧凑、位置不动（第四轮已上移 4px）。

---

## 0. 结论速览

### 0.1 一句话结论总表（12 条）

| 条号 | 一句话结论 | 是否需要用户拍板 |
|---|---|---|
| **①** 「我喜欢的音乐」虚线框 | 已在线上复现并确认是页面中空态大方框 `.pk-state-box`（1440 宽下实测 `1144×306px`，`1px dashed rgba(255,255,255,.34)`，暗色很显眼），不是 `.pk-liked-section`；另外左侧栏底部还有一条小虚线框 `.pk-side-empty`。两处都是空状态容器样式，**删掉虚线、改「无边框 + 液态玻璃内高光白边（`--glass-inset`）」即可**，与「去掉灰色硬边框、改内高光白边」的旧约定完全不冲突（反而正是同一方向）。 | **不需要拍板**（明确执行项；若只想删主框、保留侧栏小框可在批 1 说明，默认两处一起去虚线） |
| **②** Dock 不够透 | 当前 `--glass-dock-bg` 暗/亮均为 `.60`（`pickupTheme.css:78/143`）。**「乳白/不透」一半来自 alpha，另一半来自 `::before` 盖在上面的一层 125° 白色 sheen（暗色峰值 .18、亮色峰值 .62）**。用真实像素 A/B 实测：暗色白字叠在纯白背景上，现状 `.60` 标题对比度只有 **3.02**、歌手小字只有 **1.41**；单纯把 alpha 降到 `.46` 不处理 sheen 和次级字色，标题会跌到 **2.44**。所以**建议「降 alpha + 单独减弱 Dock 专属 sheen + blur 32–34 + saturate 180% + 暗色次级字提亮」成套改**。 | **需要拍板（Q2）**：3 档（稳妥 `.52` / 推荐 `.46`+提亮 / 高透 `.38`+提亮），或保持 `.60` 只去 sheen |
| **③** `/source/` 公开页文案 | 该页由服务器脚本 `/opt/folia/agpl-build-20261225/update_source_page.py` 生成（本地母版在 `pickup-work/r4-impl/update_source_page.final.py`），由宝塔 nginx 静态直出（不在前端 bundle 里）。当前页面充满 26 个提交序列、二/三/四轮反馈过程、「根因 A/B 修复」「7 个半残脚本」「波点三处缺陷」「2026-12-25 重打」、内部服务器路径（`/opt/folia/...`、`/www/wwwroot/...`、`docker exec folia-gateway-1`）、备份指针文件名、以及「波点游戏/二维码 20 秒覆空」等内部细节。按用户原意可大幅精简为「基于 Folia 二次开发 + 改动分类概述 + 第三方聚合音源 + 许可与源码下载」四块；**AGPL §13 下载入口、完整对应源码、SHA256、许可证与第三方版权必须保留**。另查实：事项简报写「bodian-music-api 为 MIT」，但实测包内 `package.json` 为 **`AGPL-3.0`**，`LICENSE` 也是 AGPLv3——**不能写 MIT**，必须按真实许可证写 AGPL-3.0。 | **需要拍板（Q3）**：① 确认改写全文草案；② 是否保留页面上的短 commit 标识（推荐页面完全不写版本/commit，只保留在包内 `SOURCE_COMMIT` 与 `SHA256SUMS.txt`）；③ 同步确认 bodian-music-api 许可证按实测 AGPL-3.0 写（纠正简报 MIT 笔误） |
| **④** 界面解释性/AI 味文字太多 | 用户点的三句里：**「登录状态只保存…即转即丢」线上确认存在且用户 17:22 明确要求保留（绝不可删）**；「不会自动换歌、也不会用翻唱或 Live 版本顶替」不在前端 JSX，而在**后端 `playback.mjs:578/615`**（会员/无版权 toast 文案），实测线上该接口对可播会员曲目前能走通 `lx` 通道，失败时才出现；**「当前浏览器未登录音乐平台，免费通道不绕开会员限制」「仅首次进入时提醒一次 · 随时点右上角登录」经线上 DOM 全量审计确认当前产品代码里已经不存在**（后者是设计稿 HTML `folia-music-player-design.html:1447` 的 D26 文案，后来被 17:22 替换掉了）。但当前产品里**确实还留着 20+ 处高浓度「工程/规则自述句」**：「我的」页三栏 `浏览器 localStorage / IndexedDB / 服务端（仅内存转发）` 说明卡（352px 高的大卡片）、搜索页 `同名同歌手（时长相差 ≤2 秒）自动合并 · 现场版等不同版本完整保留、原唱优先`、`歌手名 + 来源平台双重筛选，同名歌手不跨平台合并`、`全部平台（仅查看，不合并同名）`、`按专辑名匹配聚合结果中的专辑字段（每条保留原唱/翻唱版本与平台来源标签）`、歌单页 `共 X 首 · 单击播放 · 双击打开播放页`、列表底部 `列表仅保存在当前浏览器会话` 等。已给出逐句「删除 / 改短 / 保留」清单表与改写原文。 | **需要拍板（Q4）**：登录窗那一句凭据提示默认保留（也可顺手确认）；会员/VIP 失败提示卡是否一并精简成一句短文案（推荐精简，去掉「不换歌/翻唱顶替/已尝试通道」解释） |
| **⑤** 「歌词偏移」按钮太大太突出 | **实测根因不是样式没写，而是被 `.pk-root button, .pk-root input { font: inherit }` 覆盖了**：`pickupTheme.css:211-215`（specificity `0,1,1`）的 `font` 简写把 `.pk-offset-trigger` 的 `font-size: 12px`（`:1262`，单类 `0,1,0`）压成了继承字号 **`14px`**，再叠加 `.pk-pill-btn` 的完整玻璃底色 + 1px rim + 阴影 + `backdrop-filter`，所以在封面上看又大又显眼。线上实测按钮为 `84 × 36.3px`、字号 `14px`、字重 `400`。方案：先修 `font` 根因（改为 `font-family: inherit`），再把它从 `.pk-pill-btn` 玻璃胶囊改成**弱化成透明无底文字小按钮**（11px、`padding: 2px 6px`、常态 `opacity: .55`、hover/焦点 `opacity: 1`；偏移 ≠ 0 时常态 `opacity: .95` 并显示小数值），实测估算缩到约 **`66 × 22px`**。 | **需要拍板（Q5）**：弱化程度——A 弱化无底小字（推荐）/ B 保留小玻璃胶囊但缩小到 11px 紧凑尺寸 / C 完全只靠 hover 才显形（不推荐，手机上无法 hover 会找不到） |
| **⑥** 「点击歌词跳转…」提示还在 | 确认在 `StandardPlayerPage.tsx:476`（`<div className="pk-p-hint">点击歌词跳转 · 滚轮上下滑动浏览后可一键回到当前行</div>`），桌面显示（`11px`，`262×15.9`），移动端已被 `:1084` `display:none` 隐藏。方案：**直接删掉这行 DOM 与 `:894` 的 `.pk-p-hint` CSS 规则**，不保留隐藏节点。删除的只是文字：滚轮浏览在 `:222-245`（`wheel` 监听 `passive:false` + `manualOffsetRef` + 2.6s 恢复跟随）、触摸滑动在 `:248-264`（`onTouchStart/onTouchMove`）、「回到当前行」按钮在 `:538`（`.pk-back-current`）与点击跳转 `:273-277`——**这些功能代码一行都不动**。已实测滚轮后 `.pk-back-current` 正常显示（`opacity=1`，轨道位移 `translate3d(0,-793px,0)`）。 | **不需要拍板**（用户明确指令） |
| **⑦** 「歌词偏移」位置要挪到不显眼处 | 现状在封面正下方操作组 `.pk-p-action-row` 下面独占一行（`:456`），位置非常抢眼。给出 3 个候选位：A **歌词区右下角极浅小字（与「回到当前行」相邻/互斥，推荐）**、B **并入心形/音质那一行最右侧小图标文字（弱化版，不独占行）**、C **放进顶部「列表」按钮左侧的三档菜单外次级入口（不推荐：与向上菜单方向冲突、菜单会往屏幕下方翻）**。其中 A 与 C 对菜单向上弹出几何最好处理，推荐 A 或 B，报告给出各自精确坐标、菜单向上弹出碰撞计算、移动端布局影响及 `Esc` 行为保证（`Esc` 白名单 `[data-pk-offset-menu]` 在 `PickUpShell.tsx:147` 与按钮位置无关，**只要保留 `data-pk-offset-menu` 属性就不会破**）。 | **需要拍板（Q6）**：位置三选一（A 歌词区右下角小字 / B 心形音质行右端 / C 顶部列表旁） |
| **⑧** 沉浸调节面板右侧选项字太大 | **同一根因 `font: inherit` 实锤**：左侧标签 `.pk-im-set-label` 是 `<span>`，不受按钮重置影响，实测 **`12px` / `400`**；右侧按钮源码写的是 `.pk-im-seg-btn` `11.5px`（`:1181`）和 `.pk-im-offset-btn` `11px`（`:1305`），但全部是 `<button>`，实测被压成了 **`14px`**！而且「重置」按钮源码 `11px`（`:1175`）实测也是 `14px`，顶栏「调节/返回播放页」`.pk-im-pill` 源码 `12px`（移动端 `11px`）实测也都是 `14px`。也就是说**右侧字比左侧还大 2px（14 vs 12）**，加上激活项白底 700 粗体，用户才会觉得「右侧特别大」。**只把 `:213` 的 `font: inherit` 改成 `font-family: inherit` 并把 `.pk-im-seg-btn` 设为 `11px`、`padding: 2px 8px`（不动 `11px` 或微调到 `11px` 视拍板），左侧标签保持 `12px` 不动**，歌词字号四档 `0.85/1.0/1.15/1.3` 完全不改。 | **需要拍板（Q7）**：右侧选项最终字号——A `11px`（推荐，恢复原本设计意图并再小半档，左 12px 不变）/ B `11.5px`（只修根因不加档）/ C `10.5px`（最小，触控热区需注意） |
| **⑨** 沉浸层补回 Folia 原版可调项（歌词样式、背景类型等）与性能取舍 | 原版 classic 可调项分三层：**(a) `ClassicTuning` 本体**（`src/types.ts:493-511`）共 6 项，`ImmersiveClassicPage` **6/6 全部已接入并真实生效**（对齐、逐字旋转、排版新旧、呼吸浮动、单词间距、防重叠，没有漏项）！用户觉得「原版应该很多」，更多是指原版设置窗口/面板里的**外观通用项 + 背景类型 + 背景微调**（分布在 `VisPlaygroundSettingsPanel.tsx`、`AppearanceSection.tsx`、`CommonBackgroundSettingsCard.tsx` 等）：歌词样式有字号、字体（黑/宋/等宽已做；自定义系统字体可补）、字重 100–900、动效强度 `calm/normal/chaotic`（**当前写死 `'normal'`**）、歌词整体不透明度；副字幕有译文/罗马音/都显/隐藏、底部副字幕行布局（当前写死 `subtitleContentMode="translation"` 但没传 `subtitleOverlayLayout`，默认 `'translation'`，关掉了下一句预览）、不透明度、底板、下一句模糊、字号；背景有 6 种（`common / monet / nomand / latent / url / sora`）+ 各背景参数（当前写死 `mode:'common'`，封面色 75% 深紫罩盖 + 关闭几何图形）。**关键量化发现**：① 6 种背景的代码和 `@paper-design/shaders` 的 `ShaderMount`、Latent 的 shader uniform、星空 shader、Monet 的 worker **已经全部在首屏预缓存/首屏加载里下载过了**（`playerOverlayLayout-*.js` 245 KB + `monetBackground.worker-*.js` 均已在 128 条 precache 内），补「背景类型切换」**几乎不增加网络下载成本，只有 GPU/CPU 运行时成本**；② 仓库 `docs/linux-glyph-cache-fd-leak.md` 有硬数据：动态 `text-shadow` 半径逐帧变化在 120fps 下让 classic 的 fd/内存增长达 0.835–0.925 fd/s（Linux 30–40 分钟耗尽 1024 fd），fume canvas 发光让 renderer 主线程占 **~55% CPU**，Pixi 重写多占 **~85 MiB 显存**；`glowBlurQuantize` **默认只在 Linux 开启**，安卓手机浏览器（UA 带 Android，`:isLinuxRuntime` 特意排除了 Android）也走 `text-shadow` 路径；③ 拾音层自身还有一个更严重的性能漏点：`ImmersiveClassicPage.tsx:65` 订阅 `positionSec`，而引擎每 **200ms** 同步一次（`pickupAudioEngine.ts:648`），导致沉浸层每秒 5 次 React 重渲染，`:176/:181` 内联新建 `theme`/`classicTuning` 引用，击穿 `classic/Visualizer.tsx:152/313` 的 `useMemo`（依赖里有 `theme`），**每秒做 5 次全行 `measureWordWidth` 字宽测量与布局重算**！先修这个（`useMemo` + 把 canvas 拆成不订阅 `positionSec` 的子组件或只传整数秒给进度条），比砍背景更立竿见影。已按「①建议补回 / ②建议不做 / ③可做但有性能代价（附开关/降级设计）」三档分组列全所有可调项，并给出分批建议。 | **需要拍板（Q8）**：补回哪些可调项分组（推荐分批先补「字重/动效强度/副字幕开关与行内容/背景不透明度」+ 背景二/三选一（Common 调参 + Sora 星点 + Monet 模糊封面）） |
| **⑩** 沉浸层鼠标几秒不动全部按钮隐身、移动再显示 | **代码里其实已经有 idle 定时器，只是 CSS 把它写成了「变淡 35%」而不是隐藏**！`ImmersiveClassicPage.tsx:132-148` 已有 4200ms 定时器与 `pointermove/pointerdown` 重置，`:196` 会加 `pk-idle` 类，但 `pickupTheme.css:925` 只写了 `.pk-im-page.pk-idle .pk-im-top, .pk-im-page.pk-idle .pk-im-bottom { opacity: .35 }`。线上实测静置 4.9s 后：顶/底容器 `opacity=0.35`、**按钮本身计算 opacity 仍是 1（继承父级合成后是 0.35 可见）**，`pointer-events: auto` **仍然全部可点**，9 个按钮全部保持 `tabIndex=0` 可 Tab 聚焦。改造方案：定时器建议 **3.5s（拍板 3s / 3.5s / 4s）**；`pk-idle` 时对顶栏、调节面板触发钮、底部播放条/进度/播放暂停上一首下一首等全部按钮统一 `opacity: 0; visibility: hidden`（`visibility` 延迟 `220ms` 过渡完成后再切，保证 `opacity` 先平滑淡出，符合纯 transform/opacity 动画约定）并 **`pointer-events: none` + `inert`（或动态 `tabIndex={-1}`）** 防止误点与 Tab 聚焦幽灵按钮；**唤回监听必须挂在顶层常驻容器 `.pk-im-page` 上**（它本身永不设 `pointer-events: none`，且加一层覆盖全屏的透明监听底板或利用现有 `.pk-im-canvas`），监听 `pointermove / pointerdown / touchstart / keydown`（键盘任意键或 Space 播放切换也可唤醒，注意 `input[type=range]` 拖动时不得隐藏、`panelOpen` 面板打开时暂停隐藏，或只隐藏非面板 chrome）。鼠标离开视口（`mouseleave`/`pointerleave`）立即隐藏。已实测移动端 `touchstart`（tap）在 4.9s idle 后能成功唤回（`pointerdown` 已生效，补 `touchstart` 更保险）。**是否保留极低透明度轮廓（如 `opacity: .06`）**建议拍板：推荐**全部 `opacity: 0` 彻底隐身**（用户原话就是「全都隐身掉」），首次自动隐藏时不需要弹解释文字（避免又出现 AI 说明文字），用户稍微一动鼠标/点一下屏幕就回来，符合 Folia/视频播放器直觉。 | **需要拍板（Q9）**：隐藏秒数（3s / 3.5s 推荐 / 4s）；调节面板开着时是否也隐藏底部播放键（推荐面板开着时不隐藏触发钮且暂停 idle，或面板 5s 无交互也一起淡出让歌词干净） |
| **⑪** 移动端顶部搜索栏太小太窄（范围追加 A-11） | 已实测窄屏真实 DOM：`.pk-search-box` 在 390 宽下是 **`282×36px`**（位于 x=12..294），右侧被「主题切换圆钮」（34×34）和「游」登录胶囊（36×36）挤掉 **84px + 间隙**；360 宽下只剩 **`252×36px`**；430 宽下 `322×36px`。输入框文字实测 **`13px`**（`--fs-md: 13px`，不是 `--fs-body: 14px`），放大镜图标钮 **28×28px**，搜索框高度只有下方「今日热门 / 热榜电台」宽栏（`358×86px`）的 **41.9%**、宽度只有 **78.8%（390）/ 76.8%（360）**，标题字号比 `13/17 = 76.5%`；且顶部搜索框左右留白 12px 与下方内容卡 16px 不对齐、和下方「今天听点什么 28px + 随便听听」大块标题之间隔着 95.5px 纵向空档，视觉重量被上下两头夹小。给 3 档放大方案（A 推荐：第二行独立通栏大搜索框，高 46px、左右 16px 与内容卡对齐、字号 15px、宽 358px＝卡片宽 100%、把主题/登录留在第一行；B 单行加宽加高：高 44px、压缩右侧两圆钮间距、字号 14px，宽升至 294px（390 屏）；C 通栏＋隐藏右侧「游」头像、主题收纳，宽 366px），附与下方宽栏比值、首屏高度代价、聚焦浅色玻璃高光与 `:focus-visible` 焦点环保留验证（已实测聚焦态为白色柔光 `box-shadow`，无黑框，改尺寸全部只作用于 `@media (max-width: 767.98px)` 内，桌面 1440 不受影响）。 | **需要拍板（QM1）**：搜索栏小屏形态三选一（推荐 A 独立通栏高 46px / 或 B 单行 44px 少改首屏高度） |
| **⑫** 移动端播放状态栏太小（范围追加 A-12） | 先澄清 DOM：移动端顶部 `.pk-topbar` **里面没有任何播放状态条**（只有搜索框 + 主题钮 + 登录胶囊）。用户说的「和下面首页/歌单/榜单/我的 Tab 栏、以及上面今日热门/热门榜单菜单栏对比都太小」的那块播放状态栏，就是**底部的 mini 播放条 `.pk-bottombar`**（`FloatingDock.tsx:104`，窄屏 CSS `:1066`）。实测窄屏下：mini 条高 **`58px`**、宽 `366px`（左右各留 12px）、圆角 20px；封面 **`42×42px`**；标题 **`14px` / 600**、歌手 **`11px`**；右侧「播放/暂停」和「下一首」两个按钮各只有 **`34×34px`**（热区不足 44px）；下方的 `.pk-tabbar`（首页/歌单/榜单/我的）高 **`68px`**，里面文字源码写 `11px`（`:1073`），**同样被 `font: inherit` 覆盖成 `14px` 渲染**！所以下方 Tab 栏的字（14px）竟然和 mini 播放条的主标题（14px）一样大，而 mini 播放条高度（58）反而比 Tab 栏（68）矮 10px，再加上上方「今日热门」卡标题 17px/700 + 86px 高大卡片，mini 播放条自然显得「上被压、下被挤」的小细条。放大方案：高度提到 **`68–72px`**（或做成一体化底部组）、封面 **`50×50px`**、标题 **`15px` / 600**、歌手 **`12px`**、mini 按钮热区 **`40–44px`**（透明 hit-area 扩到 44×44）；并先修 `font: inherit` 让底部 Tab 文字真正回到设计的 **`11–12px`**，主次立刻拉开；玻璃参数小屏建议与 Q2 联动（alpha 不要比桌面更高，blur 28px 足够，否则「灰玻璃砖」更明显）。小屏 Dock 形态给 2 个候选（① 悬浮加高胶囊：高 68px、圆角 22px、底部贴 Tab 栏上方 8px 间距——保留现有悬浮层次，推荐；② 贴底通栏一体化：Dock 与 Tab 栏合并成一个通栏容器、中间 1px 分割线——省纵向空间、最适合 home indicator 安全区，但改动结构与滚动留白较大）。 | **需要拍板（QM2）**：mini 播放栏小屏形态二选一（A 悬浮加高 68px 胶囊＝推荐 / B 与 Tab 栏合并通栏一体化） |

### 0.2 范围追加 B「整站移动端审美评估」核心结论（详见第三部分）

本次用真实窄屏 viewport（390×844 / 360×800 / 430×932，DPR=3，`isMobile + hasTouch`）+ 亮/暗双主题把首页、搜索结果、歌单广场、排行榜、我的、歌单详情、歌手筛选、普通播放页、队列抽屉、沉浸歌词、沉浸调节面板、开场页与自动登录弹窗全部过了一遍，共确认 **1 个阻断级缺陷、4 个明显不协调级系统性根因、8 组中轻度审美/可用性问题**：

| 严重级别 | 问题 | 一句话事实与证据 |
|---|---|---|
| **阻断** | **移动端普通播放页歌词溢出，歌词大字直接叠在大封面和歌手名上** | 实测 `390×844`：歌词视口 `.pk-p-lyrics-viewport` 高 **`4713.5px`**（360×800 下 **`5066px`**）、top **`-1727.9px`**，`transform: translate3d(0px, 1941px, 0)`；歌词「手指敲钢琴谱」「爱像什么像玻璃」直接印在封面上（截图 `390x844-dark-supp-player-clean.png`、`390x844-light-supp-player-clean.png`）。根因：`.pk-player-body` 是 `display: grid`（`:1080`），而窄屏视口写的是 `height: auto; flex: 1`（`:1085`）——`flex: 1` 在 grid 子项里无效，视口被全部歌词撑到几千 px 高，且 `.pk-overlay-page`（`:868`）没有 `overflow: hidden`。**修法（20 分钟）**：窄屏下把 `.pk-player-body` 改为 `grid-template-rows: auto minmax(0, 1fr)`（封面标题区 `auto`、歌词区 `minmax(0,1fr)`），`.pk-p-lyrics-viewport` 设 `height: 100%; min-height: 0`（去掉 `height: auto; flex: 1`），`.pk-overlay-page` 加 `overflow: hidden`。修后歌词区高度约 `844 - 104(顶栏) - 423(封面标题来源) - 100(底部控制)` ≈ **220–260px**（若同时收小封面为 `min(176px, 21vh)` 可扩到 300px 左右，正好显示 3–5 行歌词）。**桌面 `.pk-player-body` 两列 `minmax(300px,1fr) minmax(360px,1.2fr)` 与桌面 `height: min(540px,64vh)` 完全不动，桌面零回归。** |
| **明显不协调** | **根因：`font: inherit`（`:213`）压掉全站按钮和底部 Tab 字号（与⑤⑧同源）** | 沉浸右侧面板按钮源码 11.5px → 实测 14px；底部 Tab `.pk-m-tab` 源码 11px → 实测 **14px**（所以底部 Tab 字又大又粗，压过 mini 播放条）；歌单分类标签 `.pk-tag-cat` 源码 12px → 实测 **14px**；歌手页平台筛选胶囊 `.pk-plat-filter-chip`、搜索「歌词」按钮 `.pk-chip-btn`、沉浸顶栏胶囊全部实测 **14px**（设计值 11–12px）。修这一行（改成 `font-family: inherit`）后，上述几十处小字全部自动回到设计字号，移动端「到处是大号胶囊按钮」的膨胀感立刻收敛。**注意**：少数本来就没写 `font-size` 的纯图标按钮（`.pk-icon-btn` 等）无文字不受影响；个别容器型 `<button>`（如 `.pk-pl-card`、`.pk-quick-card`）内部子元素有自己的 `font-size` 也不受影响，但卡片按钮本身若无显式字号会继承父级（需在修后实测一遍确认无 UA 默认 13.33px 冒出，见第七部分踩坑 1 的实测兜底写法）。 |
| **明显不协调** | **手机上搜歌列表不显示歌手名！** | 窄屏 `.pk-st-row` 栅格为 `26px minmax(0,1fr) 46px 32px`（`:1058`），歌手列 `.pk-st-cell-sub.pk-hide-m` 被 `display: none`（`:1059`）整列隐藏（`PickUpShared.tsx:280`），歌名行下面只有歌名、没有歌手副行（实测 `artistHiddenOnRow: "none"`）。用户搜「周杰伦」，屏幕上每行是「屋顶 / 网易云」，根本不知道唱的人是不是周杰伦，还把 46px 宽的位置给了小小的来源标签。建议：**把歌手名挪进歌名下方作为 12px 次级副标题**（或副行显示「歌手 · 专辑」一行省略），来源标签保留窄徽标或缩成圆点。 |
| **明显不协调** | **安全区：`viewport` 缺 `viewport-fit=cover` + 底部留白全部写死像素** | `index.html:5` 是 `<meta name="viewport" content="width=device-width, initial-scale=1.0" />`，**没有 `viewport-fit=cover`**。iOS Safari 上若不加 `viewport-fit=cover`，`env(safe-area-inset-bottom)` 恒为 0（当前底部 Tab 栏写死 `padding-bottom: 8px`，Dock 写死 `bottom: calc(var(--tabbar-h) + 18px)`）。加上 `viewport-fit=cover` 后，配合 `env(safe-area-inset-bottom, 0px)` 才能让 Dock、Tab 栏、AGPL 角标、沉浸底部按钮真正避开 iPhone home indicator。另顶部 `.pk-player-top` 移动端写死 `padding-top: 48px`（`:1078`），沉浸式顶部写死 `24px`（`:1087`），刘海/Dynamic Island 下应改为 `calc(12px + env(safe-area-inset-top, 0px))` 等安全区公式。 |
| **明显不协调** | **底部三层堆叠太厚（Tab 栏 68 + 空隙 10 + Dock 58 + 空隙 + AGPL 悬空行）+ 触控热区普遍 < 44px** | 实测窄屏内容滚动区 `.pk-app-shell` 底部被推到 `y=670`（屏高 844），下面 **174px** 高度里依次塞了：AGPL 行（y=689，13px 高悬在空白里）→ mini Dock（y=708..766，高 58）→ 间隙 10px → Tab 栏（y=776..844，高 68）。首屏内容区被压缩到只剩 **614px**（72.7%）。同时首页 11 个可见可点元素、搜索页 **22 个**可点元素小于 44×44px（主题钮 34×34、放大镜 28×28、「随便听听」28px 高、列表心形 32×32、分类标签 34.3px 高、播放页心形 32×32、播放页上一首/下一首 42×42、播放页控制钮 34×34 等）。 |
| **轻微～中** | **卡片 hover 浮层在小屏不可见 / 封面伪文字叠影** | 歌单卡播放圆钮 `.pk-pl-play-fab`（40px，`PickUpShared.tsx:142`）靠 `:hover` 才 `opacity: 1`（CSS `:616`），触屏设备上不会 hover，用户看不到「先取歌单详情再入队播放」的播放键（虽然点卡片能进详情）。另外占位 SVG 封面在高清封面淡入前，`<text>` 大字（`PickUpShared.tsx:44`）与快捷卡左下角 `pk-qa-label`（`:98`）及封面图过渡期间会出现双层文字叠影（如「我喜欢」封面左下看着像「喜欢喜欢」重影，截图 `390x844-dark-02-home-top.png` 第三张卡）。 |

---

## 第一部分 · 线上只读实测总览与公共根因

### 1.1 实测环境与方法声明

- 全部用线上 `https://music.xyspace.asia` 真实页面 + Chrome 实测 `getComputedStyle` 与 `getBoundingClientRect()`，不 mock 任何接口、不用「接口 200」代替界面实测。
- 桌面「我喜欢的音乐」虚线证据：先在隔离浏览器 context 中清空本地喜欢（观察空态）并截图，再在另一个 context 里真实搜索「周杰伦」→ 点第一行「屋顶」心形按钮 → 点击左侧栏「我喜欢的音乐」（真实用户路径）→ 观察有曲目时的 `.pk-song-table`（实测 `border: 1px solid rgba(255,255,255,.28)` 实线，无虚线）。**由此证实：用户看到的「方框一圈虚线描边」就是没喜欢歌曲时的 `.pk-state-box` 空态大方框**（侧栏小 `.pk-side-empty` 也同时存在）。
- 会员/VIP 提示文案核查：未用 mock 伪造会员失败。一方面只读调了线上真实 `/api/pickup/playback/resolve`（body 结构与前端 `pickupDataService.ts:657-675` 完全一致），《晴天》（网易云 id 186016，`restricted: true`）实测返回 `{ok: true, via: "lx", tier: "free"}`，即第四轮后 VIP 曲已被免费聚合通道接住、**正常情况不再弹会员失败框**（这正是用户最近不容易触发或只在部分失败曲上看到它的原因）；另一方面线上历史真实探针结果 `deploy/pickup-acceptance/acceptance-report.json:631` 已记录过一次真实未 mock 的 `noticeText` 全文，且后端源码 `playback.mjs:578` 有逐字对应的字符串。三处证据互相印证。

### 1.2 本批最大的公共根因：`font: inherit` 把全站 `<button>` 字号压回 `14px`（连带⑤、⑧、⑪、⑫ 及移动端多处）

**代码定位**：`src/components/pickup/pickupTheme.css:211-215`

```css
.pk-root button,
.pk-root input {
    font: inherit;
    outline: none;
}
```

- 第四轮修「根因 A（`.pk-root button { background:none; border:0 }` 压过单类按钮底色边框）」时，把 `background/border/color` 从这条重置里拿掉了，**但留下了 `font: inherit`**。
- `font` 是**简写属性**，包含 `font-family / font-size / font-weight / font-style / line-height`！
- 选择器 `.pk-root button` 的 specificity 是 **(0,1,1)**，而所有单类按钮样式（`.pk-offset-trigger`、`.pk-im-seg-btn`、`.pk-im-offset-btn`、`.pk-im-settings-reset`、`.pk-im-pill`、`.pk-m-tab`、`.pk-chip-btn`、`.pk-tag-cat`、`.pk-plat-filter-chip`、`.pk-quality-opt` 等）都是 **(0,1,0)**。
- 结果：**无论写在后面还是前面，只要 specificity 是单类且没加 `!important` 的按钮 `font-size` / `line-height` / `font-weight` 全部失效，统一变成继承父级的 `font-size: 14px`、`font-weight: 400`（激活态 `.active` 若只写了 `font-weight: 700` 也是单类 `0,1,0`，实测激活态按钮居然是 `14px / 700`？——复核：`active` 类 `.pk-im-seg-btn.active` 是双类 `(0,2,0)`，所以 `font-weight: 700` 保住了，而字号被压成 `14px`，于是激活按钮变成「又大又粗的白底胶囊」，这就是沉浸面板右侧看起来比左侧「12px 细灰字」大一圈的完整原因）**。

**线上实测 vs 源码设计意图对照表**（桌面 1440×900，证据 `r5_font_rootcause.json` / `r5_probe_out.json`）：

| 元素 | 类名与 CSS 行号 | 源码设计 `font-size` | 线上实测 `font-size` | 线上实测尺寸 (w×h) | 影响反馈 |
|---|---|---|---|---|---|
| 播放页「歌词偏移」按钮 | `.pk-offset-trigger` `:1262` | `12px` | **`14px`** | `84 × 36.3` | **⑤ 太大太突出** |
| 沉浸面板右选项「自动/左/中/右」 | `.pk-im-seg-btn` `:1181` | `11.5px` | **`14px`**（左标签 `12px`） | 单字 `32×26.3`，双字 `46×26.3` | **⑧ 右侧字比左侧大** |
| 沉浸面板右选项「小/标准/大/特大」 | `.pk-im-seg-btn` `:1181` | `11.5px` | **`14px`**（激活 700） | `32~46 × 26.3` | **⑧** |
| 沉浸面板右选项「−0.1s/+0.1s/归零」 | `.pk-im-offset-btn` `:1304-1314` | `11px` | **`14px`** | `52.7 × 28.3` | **⑧** |
| 沉浸面板右上「重置」 | `.pk-im-settings-reset` `:1175` | `11px` | **`14px`** | `50 × 28.3` | 面板头部也显得糙 |
| 沉浸层顶栏「返回播放页/调节/全屏」 | `.pk-im-pill` `:921`（窄屏 `:1089` 写 `11px`） | 桌面 `12px`、窄屏 `11px` | **桌面/窄屏都是 `14px`** | 窄屏实测 `116×38.3`、`74×38.3` | 窄屏顶栏拥挤、按钮过大 |
| 手机底部导航「首页/歌单/榜单/我的」 | `.pk-m-tab` `:1073` | `11px` | **`14px`** | 字高 20.3px，导致 Tab 栏显高 | **⑫ 下方 Tab 栏压过 mini 播放条** |
| 歌单广场分类标签「推荐/流行…」 | `.pk-tag-cat` `:656` | `12px`（`--fs-sm`） | **`14px`** | `58 × 34.3` | 移动端标签胶囊偏大、过早换行 |
| 搜索页右侧「歌词」按钮、平台筛选 chip | `.pk-chip-btn` `:850`、`.pk-plat-filter-chip` `:1399` | `11px`（`--fs-xs`） | **`14px`** | 高 `32.3~34.3` | 视觉重量过重 |
| 对照组：首页「随便听听」 | `.pk-home-shuffle` `:532` | `12px !important` | `12px` ✅（因为写了 `!important` 才没被压） | `93 × 28` | 证明 specificity 假设 100% 成立 |
| 对照组：播放页偏移菜单项 | `.pk-offset-opt` `:1288` | `13px` | 待修根因前同样会被压为继承值（菜单 `div` 继承 `.pk-root` 14px） | — | 菜单项也顺带恢复 `13px` |
| 输入框：搜索框 input | `.pk-search-box input` `:479` | `var(--fs-md)` = **`13px`**（`:11`） | **`13px`** ✅ | `230 × 18.8`（390 屏） | `font: inherit` 对 input 的 `font-size` 虽也被压，但 `--fs-md` 本来就等于 `13px`，父级 `--fs-body` 是 `14px`？注意：**实测 input 是 `13px`**（见下方说明） |

> **关于 input 为何实测是 13px 而 button 是 14px 的细节**：浏览器 UA 样式表对 `input[type="search"]` 自带 `font-size` 规则在部分非继承简写重置下表现不同；本探针实测桌面/移动 `.pk-search-box input` 计算 `font-size` 均为 **`13px`**（`r5_mobile_probe_out.json → home.searchInput.fontSize = "13px"`），而所有 `button` 均为 `14px`（`.pk-root` 的 `font-size: var(--fs-body)` = 14px，`:200`）。改 `:213` 为 `font-family: inherit` 后，input 的 `font-size: var(--fs-md)` 显式生效（仍为 `13px`，若小屏要把搜索框输入字放大到 `15px` 见第⑪条，输入字 ≥16px 还能防止 iOS Safari 聚焦自动放大页面——**iOS 防自动缩放这一点在移动端大搜索框方案里会作为选项写明**：要么接受聚焦时 iOS 轻微放大，要么搜索框字号设 `16px`；推荐小屏搜索框输入字用 `16px` 最稳，placeholder 同样 16px 或 15px，报告第⑪条给参数）。

**修复 `font: inherit` 的安全改法（只改两行 CSS，波及全站按钮）**：

```css
/* pickupTheme.css:211-215 改为： */
.pk-root button,
.pk-root input {
    font-family: inherit;   /* 只继承字体家族，不再用 font 简写覆盖 font-size / font-weight / line-height */
    outline: none;
}
```

改完这一个根因后，必须做一次全量按钮字号回归（`verify_regress_font_keys.py` 已列出所有按钮类）：
- **预期恢复设计的**（均为改善）：⑤ `.pk-offset-trigger` 回 12px（配合第⑤条再改 11px）；⑧ `.pk-im-seg-btn` 回 11.5px（配合第⑧条再调）、`.pk-im-offset-btn` 回 11px、`.pk-im-settings-reset` 回 11px；⑫ `.pk-m-tab` 回 11px；`.pk-tag-cat` 回 12px；`.pk-chip-btn` 回 11px；`.pk-im-pill` 桌面回 12px、窄屏回 11px；`.pk-pill-btn`（播放页「列表」、音质按钮）回 12px；`.pk-platform-pill` 回 12px；`.pk-quality-opt` 回 `13px`（`--fs-md`）。
- **本来就写死 `font-size` 不受影响**：`.pk-quick-card` 子标题 `.pk-quick-title`（17px）与 `.pk-quick-desc`（12px）在 `<div>` 上，本来就不受按钮字号覆盖影响，不受影响。
- **需防回退的项**：
  1. `.pk-offset-menu` 容器本身是 `<div>`（继承 `14px`），其内部 `.pk-offset-opt` 是 `<button>` 且显式写了 `font-size: 13px`（`:1288`），修根因后菜单项从 14px 变回设计的 **13px**，符合预期。
  2. 图标类按钮（`.pk-icon-btn`、`.pk-ctrl-btn`、`.pk-heart-btn`、`.pk-im-play-main`、`.pk-modal-close`）内部只有 `<svg>`（`width/height` 由 `Ic` 的 `size` 属性显式指定，如 15/16/20px），不依赖 `font-size`，不受改动影响。
  3. `.pk-plat-card`（登录平台卡）自身无 `font-size` 声明，内部 `.pk-plat-name` 有 `13.5px`（`:985`）、`.pk-plat-benefit` 另有规则，子元素不受影响；按钮自身继承父级字号。
  4. 歌词偏移菜单「Esc 只关菜单」、菜单点选保持打开、`[data-pk-offset-value]` 常驻节点，全部与 `font` 无关，保持回归测试即可。

---

## 第二部分 · 12 条逐条评估（复现证据 → 根因行号 → 方案参数 → 回归 → 工作量 → 风险）

### ① 「我喜欢的音乐」页面的方框有一圈虚线描边，太丑

#### ① 复现证据（线上真实页面）

- 桌面 1440×900、暗色主题，点击左侧栏「我喜欢的音乐」（URL 变为 `?page=library&liked=1`）：
  - 页面容器 `<section class="pk-page" aria-label="我喜欢的音乐" data-pk-page="library-liked">`（`PickUpPages.tsx:410`）本身**没有边框**（`border: 0`），`.pk-liked-section`（`pickupTheme.css:1195`）也只有 `border-radius: var(--r-lg)`，**没有虚线**。
  - 页面里那个巨大的虚线方框是**空状态卡 `.pk-state-box`**（`StateBox` 组件，`PickUpShared.tsx:319-328`，在 `PickUpPages.tsx:404` 空态分支渲染）：
    - 线上实测计算样式：`border: 1px dashed rgba(255, 255, 255, 0.34)`（`border-style: dashed`）、`background-color: rgba(28, 30, 40, 0.4)`、`border-radius: 20px`、`box-shadow: inset 0 1px 0 rgba(255,255,255,.44), …（--glass-inset + --glass-shadow）`、尺寸 **`1144 × 306.28px`**，位于 `(264, 182)`。
    - 亮色主题下边框更突兀：`border: 1px dashed rgba(255, 255, 255, 0.92)`（`--glass-rim-hover` 亮色值，几乎是亮白虚线框）。
    - 截图：`r5-eval/shots/04-dark-liked-empty.png`、`04-light-liked-empty.png`。
- 同时，页面全量 DOM 审计（扫描所有可见元素 `getComputedStyle(el).borderStyle.includes('dashed')`）确认线上拾音壳里**只有两处 `dashed`**（全 `src/` CSS 也核实过，其余 `dashed` 只在未使用的 `RadioWall.css` 和 `scratchpad/comments.css`）：
  1. 主内容区空态大方框 **`.pk-state-box`**（就是用户说的这个，`.pk-liked-section` 空态、`library` 无收藏空态、搜索无结果、歌单空态都共用它）；
  2. 左侧栏底部小空态条 **`.pk-side-empty`**（文案「登录后在这里显示你的歌单」，`207 × 32.7px`，`1px dashed rgba(255,255,255,.11)`，`pickupTheme.css:396`，DOM 在 `PickUpShell.tsx:273-275`）。在窄屏 `< 768px` 时侧栏 `.pk-sidebar` 被 `display: none`（`:1038`），所以 `.pk-side-empty` 只在桌面和平板左侧栏出现。
- 对照组（有喜欢歌曲时）：真实点搜索行心形后，「我喜欢的音乐」显示 `.pk-song-table`，实测是 `border: 1px solid rgba(255,255,255,.28)` 实线玻璃卡，无虚线（`shots/06-dark-liked-filled.png`）。

#### ② 根因（精确到文件与行号）

- `src/components/pickup/pickupTheme.css:756`：
  ```css
  .pk-state-box { padding: 56px 24px; text-align: center; background: var(--glass-card-bg); border: 1px dashed var(--glass-rim-hover); border-radius: var(--r-lg); display: flex; flex-direction: column; align-items: center; gap: 12px; box-shadow: var(--glass-inset), var(--glass-shadow); -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat)); backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat)); }
  ```
  根因就在 `border: 1px dashed var(--glass-rim-hover)`。它是全站通用空/错状态框（`StateBox`）的边框样式，所以改这一行会同时清理歌单、搜索、歌手、专辑、首页错误态的所有虚线方框——这正是用户想要的统一观感。
- 次发位置 `pickupTheme.css:396`（侧栏 `.pk-side-empty`）：`border: 1px dashed var(--glass-rim-subtle)`。

#### ③ 改动方案（参数级）

**去掉虚线后：不补实线灰边，改「无边框 + 液态玻璃内高光白边」**（与用户此前定的「卡片去掉灰色硬边框、改为内高光白边」约定完全一致，没有任何冲突——`.pk-state-box` 本来就已经有 `box-shadow: var(--glass-inset), var(--glass-shadow)` 内高光了，只是被 `border` 虚线抢戏，去虚线后内高光正好接上）。

1. 主状态框 `.pk-state-box`（`:756`）：
   ```css
   .pk-state-box {
     padding: 48px 24px;                  /* 56 → 48，空态少点「大屏广告框」的笨重感 */
     text-align: center;
     background-color: var(--glass-card-bg);
     border: 0;                           /* 删 dashed，不补实线灰边 */
     border-radius: var(--r-lg);
     display: flex; flex-direction: column; align-items: center; gap: 10px;
     box-shadow: var(--glass-inset), var(--glass-shadow);  /* 保留 1px 内高光白边 + 底部折光 */
     -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat));
     backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat));
   }
   ```
   注意 `border: 0` 后外尺寸会少 2px（不影响内部居中）；`box-sizing: border-box` 下原本有 1px 边框占用内径，去掉后内容略宽 2px，无跳动问题。
2. 侧栏小空态 `.pk-side-empty`（`:396`，推荐同步去虚线）：
   - 因为 `.pk-side-empty` 的 `background: var(--glass-panel-bg)`（透明度仅 `.045`）极淡，去虚线后若完全无边框会只剩一行灰字飘着——其实这正符合「没有收藏就不画个框强调它」的克制审美。
   - 推荐两种小调法（默认执行第 a 种，无需拍板）：
     - a（推荐，纯文字空态，最干净）：`border: 0; background: transparent; padding: 4px var(--s3); color: var(--text-3); opacity: .85;`，去掉方框感，就像一行普通的浅灰提示字。
     - b（仍保留一点玻璃托底）：`border: 0; background: var(--glass-panel-bg); box-shadow: inset 0 1px 0 var(--glass-rim-subtle);`，带一丝上沿内高光。

#### ④ 影响面与回归项

- `StateBox`（`PickUpShared.tsx:319`）被以下位置共用：首页加载失败（`PickUpPages.tsx:145`）、歌单广场空态（`:225`）、歌单加载失败（`:323`）、我喜欢的音乐空态（`:404`）、搜索失败/单曲空/歌手空/歌单空/专辑空（`:601/640/676/693/702`）、歌手页空态（`:860`）、专辑筛选页空/错态（`:930/936`）。
- **不受影响（无需回归）**：
  - `TrackTable` 空列表分支（`PickUpShared.tsx:225`）内联写了 `style={{ border: 'none', background: 'transparent', boxShadow: 'none' }}`，本来就是无边框，不改它。
  - 第四轮已验收的「灰框闪烁已删（无 `.flash`）」「无右上角多余按钮」「focus 视图不重复显示区块大标题（`pk-sr-only` 保留给读屏）」均不涉及。
- 回归点：检查上述各页 `StateBox` 的图标、标题、按钮（`去首页发现好歌` 等）仍在内高光卡片内正常居中，`prefers-reduced-motion` 不受影响。

#### ⑤ 工作量与风险

- **工作量**：纯 CSS 改 2 行 + 全空态页截图复核 = **10–15 分钟**（纯代码 10 分钟）。
- **风险**：极低。唯一注意点是亮色主题下 `background: var(--glass-card-bg)`（`rgba(255,255,255,.46)`）配 `--glass-inset` 白内高光在白底封面上对比偏柔——建议亮色下保留 `box-shadow: var(--glass-inset), var(--glass-shadow)` 即可，不需要补灰色实线。

---

### ② 底部播放栏（Dock）拟态玻璃透明度不够，要更透

#### ① 复现证据（线上计算样式与真实像素对比度实测）

- 当前线上 `.pk-bottombar` 计算样式（`r5_probe_out.json → firstVisit.dock` / `theme_dark.home`）：
  - 暗色：`background-color: rgba(30, 32, 42, 0.6)`、`backdrop-filter: blur(28px) saturate(1.7)`、`border: 1px solid rgba(255, 255, 255, 0.28)`（`--glass-rim`）。
  - 亮色：`background-color: rgba(255, 255, 255, 0.6)`、`border: 1px solid rgba(255, 255, 255, 0.78)`、`backdrop-filter: blur(28px) saturate(1.7)`。
  - 桌面尺寸 `1412 × 88px`（1440 视口，左右各留 14px，底部 14px），圆角 `28px`。
- **关键发现（三层叠加导致「不透/发奶」，不只是 alpha=.60）**：
  1. **底色层 `background-color`**：`rgba(30,32,42,.60)` 或 `rgba(255,255,255,.60)`（`pickupTheme.css:78` / `:143`，由 `:807` 引用）。
  2. **`::before` 白 sheen 层**（`pickupTheme.css:821`）：`.pk-bottombar::before { content:""; position:absolute; inset:1px; background: var(--glass-sheen); z-index:0 }`。
     - `--glass-sheen` 定义在 `:89`（暗）和 `:154`（亮）：
       - 暗色峰值 **`rgba(255,255,255,.18)`**（起点）+ `.05` 中段 + `.09` 尾段；
       - 亮色峰值高达 **`rgba(255,255,255,.62)`**（起点）+ `.18` 中段 + `.28` 尾段！
     - 这层白渐变画在玻璃底色**上面**（盖在背景模糊之上、文字之下），**不在 `backdrop-filter` 里**，所以单纯降底色 alpha 时，这层白膜（尤其亮色 `.62`）依然把玻璃往「奶白/灰蒙」方向拉。
  3. **`box-shadow` 内高光与 `1px` rim**：`--glass-inset-strong` 有 4 层 inset 高光（顶 `.62`、左 `.10`、全周 `.05`），边缘很清晰（内高光白边要保留，玻璃轮廓感靠它）。

- **逐像素 A/B 实测的真实 WCAG 对比度（为什么「只降 alpha」会踩坑）**：
  方法：同一合成背景铺到 Dock 正下方（位于 `.pk-root` 层叠上下文内、`z-index:39`，Dock 为 `z-index:40`），分别截 A（正常文字）与 B（文字 `visibility:hidden`、玻璃与 sheen 完整保留）两张图，在文字行带区域采样纯背景亮度 L_bg，对文字 CSS 颜色亮度 L_fg 按 WCAG 公式 `(L1+0.05)/(L2+0.05)` 计算；每个参数组都强制 reflow + 双 rAF 确认新 CSS 生效（脚本 `dock_final_tiers.mjs`、数据 `dock_final_tiers.json`、对照图 `shots-dock-wcag/final-*.png`）。
  物理验算（暗色背景 `rgb(30,32,42)` + alpha `a` 叠在纯白 `rgb(255,255,255)` 封面上，再叠峰值 `.18` 的白 sheen）：
  - `a = .60` 时：`0.6×30 + 0.4×255 = 120`，再叠 sheen 后像素实测 ≈ **`rgb(140,141,146)`（中灰！）**——**白字放在中灰上天生对比度低**。
  - `a` 越低，白封面透得越多，背景反而**越亮**（`a=.46` 时白封面合成背景亮度约 0.50，`rgb(185,186,190)`），暗色白字对比度不升反降！

  | 背景场景 | 主题与文字 | 现状 `.60`（sheen 原样） | 只降 alpha `.46`（sheen 不动，实测） | T1 稳妥档 `.52/.54` + 弱 sheen | T2 均衡档 `.46/.50` + 更弱 sheen | T2+ `.46/.50` + 次级字提亮 | T3 高透档 `.38/.44` + 次级字提亮 |
  |---|---|---|---|---|---|---|---|
  | **纯白背景** `#fff` | 暗·标题（14px 白） | **3.02 / 3.05** | 2.30（降） | 2.79 / 2.83 | 2.44 / 2.47 | 2.44 / 2.47 | 2.04 / 2.04 |
  | **纯白背景** `#fff` | 暗·歌手小字 | **1.41 / 1.44** | 1.09（降） | 1.31 / 1.32 | 1.14 / 1.15 | **1.80 / 1.82** | **1.49 / 1.51** |
  | **中灰背景** `#8e94a0` | 暗·标题 | **4.99 / 5.14** | 4.09（降） | 5.46 / 5.54 | 5.17 / 5.25 | 5.17 / 5.25 | 4.72 / 4.73 |
  | **中灰背景** `#8e94a0` | 暗·歌手小字 | **2.37 / 2.43** | 1.91（降） | 2.56 / 2.60 | 2.41 / 2.45 | **3.81 / 3.88** | **3.44 / 3.50** |
  | **暗背景** `#1b1d28` | 暗·标题 | **9.26 / 9.67** | 9.72（平） | 12.28 / 12.46 | 13.14 / 13.14 | 13.14 / 13.14 | 13.81 / 13.83 |
  | **暗背景** `#1b1d28` | 暗·歌手小字 | **4.39 / 4.57** | 4.55（平） | 5.83 / 5.91 | 6.07 / 6.23 | **9.59 / 9.85** | **10.08 / 10.23** |
  | **中灰背景** `#8e94a0` | 亮·标题（14px 深黑） | **13.77 / 14.16** | 13.02 | 12.07 / 12.39 | 11.48 / 11.71 | 11.48 / 11.71 | 10.59 / 10.80 |
  | **中灰背景** `#8e94a0` | 亮·歌手小字 | **4.27 / 4.36** | 4.01 | 3.75 / 3.82 | 3.57 / 3.64 | **8.31 / 8.47** | **7.66 / 7.82** |
  | **暗背景** `#1b1d28` | 亮·标题 | **10.73 / 11.27** | 9.06 | 7.96 / 8.21 | 6.94 / 7.10 | 6.94 / 7.10 | 5.71 / 5.84 |
  | **暗背景** `#1b1d28` | 亮·歌手小字 | **3.30 / 3.44** | 2.81 | 2.47 / 2.53 | 2.16 / 2.21 | **5.02 / 5.14** | **4.12 / 4.22** |

  > 表中 `min / med` 为采样带内最低与 median 对比度（WCAG AA 正文门槛 4.5、大字 3.0）。这组实测告诉我们 3 个反直觉但铁一般的事实：
  > 1. **暗色主题在亮封面/白色段落上，现状 `.60` 本来就偏勉强（标题 3.02 刚过线、歌手小字 1.41 不达标）**；再单纯降 alpha，歌手小字会直接糊进背景里。
  > 2. **亮色主题里歌手小字和时间字在白底上 5.2、在中灰上 4.3（尚可），但叠在暗色专辑封面上会掉到 3.3**；若只降 alpha，暗封面上歌手字会掉到 2.16，很伤。但若把亮色 `artist` 字色调深（`#2f3440`）并把 `brightness` 或弱 sheen 用对方向，暗封面歌手字可拉回 **5.02**。
  > 3. `backdrop-filter` 里的 `brightness()` **压不到 `background-color`**：因为 `background-color` 是在 `backdrop-filter` 处理完背景**之后**才画上去的（CSS 绘制顺序），所以前面几组试 `brightness(.86)` 想压暗玻璃时，压暗的只是透上来的封面，上面 `.46` 的深色底加上 `.18` 的白 sheen 纹丝不动——实测也证实了这一点。**要让暗色玻璃更透且白字可读，唯一不靠加底板的办法是「中低 alpha + 弱 sheen + 小字提亮」，并接受「叠在纯白色大块背景上时主标题对比度约 2.4–2.8（偏浅、但背景是均匀浅色而非花背景，实际肉眼仍能分辨白字轮廓）」；如果要亮封面上也绝对清晰，就需要 Q2 的「文字局部柔衬」或保留 `.50` 以上 alpha。**

  补充实测（「文字局部柔衬」方案，仅供用户知情对比，不作为首选推荐）：若给字块 `.pk-bb-meta` 加一个 `radial-gradient` 羽化暗色柔垫（`inset: -8px -14px`），外层 Dock alpha 可以降到 `.42` 同时让白字在纯白背景上达到 **7.0:1**、在暗色背景上达到 **14.3:1**——数值极好，但截图（`shots-dock-wcag/dual-dark-white-D1.png`）显示字后面隐约能看到一团深色椭圆背衬，**玻璃干净感会被破坏**，所以本报告不推荐默认上它，只在 Q2 作为备选 C 告知用户存在这种取舍。

#### ② 根因（精确到文件与行号）

- `pickupTheme.css:78`（暗 `--glass-dock-bg: rgba(30, 32, 42, .60)`）与 `:143`（亮 `rgba(255, 255, 255, .60)`）：第四轮 Q1=A 从 `.72`（暗）/`.68`（亮）调到 `.60` 的地方。
- `pickupTheme.css:801-821`：`.pk-bottombar`（`:807` 引用 `--glass-dock-bg`、`:808` 引用 `--glass-blur:28px` 与 `--glass-sat:170%`、`:809` border `--glass-rim`、`:811` `--glass-inset-strong` 阴影）与 `:821` `.pk-bottombar::before`（使用全局 `--glass-sheen`，没有给 Dock 单独的一层轻 sheen）。
- `pickupTheme.css:89`（暗 `--glass-sheen`）与 `:154`（亮 `--glass-sheen` 峰值 `.62`）：全局共享 token，卡片 `.pk-quick-card`（`:551/558`）、`.pk-bottombar::before`（`:821`）都在用——**不能直接全局改小 `--glass-sheen`，否则卡片光泽也会变淡**；应该给 Dock 的 `::before` 单独写一个更轻的背景渐变（不动 `--glass-sheen` token 本身，保护第四轮已验收的 Q1=A 卡片玻璃）。
- `pickupTheme.css:828` `.pk-bb-artist` 字号 `var(--fs-xs)`=`11px`、颜色 `var(--text-3)`（暗 `rgb(164,169,184)`、亮 `rgb(100,107,122)`）；`:844` `.pk-bb-progress` 颜色同为 `--text-3`。

#### ③ 方案：3 档具体参数（给 Q2 拍板，每档都是完整成套 CSS）

> 共性原则：**内高光白边（`--glass-inset-strong`）、外阴影（`--glass-dock-shadow`）、边缘折射 `::after`、rim 内描边全部不动**，只调「底色 alpha + blur + saturate + Dock 专属弱 sheen（新增 `--glass-dock-sheen` token，只改 `.pk-bottombar::before` 的 `background`，`:821`）+ 歌手/时间字色」。这样玻璃轮廓不变糊，只是更透、更亮堂。

**推荐新增 token 位置**：在 `:78`（暗）和 `:143`（亮）下方各加一行 `--glass-dock-sheen: linear-gradient(…)`，并把 `:821` 改为 `background: var(--glass-dock-sheen);`（或在 `.pk-bottombar::before` 直接写渐变值，更省改动，推荐直接写规则值或独立 token `--glass-dock-sheen` 避免污染 `--glass-sheen`）。

- **档位 A · 稳妥透感档（降奶感、保清晰，暗 `.52` / 亮 `.54`）**
  - 暗：`--glass-dock-bg: rgba(30, 32, 42, .52)`（alpha `.60→.52`）；`blur(32px) saturate(170%)`（blur `28→32`，saturate 不变）。
  - 亮：`--glass-dock-bg: rgba(255, 255, 255, .54)`（注意：用户要「更透」，亮色若降到 `.52` 在中灰背景上标题依然 12+ 很清晰，但暗封面背景字小字需提亮，所以 T1 亮取 `.52` 还是 `.54` 让用户一并看参数——推荐统一用 `.52` 对称，靠字色补暗背景可读性）：
    - **最终 A 档参数**：暗 `rgba(30,32,42,.52)`、亮 `rgba(255,255,255,.52)`；`--glass-blur` 不动（卡片仍是 28px），给 `.pk-bottombar` 单独写 `backdrop-filter: blur(32px) saturate(170%)`（`-webkit-` 在前）或新增 `--glass-dock-blur: 32px`；Dock `::before` sheen 峰值暗 `.08`（`rgba(255,255,255,.08)` 0%、`.022` 36%、`0` 62%、`.04` 100%）、亮 `.34`（`.34` 0%、`.10` 36%、`0` 62%、`.15` 100%）。
    - 文字：A 档不改字色（`--text-3` 原样）或小字微提一档（暗 `#b8becd`、亮 `#484e5b`）。
    - 观感：比现在透亮约 20–25%，白色泛光明显减弱；中灰背景上白标题对比度 **5.46**（比现状 4.99 更好），暗背景标题 **12.3**；代价是纯白底白字对比度 2.79（现状是 3.02，略降 0.23）。

- **档位 B · 均衡明显透档（推荐，暗 `.46` / 亮 `.48`，blur 34 + sat 180 + 小字提亮）**
  - 暗：`background-color: rgba(30, 32, 42, .46)`（或用变量 `rgba(30,32,42,.46)`）、`backdrop-filter: blur(34px) saturate(180%)`（`-webkit-backdrop-filter` 写在前）；
  - 亮：`background-color: rgba(255, 255, 255, .48)`、`backdrop-filter: blur(34px) saturate(180%)`；
  - Dock `::before` 专属 sheen：暗峰值 `.06`（`linear-gradient(125deg, rgba(255,255,255,.06) 0%, rgba(255,255,255,.017) 36%, rgba(255,255,255,0) 62%, rgba(255,255,255,.03) 100%)`），亮峰值 `.26`（`.26` 0%、`.075` 36%、`0` 62%、`.12` 100%）；
  - **小字与次级图标配套（关键，让更透不伤可读性）**：
    - 暗色：`.pk-bb-artist` 与 `.pk-bb-progress` 颜色由 `--text-3`（`#a4a9b8`）提至 `#cfd4df`（`rgba(244,244,246,.86)` 近似），实测对比度大幅提升（暗背景歌手字 **9.6**、中灰背景歌手字 **3.81**，比现状中灰 2.37 大幅提高！）。
    - 亮色：`.pk-bb-artist` 与 `.pk-bb-progress` 颜色由 `--text-3`（`#646b7a`）加深至 `#2f3440`，实测亮色在暗封面背景上歌手字由 **2.16 拉回 5.02**（超 WCAG AA 4.5）、中灰上由 3.57 拉到 **8.31**！主标题不变。
  - 观感：比现状更透约 40%，色彩饱和度更高（`saturate 170→180` 让透上来的封面色更鲜活而不是灰），暗色发奶、亮色发灰的问题都明显改善；纯黑封面和彩色封面上质感最好；纯白大块背景下白字主标题会偏浅（2.4 左右）是唯一物理代价，需如实告知用户。

- **档位 C · 高透裸玻璃档（暗 `.38` / 亮 `.42`，blur 36 + sat 185 + 小字提亮）**
  - 暗 `rgba(30,32,42,.38)`、亮 `rgba(255,255,255,.42)`；`blur(36px) saturate(185%)`；sheen 峰值暗 `.04` / 亮 `.22`；
  - 小字配套：暗 `artist/progress` 提到 `#cfd4df`，亮 `artist/progress` 加深到 `#2f3440`；
  - 实测：暗背景歌手字 **10.1**、中灰背景亮歌手字 **7.7**、暗封面亮歌手字 **4.12**；但暗色纯白背景标题降到 **2.04**（亮底暗封面上白字在白底区域会非常吃力）。
  - 适用：用户主要深暗背景听歌、追求极致「悬浮透明镜片」感；不推荐在亮色模式常用。

- **顺带回答「blur 28 + saturate 170 是否要配合加强」**：
  - **要加强 `saturate`（170→180%）**：玻璃「透」的高级感很大程度来自透进来的封面颜色鲜明，saturate 提一点能抵消白 sheen 减弱后的灰调；
  - **`blur` 建议微升到 `32–36px` 而不是降低**：blur 越高，背景细节越化成色块，越不会有「花纹直接穿透干扰文字」的毛糙感；「不够透」的成因在底色 alpha 和白 sheen 膜，不在 blur 太高，**把 blur 降低反而会让背景清晰花纹干扰文字**（这点很重要：用户以为 blur 高=像磨砂=不透，其实在半透明玻璃里「透色感」与 blur 不是单调反比，真正造成「灰蒙塑料感」的是 60% 不透明底色 + 18% 白膜）。

#### ④ 影响面与回归项

- **`--glass-dock-bg` 的引用耦合（实施轮易踩坑）**：全文件检索 `--glass-dock-bg` 共有两处使用——`:781`（播放页「沉浸歌词」入口胶囊 `.pk-im-entry`）和 `:807`（底部 `.pk-bottombar`），两者都在 `:773` `.pk-im-entry` 与 `:807` `.pk-bottombar` 里读取同一个 token。
  - 因此**强烈建议不要直接改 `--glass-dock-bg` token 本身**，而是在 `.pk-bottombar` 规则（`:807`）里直接写 `background-color: rgba(30,32,42,.46)`（亮色用 `.pk-root[data-theme="light"] .pk-bottombar { background-color: rgba(255,255,255,.48) }` 覆写），这样**不会顺带把播放页「沉浸歌词」按钮也改透**！（这一条是本报告提前替实施轮挡住的一个隐蔽耦合坑。）
- 回归项：
  - 桌面与窄屏 Dock 标题、歌手、「正在切换 →《下一首》」提示（`.pk-switching-text` 暗色用 `--text-1` 不受 artist 色影响）、`00:00` 时间、进度条、播放/暂停圆钮、循环/上一首/下一首/列表/音质菜单/「歌词」/「沉浸歌词」/音量图标在明暗主题、深/浅封面上清晰可读。
  - 深色背景与亮色背景分别截图核对（不能用一张纯黑底截图就交差）。
  - `prefers-reduced-motion` 无关（本改动不涉及位移动画）。

#### ⑤ 工作量与风险

- **工作量**：新增 Dock 专属背景/sheen/blur 规则与字色覆盖约 18 行 CSS + 深浅封面明暗主题截图对比 = **30–45 分钟**（纯代码 15 分钟）。
- **风险**：中低。主要是**暗色主题遇到大面积浅色/纯白封面或歌单页白底滚动到 Dock 下方时白字对比度下降**；以及若误改全局 `--glass-dock-bg` 或 `--glass-sheen` 导致 `.pk-im-entry` 和卡片一起变化（按上面隔离写法可避免）。

---

### ③ `/source/` 公开页面文案重写（保留 AGPL §13 必需内容）

#### ① 复现证据与页面生成链路定位

- **线上访问 `https://music.xyspace.asia/source/`**：HTTP 200，HTML 18,244 字节（快照已存 `r5-eval/source_live.html`，纯文本逐行存 `source_live_text.txt`），截图 `shots/13-source-page-top.png`、`14-source-page-middle.png`。
- **页面不在前端 React 代码里，也不打进 `dist` bundle**（前端只有左下角链接 `PickUpShell.tsx:330` `href="/source/"` 和 `vite.config.ts` 里的 `navigateFallbackDenylist` 排除 `/source/`）。
- 它由**服务器脚本**生成，宝塔 nginx 直接从 `/www/wwwroot/music.xyspace.asia/source/` 提供静态 `index.html` 和 `/source/files/*`：
  - 服务器生成脚本：`/opt/folia/agpl-build-20261225/update_source_page.py`（`publish_agpl_round4.sh:40` 把它装到 `$BUILD/update_source_page.py` 并执行 `python3 "$BUILD/update_source_page.py"` 重新生成 `/www/wwwroot/music.xyspace.asia/source/index.html`）。
  - 本地与线上对应的脚本母版：`C:\Users\<user>\trackferry-upgrade\pickup-work\r4-impl\update_source_page.final.py`（里面 `cards` 列表就是 10 个下载卡 `<strong>`/`<small>` 文案的来源，HTML f-string 就是整页骨架与「一～五」章节文案的来源）。
  - 同目录关联脚本（服务器 `$BUILD=/opt/folia/agpl-build-20261225` 下）：
    - `build_source_packages.py`（重打 10 个包并写 `SHA256SUMS.txt`；本地对应 `pickup-work/deploy-stage/server_build_source_packages_latest.py`、`unify_source_packages.py`）；
    - `publish_agpl_round4.sh`（本机 `pickup-work/r4-impl/publish_agpl_round4.sh`，里面 `[5]` 校验段有硬编码断言 `assert '第四轮' in bd.decode('utf-8')` 和写死的 `EXPECTED_HEAD` / grep `90ceb176f…` / `16da9f9…`）；
    - 公网校验脚本 `pickup-work/deploy-stage/verify_source_public.py`（本地另一处 `pickup-work/verify_source_public.py` 同逻辑）：第 47–50 行断言 `'hasFullHead': EXPECTED_HEAD in html`——**要求 `/source/` 页面 HTML 里必须出现完整 40 位 commit 哈希**！
    - 还有 `verify_agpl_final_head.py` 等脚本硬编码了 `CODE_COMMIT = '73b2714fd…'` 和 CSS/DOM 特征字符串（如 `--glass-edge-refract`）。

> **踩坑预警（③ 必看）**：用户要求公开页「不要透露版本、修改过程」，若按草案把页面上的 commit 哈希、轮次、版本号全删掉，直接跑旧的 `verify_source_public.py` 会在第 50 行 `assert ... hasFullHead` 报错失败！**这不是产品 bug，是旧校验脚本口径过期**。实施轮必须同步修改 `verify_source_public.py`：去掉 `hasFullHead` 断言，保留并强化「页面 200 + 标题含拾音 PickUp/源码 + 无 Cannot GET + `SHA256SUMS.txt` 10 行全部公网下载 200 且 sha256 匹配 + 包内 `SOURCE_COMMIT` 与打包时最新 HEAD 一致 + 包内 `frontend-changes.patch` 与 `git diff ec8b699..HEAD` 一致」的检查。同时把 `publish_agpl_round4.sh` 这类一次性脚本里的硬编码 `EXPECTED_HEAD` 和 `assert '第四轮' in bd` 清理掉或更新为新基准（`BUILD_AND_DEPLOY.md` 的 4.2/4.3/4.4 历史构建说明若保留，则 `bd` 里仍含「第四轮」字样不影响，但不要把页面校验挂在过程词上）。

#### ② 当前页面**所有章节与文案逐条摘录 + 分类标注**

以下按线上 HTML 顺序**逐字摘录原文**（仅对纯排版空白折叠，文字一字不改；10 个下载卡的大小和 sha256 前缀随包变化，原文照录当前线上值）。标注分类：
- **[过程/版本暴露]** = 属于「我要改了什么/哪个版本有什么问题/第几轮反馈/bug 修复过程」，按用户要求删；
- **[内部实现/环境暴露]** = 暴露内部目录、容器名、风控/故障过程、回滚指针、账号凭据存储细节等，非公开页必需，删或大幅抽象；
- **[合规必要·保留]** = AGPL §13、许可证、第三方版权声明、获取修改版源码的方法/入口所必需，必须保留；
- **[可简化的概述]** = 改动类别介绍，保留事实但浓缩成简洁分类描述。

**（0）`<title>` 与首屏标题区**
- T0 `<title>`：「拾音 PickUp（基于 Folia 修改版）— 源码提供（AGPL-3.0）」 → **[合规必要·保留]**（可保持，简洁准确）。
- H1：「拾音 PickUp（基于 Folia 修改版）— 修改部分源码获取地址」 → **[合规必要·保留]**（或简化为「基于 Folia 二次开发 · 源码获取」，保留「源码获取」字样）。
- `.sub` 段原文：「AGPL-3.0 §13 本服务 `https://music.xyspace.asia` 基于 AGPL-3.0 项目 **Folia**（上游 `chthollyphile/folia-major`，基线提交 `69dc5296`，版本 `v0.8.3`）修改后运行。本页提供本次修改后的**完整对应源码**（含前端、同源拾音后端、波点/匿名/洛雪 sidecar 胶水代码、compose 覆盖与构建说明），访问无需登录、无需注册、无需额外参数。」 → **主体 [合规必要·保留]**；其中 `版本 v0.8.3 / 基线提交 69dc5296` 属 **[过程/版本暴露]**（上游出处可在许可段保留上游仓库链接，不必写基线版本号）。
- `.note` 获取地址框原文：「获取地址：`https://music.xyspace.asia/source/`（本页）　·　目录直达：`https://music.xyspace.asia/source/files/`　·　校验清单：`SHA256SUMS.txt`　·　前端源码包对应提交：`73b2714fd1f541a7d8e619b08f6f2f6956db2e8a`（分支 `feat/pickup-shell`，包内根目录 `SOURCE_COMMIT`）」 → 前半（获取地址、校验清单）**[合规必要·保留]**；「目录直达 `/source/files/`」（线上实测返回 **403 Forbidden**，nginx 没开 autoindex，页面上放一个点开 403 的链接本身就是坏的）属 **[无效/内部]** 应删；完整 commit 哈希 + 分支名属 **[过程/版本暴露]**（放包内 `SOURCE_COMMIT` 即可，页面不必写）。

**（1）`<h2>一、直接下载（完整对应源码与说明）</h2>` —— 10 个下载卡片**（链接与下载入口 **[合规必要·保留]**，描述文字需去过程/内部路径）

| # | 文件名（链接不变） | 当前 `<small>` 描述原文（逐字摘录） | 标注 |
|---|---|---|---|
| 1 | `frontend-source.tar.gz` | 拾音 PickUp 前端完整对应源码（提交 73b2714fd，分支 feat/pickup-shell；前端产品代码提交 2d4e9f3，含第二至四轮用户反馈修正全部改动：第四轮根因 A/B 修复、分层玻璃 A 档、双 deck 切歌内核与「正在切换」提示、歌词偏移三档菜单、来源可点与播放页收起；精确完整提交哈希见包内 SOURCE_COMMIT）：含新壳 src/components/pickup/*、Folia classic 歌词层原样复用、index.html、bootstrap.tsx、vite.config.ts、pickupPrecachePlugin.mjs、deploy/sidecar-bodian/ 与同源后端 /api/pickup/*（deploy/docker/backend/）；不含 node_modules 与 dist。 | 链接 **[合规必要]**；`提交 73b2714fd…前端产品代码提交 2d4e9f3…第二至四轮用户反馈…根因 A/B 修复…` 是 **[过程/版本暴露]**，删；目录列举可简化为一句「前端完整源码（含页面界面、沉浸歌词适配与同源接口代码）」。 |
| 2 | `frontend-changes.patch` | 相对基线提交 ec8b699（上游 69dc5296 + 自部署最小基线）的统一 diff（至 73b2714fd，含前端与后端/sidecar/巡检脚本全部修改与新增文件，可用 git apply 应用）。 | **[过程/版本暴露]** 基线 hash `ec8b699` 可去掉，改为「相对上游源码的统一补丁（`git apply` 可应用，含前端与服务端改动）」（**[合规必要]** 的补丁文件本身保留）。 |
| 3 | `backend-pickup-source.tar.gz` | 线上实际运行的后端目录 /opt/folia/pickup-backend/（server.mjs + pickup/{routes,catalog,search,playback,upstream,util}.mjs）、/opt/folia/pickup-sanitize/pickup-log-sanitize.mjs，以及 /opt/folia/scripts/source-health/ 巡检探针与 cron 脚本（提交 5620d2b6b），与线上 bind mount 逐字节一致。 | 内部路径 `/opt/folia/...`、提交号 `5620d2b6b` 属 **[内部实现/版本暴露]**；保留「服务端源码与部署脚本（对应当前线上运行版本）」即可（AGPL 对应源码 **保留**）。 |
| 4 | `sidecar-bodian.tar.gz` | 波点音乐 sidecar 无状态版（2026-12-25 重打）：server.mjs（按 X-Bodian-Session 请求级无状态转发，扫码确认后 20 秒清空内存回执，零文件写入）、web.mjs（凭据只读写浏览器 localStorage）、lib/core.mjs、Dockerfile、package.json / package-lock.json、bodian-music-api 的 LICENSE / NOTICE。 | `2026-12-25 重打`、`X-Bodian-Session`、`20 秒清空内存回执` 属 **[过程/内部实现暴露]**；改为「波点音源接入服务源码及第三方依赖许可证文件（含构建文件）」。 |
| 5 | `licenses-and-notices.tar.gz` | 许可证与清单合集：LX sidecar 的 NOTICE.md 与 scripts-manifest.json 原件副本、bodian-music-api 的 LICENSE / NOTICE，以及构建与部署说明。 | **[合规必要·保留]**（第三方版权与许可声明合集，只把内部 `LX sidecar` 写法统一为「洛雪音源接入」也可，纯文字润色即可）。 |
| 6 | `compose-overrides.tar.gz` | 服务器实际使用的全部 compose 编排与覆盖文件（含新增 compose.pickup.yaml：挂载拾音后端、波点无状态与空只读 /srv/state 顶掉命名卷、sidecar 日志脱敏 --import 启动），以及 pickup-log-sanitize.mjs；已剔除 .env 与所有密钥。 | `/srv/state` 顶卷、`--import` 启动细节属 **[内部实现]**；改为「Docker Compose 编排与配置文件（已移除环境变量与密钥）」。 |
| 7 | `sidecar-anonymous.tar.gz` | 公共聚合 + 匿名兜底 sidecar（上游公共接口，不含账号凭据；2026-12-25 音源处置版：试听不短路 qijieya 320k 完整曲兜底、no-audio 归一 not-playable）。 | 日期、`qijieya 320k`、`no-audio 归一` 属 **[过程/版本/音源细节暴露]**；且用户明确说音源不要写太多就写「第三方聚合音源」→ 改为「聚合音源服务源码」。 |
| 8 | `sidecar-lx-api.tar.gz` | 洛雪（LX Music）自定义源聚合 sidecar 胶水代码、NOTICE.md 与 scripts-manifest.json（2026-12-25 音源处置版：进程护栏、updateAlert 幂等、本家 nativeId 直取、时长硬门槛、7 个脚本移出竞速但保留清单；不含第三方 LX 脚本本体）。 | `7 个脚本移出竞速` 是典型「音源出了什么问题我怎么修的」→ **[过程暴露] 删**；保留「音源接入胶水代码与第三方脚本清单说明（含第三方脚本哈希清单，不含脚本本体）」。 |
| 9 | `third-party-bodian-music-api.tar.gz` | 第三方依赖 bodian-music-api 的 LICENSE / NOTICE 与声明文件（AGPL-3.0，随包原样分发）。 | **[合规必要·保留]**（许可证原文正确，无需删，可微精简）。 |
| 10 | `BUILD_AND_DEPLOY.md` | 构建与部署说明文档（Markdown 直接可读）：前端 npm ci && npm run build、sidecar docker build、原地原子覆盖 dist 注意事项、compose 更新命令与 gateway 内 nginx reload 收尾。 | 构建部署说明本身 **[合规必要]**（帮助获得源码者构建修改版）；描述可简化为「构建与部署说明（Markdown 格式，亦附于各源码包根目录）」。 |

**（2）`<h2>二、逐项列出：本次修改了什么</h2>` —— 全文整章几乎全是过程/版本暴露**

逐条摘录（该章共 7 个小节标题 + 22 条 `<li>`）：

- `1）前端新壳「拾音 PickUp」（分支 feat/pickup-shell，提交序列 ec8b699 → 09daae3 → 73b0799 → 25bd8ae → 837163a → 4dafad9 → c35299d → ef5153a → 95ef603 → 8047ffb → 6a21b4a → 3cf569f → 0e751c3 → c359cac → 92c51f0 → 15829a1 → ef29677 → a0595b9 → 16da9f9 → 2227a84 → eaa43a4 → e1bd5c1 → 2d4e9f3 → 90ceb176f → 5620d2b6b → 73b2714fd）` → **[过程/版本暴露] 整串删**（26 个提交 hash 串是公开页最扎眼的过程信息）。
  - li 1：`index.html / vite.config.ts：标题改为「拾音 PickUp · 静听此刻」，去除旧 aistudiocdn importmap；PWA precache 经 dev/build/pickupPrecachePlugin.mjs 按入口依赖闭包裁剪（由旧 275 条缩减至 128 条（含拾音 favicon/PWA 图标），体积约 9.5 MB）；navigateFallbackDenylist 保留 /source/，AGPL 页面由宝塔 nginx 直接应答。` → **[过程/版本暴露 + 内部细节]**（`由旧 275 条缩减至 128 条`、`去除旧 importmap`、`宝塔 nginx` 都是改造过程对比），删细节、留分类概述「界面标题、图标与离线缓存策略适配」。
  - li 2：`src/components/pickup/*：常规在线音乐播放器界面（首页推荐/榜单/新歌、聚合搜索与歌单搜索、歌单详情、我的、底部悬浮液态玻璃胶囊 Dock、普通播放页、登录弹窗）；ImmersiveClassicPage.tsx 原样挂载 Folia 官方 VisualizerRenderer 的 classic 全屏沉浸动态歌词层，歌词解析复用 parserCore。` → **[可简化的概述]**，这是用户要的「做了哪些改动」分类说明（注意把「首页推荐」改成「首页榜单/新歌等内容」，避免「推荐」字样？——注意：「界面不出现精选/推荐/公共聚合/兜底」约束针对的是**产品界面 UI**，`/source/` 是公开合规说明页，但仍可顺手写成「首页内容、榜单与新歌」更干净）。保留并浓缩。
  - li 3：`pickupAudioEngine.ts / pickupBridge.ts：新壳使用独立 <audio data-pickup-audio="main"> 播放同源流，pickupBridge 只读该 audio 的 currentTime 驱动歌词，不自建计时器、不改 Folia 歌词渲染器；同步 usePlaybackStore.playerState 供系统媒体会话；URL 支持 ?legacy=1 临时查看 Folia 原界面（对比排障用）。` → 后半 `?legacy=1 临时查看 Folia 原界面（对比排障用）` 属 **[内部排障入口暴露]**，删；前半浓缩为「音频播放与逐词歌词时钟接入、媒体会话同步」。
  - li 4：`useAccountReads.ts / omni.ts / usePlaybackInteractionBridge.ts：在拾音新壳模式下短路 Folia 旧账户自动读取与旧交互桥接（避免外部 web.mjs 或旧 transport 把本地 cookie 拼进 ?cookie= URL）。` → `短路旧桥接、避免 cookie 拼进 URL` 是 **[内部 bug 暴露]**，改为「账号登录态读取与交互桥接适配」。
- `2）同源后端 /api/pickup/*（挂在原 Folia backend 容器内，不新增大内存服务）`
  - li 1：`源码位于 deploy/docker/backend/server.mjs 与 deploy/docker/backend/pickup/*.mjs，线上通过只读 bind 挂载自 /opt/folia/pickup-backend/（backend-pickup-source.tar.gz 与线上实际文件一致）。` → `/opt/folia/...` **[内部路径]**，删。
  - li 2：`提供：首页内容归属与整栏回退（未登录全部走网易云公共接口）、聚合搜索去重（键「歌名+歌手+时长±2s」，同名不同版本各自保留、优先原唱，显示来源平台标签）、四段取流并发竞速（VIP/受限曲只走账号权益分支，无权益明确返回 subscription-required，不换歌、不用翻唱顶替，并拦截低码率试听片段冒充完整曲）、扫码登录轮询、歌词（yrc/lrc + AMLL 无凭据兜底）、AES-256-GCM 短票据同源音频流代理（透传 Range）。` → 「四段取流…subscription-required…拦截低码率试听…VIP/受限曲…」是 **[音源策略与问题暴露]**，用户明确要求音源不要写太多，整段浓缩成一句「提供搜索、歌单、歌词、账号扫码登录与音频流转发接口，音源采用第三方聚合音源」。「AES-256-GCM 短票据」属内部实现细节，可省。
- `3）波点凭据按浏览器隔离与日志脱敏（2026-12-25 整改）` → 标题 `[过程暴露]（2026-12-25 整改）` 删日期
  - li 1：`波点改为无状态：旧版「服务器全局单账号 session.json」已废弃并安全删除（未进任何备份）。新版 server.mjs 每次请求从 X-Bodian-Session 头构造临时会话对象，请求结束即释放；/srv/state 以宿主机空目录只读挂载顶掉原命名卷，容器根文件系统 read_only: true，无任何可写持久路径。` → **典型「哪个版本有什么问题（旧版全局单账号 session.json 已废弃并安全删除）」+ 内部路径**，用户点名不要写这种！改为「账号登录会话按浏览器隔离处理，服务端不持久化保存个人登录凭据」或并入权限与隐私小节一句带过。
  - li 2：`扫码会话隔离：扫码二维码未确认阶段的句柄在内存 Map 中按浏览器 clientId 隔离（TTL 10 分钟）；扫码确认拿到 uid/token 后立即通过 HTTP 响应交给发起浏览器写入 localStorage，服务端内存回执 20 秒后自动覆空删除。波点短期直链缓存键混入 sha256(uid:token)，不同账号不会命中彼此的会员直链。` → **[内部实现细节]**，精简为「扫码登录凭据由用户本机浏览器保存」。
  - li 3：`sidecar 日志脱敏：pickup-sanitize/pickup-log-sanitize.mjs 通过 node --import 只读挂载预加载到 kugou / netease / qq / bodian sidecar，包装 stdout/stderr 写流，把 cookie=、token=、MUSIC_U=、qqmusic_session= 等参数值替换为 <redacted>。宝塔 /api/pickup/ 配置 access_log off 与 proxy_cache off。` → 具体 cookie 参数名列表属 **[内部细节]**，可极简为「服务日志对登录凭据字段做脱敏处理」（这其实是正面的隐私声明，值得留一句，但不用列参数名）。
- `4）部署编排与 Nginx 缓存策略`
  - li 1：`新增 compose.pickup.yaml（追加在原 6 个 compose 文件之后）：只重建 backend、bodian-api、kugou-api、netease-api、qq-api 五个容器，不新增常驻容器，不重启 Docker。` → **[内部运维过程]**，删（compose 文件本身在下载区提供即可）。
  - li 2：`宝塔 vhost：/assets 使用 Cache-Control: public, max-age=31536000, immutable；index.html、sw.js 使用 no-cache；runtime-config.js 由 gateway 动态生成保持不缓存。` → **[内部运维配置]**，删（源码里已含部署说明文档）。
- `5）第三轮用户反馈 15 条修正与 5 项取舍（提交 16da9f9）` → **[过程/版本暴露] 标题整删**（`第三轮用户反馈 15 条`、`5 项取舍`、`提交 16da9f9`）
  - li 1：`首屏与首页：#app-splash 升级为品牌开场页（字标 clamp(44px,6.2vw,86px)、声波环持续动效、首帧跟随明暗主题、最短停留 580ms、480ms PPT 式 transform/opacity 汇聚退场），删除首页顶部 .pk-hero-cover 大 banner，站名只出现一次。` → 删「第三轮…删除 banner…580ms」过程参数，浓缩为「新增品牌开场画面，界面支持明暗双主题」。
  - li 2：`波点歌单同步三处缺陷修复：侧车 /login/status 改用 userCreate 真实鉴权（不再用免登录的 fond 造成假阳性），-101 统一透传为 session-expired（前端直连 /bodian/* 读取，不被 backend 吞成空数组），扫码 deviceId 与业务请求保持一致；真实账号扫码复测需用户本人操作。` → **用户最烦的典型段落！**「三处缺陷修复」「假阳性」「-101」「被 backend 吞成空数组」「需用户本人操作」全是暴露内部 bug 与用户协作过程的文案 → **整段删**（功能层面归入「支持多平台账号扫码登录与歌单同步」一句即可）。
  - li 3：`交互与面板：「我喜欢的音乐」进入专用 focusLiked 视图（不再整页抬高）且 ?page=library&liked=1 刷新可还原；音源标注统一为「聚合通道」；沉浸调节面板宽 300px、字号四档（0.85/1.0/1.15/1.3）不竖排；登录窗 460px 宽并保留「登录状态只保存此设备浏览器 凭据仅在内存短暂过手、即转即丢」提示；左下角 AGPL 备注缩至 10px。` → 「不再整页抬高」「不竖排」是修 bug 过程描述，删；浓缩为「音乐库与收藏页、登录弹窗及歌词调节面板」。
  - li 4：`歌词时间偏移（±5s、0.1s 步进、一键归零、本机持久化）：在 pickupAudioEngine.ts 统一 lyricTime 与 pickupBridge.ts 逐句命中两处共用同一已平移时间轴，不改 Line/Word 原始时间戳、不动音频时钟。` → 浓缩为「歌词时间偏移微调功能」。
  - li 5：`播放页歌词支持滚轮上下浏览（passive:false wheel 监听 + manualOffsetPx，2.6s 无操作或点「回到当前行」恢复跟随）；歌手与专辑可点击进筛选列表（专辑有 albumId 直接跳已有详情）；搜索栏支持「搜歌手」标签；液态玻璃 token 加强（blur 28px / saturate 170%）。` → 浓缩为「播放页歌词滚轮浏览、歌手与专辑筛选跳转、歌手搜索、液态玻璃视觉样式」。
- `6）第四轮用户反馈 9 条 + 6 项取舍（提交 eaa43a4、e1bd5c1、2d4e9f3，说明提交 90ceb176f）` → **[过程/版本暴露] 标题整删**
  - li 1（根因 A/B 修复：`删掉 .pk-root button 的高 specificity 重置…--glass-sheen 改为 background-color + background-image 两层合法声明，不再嵌套进另一个渐变`）→ **[典型 bug 过程暴露] 删**。
  - li 2（① 分层玻璃 A 明显档：具体 CSS 变量名、`pkOrbFloatA/B/C`、`.72→.60`）→ **[过程/参数细节] 删**，并入「液态玻璃质感与明暗双主题界面样式」。
  - li 3（② 切歌内核方向一：双 `<audio>` deck、`data-pickup-audio` 属性名、`pendingSwitch` 状态名、「失败时旧曲继续播不静默换歌」）→ 浓缩为「切歌平滑过渡与预加载」。
  - li 4（②「正在切换」提示 Q2=A：`Dock .pk-bb-artist` 临时替换、断言点 `data-pk-switching-hint`）→ 「Q2=A」「断言点」是内部验收黑话 → **删**，并入「切歌过渡」概述。
  - li 5（③④⑤⑦⑧ 快改：`AGPL 上移 4px（桌面 gap 4px/移动 6px）`、去 I 徽标等）→ **纯过程，删**。
  - li 6（⑥ 歌词偏移菜单细节）→ 已在功能概述覆盖，删重复。
  - li 7（⑨ 来源可点 + 收起 + 悬停 `Q3=A`、`translate3d(0,6%,0) scale(.99)`）→ 浓缩为「播放来源、歌手与专辑跳转及页面过渡动画」。
- `7）未登录音源处置（提交 5620d2b6b，后端 / sidecar / 巡检脚本，前端 src/ 未改）` → **[音源问题过程暴露] 整节按用户要求删除**（用户原话：「音源问题不要写太多，就写『第三方聚合音源』」）。逐条摘录备查：
  - `酷狗 20028 归类 upstream-blocked 不误报需登录；kugou-public 默认摘除，环境变量 PICKUP_KUGOU_PUBLIC_ENABLED=true 可恢复；匿名侧 auth-required 归一为 no-url，仅已登录账号会话失效才报需登录。`
  - `酷狗搜索名补 Suffix；洛雪 mapping.mjs 透传本家 songmid/hash、时长差硬门槛；搜索严格版本词与短版/非原版降权；匿名 aggregate.mjs 试听不短路 qijieya 320k 兜底。`
  - `lx-api 进程护栏（未捕获异常不退出）；7 个半残/死脚本移出竞速位但保留清单；source-health/ 巡检探针与服务器 crontab（每日 05:30 轻量 / 每周一 05:30 全量，一次性容器，不 exec 生产容器）。`
  - `仅重建 backend / anonymous-api / lx-api 三个容器，未改 /opt/folia/dist；固定 5 首未登录原唱完整曲浏览器真实播放 2/5→5/5，0 误报需登录。`
  → 这 4 条全是「哪个音源出了 20028/403/死脚本问题、我调了哪几个参数、重跑哪 3 个容器、5 首成功率从 2/5 变 5/5」，**100% 属于用户点名删除的内容**。音源在公开页只写一句「音频播放使用第三方聚合音源」。

**（3）`<h2>三、SHA256 校验清单</h2>`**
- 表头 `文件字节数 / SHA-256`，10 行文件大小与完整 sha256 哈希（如 `frontend-source.tar.gz | 49,151,485 | da4b95050e79…`）。
- → **[合规必要·保留]**。让用户能校验下载的对应源码未被篡改，正是 AGPL「对应源码」可信分发的一部分；保留文件名、大小、SHA-256 表和 `SHA256SUMS.txt` 链接，完全不含版本叙述与个人信息。

**（4）`<h2>四、自行构建与部署</h2>`**
- 正文：「详细命令与注意事项请直接阅读 BUILD_AND_DEPLOY.md（已同时放入每个源码压缩包根目录）。要点：
  - 前端：解压 frontend-source.tar.gz 后执行 npm ci && npm run build（Node 20+）。
  - 覆盖 /opt/folia/dist 时保持目录 inode 不变（目录 bind 挂载），先放新 hash assets、再原子替换顶层文件、最后替换 sw.js 和 index.html；回滚备份在服务器 /opt/folia/backup-pre-pickup-*（路径记录于 /opt/folia/.pickup-backup-round3-current 等指针文件）。
  - 后端 / sidecar 重建后须执行 docker exec folia-gateway-1 nginx -c /tmp/nginx.conf -s reload（让 gateway 内 nginx 重新解析容器新 IP，无需重启任何容器）。」
- 标注：
  - 「阅读 BUILD_AND_DEPLOY.md」与「`npm ci && npm run build`（Node 20+）」→ **[合规必要·保留/可简化]**（AGPL §6/§13 要求提供安装运行修改版所需的信息，给出构建文档入口与基本构建命令即可）。
  - 「覆盖 `/opt/folia/dist` 保持目录 inode 不变…回滚备份在 `/opt/folia/backup-pre-pickup-*`（路径记录于 `/opt/folia/.pickup-backup-round3-current` 等指针文件）」「`docker exec folia-gateway-1 nginx -c /tmp/nginx.conf -s reload`」→ **纯本站运维内部信息 + 服务器目录/容器名暴露 + `backup-round3` 轮次痕迹**，**公开页删掉，放进 `BUILD_AND_DEPLOY.md` 里即可**（甚至 `BUILD_AND_DEPLOY.md` 也可以把这些内部运维提示写成通用的 `docker compose up -d --build` / 反向代理 reload 说明，更干净——这一项写进方案供拍板，不强改包内文档正文）。

**（5）`<h2>五、许可证与版权声明</h2>`**
- 原文 5 条：
  1. 「Folia 上游以 GNU Affero General Public License v3.0（AGPL-3.0） 授权；本修改版（前端、后端胶水、波点/匿名/LX sidecar 胶水与编排脚本）同样以 AGPL-3.0 授权。上游 LICENSE 全文与 public/licenses/ 随 frontend-source.tar.gz 原样保留。」 → **[合规必要·保留]**。注：经核查仓库 `public/licenses/` 下只有 `tune` 子目录（`ls public/licenses` = `['tune']`），上游 `LICENSE` 全文在仓库根目录 `LICENSE` 中随包保留；这句里的「`public/licenses/`」表述不够准，建议改成「上游根目录 LICENSE 全文随源码包原样保留」，更严谨。
  2. 「依据 AGPL-3.0 第 13 条，所有通过网络与修改版交互的用户均可通过本页面获得对应源码。」 → **[合规必要·保留]**。
  3. 「第三方组件许可：bodian-music-api（Mintcolour）为 AGPL-3.0，其 LICENSE 与 NOTICE 随波点源码包与 licenses-and-notices.tar.gz 原样分发。」 → **[合规必要·保留]**（**此处的 `AGPL-3.0` 是实测正确的**！见下方许可证勘误）。
  4. 「第三方 LX 自定义源脚本：lx-api/scripts/ 下第三方脚本由各自作者发布（名称、版本、作者、sha256 见 scripts-manifest.json），不属于本项目源码，不随本页分发；仅记录哈希与来源供核验。」 → **[合规必要·保留]**（第三方非本项目代码的版权归属与不分发声明，属于版权合规必要说明，可微精简措辞，不涉及「修复/版本问题」）。
  5. 「本页所列改动不删除或修改任何上游许可证声明。」 → **[合规必要·保留]**（或并入第 1 句「未修改上游许可证声明」）。
- 页脚 `<footer>` 原文：「本页为静态说明页，由宝塔 nginx 直接从 /www/wwwroot/music.xyspace.asia/source/ 提供。更新日期：2026-12-25（第四轮用户反馈 9 条 + 6 项取舍同步至 2d4e9f3：根因 A/B 修复、分层玻璃 A 档、双 deck 切歌内核与「正在切换」提示、歌词偏移三档菜单、来源可点与播放页收起 6%+淡出 220ms、列表文案与沉浸按钮去 I 徽标、AGPL 上移 4px；未登录音源处置同步至 5620d2b6b；全部源码包统一按最新 HEAD 73b2714fd 重打，前端/后端/sidecar 同一提交对应）。」 → 服务器路径 `/www/wwwroot/...`、四轮反馈流水账、多个 commit hash → **[内部环境/过程/版本暴露] 全删**；页脚只留一句简洁版权许可说明（甚至不需要日期或更新日志，按用户「不出现修改过程」的意思，连「更新日期 + 第四轮…」一起删）。

#### ③ 重要许可证勘误（实施前必须知悉，不能写错）

- 事项简报里写：「Folia 为 AGPL-3.0（改动需保留说明并挂修改版源码获取途径），**bodian-music-api 为 MIT**（需保留版权头）」。
- 本轮实测本机两处 `node_modules/bodian-music-api/package.json`（`agpl-work/dl/x/` 与仓库 `node_modules/`，均为 **0.1.2**）：
  - `license` 字段 = **`"AGPL-3.0"`**；
  - 同目录 `LICENSE` 文件首行 = **`GNU AFFERO GENERAL PUBLIC LICENSE Version 3`**（全文 AGPLv3）；
  - `NOTICE` 文件写明：`Extracted from Mintcolour/folia-major, commit 742ae4c… Source: https://github.com/Mintcolour/folia-major Original project: https://github.com/chthollyphile/folia-major License: GNU Affero General Public License, version 3`；
  - 我们自写的 `deploy/sidecar-bodian/package.json` 里 `"license": "AGPL-3.0"`，`deploy/sidecar-bodian/LICENSE` 也是 AGPLv3 全文。
  - （注：检索 `MIT` 在 `package-lock.json` 中出现 22 次是其他间接依赖如 `debug`/`ms` 等 npm 包的许可证字段，不是 `bodian-music-api` 本身。）
- **结论**：`/source/` 当前页面写「bodian-music-api 为 AGPL-3.0」**是对的**，简报里的「MIT」是早期资料笔误。**改写草案绝不能写 MIT**，仍按 AGPL-3.0 写。此项放进待拍板清单请用户确认知悉（避免后续记忆库同步时又把 MIT 写回文案）。

#### ④ 改写后的 `/source/` 页面文案全文草案（推荐稿）

> 设计目标：简洁克制、面向访问者与源码获取者；只讲「这是基于 Folia 的二次开发站点、做了哪几类改动、音源来自第三方聚合音源、许可与怎么拿源码怎么构建」；**不含任何版本号（`v0.8.3`、轮次）、不含完整/短 commit 哈希、不含「修复了什么 bug / 原版有什么问题 / 第几轮反馈 / 取舍」、不含服务器内部路径与容器名、不含任何用户个人信息**。AGPL §13 的「提供修改版完整对应源码 + 获取地址 + 无需登录 + 许可与第三方版权」全部保留。

HTML 结构与文案全文如下（可直接替换 `update_source_page.py` 的模板部分；10 个下载链接 `href` 与文件名保持不变，描述文字用下面简化版，`大小` 与 `sha256` 由脚本从 `SHA256SUMS.txt` 动态填入，不手写）：

```text
页面标题（<title> 与 <h1>）：
<title>拾音 PickUp — 基于 Folia 二次开发的源码与许可说明</title>
<h1>拾音 PickUp — 基于 Folia 二次开发</h1>

顶部简介（<p class="sub">）：
本站（https://music.xyspace.asia）是在开源音乐播放器 Folia 基础上进行二次开发的在线音乐站点。
Folia 上游项目：https://github.com/chthollyphile/folia-major （采用 GNU Affero General Public License v3.0，即 AGPL-3.0 授权）。
根据 AGPL-3.0 第 13 条，凡通过网络与本修改版交互的用户，均可通过本页面免费获取当前线上运行的修改版完整对应源码，无需登录、无需注册。
页面提供完整对应源码压缩包、统一补丁文件与 SHA-256 校验清单。

下载区标题（<h2>一、修改版源码下载</h2>）：
说明一句话（可选，放在下载列表上方，简短一行）：
以下为本站当前运行版本的完整对应源码与补丁文件，可全部下载核对；SHA-256 校验值见页面底部清单及 SHA256SUMS.txt。
下载直达链接与简化后的卡片描述（<a href="/source/files/..." download>）：
1. frontend-source.tar.gz
   描述：前端完整对应源码（含二次开发界面、播放与歌词适配、同源接口代码与部署脚本），不含 node_modules 与构建产物 dist。
2. frontend-changes.patch
   描述：相对 Folia 上游基线的统一代码补丁（含前端与服务端改动，可用 git apply 应用）。
3. backend-pickup-source.tar.gz
   描述：本站同源后端接口与部署辅助脚本源码（与线上运行的服务端代码对应）。
4. sidecar-bodian.tar.gz
   描述：波点音源接入服务源码与构建配置，附其依赖 bodian-music-api 的 LICENSE 与 NOTICE。
5. sidecar-anonymous.tar.gz
   描述：第三方聚合音源接入服务源码与构建配置。
6. sidecar-lx-api.tar.gz
   描述：洛雪自定义源接入胶水代码、NOTICE.md 与第三方脚本哈希清单 scripts-manifest.json（不含第三方脚本本体）。
7. compose-overrides.tar.gz
   描述：服务编排配置（Docker Compose 文件），已移除 .env 与密钥。
8. licenses-and-notices.tar.gz
   描述：第三方组件许可证与版权声明合集（LICENSE、NOTICE 与脚本清单），以及构建与部署说明。
9. third-party-bodian-music-api.tar.gz
   描述：第三方依赖 bodian-music-api 原样分发的源码包、LICENSE 与 NOTICE（AGPL-3.0）。
10. BUILD_AND_DEPLOY.md
    描述：构建与部署说明文档（Markdown 格式，同时附于各源码压缩包根目录）。
（每张卡第三行仍由脚本自动生成：<small>大小 {size} · sha256 <code>{sha前16位}…</code></small>，只写哈希不泄露任何过程。）

改动概述标题（<h2>二、主要改动概述</h2>）：
导语：在保留 Folia 经典动态歌词渲染核心的基础上，本站主要做了以下二次开发：
<ul>
  <li>界面与交互：重做为常规在线音乐播放器界面，包括首页内容、歌单广场、排行榜、搜索（支持歌曲、歌手、专辑、歌单）、音乐库与收藏、底部悬浮播放栏、普通播放页与沉浸歌词全屏切换。</li>
  <li>视觉与主题：采用液态玻璃风格与浅色 / 深色双主题，重绘品牌图标、网站标题与首屏品牌开场画面，界面配色以黑白灰为主并跟随封面色调。</li>
  <li>播放与歌词：接入同源音频流播放与逐词歌词同步，支持切歌平滑过渡与预加载、歌词滚轮浏览、歌词时间偏移微调、沉浸歌词常用参数调节（对齐、字号、字体等）与来源跳转。</li>
  <li>账号与数据：支持平台账号扫码登录与本机浏览器内保存登录状态，支持歌单同步与收藏；服务端日志对登录凭据字段做脱敏处理，不持久化保存用户登录凭据。</li>
  <li>音源说明：音频播放使用第三方聚合音源。</li>
</ul>

SHA256 校验清单标题（<h2>三、文件 SHA-256 校验</h2>）：
<p>也可直接下载 <a href="/source/files/SHA256SUMS.txt">SHA256SUMS.txt</a> 校验文件完整性。</p>
表格三列：文件名 | 字节数 | SHA-256
（由脚本按现有 sums 循环生成全部 10 行，保持现有 <code> 格式；不含任何描述性过程文字。）

自行构建标题（<h2>四、自行构建</h2>）：
<p>完整构建与运行说明见 <a href="/source/files/BUILD_AND_DEPLOY.md">BUILD_AND_DEPLOY.md</a>（已放入每个源码包根目录）。基本前端构建步骤：解压 frontend-source.tar.gz 后，在 Node.js 20 或更高版本环境下执行 <code>npm ci && npm run build</code>。</p>

许可证与版权声明标题（<h2>五、许可证与版权声明</h2>）：
<ul>
  <li>Folia 上游以 GNU Affero General Public License v3.0（AGPL-3.0）授权；本站基于 Folia 的修改版（含前端、服务端接入代码、音源接入胶水与部署编排脚本）同样以 AGPL-3.0 授权。上游根目录 LICENSE 全文随 frontend-source.tar.gz 原样保留，未删除或修改任何上游许可证声明。</li>
  <li>依据 AGPL-3.0 第 13 条，所有通过网络与修改版交互的用户均可通过本页面（https://music.xyspace.asia/source/）获得当前运行的修改版对应源码；包内根目录的 SOURCE_COMMIT 文件记录了打包对应的源码版本标识。</li>
  <li>第三方组件许可：bodian-music-api（来源 Mintcolour/folia-major）以 AGPL-3.0 授权，其 LICENSE 与 NOTICE 随波点源码包、third-party-bodian-music-api.tar.gz 与 licenses-and-notices.tar.gz 原样分发。</li>
  <li>第三方自定义源脚本：洛雪自定义源脚本由各第三方作者发布并保留其各自权利（名称、版本、作者与 sha256 记录于 scripts-manifest.json）。这些脚本不属于 Folia 或其修改版的组成部分，本页仅提供其哈希与来源清单供核验，不分发脚本本体。</li>
</ul>

页脚（<footer>）：
<p>拾音 PickUp · 基于 Folia（AGPL-3.0）二次开发 · 修改版源码获取：https://music.xyspace.asia/source/</p>
```

**草案自检清单（对应用户原话与硬约束）**：
- ✅ 没有「第几轮」「反馈」「根因 A/B」「Q1=A」「修复」「缺陷」「20028」「-101」「假阳性」「死脚本」「重打」「对比排障」等任何过程/版本暴露措辞。
- ✅ 没有任何版本号（去掉了 `v0.8.3`、基线 `69dc5296`）和 commit 哈希；`SOURCE_COMMIT` 文件仍在包内根目录且页面只提了一句「包内 SOURCE_COMMIT 文件记录打包对应标识」（**Q3 拍板项：如果连这句话都不提 commit 标识，可进一步简化成「本页所有源码包均对应当前线上运行版本」——推荐这种最干净写法，页面 100% 无 commit/版本概念，仅包内 `SOURCE_COMMIT` 与 `SHA256SUMS.txt` 保留精确追踪**，已在 Q3 作为默认推荐）。
- ✅ 音源说明严格只有「音频播放使用第三方聚合音源」一句（下载卡中必要的 sidecar 源码包名称与用途保留「音源接入服务源码」，不展开任何问题或规则）。
- ✅ 不含服务器路径（`/opt/...`、`/www/...`）、不含 Docker 容器名、不含用户姓名/账号/昵称/扫码信息。
- ✅ AGPL §13 必需项齐全：修改版对应源码下载入口（10 个链接原样可下）、无需登录说明、上游出处链接、许可证（AGPL-3.0）、第三方版权与 LICENSE/NOTICE、如何获取与构建（`BUILD_AND_DEPLOY.md` + `npm ci && npm run build`）。
- ⚠️ **包内 `BUILD_AND_DEPLOY.md` 顺带建议**：当前 `deploy/agpl/BUILD_AND_DEPLOY.md`（仓库内文件）第 87–136 行也有 `## 4.1 第二轮用户反馈修正要点`、`## 4.2 第三轮用户反馈修正要点`、`## 4.3 第四轮用户反馈 9 条 + 6 项取舍`、`## 4.4 未登录音源处置` 等过程记录，且页面「四、自行构建」链接到了它。**用户说的是「不要在公开页面里描述…」，网页本身按上面草案已经干净；`BUILD_AND_DEPLOY.md` 是下载文档不是网页**。建议默认**只重写网页 HTML，不动 `BUILD_AND_DEPLOY.md` 正文**（它是给拿到源码的人看的技术部署手册，AGPL 修改说明也允许放在文档里，少动可减少包内 diff 风险）；如果用户希望「下载链接点开的文档也干净」，再拍板把 4.1–4.4 提炼成「二次开发说明」。这一点放入 Q3 选项。

#### ⑤ 实施方案注意点（不在本轮执行）

1. **改哪里**：本地 `deploy/` 下**没有**生成 `/source/index.html` 的脚本（经全仓查找确认，仓库里只有 `deploy/agpl/BUILD_AND_DEPLOY.md` 和 `deploy/scripts/source-health/install-source-health.sh`），HTML 模板在 **`pickup-work/r4-impl/update_source_page.final.py`**（本机工作脚本），服务器上运行时位于 `/opt/folia/agpl-build-20261225/update_source_page.py` 与 `/www/wwwroot/music.xyspace.asia/source/index.html`。
   - 建议实施轮：① 在仓库里新建一份受版本控制的生成脚本副本（例如 `deploy/agpl/build_source_page.py`），把上面草案模板写进去（去环境耦合，输入 `BUILD` 与 `SRC` 目录路径），避免以后每次从 `pickup-work` 临时拷脚本、HTML 模板进不了 git 导致「AGPL 源码包里没有生成该公开页的脚本」。这属于合规加分项，工作量 +15 分钟。
   - ② 部署时先备份现有 `/source/index.html` 与 `/opt/folia/agpl-build-20261225/update_source_page.py` 到带时间戳的备份目录（沿用第四轮备份习惯，但页面文案绝不写这些备份路径）。
   - ③ 如果只是第 ③ 条文案上线（还没重新 build 前端），下载包内容本身已经是 `73b2714fd` 对应源码、页面声明「当前运行的修改版对应源码」仍然成立——**纯改 `/source/` HTML 不需要重打 10 个源码包**！只要包里的源码和线上正在跑的 `dist`/后端是一致的，`SHA256SUMS.txt` 不用变、包内容不用重打，只换 `index.html` 和更新 `update_source_page.py` 脚本即可，公网校验 10 个包 200 + SHA256 匹配。
   - 若与其他改了前端代码的批次合并一次部署，则按正常流程用最新 HEAD 重打源码包（`SOURCE_COMMIT`、patch、sha256 全部刷新），再运行新版 `update_source_page.py` 生成新文案页面。
2. **校验脚本同步改**：把 `verify_source_public.py` 的 `hasFullHead` 断言从 `assert` 中拿掉（页面不含 commit hash 后才不会误报）；保留 `10 行 SHA256SUMS.txt 公网逐个下载 sha256 匹配`、`包内 SOURCE_COMMIT == 新 HEAD`、`包内无 .env 无 node_modules 无 dist`、新增 `页面 HTML 不含「第三轮」「第四轮」「根因」「修复」「v0.8.3」「/opt/folia」「/www/wwwroot」` 的正向合规断言。

#### ⑥ 影响面、工作量与风险

- **影响面**：只影响公开静态页 `https://music.xyspace.asia/source/` 的 HTML（与可选的生成脚本归档），不影响 `dist`、不影响播放功能、不需要 `nginx -s reload`（纯静态文件替换，`index.html` 由宝塔直接应答；若有浏览器缓存可加 `Cache-Control` 或让用户强刷，宝塔静态 html 默认无强缓存）。
- **工作量**：
  - 模板改写与本地生成预览（用现有 `SHA256SUMS.txt` 与文件大小本地渲染一次 HTML，核对链接与 sha256 表格完整）= **40–50 分钟**；
  - 上传替换服务器脚本 + 本地静态备份 + 生成上线 + 公网校验脚本改造与运行 = **20–30 分钟**；
  - 合计 **60–80 分钟**（若新增 `deploy/agpl/build_source_page.py` 入库并同步重打 `licenses` 等含该文件的包，则再加 30–40 分钟）。
- **风险**：
  - **误删 AGPL §13 必需声明**：按草案保留了全部下载入口、`SOURCE_COMMIT` 包内文件、许可证、第三方版权与构建说明，风险可控；上线前用「10 个链接逐个公网 HEAD/GET 200 且非 HTML 回退页 + `SHA256SUMS.txt` 10 行匹配」验收。
  - **旧校验脚本因 `hasFullHead` 失败**：上面已给出改法，实施轮必须同步改，不能为了过旧脚本往页面里塞回 commit。
  - **许可证写错成 MIT**：按实测 `AGPL-3.0` 写，严禁按简报笔误写 MIT。

---

### ④ 全站「注释性 / 解释性」文字太多，AI 味太重

#### ① 先划清两条边界（防误删用户自己要求保留的东西）

1. **用户说的「注释性、解释性文字」= 界面里给人看的可见文案，不是代码注释**。本报告主体按界面文案逐屏盘点；源码注释顺带回查见本节末尾「附：源码注释残留报告」（总体健康，没有泛滥，不建议为此动代码）。
2. **三句「用户举例」的真实出处与线上现状（必须用实测纠正，不能照抄直觉）**：

| 用户举例的文案 | 当前线上产品里是否存在 | 证据与精确出处 | 处理原则 |
|---|---|---|---|
| 「登录状态只保存此设备浏览器 凭据仅在内存短暂过手、即转即丢」 | **存在**（登录弹层第 1 步底部） | `LoginModal.tsx:125`（`<p className="pk-privacy-line" data-pk-privacy-note="true">…</p>`），CSS `pickupTheme.css:1319-1330`。首访约 1s 自动弹出的登录窗里实测可见（`r5_probe_out.json → firstVisit.privacyLine` 逐字一致；移动端 390×844 首访同样可见，截图 `shots-mobile/390x844-dark-01-auto-login-modal.png`）。 | **【用户明确要求保留 · 绝不可删】** 第三轮 12:57 曾定删提示，但 **17:22 用户亲口改为「保留一句提示：登录状态只保存此设备浏览器 凭据仅在内存短暂过手、即转即丢」**，第三轮拍板 ⑤ 以 17:22 为准。本轮明确保留原文（连标点都不改，若想改成正常标点空格也不行——保留原句字面最稳）。 |
| 「不会自动换歌、也不会用翻唱或 Live 版本顶替」 | **前端 JSX 里没有这句固定文案；它在后端 API 返回的 `message` 字段里**，弹会员/无版权提示卡时才会显示 | 后端 `deploy/docker/backend/pickup/playback.mjs:578`：`"这首歌需要会员或付费才能播放完整版。不会自动换歌、也不会用翻唱或 Live 版本顶替。"`（`subscription-required` 分支）；`:615`：`"部分音源仅提供试听片段，其余免费通道暂未获取到完整音源。不会自动换歌，也不会用翻唱或 Live 版本顶替。"`；`:616`：`"这首歌暂未开放在线免费播放的完整音源（不会用其他版本或翻唱顶替）。"`；`:597`：`"这首歌需要登录对应平台账号后才能播放（不会自动换歌）。"`；`:606`：`"音源连接超时或网络繁忙，请稍后重试（不会自动换歌）。"`。前端 `PickUpShared.tsx:344-349` 的 `.pk-vip-toast` 把 `title / message / detail` 三段全部渲染出来。历史真实探针 `acceptance-report.json:631` 记录过实际弹出的完整文本（三行叠在一起）。 | **建议删「解释尾句」、保留必要事实**（默认精简；因涉及后端 `playback.mjs` 文案与「有旧曲时只弹 toast 继续播旧歌」两种分支，列入 Q4 拍板确认）。用户点名的这句尾缀删掉后，用户仍知道「这首歌需会员/暂时播不了」，不会误以为换歌是因为界面根本没换歌。 |
| 「当前浏览器未登录音乐平台，免费通道不绕开会员限制」 | **当前线上产品里已不存在（未找到任何 DOM/源码渲染处）** | 全仓 `src/` 与 `deploy/` grep `不绕开会员 / 未登录音乐平台` 在运行时代码中为 0 命中；线上首访与首页全量 `body.innerText` 检查 `bodyHasFreeBypass: false`。这句曾出现在早期后端/第三轮验收快照（`acceptance-report.json:631` 的第三行 detail 与 `folia-design-system.md:568` 的规则描述），第四轮前后端 `playback.mjs:585/617` 改版后 detail 已换成 `已尝试免费通道（含会员曲）…` 和 `已并发尝试各平台公开免费音源…`，**那句固定文案已经不在当前线上代码里**。用户最近一次截图里若还见过，可能是旧版缓存页面或旧截图记忆。 | **报告中如实写明「当前已不在代码中，无需删」**；同时把现在后端仍在返回的同类解释 `detail`（`已尝试免费通道（含会员曲），仍未获得完整版。` / `已并发尝试各平台公开免费音源均未取得完整曲；登录有权益的账号可再试。`）一并列入精简候选，彻底去干净这类「解释通道」话。 |
| 「仅首次进入时提醒一次 · 随时点右上角登录」 | **当前线上产品里已不存在** | 线上首访不预置 `folia_login_prompt_seen` 实测：`bodyHasOnlyFirstHint: false`（首访第 2.2s 与第 3s DOM `innerText` 均无此句）。全仓 `src/` grep `仅首次 / 随时点右上角` **0 命中**；它只存在于设计稿 `folia-music-player-design.html:1447` 和 `folia-design-system.md` 的 D26 记录里。线上登录弹层第 1 步完整文本实测只有：「选择平台，扫码登录 / 四个平台名 / **登录状态只保存…即转即丢** / 暂不登录，直接听歌」。 | **报告中如实写明「当前已不存在，只有凭据那一句在」**，绝不去「删」它时误伤旁边的凭据句。 |

#### ② 当前线上产品界面逐屏说明性文案清单表

下面列出**当前线上真实产品界面（未登录可见，另附登录后才会显示但有代表性的）**的所有偏「解释/规则自述/AI 腔」文案。位置均附精确文件与行号（均在 `src/components/pickup/` 下，除非另注）。

图例：
- **保留**＝正常导航/状态/操作所需文字或用户明确要求保留的句子；
- **改短**＝留一点必要信息但删啰嗦尾巴或改成正常人说话方式；
- **删除**＝纯解释设计/工程规则，正常人开发不会写在界面上，删了完全不影响操作；
- **拍板**＝涉及用户已知约定（如音源标注「聚合通道」）或信息完整性，列 Q4 一起确认。

| # | 位置（页面/组件 + 行号） | 当前界面原文（逐字） | 建议处理 | 处理后的文案（若改短）与理由 |
|---|---|---|---|---|
| 1 | 登录弹层第 1 步底部（`LoginModal.tsx:125`） | 登录状态只保存此设备浏览器 凭据仅在内存短暂过手、即转即丢 | **保留【用户明确要求保留】** | 不改一字。第三轮 17:22 用户亲口指定保留，是「凭据安全告知」唯一一句；报告中特此高亮，避免被当 AI 文案误删。 |
| 2 | 登录弹层跳过按钮（`LoginModal.tsx:126`） | 暂不登录，直接听歌 | **保留（可微缩）** | 若追求更简练可改「暂不登录」；但这句是操作引导不是解释规则，默认保留。 |
| 3 | 登录弹层标题（`LoginModal.tsx:80`） | 选择平台，扫码登录 | **保留** | 必要操作标题，简洁无 AI 味。 |
| 4 | 登录弹层 step 1 已登录管理行标签（`LoginModal.tsx:112`） | 当前首页（出现在平台名后面的 `<em>` 小字里） | **改短** | 改「当前」（仅已登录多平台时出现，且只在打开登录弹窗后可见）。 |
| 5 | 登录弹层平台按钮提示（`LoginModal.tsx:118`） | 退出 | **保留** | 正常操作词。 |
| 6 | 登录弹层二维码状态句（`LoginModal.tsx:52-57`） | 正在生成二维码… / 已扫码，请在手机上确认登录 / 二维码已过期 / 二维码获取失败 / 登录成功，正在同步… / 请使用XX App 扫码 | **保留** | 全是扫码状态反馈，非解释句；`请使用${name} App 扫码` 如嫌长可改 `打开${name}扫码`，属可选微调。 |
| 7 | 侧栏底部空态框（`PickUpShell.tsx:220-222, 273`） | 未登录：`登录后在这里显示你的歌单`；已登录无歌单：`还没有自己的歌单`；加载中：`正在同步你的歌单…` | **改短** | 未登录那句解释「登录后这里会显示什么」，AI 味明显，改 `登录后同步歌单`（6 字），并配合 ① 去掉虚线框只留浅灰小字；已登录空态 `还没有自己的歌单` 保留。 |
| 8 | 左下角 AGPL 备注（`PickUpShell.tsx:334`） | 可见字：`基于 Folia（AGPL-3.0）二次开发`（`title` 悬停提示为 `获取基于 Folia（AGPL-3.0）二次开发的修改版源码（AGPL §13）`） | **保留可见字（title 可缩）** | 可见字是 AGPL 修改版标识，小字 10px 已定不显眼，保留；`title` 提示是悬停才见，不属于界面刷屏文案，可不动或缩成「获取修改版源码（AGPL-3.0）」。 |
| 9 | 首页标题下副句（`PickUpPages.tsx:71`） | 未登录：`好歌正在路上`；已登录：`profName.homeTag` | **删除或改短（推荐删除）** | 「今天听点什么」下面再挂一句「好歌正在路上」属于抒情 AI 副文案，删了对首页没有任何影响（只留 `今天听点什么` 一行主标题 + 右侧「随便听听」按钮）；若觉得太空可保留 `今天听点什么` 不加副标题。默认推荐删（未登录时）。 |
| 10 | 首页快捷卡 1 副描述（`PickUpPages.tsx:102`） | 未登录：`正在热播的歌曲，点开即听`；已登录：`你的专属日推` | **改短或删** | 「正在热播的歌曲，点开即听」是解释卡是干什么的，卡片标题已经叫「今日热门」了，删掉副描述或改短；不过卡片里副行删了会让卡高从 86px 降到约 60px、版式变化大。**更克制的做法**：保留卡片副行位置但写具体一点的歌名/榜单数（如 `每日更新`）或精简为 `热门单曲`；推荐**改短**：未登录副句改 `热门单曲`（4 字），去掉「点开即听」「贴合热度的惊喜单曲，一点马上听」这种长说明。 |
| 11 | 首页快捷卡 2 标题与副描述（`PickUpPages.tsx:124-125`） | 标题 `热榜电台` + 副句 `贴合热度的惊喜单曲，一点马上听` | **改短（重点删 AI 腔副句）** | 「贴合热度的惊喜单曲，一点马上听」是本次全站**最典型**的 AI 宣传句之一！副句改为 `热门榜单`（或 `热歌榜 · 飙升榜`）；同时标题「热榜电台」名不副实（点它是播热榜歌单预览，不是电台），建议标题直接改 `热门榜单`（或按现有数据名称显示热榜名，拍板项：Q4 顺带确认改「热门榜单」还是保留「热榜电台」字样——建议改 `热门榜单`，和用户第⑪条原话里喊它「『今日热门』『热榜电台』栏目」也有呼应，两个名字保留原标题、只改副句最稳：**默认只把副句改成 `热门榜单速递` 或 `实时热歌榜`，标题不动以免和用户对「热榜电台」的称呼失配**）。 |
| 12 | 首页快捷卡 3 副描述（`PickUpPages.tsx:139`） | 已收藏 X 首喜欢的歌曲（或 `已收藏 0 首喜欢的歌曲`） | **改短** | 改 `X 首`（卡片标题已显示「我喜欢的音乐/本机喜欢」，再写「已收藏…首喜欢的歌曲」重复啰嗦）。 |
| 13 | 首页热歌区/新歌区小标题角标 | `.pk-eyebrow`「新歌与热歌」+ `.pk-section-title`「新歌与热歌」（`PickUpPages.tsx:176` 附近） | **保留** | 正常区块标题。 |
| 14 | 首页空态提示（`PickUpPages.tsx:145` 附近） | `好歌正在路上` / `正在加载今日热门`（toast）/ `首页内容暂时加载失败` | **保留** | 真实加载/错误状态提示，简洁，保留。 |
| 15 | 歌单广场副标题（`PickUpPages.tsx:211`） | 按心情、场景与语种，遇见下一段循环 | **删除** | 文艺 AI 副标语，删掉只留 `歌单广场` H1 + 分类胶囊，页面立刻清爽（注意 `分类标签「推荐」` 是 `EXPLORE_CATS` 数组里的字符串，属于歌单广场分类名，用户前三轮约定「界面不出现精选/推荐字样」主要是左侧栏不塞「精选歌单/系统推荐」，广场分类标签是否叫「推荐」目前在线上已存在——`PickUpPages.tsx:225` 也有 `查看推荐歌单` / `换个分类看看，或回到「推荐」发现热门歌单。`，见第 16 行一并处理）。 |
| 16 | 歌单广场空态与分类按钮（`PickUpPages.tsx:215/225`，`EXPLORE_CATS` 定义在 `pickupMockData.ts`） | 分类 chip 第一个叫 `推荐`；空态 desc `换个分类看看，或回到「推荐」发现热门歌单。` 按钮 `查看推荐歌单` | **只改空态文案；分类 chip 不动** | 空态 desc 删（`title` 已说「该分类暂时没有歌单」），按钮改 `查看全部` 或 `回到全部`（注意 `onClick` 里 `setExploreCat('推荐')` 依赖分类字符串作后端查询 key，如果改按钮文字不影响 value，但分类 chip `推荐` 本身若同时作为接口请求参数 key，**不要改它的字符串值**——故 chip 保持原样，避免破坏广场接口与早期验收脚本）。 |
| 17 | 排行榜 eyebrow 与副标题（`PickUpPages.tsx:241, 243`） | eyebrow：`官方榜单 · 实时风向`；H1 `排行榜`；副标题：`来自各平台的榜单，点单曲直接播放` | **副标题改短、eyebrow 保留或删** | 副标题「…点单曲直接播放」是操作教学句，删后半句或整行删（推荐副标题改 `来自各平台的榜单` 或直接删副标题；eyebrow「官方榜单 · 实时风向」保留作小标签）。 |
| 18 | 歌单详情页工具行说明（`PickUpPages.tsx:334`） | `共 X 首 · 单击播放 · 双击打开播放页`（筛选时 `筛选出 Y 首匹配曲目`） | **改短（删操作说明）** | 改 `共 X 首`（筛选时保留 `筛选出 Y 首`）；「单击播放 · 双击打开播放页」是典型的开发者教用户怎么用鼠标，正常人开发不写这个（实测该交互在 `PickUpShared.tsx:257-258` 是 `onClick` 播放 + `onDoubleClick` 打开播放页，功能保留不动，只删提示文字）。 |
| 19 | 歌单详情页筛选输入框（`PickUpPages.tsx:335-337`） | 占位 `筛选本歌单` | **保留** | 输入框 placeholder 是必要操作提示，保留（窄屏下其字号 11px 过小、框高 27.9px 见移动端审美第 1/2 项一起修）。 |
| 20 | 「我的」页未登录横幅（`PickUpPages.tsx:452`） | `登录平台账号，同步你的歌单` | **改短** | 改 `登录同步歌单`（按钮已是「扫码登录」，主标题 19px 一行 8 个字足够）。 |
| 21 | 「我的」页「登录态与本地数据」说明卡（`PickUpPages.tsx:489-512`） | 标题 `登录态与本地数据` + 右上按钮 `清除本地登录态` + 三栏格子：<br>① `浏览器 localStorage` / `各平台令牌 / Cookie、登录平台标记、主题偏好。`<br>② `浏览器 IndexedDB` / `账号歌单与收藏快照缓存。`<br>③ `服务端（仅内存转发）` / `请求转发时令牌仅在内存过手，不落盘、不入库、不写日志。` | **删除三栏技术说明格（强烈建议），或整卡精简成一行** | 这是全站**最「给代码写注释写到 UI 里」**的区块！正常用户不需要知道 localStorage 和 IndexedDB 的区别、`不落盘、不入库、不写日志` 的工程保证；这张卡实测在手机窄屏高达 **352.3px**（三张格子竖排叠起来），把下面的「我喜欢的音乐」整个挤到一屏之外。<br>**推荐方案**：只保留一个紧凑行（`padding: 10px 14px`，一行放下）：左边小字 `本地数据` 或只保留右边操作按钮 `清除本地登录状态`（文案本身就很清楚，下面三格全删）；如果用户完全不需要这个手动清除入口，也可整张卡删掉（`clearLocalAuthData` 在 store 里保留即可）。列入 Q4 拍板，默认推荐「删三格说明，保留一行清除按钮」。 |
| 22 | 「我的」页歌单同步状态（`PickUpPages.tsx:518/525/529`） | `暂未读取到该平台歌单，可点击刷新重试。` / `正在同步该平台歌单…` / `该平台日推 / FM` | **改短** | `暂未读取到该平台歌单，可点击刷新重试。` → `暂未读取到歌单`（旁边已有「刷新」按钮）；`该平台日推 / FM` → `日推 / FM`。 |
| 23 | 「我喜欢的音乐」空态（`PickUpPages.tsx:404`） | 标题：`还没有喜欢的歌曲`；desc：`在任意曲目行点击心形，即可加入「我喜欢的音乐」。`；按钮：`去首页发现好歌` | **desc 改短或删（推荐删 desc 或极简）** | 标题 `还没有喜欢的歌曲` 保留；desc 改成 `点击歌曲右侧心形即可收藏`（或直接删掉 desc 只留「去首页发现好歌」按钮）。属于教学句，但空态完全无说明也可以；建议改短为 `点击心形收藏歌曲` 既自然又不啰嗦。 |
| 24 | 搜索页头部（`PickUpPages.tsx:581-583`） | eyebrow：`全站搜索`；H1：`搜索「周杰伦」`；副标题：`支持搜单曲、歌手，也支持直接搜歌单` | **删 eyebrow 重复与副标题** | H1 已经写 `搜索「关键词」`，上面再加 `全站搜索` eyebrow 重复，下面又解释「支持搜单曲、歌手，也支持直接搜歌单」（下面明明就有单曲/歌手/歌单/专辑四个 Tab 按钮，功能一目了然）。建议删 `:581` 的 eyebrow 与 `:583` 的副标题，只留 `搜索「关键词」`。 |
| 25 | 搜索页歌手标签条（`PickUpPages.tsx:609`） | `相关歌手` + 4 个带平台后缀的歌手胶囊（`周杰伦 网易云 / 周杰伦 QQ音乐 / 周杰伦 酷狗 / 周杰伦 波点`） | **保留（排版微调见移动端）** | 「相关歌手」是功能分组名，保留；歌手胶囊高度 32.3px 偏小见移动端审美。 |
| 26 | 搜索页「全站搜歌」说明条（`PickUpPages.tsx:625-634`） | 主句：`全站搜歌 · 已汇总网易云音乐、QQ音乐、酷狗音乐、波点音乐的相关结果（含你已登录的平台）`；副句（11px）：`同名同歌手（时长相差 ≤2 秒）自动合并 · 现场版等不同版本完整保留、原唱优先`；右侧平台小胶囊：`网易云 / QQ音乐 / 酷狗 / 波点` | **整条删副句，主句大精简** | 这段是**搜索结果页 AI 味最重的地方**（截图 `shots-mobile/390x844-dark-05-search-result.png` 可见在歌曲列表上方占了 90px 高的灰底说明框，还列举了 4 个平台两遍：正文里写一遍、右边 chip 又写一遍）。<br>**推荐处理**：删掉 `（含你已登录的平台）` 括号、删掉整行 `同名同歌手（时长相差 ≤2 秒）自动合并 · 现场版等不同版本完整保留、原唱优先`；把卡片框 `.pk-search-meta` 去掉玻璃边框底色，只留一行 12px 浅灰小字：`来源：网易云 / QQ音乐 / 酷狗 / 波点`（直接渲染右侧已有的 `hitPlatforms` chips 文字，去掉重复的「全站搜歌 · 已汇总…相关结果」长句）。高度从约 85px 压到 **24px**。 |
| 27 | 搜索结果空态（`PickUpPages.tsx:640`） | title `没有找到与「kw」相关的歌曲`；desc `试试缩短关键词、检查错别字，或直接搜索歌手名。`；btn `搜索热门「周杰伦」` | **desc 改短、btn 改短** | desc 改 `换个关键词试试`（与歌手/歌单空态统一）；btn 现在硬编码 `搜索热门「周杰伦」` 有点怪，建议改 `看看热门歌曲` 或 `重新搜索`（点了跳到热门词，按钮写「搜索热门歌曲」比写死「周杰伦」更像正式产品）。同页歌手空态（`:676`）的 `搜索「周杰伦」` 按钮同理改 `看看热门歌手`。 |
| 28 | 歌单 Tab 空态（`PickUpPages.tsx:693`）与专辑 Tab 空态（`:702`） | desc `换个关键词试试。` | **保留** | 已经很短，无需改。 |
| 29 | 搜索「搜歌单」提示（`PickUpPages.tsx:682`） | `搜歌单 · 来源：网易云音乐 · QQ音乐` | **保留（统一名）** | 用户约定界面音源标注统一「聚合通道」，这里搜索结果来源筛选标签显示平台名（网易云/QQ）是「原曲来源平台标签」（`PickUpPages.tsx:627` 也写平台名），属于用户之前验收过的搜索来源标签，不在「音频源标注统一聚合通道」冲突范围（第 17:22 约定针对播放来源标注，第③段免费音源在播放行/播放页标「聚合通道」）。保持不动，报告中说明两者边界。 |
| 30 | 歌手筛选页（`PickUpPages.tsx:815-822, 841, 862-863`） | eyebrow `歌手筛选`；标题右侧 `命中 X 首`；副标题：`歌手名 + 来源平台双重筛选，同名歌手不跨平台合并`；平台过滤按钮：`全部平台（仅查看，不合并同名）`；空态 desc：`该歌手在其他平台有 X 条结果，可点上方平台徽章切换查看（同名不合并）。` / `换个歌手名或清除专辑限定试试。` | **大幅改短（典型数据库规则自述）** | 「双重筛选」「不跨平台合并」「仅查看，不合并同名」是给开发者看的检索算法说明！<br>- 删 eyebrow `歌手筛选`（H1 已是歌手名）；`命中 X 首` 改 `X 首`。<br>- 副标题 `:822` 直接改为「当前限定专辑「XX」」**仅在有 album 限定时显示**，平时留空（即平时不显示那句副标题）。<br>- `:841` 按钮 `全部平台（仅查看，不合并同名）` 改 `全部平台`。<br>- `:863` 空态 desc 改 `可切换上方平台查看` 或 `换个歌手名试试`（删掉「（同名不合并）」）。 |
| 31 | 专辑筛选页（`PickUpPages.tsx:915-921, 936`） | eyebrow `专辑筛选`；标题右侧 `命中 X 首`；副标题：`按专辑名匹配聚合结果中的专辑字段（每条保留原唱/翻唱版本与平台来源标签）`；空态 desc：`该专辑可能未公开专辑字段，试试搜索专辑内单曲。` | **删/改短（「专辑字段」是数据库术语）** | 「专辑字段」「聚合结果中的专辑字段」完全是后端工程师术语，正常用户看不懂！<br>- 删 eyebrow `专辑筛选`，`命中 X 首` 改 `X 首`。<br>- `:921` 副标题**整句删除**（只留专辑名 H1 和平台小标签）。<br>- `:936` 空态 desc 改 `试试搜索专辑内单曲`（删掉「未公开专辑字段」）。 |
| 32 | 播放页顶部来源行（`StandardPlayerPage.tsx:310`） | `正在播放 · 来自 {歌单名}` | **改短（可选）** | `来自 {歌单名}`（点击进来源歌单功能保留）。`正在播放` 四个字在播放页有点多余，删不删差别不大，列作低优先可选项（默认建议改成 `来自 {来源}` 或直接 `{来源}`）。 |
| 33 | 播放页歌名下来源胶囊 `.pk-p-src-note`（`StandardPlayerPage.tsx:404-405`） | 加载中：`正在解析音源与歌词…`；正常：`来源：聚合通道`（账号取流时 `来源：账号取流 · 平台名 · 128kbps`；免费时当前线上实测显示 `来源：聚合通道 · 1648kbps`） | **保留但去掉码率/「来源：」前缀（拍板项 Q4）** | 用户第三轮已定音源统一标「聚合通道」。现在渲染成 `来源：聚合通道 · 1648kbps`，「来源：」前缀和码率数字（`1648kbps`）略显工程化（且码率很高时像炫耀参数）。推荐简化为：`聚合通道`（账号取流时 `账号取流`），加载中 `正在加载…`。同时第四轮 Q2=A 的「正在切换 →《下一首》」复用这一行显示，**功能与 DOM 类名、`data-pk-switching-*` 属性全部保留不动**，只改非切换态的文本模板。列入 Q4 拍板。 |
| 34 | 播放页底部说明句（`StandardPlayerPage.tsx:476`） | `点击歌词跳转 · 滚轮上下滑动浏览后可一键回到当前行` | **删除（第⑥条单独已明确，用户要求删）** | 删除 DOM 与 CSS，不动滚轮/点击跳转功能（详见第⑥条）。 |
| 35 | 播放页歌词区空态（`StandardPlayerPage.tsx:489`） | `正在加载歌词…` / `点击歌单或搜索结果中的歌曲开始播放` / `这首歌暂无歌词，静听音乐本身` / `点击任意歌曲，开启此刻好音乐` | **改短（合并为一句人话）** | 三句空态文案带着「静听音乐本身」「开启此刻好音乐」的文艺 AI 腔。统一改为：加载中 `正在加载歌词…`；未播放 `点击歌曲开始播放`；无歌词 `暂无歌词`。「回到当前行 ↓」（`:538`）保留。 |
| 36 | 播放页按钮 title（悬停提示，非主界面常驻） | `音质（该曲实际可用档位）`（`:419`）、`查看歌手「XX」（平台）的歌`（`:365`） | **改短（低优先，hover 才可见）** | `title="音质"`；`title="查看歌手：XX"`。不属于常驻可见解释文字，优先级低。 |
| 37 | 列表抽屉底部（`QueueDrawer.tsx:66`） | `列表仅保存在当前浏览器会话` | **删除** | 抽屉左上角已写 `列表 12`、右边已有「清空列表」按钮，底部左边再写一句「列表仅保存在当前浏览器会话」就是解释存储机制。删掉这句 `<span>`，右下只留「清空列表」（或将「清空列表」右对齐 `margin-left: auto`），抽屉底栏更干净。实测该行 `font-size` 为 `--fs-xs`（11px）。 |
| 38 | 队列随机提示 toast（`QueueDrawer.tsx:36`） | `已按随机顺序打乱当前列表` | **改短** | 改 `已随机打乱`（toast 一闪而过，越短越像原生播放器）。 |
| 39 | 会员/VIP 失败提示卡 `.pk-vip-toast`（`PickUpShared.tsx:344-350` + `pickupStore.ts:812-817/853-855/1130-1132/1209-1211` + 后端 `playback.mjs:578/585/597/606/615-617`） | 线上可能显示的组合原文（按分支）：<br>标题：`VIP 会员曲 · 当前暂无完整播放权益` 或 `暂无完整免费音源 · 不换歌` 或 `取流请求异常`<br>正文：`《歌名》— 歌手：这首歌需要会员或付费才能播放完整版。不会自动换歌、也不会用翻唱或 Live 版本顶替。`<br>副行 detail（11px）：`已尝试免费通道（含会员曲），仍未获得完整版。` 或前端兜底 `不会自动换成翻唱或其他版本。` / `不会静默换歌或拿其他版本顶替。`<br>按钮：`登录 网易云音乐 听完整版` / `知道了` | **精简（拍板项 Q4：推荐大幅精简）** | 这张卡是用户点名「不会自动换歌、也不会用翻唱或 Live 版本顶替」的出处。一张报错卡同时塞「标题 + 正文两句话 + detail 通道解释一句话」三行，非常啰嗦。<br>**推荐精简后（三档文案归一）**：<br>• 会员/付费无权益：标题 `需要会员`，正文 `《{title}》暂无法播放完整版`，按钮保留 `登录音乐平台`（按当前平台名，如 `登录网易云音乐`）和 `知道了`，**删掉全部 `detail` 副行**（前端不渲染 `vipNotice.detail`，或只在 `detail` 非空且非固定套话时渲染——直接固定不渲染副行最干净）。<br>• 网络/取流异常：标题 `暂时无法播放`，正文 `网络繁忙，请稍后重试`。<br>• 普通曲无音源：标题 `暂无音源`，正文 `《{title}》暂未找到可播版本`。<br>同时把有旧曲在播时的短 toast（`pickupStore.ts:834`）`这首歌需要会员权益，继续播放当前歌曲` 缩成 `该曲需会员，继续播放当前歌曲`；`这首歌暂无可播音源，继续播放当前歌曲` 缩成 `暂无可用音源`（「继续播放当前歌曲」其实是用户体感最想知的信息，若用户喜欢留可留 `该曲需会员，仍播当前歌曲`——报告默认推荐留 6 字核心：`需会员，未换歌` / `暂无音源`，把「没换歌」用 4 个字说清，比解释为什么不换歌高级得多！）。<br>注：若不动后端 `playback.mjs`，只改前端渲染（前端忽略 `result.message` 里的解释尾句、按 `result.vip` 和 `code` 映射成短标题短正文）就能完全搞定，**这样不用重建后端容器、不动线上取流服务，只改前端 build！**（`pickupDataService.ts` 的 `ResolvePlaybackResult` 类型里有没有返回 `code` 字段？需实施时确认，若 `fetchJson` 原样返回后端 JSON 则 `result.code` 可直接读到——实测后端返回了 `code: 'subscription-required'` 等字段，`ds:445` 附近 interface 里补一个 `code?: string` 类型声明即可。**强烈建议用纯前端映射方案**，省去动后端和重启容器。） |
| 40 | 音源切换成功 toast（`pickupStore.ts:990/1159` 与 `FloatingDock.tsx:51`） | `已切换来源：${平台名}（歌词已跟随）` / Dock 副行 `· 已切换来源：聚合通道` | **改短（拍板项）** | `（歌词已跟随）` 括号解释句删掉，toast 改 `已切换至${平台名}`；Dock 副行 `· 已切换来源：聚合通道` 目前只在 `switchNote` 时出现，看代码 `:50-51` 是「已切换来源：聚合通道」提示——注意用户约定「音频源统一标聚合通道」，这里既然显示「聚合通道」就没泄露具体源名，但「已切换来源：」啰嗦，改 `· 聚合通道`。 |
| 41 | 切歌慢提示（第四轮 Q2=A，`pickupStore.ts:612`） | `正在切换 →《${song.title}》` | **保留** | 第四轮用户已拍板 Q2=A 的「正在切换」轻提示，明确保护，不动。 |
| 42 | 音质/收藏/主题/清空等操作 toast | `已切换音质：${label}`、`已加入「我喜欢的音乐」（仅存本机浏览器）`、`已取消喜欢（仅存本机浏览器）`、`已加入「我收藏的歌单」（存于本机浏览器）`、`已切回未登录首页`、`首页已切换为XX` | **改短（删括号说明）** | `pickupStore.ts:1599/1617` 的 toast 尾巴 `（仅存本机浏览器）`、`（存于本机浏览器）` 又是解释存储位置的话——删掉括号，只留 `已加入「我喜欢的音乐」`、`已取消喜欢`、`已收藏歌单` / `已取消收藏`（与登录窗凭据提示分开，登录窗那句保留，普通 toast 不要反复教育用户「存本机」）。`已切回未登录首页` 改 `已切回未登录`。 |
| 43 | 底部 Dock `title` 属性（`FloatingDock.tsx:108`） | 悬停 Dock 任意位置显示浏览器原生 tooltip：`点击播放条空白或歌曲信息打开播放页` | **删除或缩短** | 鼠标在 Dock 上停一秒就弹一大条原生系统提示「点击播放条空白或歌曲信息打开播放页」，非常啰嗦且挡按钮！删 `footer` 上的这个 `title`（`:108`），改成只给歌名区域设 `title={song.title}`。这处「title 解释教学」特别影响质感，强烈建议删（不需拍板）。 |

#### ③ 界面文案与源码注释的区分说明

- 用户在 ④ 中说的「AI 非常喜欢的注释性、解释性的文字说明」「正常人开发谁会写这么繁琐的垃圾话」，指向的是**屏幕上用户看得到的说明句**（上表 43 项）。上表的修改**全部只改 JSX 文本字面量与后端/前端 toast 字符串映射**，不改任何逻辑、状态、条件分支、类名或 `data-*` 属性（保护既有 DOM 断言，除非删除 `.pk-p-hint`、三栏 storage 格子或 `.pk-search-meta` 副行这类用户明确要求精简的节点）。

**附：源码里的注释残留报告（可选、低优先）**

本轮顺手统计了 `src/components/pickup/` 下全部 17 个 `.ts/.tsx/.css` 文件的注释行占比与连续注释块（结果保存在探针记录中）：

| 文件 | 总行数 | 注释行数（占比） | 最长连续注释块 |
|---|---|---|---|
| `pickupTheme.css` | 1405 | 58（4.1%） | ≤2 行（多行为块注释头 3 行） |
| `PickUpShell.tsx` | 357 | 22（6.2%） | 6 行（头部与第四轮 Q2=A 交接说明） |
| `pickupStore.ts` | 2080 | 157（7.5%） | 12 行（文件头架构注释 `:1-12`，其余 `:577-587` 11 行是双 deck 切歌逻辑说明） |
| `pickupAudioEngine.ts` | 667 | 72（10.8%） | 11 行（文件头 `:1-11`） |
| `pickupBridge.ts` | 66 | 9（13.6%） | 7 行（文件头） |
| 其余 `.tsx` 组件（`StandardPlayerPage` / `ImmersiveClassicPage` / `PickUpPages` / `PickUpShared` / `LoginModal` / `QueueDrawer` 等） | — | 1.4%–3.1% | ≤3–7 行 |

- **结论**：源码注释**整体很克制，没有「大段自说自话废话注释」泛滥**；存在的是少量「按第几轮反馈写的修改备注」注释（如 `// 第四轮 ⑥：…`、`// 根因 A 修复（第四轮）：…`、交接给下一轮的说明），这些只在源码里、**用户在浏览器界面上看不到**。按用户说的「界面里给人看的文案」理解，**本轮默认不动源码注释**（改了反而徒增 diff 和 `/source/` 重打）；若用户连包内源码里的「第几轮反馈修改记录」注释也想清理，可作为可选项放进 Q4，不推荐本轮花工作量做。

#### ④ 推荐处理汇总（若用户不想逐句挑，给一个一键默认推荐组合）

- **A. 必做、无争议（不需要拍板）**：
  - 保留登录窗那句凭据提示（第 1 项）；
  - 删第⑥条 `.pk-p-hint`（见第⑥条）；
  - 删 Dock `title` 的长篇操作提示（第 43 项）；
  - 删歌单工具行 `· 单击播放 · 双击打开播放页`、删列表底部 `列表仅保存在当前浏览器会话`、删歌手页括号内「仅查看，不合并同名 / 不合并同名」、改专辑页「专辑字段」两句（第 18、25/30、31、37 项）；
  - toast 去括号 `（仅存本机浏览器）`（第 42 项）。
- **B. 列入 Q4 拍板的一揽子「深度精简」（推荐全选做）**：
  1. 「我的」页 `登录态与本地数据` 三栏技术卡 → 删三格技术说明（localStorage/IndexedDB/服务端内存转发），只留一行带 `清除本地登录态` 按钮的窄条；
  2. 搜索页 `全站搜歌` 说明框 → 删 `同名同歌手（时长相差 ≤2 秒）自动合并…` 副行与 `（含你已登录的平台）` 长句，只留一行浅灰小字 `来源：网易云 / QQ音乐 / 酷狗 / 波点`（或完全不留说明框，因为每行右侧本来就有来源平台标签 `SrcTag`！**报告最推荐：整条 `.pk-search-meta` 说明框删掉，列表上方直接是歌曲表**，因为 `TrackTable` 第 5 列本来就有「来源」列显示平台名，上方再写一遍完全冗余）；
  3. 会员/VIP/取流失败提示卡 → 前端统一映射为短标题 + 一句话正文（`需要会员` / `《歌名》暂无法播放完整版` + 两个按钮），不显示后端解释长句、不显示 `detail` 副行，且**纯前端改，不动后端 `playback.mjs`**；`pickupStore` 里对应 toast 也改短。
  4. 各页 AI 文艺副标题（歌单广场「按心情…遇见下一段循环」、搜索副标题、首页「好歌正在路上」等）默认删掉；「聚合通道」胶囊简化成 `聚合通道`（去 `来源：` 和码率后缀，需拍板 Q4 确认是否保留码率）。
- **C. 分类 key 不动的理由**：`EXPLORE_CATS` 第一个元素 `'推荐'`（`pickupMockData.ts:86`）不仅用于显示 chip 文字，还作为 `exploreCat` 状态值传给 `pickupDataService.getExplore(cat, …)`（`pickupStore.ts:1640-1643`）做后端分类查询 key，且 `PickUpPages.tsx:225` 空态按钮 `onClick={() => setExploreCat('推荐')}` 也硬编码了它。因此本轮分类 chip 保持原值不动（早期约定针对侧栏「精选歌单/系统推荐」入口，用户 ④ 也未点名广场分类标签），只精简空态说明文字。

#### ⑤ 影响面、回归项、工作量与风险

- **影响面文件**：
  - 前端：`PickUpPages.tsx`（最大头，约 25 处文本/DOM）、`StandardPlayerPage.tsx`（`srcNote` 文本模板、`:489` 空态）、`PickUpShell.tsx`（`sideEmptyText`）、`QueueDrawer.tsx`（`:66`、`:36`）、`FloatingDock.tsx`（`:108` title、`:51` switchNote 文本、可选 `:50`）、`LoginModal.tsx`（不改 `:125` 凭据句）、`PickUpShared.tsx`（`:344-349` VIP 卡不渲染 `detail`、按钮文字）、`pickupStore.ts`（toast 文案与 `vipNotice` 组装处改为短文案，`code` 类型透传）。
  - 后端：**按推荐纯前端方案，`playback.mjs` 完全不改、后端容器不重建**（如果用户选择改后端 message 原文，则需重建 `backend` 容器，列入拍板选项对比，推荐纯前端）。
- **回归项（重要）**：
  - **老验收脚本依赖文本选择器的断言会失配**：第三轮验收脚本 `accept_round3_*.mjs` 或第四轮脚本若用 `text=同名同歌手`、`text=浏览器 localStorage`、`text=VIP 会员曲`、`[data-pk-vip-visible]` 断言提示文案，会失败。实施轮应统一改用 `data-*` 属性断言（`[data-pk-panel]`、`data-pk-play-via`、`data-pk-vip-visible="1"` 等）并保留所有关键 `data-*` 属性不删（例如 `.pk-p-src-note` 保留 `data-pk-play-via` 和 `data-pk-switching-*`；`vipNotice` 弹层保留 `data-testid="pickup-vip-toast"` 和 `data-pk-action="dismiss-vip"`，这样关掉提示的测试仍能点到「知道了」）。
  - **登录窗凭据句断言**：保留 `data-pk-privacy-note="true"` 与原文字面量不变。
  - **「聚合通道」约定**：改 `.pk-p-src-note` 模板时 `viaLabel` 函数（`StandardPlayerPage.tsx:573-576`）保留原逻辑（返回「聚合通道」或「账号取流」），只去掉外层的 `来源：` 前缀和码率后缀（或按 Q4 选择保留码率），绝不能把「聚合通道」改回「免费通道/洛雪」。
  - 删 `.pk-search-meta` 后搜索页顶部间距检查（`:587 .pk-tabs` 下方间距）；删「我的」页 storage grid 后空态卡片位置正常。
- **工作量**：
  - 默认推荐深度精简全套（约 30 处文本替换 + 精简 2 块小 DOM + VIP 卡前端文案映射）：**50–70 分钟**（含写码 35–40 分钟 + 桌面/移动双主题截图逐屏核对 20–30 分钟）。
  - 若只做 A 组无争议项：约 **20 分钟**。
- **风险**：低。纯文案与局部非交互展示块精简，唯一风险是旧测试脚本按中文文案查找元素失败（属测试脚本口径更新，不是产品回归）与「用户其实还想要码率显示」（所以把码率去留放进 Q4）。

---

### ⑤ 播放页「歌词偏移」按钮太大、太突出

#### ① 复现证据（线上真实 DOM 与计算样式）

- 位置：普通播放页左侧封面列下方，在歌手/来源胶囊/心形行之后**独占一行**（`StandardPlayerPage.tsx:454-475`）。
- 线上 1440×900 暗色实测（`r5_probe_out.json → theme_dark.playerBefore.trigger`）：
  - 文本：`歌词偏移`（当前偏移为 0，`[data-pk-offset-value]` 节点为空串，由 CSS `:empty { display: none }` 隐藏）；
  - `font-size: 14px`（**不是 CSS `:1262` 写的 `12px`**）、`font-weight: 400`、`line-height: 20.3px`（行高也是继承的 `14×1.45`，不是 `12×1.4`）；
  - `padding: 7px 13px`、`gap: 6px`；
  - `background-color: rgba(28,30,40,0.4)`、`border: 1px solid rgba(255,255,255,0.28)`、`box-shadow`（多层内高光 + 远阴影）和 `backdrop-filter: blur(28px) saturate(1.7)`（因为 HTML class 写了 `className="pk-pill-btn pk-offset-trigger"`，`StandardPlayerPage.tsx:460`）；
  - 实测外框尺寸 **`84 × 36.3px`**（y=631.8..668.1，位于 350px 大封面正下方，截图 `shots/09-dark-player.png` 可见那颗白边玻璃胶囊非常抢眼，比下面一行说明字还醒目）。
- 向上菜单实测：点开按钮后 `.pk-offset-menu`（`pickupTheme.css:1265-1284`）宽 `116px`、高 `126.9px`（内部三项实测也因 `font: inherit` 变成 14px 而不是设计的 13px），位置 `bottom: calc(100% + 8px)`，菜单底 `y=623.8`、按钮顶 `y=629.8`，严格向上弹出 6px 净距；点菜单项 `+0.1` 后菜单保持打开且按钮文字变为 `歌词偏移 +0.1s`（`+0.1s` 字号 `:1263` 写 11px 因非 button 元素不受影响）；按 `Esc` 后菜单关闭、`playerOpen` 仍为 `true`（`afterEscOnOffset = {menuExists:false, playerOpen:true}`）。**第四轮已定交互全部在线且正常。**

#### ② 根因（精确到行号）

1. **主因（为什么会大到 14px）**：`pickupTheme.css:211-215` 的 `.pk-root button { font: inherit }`（specificity `0,1,1`）压掉 `.pk-offset-trigger`（`:1262`，specificity `0,1,0`）的 `font-size: 12px`（同时把 `line-height` 压成 `1.45`）。详见公共根因 `1.2`。
2. **观感太突出的原因（为什么显眼）**：`StandardPlayerPage.tsx:460` 把通用玻璃胶囊类 `pk-pill-btn` 直接挂在偏移触发器上，使 `:881 .pk-pill-btn` 的 `background: var(--glass-card-bg)`、`border: 1px solid var(--glass-rim)`、`box-shadow: var(--glass-inset), var(--glass-shadow)` 和 `:882` 的 `transform: translateY(-2px)` 上浮效果全部应用到一个本该是辅助功能的按钮上。
3. **布局位置原因**：`.pk-offset-wrap`（`pickupTheme.css:1261`）是封面列普通流块级布局里的 `inline-flex`（`margin-top: 14px`），后面紧跟 `:476` 的 `.pk-p-hint` 提示行（第⑥条删掉后偏移块下方空档也会变化，需一并考虑，见第⑦条）。

#### ③ 改动方案（具体参数）

前置：先执行公共根因修复（`:213` `font: inherit` → `font-family: inherit`），否则下面写的任何单类 `font-size` 都不会生效。

**形态三档（Q5 拍板，推荐 A）**：

- **A · 无底弱化小字按钮（推荐）**：去掉 `pk-pill-btn` 类，不再画玻璃外框，让它看起来像一行安静的次级小字链接，接近「说明文字」的视觉重量，不再抢封面和进度条。
  - JSX（`StandardPlayerPage.tsx:460`）：
    ```tsx
    className={`pk-offset-trigger ${lyricOffsetMs !== 0 ? 'has-val' : ''}`}
    ```
    （去掉 `pk-pill-btn`，加 `has-val` 供非 0 时高亮一点；保留 `ref`、`aria-haspopup="menu"`、`aria-expanded`、`data-pk-offset-trigger="true"`、内部 `[data-pk-offset-value]` 节点与文本逻辑不变）。
  - CSS（替换 `:1261-1264` 中 trigger 规则，新增 `.pk-offset-wrap` 位置按第⑦条拍板位置设定）：
    ```css
    .pk-offset-wrap { position: relative; display: inline-flex; }
    .pk-root .pk-offset-trigger {
      background: transparent; border: 0; box-shadow: none; backdrop-filter: none; -webkit-backdrop-filter: none;
      padding: 3px 8px; border-radius: 8px;
      font-size: 11px; font-weight: 400; line-height: 1.45; color: var(--text-3);
      opacity: .62; gap: 4px;
      transition: opacity var(--dur-fast) var(--ease), color var(--dur-fast) var(--ease), background var(--dur-fast) var(--ease);
    }
    .pk-offset-trigger:hover, .pk-offset-trigger:focus-visible, .pk-offset-trigger[aria-expanded="true"] {
      opacity: 1; color: var(--text-1); background: var(--glass-panel-bg); transform: none;   /* 覆盖 .pk-pill-btn 去掉后无需担心，同时防止其他 hover 上浮 */
    }
    .pk-offset-trigger.has-val { opacity: .95; color: var(--text-2); }  /* 调过偏移时用户要能看到当前偏移值，所以非 0 时常态更显眼 */
    .pk-offset-trigger-val { font-size: 11px; font-weight: 500; color: var(--text-3); }
    .pk-offset-trigger-val:empty { display: none; }
    ```
  - 预期尺寸：`11px` 字、「歌词偏移」4 字（44px）+ padding 左右 16px ≈ **`60px` 宽 × 22px 高**（若显示 `+0.1s` 则约 `88×22px`）；常态透明度 `.62`，比周围文字淡一截。
  - **菜单样式保持**：`.pk-offset-menu`（`:1265-1284`）向上弹、`+0.1 / −0.1 / 归零` 三档、无解释文字、点选保持打开不动；菜单项 `.pk-offset-opt`（`:1285-1294`）可顺手微调为 `padding: 7px 10px; font-size: 12px`（原设计 13px 略大，和弱化风格统一；菜单外观变化极小），`min-width: 104px`（原 116px，更小巧）。若想零改动菜单视觉，菜单保持 `13px / min-width 116px` 也完全没问题——推荐菜单**保持原 CSS 不动**（只受益于根因修复自动从 14px 回到设计的 13px），改动最小、最稳。
  - **可发现性评估与折中**：改成常态 `.62` 透明度、11px 小字后，新用户第一次找「歌词偏移」会比白边胶囊稍慢（预计多花 1–2 秒扫视，但仍位于封面正下方或歌词区右下角固定位置，且文案仍是四个清晰的汉字「歌词偏移」，不是难懂的图标）；**折中保护**：① 偏移非 0 时 `opacity: .95` 且显示 `+0.3s` 数值，用户一旦调过就绝不会忘掉它在哪或忘了归零；② `aria-label` 与 `title` 保留（`title="歌词时间偏移"`，悬浮 1s 有提示）；③ 桌面端鼠标在封面列/歌词区任意位置移动时不需要 hover 才显示，而是**常驻 `.62` 微显**——不做「只有 hover 才出现」，因为手机上没有 hover，hover 才显示会导致手机用户永远不知道有这功能。

- **B · 保留小玻璃胶囊但更小巧**：保留 `pk-pill-btn` 或单独玻璃样式，`font-size: 11px`、`padding: 4px 10px`、`border-color: var(--glass-rim-subtle)`（`.11` 代替 `.28` 亮边）、去掉大阴影改 `box-shadow: var(--glass-inset)`，常态 `opacity: .8`、hover `1`。预计尺寸 `72 × 26px`。比现状小一圈但仍有胶囊轮廓。
- **C · 极弱纯图标 / 仅 hover 显形**：不推荐（手机找不到、可发现性太差）。

#### ④ 影响面与回归项

- 回归点（全部沿用第四轮已验收口径）：
  1. `data-pk-lyric-offset-control="player"`（`.pk-offset-wrap`）、`data-pk-offset-trigger="true"`、`data-pk-offset-value="true"` 三个 DOM 节点与属性**全部保留**（`data-pk-offset-value` 常驻，为 0 时文字为空串并用 `:empty` 隐藏，不删节点）；
  2. 菜单内容严格只有 `+0.1`（`data-pk-offset-action="plus"`）、`−0.1`（`data-pk-offset-action="minus"`）、`归零`（`data-pk-offset-action="reset"`）三档，无解释文字；
  3. 菜单向上弹出（`bottom: calc(100% + 8px)`，见第⑦条位置变换后要保证仍在屏幕内向上弹）；
  4. 偏移为 0 时只显示「歌词偏移」四字，非 0 显示 `+0.1s` 等；
  5. 点选后菜单保持打开；Esc 只关菜单不关播放页（`PickUpShell.tsx:147` 白名单含 `[data-pk-offset-menu]`，且 `StandardPlayerPage.tsx:138-141` 菜单自身 Esc 处理会 `stopImmediatePropagation` 并还焦点到 `offsetTriggerRef`）；
  6. 偏移语义不变：`adjustLyricOffset(±100)`、`resetLyricOffset()`、`lyricOffsetMs` 持久化 `localStorage['pickup_lyric_offset_ms']` 全部不动。
- **桌面与移动是否同步弱化**：第⑤条用户说「播放页按钮太大太突出」未限定只桌面。建议桌面、移动统一应用弱化样式；移动端按钮点击热区可略放大到 `padding: 6px 10px`（约 `72×28px`，配合 `::after { content:""; position:absolute; inset:-6px; }` 隐形热区扩至 **40×40px** 左右，视觉仍是小字但手指好按）。

#### ⑤ 工作量与风险

- **工作量**：根因修复包含在公共根因里（5 分钟），本条 JSX class 调整 + 8 行 CSS + 菜单/Esc/三档回归 = **20–30 分钟**。
- **风险**：低。主要是改小后用户短时间找不到（用「常态微显 0.62 + 非 0 高亮 0.95 + 清晰四字文案」折中，不用纯 hover 隐藏规避）；或若忘删 `pk-pill-btn` 只改 `.pk-offset-trigger` 的 `background`（单类 `0,1,0` 与 `.pk-pill-btn` 同 specificity 且 `.pk-offset-trigger` 写在 `:1262` 靠后，其实能覆盖 `.pk-pill-btn`，但 `box-shadow`、hover `transform` 还在）——**最干净的做法就是直接从 `className` 里去掉 `pk-pill-btn`**，再配 `.pk-root .pk-offset-trigger`（`0,2,0`）写规则，彻底不受 `.pk-pill-btn` 干扰。

---

### ⑥ 播放页底部那句「点击歌词跳转 · 滚轮上下滑动浏览后可一键回到当前行」还在

#### ① 复现证据

- 线上播放页左列偏移按钮下方确实存在该文字。实测计算样式（`r5_probe_out.json → playerBefore.hint`）：
  - 文字：`点击歌词跳转 · 滚轮上下滑动浏览后可一键回到当前行`
  - `font-size: 11px`（`--fs-xs`）、`color: rgb(164, 169, 184)`（`--text-3`）、`margin-top: 14px`、`display: block`、尺寸 **`262.2 × 15.95px`**、位于 `(265.1, 682.1)`。
  - 桌面截图 `shots/09-dark-player.png` 清晰可见。
- 移动端：CSS `pickupTheme.css:1084` 在 `@media (max-width: 767.98px)` 内已写 `.pk-p-hint { display: none; }`，实测窄屏 `display: none`、矩形 `0×0`（`r5_mobile_probe_out.json → player.hint`）。
- 第三轮 15:22 批注曾记「文案与实现不符」，后来第三轮实现已补齐「2.6s 无操作恢复跟随」与「回到当前行」按钮，功能与文案现已相符，但用户本轮明确要求**直接删除这句提示文案**。

#### ② 根因（精确到行号）

- DOM：`src/components/pickup/StandardPlayerPage.tsx:476`：
  ```tsx
  <div className="pk-p-hint">点击歌词跳转 · 滚轮上下滑动浏览后可一键回到当前行</div>
  ```
- CSS：`src/components/pickup/pickupTheme.css:894`（`.pk-p-hint { font-size: var(--fs-xs); color: var(--text-3); margin-top: 14px; }`）与 `:1084`（窄屏 `display: none` 规则）。

#### ③ 删除方案：直接删 DOM 与 CSS，不保留隐藏元素

- **为什么选「删除 DOM + 删 CSS」而不是「保留 DOM 加 `display:none`」**：
  - 这是一个纯静态无状态 `<div>`，没有任何子节点、事件或 ref 挂在它上面；保留隐藏节点只会在 HTML 里留垃圾，后续读源码还会以为这句提示还在。
  - 删掉 DOM 后，封面列 `.pk-p-cover-col` 的子项流变短约 `16px + 14px(margin) = 30px`；第⑤/⑦条会调整偏移按钮的位置与样式，正好把这块空出来的高度利用起来，使封面列整体更紧凑居中，**不会产生突兀大洞**。
- **具体删除**：
  1. 删除 `StandardPlayerPage.tsx:476` 整行 `<div className="pk-p-hint">…</div>`。
  2. 删除 `pickupTheme.css:894` 的 `.pk-p-hint` 规则，以及 `:1084` 的 `.pk-p-hint { display: none; }`。
- **严格保护不能动的歌词功能代码（与提示 DOM 完全解耦）**：
  - 滚轮上下浏览：`StandardPlayerPage.tsx:222-245` 的 `useEffect`（`vp.addEventListener('wheel', onWheelNative, { passive: false })`，`e.preventDefault()` 阻止冒泡、`manualOffsetRef.current -= dy`、`applyTrackOffset` 限制在 `[minTy, maxTy]` 内、2.65s 定时器无操作后 `resumeFollow()`）——**一行不动**。
  - 触摸上下滑动浏览：`:248-264` 的 `handleTouchStart` / `handleTouchMove` 与 `:482-483` 的 `onTouchStart / onTouchMove` 绑定——**一行不动**（注意移动端窄屏播放页歌词叠字 bug 修复后，移动端歌词浏览才真正好用，见移动端审美章节）。
  - 「回到当前行 ↓」按钮：`:538` `<button className={\`pk-back-current ${showBackCurrent ? 'show' : ''}\`} onClick={resumeFollow}>回到当前行 ↓</button>` 与 CSS `:905-906`（平时 `opacity:0; pointer-events:none`，滚轮/触摸浏览时出现）——**完整保留**。
  - 点歌词跳转：`:273-277` `handleLyricLineClick` 与 `:503` `onClick`（含 `audioSeekTargetForLyricTime` 正确加回偏移量）——**完整保留**。

#### ④ 影响面与回归项

- **正面收益**：删提示后封面列不再有一句解释教学，AI 味减少（同时满足第④条）。
- **回归断言（实施轮必测）**：
  1. `document.querySelector('.pk-p-hint') === null`，页面 `innerText` 不包含 `点击歌词跳转` 或 `滚轮上下滑动`。
  2. **功能实测（不是只看 DOM 不报错）**：鼠标移到 `.pk-p-lyrics-viewport` 上滚 `wheel(0, 300)` → `.pk-back-current` 出现 `show` 类且 `getComputedStyle(...).opacity === '1'`，`.pk-p-lyrics-track` 的 `transform` 发生变化；点 `.pk-back-current` → `manualOffset` 归零、按钮消失并恢复跟随当前行；点击另一行歌词 → 音频 `seekTo` 跳到该行（含偏移补偿）。本探针在线上现状已实测滚轮后 `backCurrentVisible: true`、`trackTransform: translate3d(0px, -793px, 0px)`，删提示只是删同级静态节点，这些逻辑全部原样保留。
  3. 桌面 `1440×900` 播放页封面列上下居中对齐、不与底部控制区重叠。
- **旧测试脚本兼容**：若有旧验收脚本断言 `.pk-p-hint` 存在并含「滚轮」，那是第三轮旧文案断言，**按用户本轮明确删除指令更新该断言为「不存在 `.pk-p-hint`」**，不要为兼容脚本把 DOM 留着隐藏。

#### ⑤ 工作量与风险

- **工作量**：删 1 行 JSX + 2 行 CSS + 滚轮/点击/回到当前行实测 = **10–15 分钟**。
- **风险**：极低（纯静态节点删除；只要不去碰 `:222-271` 的滚动逻辑就零功能风险）。

---

### ⑦ 「歌词偏移」按钮位置要挪到不显眼的地方

#### ① 现状几何与约束条件

- 现状位置：`StandardPlayerPage.tsx:456-475` 的 `.pk-offset-wrap` 是左列 `.pk-p-cover-col`（`display: flex; flex-direction: column; align-items: center`）的倒数第 2 个子节点（在 `.pk-p-action-row` 之后、`:476 .pk-p-hint` 之前）。
- 桌面 1440×900 实测关键矩形（`r5_probe_out.json → playerBefore`）：
  - `.pk-player-body`：`(60, 88.3)`，宽 `1320`、高 `683.8`（两列 grid：`minmax(300px,1fr)` 左封面列约 x=60..646，`minmax(360px,1.2fr)` 右歌词列约 x=694..1294，列间距 `gap: 48px`）。
  - `.pk-p-action-row`（心形/音质行）：y=`585.8..617.8`（高 32）。
  - `.pk-offset-wrap`：x=`354.2`、y=`631.8`、宽 `84`、高 `36.3`。
  - `.pk-p-lyrics-viewport`（歌词区）：x=`694.0`、y=`154.2`、宽 `599.6`、高 `540`（底 `694.2`）；里面有 `mask-image: linear-gradient(transparent 0%, #000 18%, #000 82%, transparent 100%)`（`:895`），**即歌词区上下各 18%（约 97px）是透明渐变遮罩区，底部约 y=597..694 默认歌词本来就是渐隐的**。
  - `.pk-player-controls`（底部进度条 + 播放控制行）：位于播放页最底部，`padding: 14px 6vw 24px`，y≈`790..880`（`.pk-player-body` 底 `772.1`）。
- **已验收行为硬约束（换位置不能破坏）**：
  1. 菜单从触发按钮**向上弹出**（`bottom: calc(100% + 8px); left: 50%; transform: translateX(-50%); z-index: 95`），菜单高约 `117–127px`、宽约 `116px`；菜单不能超屏幕边界、不能被父容器 `overflow: hidden` 裁切；
  2. `Esc` **只关菜单、不关播放页**：依赖 `PickUpShell.tsx:147` 的 `document.querySelector('[data-pk-quality-menu], [data-pk-offset-menu], [data-pk-panel="immersive-settings"]')` 白名单 + `StandardPlayerPage.tsx:133-160` 菜单自己的 `keydown` 捕获监听（`stopImmediatePropagation()`）。**只要菜单的 `data-pk-offset-menu="true"` 属性保留，无论按钮 DOM 放在播放页哪个角落都成立**；
  3. 菜单点选后保持打开（`onClick` 里只调 `adjustLyricOffset/resetLyricOffset` 不关 `offsetMenuOpen`），外部 `pointerdown` 关闭（`:150-153`）；
  4. 不与滚动中的歌词行重叠误触：注意歌词区 `viewportRef` 上挂了 `onTouchStart/onTouchMove` 和 `wheel` 监听，如果把按钮放在歌词区**内部**（作为 `.pk-p-lyrics-viewport` 的子元素），在手机上点按钮时可能触发歌词区的 `handleTouchStart` 或滚轮浏览状态。因此若放歌词区右下角，**必须放在 `.pk-p-lyrics-viewport` 外面**（与它是兄弟节点，包在一个相对定位容器里），或者点击时 `onPointerDown={e => e.stopPropagation()}`。推荐放在 viewport 外的兄弟容器里，最干净。

#### ② 3 个候选位置详细评估

**候选 A：歌词区外框右下角的小字链接（放在 `.pk-p-lyrics-viewport` 同级右侧，推荐）**

- **DOM 结构**：给右侧歌词列外层加一个相对定位 wrapper（或挂在 `.pk-player-body` 右列格子内的相对容器上）：
  ```tsx
  <div className="pk-p-lyrics-col">            {/* position: relative; min-height: 0; display: flex; flex-direction: column; */}
    <div className="pk-p-lyrics-viewport" …>…</div>
    <div className="pk-offset-wrap pk-offset-wrap-lyrics" data-pk-lyric-offset-control="player">
      <button … className="pk-offset-trigger …">歌词偏移…</button>
      {offsetMenuOpen && (<div className="pk-offset-menu" …>…</div>)}
    </div>
  </div>
  ```
  把偏移块从左列 `.pk-p-cover-col` 移到右列歌词容器底部右侧。
- **具体几何与 CSS**：
  - 方案 A1（放在歌词 viewport 下方右对齐的外侧行，**完全不压歌词**，最稳）：
    - `.pk-offset-wrap-lyrics { align-self: flex-end; margin-top: 4px; margin-right: 6px; }`（按钮在歌词 viewport 底边 `y≈694` 下方 4px 处，即 `y≈698..720`，右对齐到 x≈`1294`）。
    - 菜单向上弹出时：菜单底 = 按钮顶 − 8px ≈ `y=690`，菜单高按现 `13px` 三档计算约 `3×34 + 12 = 114px`（若菜单项 padding 保持 `:1286` 的 `8px 12px`、字号 13px，每项高 `34.4px`，加 gap 2×2 + padding 12 = `119px`），所以菜单顶约 `y=571`、底 `y=690`、x 范围 `[1238, 1354]`（若 `right: 0` 对齐右边缘，把菜单对齐方式改为 `right: 0; left: auto; transform: none`，**避免 `translateX(-50%)` 让 116px 宽的菜单向右探出播放器右边界**——1440 屏右歌词区右边是 1294，菜单若居中在右对齐按钮 `center≈1260` 上则右端为 `1260+58=1318`，虽在视口内但超出了右列右边界 24px；建议在小角落位置用 `.pk-offset-wrap-lyrics .pk-offset-menu { left: auto; right: 0; transform: none; }` 并把动画 keyframe 里 `translate(-50%,…)` 配套加一个专用 keyframe 或保留居中小偏移，**最省事的是让按钮不要绝对贴最右、留 40px 右余量（`margin-right: 46px`），这样原来的 `left:50%; transform:translateX(-50%)` 一字不用改，菜单依然稳稳向上居中弹出！** 推荐后者：菜单 CSS 与动画完全不改）。
  - 方案 A2（放在歌词 viewport 右下角内部悬浮、与「回到当前行」同角）：歌词 viewport 底 `y≈694` 的 18% 底部渐变区（y=597..694）平时歌词很淡，悬浮小字 `歌词偏移` 在 `bottom: 10px; right: 16px`（约 `x=1220, y=666`）观感最「藏在角落里」。但两个冲突要处理：① `.pk-back-current`（「回到当前行 ↓」）也在 `.pk-p-lyrics-viewport` 的 `right: 18px; bottom: 18px`（`:905`），**两者会重叠**！若选 A2，必须给偏移块放 `bottom: 12px; right: 18px`，把 `.pk-back-current` 的位置改为 `bottom: 44px; right: 18px`（或者反过来），还要处理 `mask-image`（`.pk-p-lyrics-viewport` 有 `mask-image` 渐变，**放在它内部的子元素也会被 mask 掉透明度，在 bottom 18px 处 mask alpha 只有约 10–20%，按钮几乎透明看不见！** 所以**绝对不能放进 `.pk-p-lyrics-viewport` 里面**，这是一个很关键的 CSS 陷阱）。
  - **结论：推荐 A1（歌词列容器内、viewport 外部的右下角小字）**，避开 mask、避开 `.pk-back-current`、不遮挡滚动歌词。
- **布局影响**：
  - 左列删除偏移块（和第⑥条 `.pk-p-hint` 一起删）后，左列总高度减少约 `36+14+16+14 = 80px`，封面和歌名会更居中、更挺拔；
  - 右列底部多出一行 `22px` 高的小字行（把 `.pk-p-lyrics-viewport` 的 `height: min(540px,64vh)` 略微减到 `min(516px, calc(64vh - 24px))` 可保持整页总高度完全不变，底部控制条位置不动；或保持 `min(540px,64vh)` 让 `.pk-player-body` 内部 flex 自适应，1440×900 下右列总高 +26px 仍有足够余量——`body` 底 `772`、controls 顶约 `790`，18px 间隙偏小，**建议同步把桌面 `.pk-p-lyrics-viewport` 的 `max-height` 或高度写成 `min(520px, calc(64vh - 24px))`，或者在 A1 中把偏移行放进 `viewport` 与 `controls` 之间现有空隙里（利用 `body` 底到 controls 的间距），实测 `.pk-player-body` 是 `align-items: center` 且高度自适应，改后须截图确认不与 `.pk-player-controls` 挤在一起**）。
  - 与滚动歌词是否冲突：放在 viewport 外，零冲突；鼠标滚轮在按钮上方滚动不会触发歌词浏览（符合预期，它不是歌词区）。
- **移动端表现（390×844 / 360×800）**：右列在窄屏变成下方歌词区（`.pk-player-body` 单列 grid），偏移小字位于歌词区右下角、底部进度条上方——需要先修复窄屏 `.pk-p-lyrics-viewport` 高度（`flex:1` 在 grid 里无效的 bug，见移动端审美 P0），修复后放在歌词区下方外侧 `padding-bottom` 空隙中（`bottom: calc(…控制区高度…)`），不会与底部进度条冲突。窄屏把 `margin-right` 设 `24px` 即可保证 116px 宽菜单不超出右屏边（`360 - 24 = 336`，菜单中心 x=`336-30=306`、右端 `306+58=364 > 360` 会超 4px！所以窄屏用 `margin-right: 64px` 或专用对齐规则 `right: 0; left: auto; transform: none` 更保险——**移动端媒体查询内单独写一次对齐覆盖即可，不要靠 margin-right 猜宽度**）。
- **对「Esc 只关菜单 / 菜单向上弹」的影响**：完全不破坏（`data-pk-offset-menu` 保留；位置在屏幕中下部 y≈700，菜单顶约 y≈570 > 0，向上弹出空间充足；`max-height: 560px` 矮屏媒体查询 `:1299` 已有向下翻转兜底）。

**候选 B：并入封面下方操作组（心形 / 音质按钮所在那一行）的最右侧**

- **DOM 结构**：把 `.pk-offset-wrap` 作为第 3 个直接子元素放进 `.pk-p-action-row`（`StandardPlayerPage.tsx:408` 的 `<div className="pk-p-action-row">` 内，放在 `HeartButton` 与音质按钮之后），删掉原来 `:456-475` 的独立一行；CSS `.pk-p-action-row` 原本 `gap: 16px`（`:893`），偏移按钮作为行内最后一个轻量小字（`font-size: 11px; opacity: .55`）跟在音质按钮后面（当音质按钮不存在时，也跟在心形按钮右侧 `margin-left: 8px`）。
- **布局影响**：
  - **零额外行高**：直接把左列高度缩掉原来的 `36+14`（或加 `hint` 共 80px），封面列明显变紧凑；
  - 与音质菜单的相对位置：音质菜单是 `up` 向上弹的（`.pk-quality-menu` `:1111` `bottom: calc(100% + 8px); min-width: 196px`），偏移菜单也从这行向上弹，两者都在 y≈`585..618` 上方弹出 `119px` 高的菜单（菜单顶约 `y=450`）——**不会超出封面顶部，也不会盖住歌名（歌名在 `y≈420–460`，菜单顶 450 可能轻微擦到歌名下缘，因为菜单中心在按钮 x 处，而按钮在封面右侧 x≈430–480，菜单覆盖 x≈390..480、y≈450..570，歌名「屋顶」居中在 x≈365..435 附近，可能有一点重叠左半部分但 z-index 95 在歌名之上、毛玻璃底可读，不算问题）**；
  - 视觉关联性：和「心形、音质」这两个「这首歌的次级设置」放在一起，**逻辑上最成组**（音质和歌词偏移都属于「这首歌的播放微调」），比孤零零在歌词角落更符合用户心智。
- **移动端表现**：窄屏 `.pk-p-action-row` 在封面上方还是下方？实测窄屏封面列顺序为封面 → 歌名 → 歌手专辑 → 来源胶囊 → `.pk-p-action-row`（y≈449）→ 偏移按钮。把偏移并入 `.pk-p-action-row` 后在窄屏 y≈`449` 行右侧，菜单向上弹 `119px` 到 `y≈322..441`——**在 390×844 下正好落在封面（y≈108..318）下方的空白带**，不会盖住歌名（歌名 y=336..366！注意：`y=322` 菜单顶会盖住歌名 y=336..366，但菜单是毛玻璃实底胶囊、点完 `Esc` 即关，且只有用户主动点开菜单时才临时出现，属于正常的弹出层遮挡，不是布局缺陷）。
- **菜单宽度防超屏**：在窄屏 `.pk-p-action-row` 居中，按钮在行右端 `x≈240–280`，菜单向上居中弹出右端约 `280+58=338 < 390`，360 屏右端约 `270+58=328 < 360`，**天然不超屏**。
- **对「Esc 只关菜单 / 向上弹」的影响**：完全不破坏，与音质菜单 Esc 互不干扰（两个菜单各自有捕获监听，`Esc` 时谁开着关谁——若两个同时开着，两个监听都会 `stopImmediatePropagation`，先注册的音质菜单先执行并阻止后续，导致偏移菜单没关上！**注意一个现有小坑**：`StandardPlayerPage.tsx:92` 和 `:133` 都是 `window.addEventListener('keydown', onKey, true)` 且都调 `e.stopImmediatePropagation()`，如果用户同时打开音质菜单和偏移菜单再按 `Esc`，先注册的音质菜单监听会拦截并只关音质菜单。可以在互斥上顺手做一行改进：打开偏移菜单时 `setQualityMenuOpen(false)`、打开音质菜单时 `setOffsetMenuOpen(false)`——像原生播放器一样一次只开一个弹层菜单，**既避免两个向上菜单叠在一起互相遮挡，又根治 Esc 只关一个的歧义**。强烈推荐在⑤⑦顺手加上这两行互斥关闭）。

**候选 C：放进顶部次级工具条（左上角「正在播放 · 来自 xxx」右侧，或右上角「列表」按钮左侧）**

- **位置**：放在 `.pk-player-top-left`（`:305`）来源文字后面，作为一个 `11px` 小灰字「歌词偏移」。
- **布局影响与致命缺点（为什么不推荐放顶部）**：
  1. **与「向上弹菜单」物理冲突**：按钮在页面最顶部 `y≈22..70`。如果菜单向上弹（`bottom: calc(100% + 8px)`），菜单底在 `y≈14`，高 `119px`，**菜单顶会到 `y = -105px`，直接弹出屏幕上方被裁掉看不见**！CSS `:1299` 的 `@media (max-height: 560px)` 只在矮屏翻转，900px 高屏幕下按钮在顶部仍然向上弹就会飞出屏幕。要放顶部就必须破例改成「向下弹」——**直接违反用户第四轮拍板的「向上弹菜单」铁律**。所以顶部候选在技术上就与已定口径冲突，**明确不推荐，不选**。
  2. 放在左上角「正在播放 · 来自 xxx」旁边也会和长歌单名争抢横向省略空间（窄屏顶栏本身已经挤到只剩 `16px` 宽的返回键，见移动端审美）。

#### ③ 推荐结论（Q6 拍板）

- **推荐顺序：B（并入心形/音质操作行右端，弱化小字）≈ A1（歌词区右下角 viewport 外侧小字） > C（不推荐，违反向上弹）**。
  - 如果用户最在意「封面下面那堆东西越少越干净、歌名来源区最素净」→ 选 **A1**（挪去右侧歌词区右下角），左封面列只剩大封面 + 歌名 + 歌手专辑 + 小来源胶囊 + 心形，非常干净。
  - 如果用户最在意「功能成组、好找、手机上菜单不挡歌名也不超屏」→ 选 **B**（放在心形/音质行最右端弱化成小字，并加与音质菜单的互斥关闭）。
  - 本报告**默认推荐 A1 或 B 二选一**（把两者作为 Q6 的前两个选项，并把第⑤条「弱化小字样式」默认绑定到选中的位置上；Q6 第三项可给「保留在封面下方原位、只缩小弱化不挪位置」作为保守对照，避免给用户一个明知违反「向上弹」的坏选项——**因此 Q6 三个可选项设为：A1 歌词区右下角 / B 心形音质行最右端 / Z 原位保留仅弱化**）。

#### ④ 影响面、回归项、工作量与风险

- **回归清单**：
  1. 菜单位置：在 1440×900、1280×800、390×844、360×800 四种尺寸下打开偏移菜单，断言菜单矩形 `top >= 0 && bottom <= innerHeight && left >= 0 && right <= innerWidth` 且 `menu.bottom < trigger.top`（确保是**向上弹**）。窄屏若需要右对齐，用 `@media (max-width:767.98px)` 里的专用规则（并同步处理动画 keyframe 的 `translateX(-50%)`，防止动画最后一帧把右对齐菜单拉偏——**踩坑点**：`@keyframes pkOffsetMenuUp` 的 `to { transform: translate(-50%,0) scale(1) }` 写死了 `-50%`！如果改 `left:auto; right:0` 不覆盖 `transform`，动画结束后 `animation-fill-mode: both` 会一直保持 `translate(-50%,0)` 把菜单往左拉偏半个身位！**所以最稳妥是不改菜单 `left/transform` 定位，只调整按钮的水平落点让居中弹出天然落在屏幕内**，或者新增一个 `.pk-offset-menu.align-right` 类配独立 `@keyframes pkOffsetMenuUpRight`（`from { opacity:0; transform: translateY(8px) scale(.96) } to { opacity:1; transform: none }`）。写报告和给实施轮提示这一点非常关键！）。
  2. Esc：开菜单按 Esc → 菜单消失、`playerOpen === true`、焦点回到 `[data-pk-offset-trigger]`；若同时开音质菜单（加互斥后已不可能同时开）仍 Esc 正常。
  3. 点选保持打开：点 `+0.1` → 菜单仍在、按钮文字变「歌词偏移 +0.1s」；点「归零」→ 变回「歌词偏移」四字且菜单仍开；点菜单外部 → 菜单关闭。
  4. 歌词滚轮、点歌词跳转、「回到当前行」正常（与第⑥条一起回归）。
- **工作量**：移动 JSX 节点 + 定位/对齐 CSS 15 行 + 菜单互斥 2 行 + 四尺寸位置与 Esc/三档回归 = **30–45 分钟**（可与⑤合并同批实施，⑤+⑥+⑦合计约 60–75 分钟纯代码+测试）。
- **风险**：中低（主要是窄屏菜单水平对齐与 `pkOffsetMenuUp` keyframe 的 `translateX(-50%)` 耦合、以及与音质菜单叠开；按上面互斥与专用对齐规则即可消除）。

---

### ⑧ 沉浸歌词页调节面板：右侧调节选项的文字太大（只降右侧，保持左侧不变）

#### ① 复现证据（左/右文字 px 与来源 CSS 分开实测）

桌面 1440×900，进入沉浸层（按 `I` 或点「沉浸歌词」）→ 点右上角「调节」打开 `.pk-im-settings`（实测面板宽 **`300px`**、高 **`487.56px`**、`padding: 12px 14px`），截图 `shots/11-dark-immersive-panel.png`（右侧面板截图一眼可见右侧「自动 / 小 / 标准 / 黑体」比左侧「对齐方式 / 字号 / 歌词微调」的字号明显大一圈）。

**左侧标签（`<span className="pk-im-set-label">`）实测**：
- 来源 CSS：`pickupTheme.css:1178` `.pk-im-set-label { font-size: 12px; color: rgba(255, 255, 255, .82); white-space: nowrap; display: inline-flex; align-items: center; gap: 4px; flex-shrink: 0; }`
- 实测 `font-size: 12px`、`font-weight: 400`、`line-height: 17.4px`、`color: rgba(255,255,255,.82)`。「对齐方式」宽 `48px`（4 字 × 12px = 48px，精确吻合 `12px`）。
- 标签内的 `<em>` 数值（如「字号」旁的 `100%`、「歌词微调」旁的 `0.0s`、`1.00×`）：来源 `:1179` `.pk-im-set-label em { font-style: normal; font-size: 11px; color: rgba(255,255,255,.55); }`，实测 **`11px`**（因为 `<em>` 不是 `<button>`，没被 `font: inherit` 压）。

**右侧选项（`<button>`）实测**：
- 来源 CSS 与实测对照（证据 `r5_probe_out.json → theme_dark.immersivePanel` 与 `r5_font_rootcause.json`）：

| 右侧控件 | DOM 行号（`ImmersiveClassicPage.tsx`） | 来源 CSS | 设计字号 | **线上实测字号** | 实测 `line-height` | 实测 `padding` | 实测单个尺寸 |
|---|---|---|---|---|---|---|---|
| 分段选项按钮「自动/左/中/右」「小/标准/大/特大」「黑体/宋体/等宽」「自适应/旧版」 | `:292`、`:308`、`:332`、`:353-354`（class `pk-im-seg-btn`） | `:1181` `.pk-im-seg-btn { font-size: 11.5px; line-height: 1.4; … padding: 3px 9px; }` | `11.5px` | **`14px`** | `20.3px`（继承 14×1.45） | `3px 9px` | 1 字 `32×26.3`，2 字 `46×26.3` |
| 右侧微调按钮「−0.1s / +0.1s / 归零」 | `:316-318`（class `pk-im-offset-btn`） | `:1305` `.pk-im-offset-btn { font-size: 11px; line-height: 1.4; … padding: 3px 7px; }` | `11px` | **`14px`** | `20.3px` | `3px 7px` | `52.7 × 28.3` |
| 面板头部右侧「重置」按钮 | `:278`（class `pk-im-settings-reset`） | `:1175` `font-size: 11px; padding: 3px 10px` | `11px` | **`14px`** | `20.3px` | `3px 10px` | `50 × 28.3` |
| 开关 `.pk-im-switch`（逐字旋转、防止文字重叠） | `:345`、`:387` | `:1185`（无文字） | — | — | — | — | 固定 `42 × 24px` |
| 滑杆 `<input type="range">`（呼吸浮动、单词间距） | `:360`、`:370` | `:1191` `height: 18px` | — | — | — | — | 宽满行（约 `268px`）高 `18px` |

- **为什么用户说「左侧标签字相对可以，右侧选项字太大」**：
  - 左侧 `12px`，右侧实测 **`14px`**——右侧确实比左侧大 **2px（大 16.7%）**；
  - 右侧选项都套在胶囊分段框（`.pk-im-seg` `padding: 2px`，`:1180`）或独立胶囊按钮里，字号 14px 导致单字按钮宽 `32px`（2 倍于 12px 字宽），横向占满左侧标签剩下的空间；激活按钮还是白底深字 700 粗体（`.pk-im-seg-btn.active` `:1184` `background:#f4f4f6; color:#14151a; font-weight:700`），视觉上又白又亮又大。

#### ② 根因

1. 直接根因：`pickupTheme.css:211-215` 的 `.pk-root button { font: inherit }`（具体见公共根因 1.2）把 `.pk-im-seg-btn`、`.pk-im-offset-btn`、`.pk-im-settings-reset` 的 `font-size` 和 `line-height` 全部压成 `14px / 1.45`。左侧 `.pk-im-set-label` 是 `<span>`，所以它的 `12px` 没丢——**左右两侧对比失调的根本原因是「右侧按钮丢字号、左侧标签没丢」**。
2. 次要叠加：激活态 `.pk-im-seg-btn.active`（`:1184`）`font-weight: 700` 因双类 specificity `(0,2,0)` 生效，在偏大的 `14px` 字号上更显胀。

#### ③ 改动方案（只降右侧、保持左侧不变、绝不动歌词字号档位）

**第一步：修公共根因（全站按钮字号恢复各自的显式声明）**
- `:213` `font: inherit;` → `font-family: inherit;`。
- 仅这一步做完（不改其他任何规则），右侧按钮就会自动回到源码原本设计的字号：
  - `.pk-im-seg-btn` → `11.5px`（`line-height` 恢复 `1.4` = `16.1px`，按钮总高从 `26.3px` 降到 `3×2 + 16.1 = 22.1px`）；
  - `.pk-im-offset-btn` → `11px`（`line-height: 1.4` = `15.4px`，按钮高 `15.4+6 = 21.4px`，宽度缩到约 `44px` 每个，`−0.1s / +0.1s / 归零` 三个加间距从 `52.7×3` 缩到约 `44×3 + 8 = 140px`）；
  - `.pk-im-settings-reset` → `11px`（高 `15.4+6 = 21.4px`）。

**第二步：按用户「降低这个字号」的进一步要求，把右侧选项定在 `11px`（推荐）还是保留 `11.5px`（Q7 拍板）**

- **左侧不动**：`.pk-im-set-label` 保持 `12px` / `color: rgba(255,255,255,.82)`（`:1178` 一行不改），`.pk-im-set-label em` 保持 `11px`（`:1179` 不动）。这样左侧 12px 依然略大于或等于右侧 11px，主次分明。
- **右侧推荐参数（Q7=A 推荐）**：
  ```css
  /* 面板标题保持 13px 不动（:1174） */
  .pk-im-settings-reset { font-size: 11px; padding: 2px 9px; }                       /* :1175 微调 padding 纵向 3→2 */
  .pk-im-seg { padding: 2px; gap: 2px; }                                             /* :1180 不变 */
  .pk-im-seg-btn { font-size: 11px; line-height: 1.35; padding: 3px 8px; }          /* :1181：11px，padding 横向 9→8、纵向 3 保持 */
  .pk-im-seg-btn.active { background: #f4f4f6; color: #14151a; font-weight: 600; }  /* :1184：字重 700→600，减少白底块的“粗重感”（可选但推荐） */
  .pk-im-offset-btn { font-size: 11px; line-height: 1.35; padding: 3px 6px; }       /* :1304-1314 的 font-size 本来就是 11px 不用改，padding 7→6 */
  ```
  - 右侧选项新尺寸估算：单字按钮宽 `11 + 16 = 27px`（原 `32px`），高 `14.85 + 6 ≈ 21px`（原 `26.3px`），「−0.1s」宽约 `40px`。
  - **内边距是否要同步缩小以免面板出现空隙？——需要微调，理由如下**：
    - `.pk-im-set-row`（`:1177`）是 `display: flex; align-items: center; justify-content: space-between; padding: 7px 2px`。行高由该行**最高的子元素**决定。当右侧按钮从 `26.3px` 降到 `21px` 后，如果行里只有文字标签（17.4px）和按钮（21px），行高仍由按钮的 `21px` 撑住，行总高从 `26.3+14 = 40.3px` 缩到约 `35px`——**这不会「出现空隙」，而是每行自然变紧凑约 5px**，8 行排下来面板总高度会从 `487.6px` 降到约 **`450px` 左右**（更紧凑、更符合用户之前「面板紧凑」的偏好）。
    - 唯一需要注意的是「歌词微调」那一行左侧标签含 `11px` 的 `<em>0.0s</em>`，行高不受影响；「呼吸浮动 / 单词间距」是 `<input type="range" height: 18px>` 的滑杆行，行高不受分段按钮变矮影响。因此**不需要额外给 `.pk-im-set-row` 加高或补空隙**，保持 `padding: 7px 2px`（或微调到 `6px 2px`，面板更紧）即可，按钮纵向 `padding` 保持 `3px` 最自然（保证分段胶囊内部上下留白均匀，不会「字顶着胶囊上下边」）。
  - **激活字重 700→600**：强烈建议顺手改（用户说「太大了」，一部分观感来自激活项白底 + 700 粗体在黑底上膨胀；改 600 或 700 皆可拍板，600 更秀气，不改变选中态白底高辨识度的设计）。

- **「字号档位」与「面板选项文字字号」严格区分声明（防误伤）**：
  - 面板左侧标签里叫「字号」（`ImmersiveClassicPage.tsx:298`）那一行控制的是**歌词本身的字号倍率 `lyricFontScale`**，对应四个档位常量 `FONT_SCALE_STOPS`（`:55-60`）：**`0.85`（小）/ `1.0`（标准）/ `1.15`（大）/ `1.3`（特大）**，点击调用 `setLyricFontScale(item.value)`（`:306`），store 钳制在 `[0.85, 1.3]`（`pickupStore.ts:1905-1908`）。
  - 传给 `VisualizerRenderer` 的是 `lyricsFontScale={lyricFontScale}` 和 `subtitleFontScale={Math.min(1.3, Math.max(0.85, lyricFontScale))}`（`:225-226`）。
  - **本次只改 `.pk-im-seg-btn` 按钮的文字 CSS `font-size: 11px`**，它改的是按钮上「小 / 标准 / 大 / 特大」这四个字的显示大小，**完全不碰 `FONT_SCALE_STOPS` 的数值、不改 `lyricsFontScale` prop、不改歌词在屏幕上的实际字号大小**。回归时明确验证：切「小/标准/大/特大」后沉浸歌词 `mainFontSize` 仍按 `0.85 / 1.0 / 1.15 / 1.3` 倍变化（1440 屏下歌词主字实测当前为 `clamp(2.25rem, 6vw, 4.5rem)` × `lyricFontScale`，1440 宽时 `6vw = 86.4px` 被 max `4.5rem=72px` 封顶，实测主字 `72px`，倍率 ×0.85 = 61.2px、×1.3 = 93.6px）。

- **窄屏面板适配（顺便检查，不动面板宽度逻辑）**：
  - 窄屏 `pickupTheme.css:1200` 里 `.pk-im-settings { top: 62px; right: 12px; left: 12px; width: auto; max-height: 50vh; }`（覆盖了桌面 300px 宽为满宽减 24px），实测在 390 屏面板宽 `358px`、高 `422px`、`scrollH: 486px`、`overflow-y: auto`（**超出屏幕高度的情况不存在，会自动滚动**，`outOfViewport: false`）。桌面 `width: 300px` 不受影响。
  - 窄屏下右侧 `11px` 按钮更小后，触控点选热区会变矮（约 21px 高）。建议在 `@media (max-width: 767.98px)` 内只把**窄屏**的 `.pk-im-seg-btn` 纵向 padding 设为 `5px 8px`（视觉字号仍是 11px 小字，但按钮高变成 `14.85+10 = 25px`，外加分段容器间隙后每行更好点），或者加透明 hit-area。**桌面端保持 `padding: 3px 8px` 紧凑不变。**

#### ④ 影响面与回归项

- **公共根因 `font: inherit` → `font-family: inherit` 会影响全站按钮字号**（详见 1.2 表格）：这是好事（全站按钮恢复设计字号），但必须按 1.2 的回归清单过一遍（偏移按钮、底部 Tab 11px、广场分类 chip 12px、chip-btn 11px、沉浸胶囊 12px、列表 12px、音质按钮 12px）。
- 回归检查：
  1. 左侧标签 `.pk-im-set-label` 实测仍为 `12px`、颜色 `rgba(255,255,255,.82)` 不变；左侧 `<em>` 数值 `11px` 不变；面板标题 `.pk-im-settings-title` 仍 `13px / 700`。
  2. 右侧按钮实测为 `11px`（按 Q7 选择）且不再有 `14px`。
  3. **歌词四档字号回归**：依次点 `[data-pk-font-scale="0.85"] / [1] / [1.15] / [1.3]`，确认 `data-pk-lyric-font-scale` 属性对应变化，且渲染出的主歌词字像素大小确实按比例缩放；不竖排（`:1089` 窄屏按钮字号 11px 下，「返回播放页」116px 宽在 360 屏仍一行放下：`360` 宽下顶部 4 个按钮宽 `116 + 74 + 74 + 38` 是修复前 14px 的值，根因修复后 `.pk-im-pill` 窄屏回 `11px`，「返回播放页」宽缩到约 `98px`、「调节」约 `62px`、「全屏」约 `62px`、`×` `38px`，加间隙总宽约 `290px`，在 360 屏减去左右 `32px` padding 得 `328px` 内**更宽松，绝不换行竖排**）。
  4. 对齐四档（自动/左/中/右）、歌词微调（−0.1s/+0.1s/归零）、字体（黑体/宋体/等宽）、逐字旋转、排版模式、呼吸浮动、单词间距、防止文字重叠、重置按钮功能逐一实测点击有效；「重置」按钮（`:278`）当前行为是 `resetClassicTuning(); setLyricAlign('center'); setLyricFontScale(1); setLyricFontStyle('sans'); resetLyricOffset();`（注意默认对齐 store 初始值就是 `'center'` 见 `pickupStore.ts:119`，保持不变）。
  5. `Esc` 只关面板不退出沉浸层（实测 `immersiveAfterEscPanel = {panelOpen:false, immersiveOpen:true}` 当前已通过，保持）。

#### ⑤ 工作量与风险

- **工作量**：公共根因 1 行（5 分钟）+ 右侧选项 CSS 5 行调整（10 分钟）+ 全站按钮字号与沉浸调项回归（25–35 分钟）= **40–50 分钟**（若根因 1 行已和⑤共用，本条净增约 **30 分钟**）。
- **风险**：中低（根因修复波及全站按钮 `font-size`，若某些按钮依赖继承 14px 而自身没写 `font-size` 且里面有纯文本，会从 14px 变成浏览器 UA button 默认的 `13.33px`——这正是踩坑预案第 1 条要重点查的点；对本面板本身，所有按钮都显式写了 `font-size`，无 UA 默认回退风险）。

---

### ⑨ 沉浸歌词页是否补回 Folia 原版的其他可调项（歌词样式、背景类型等），并说明哪些能因性能砍掉

> 用户原话：「原本 Folia 的沉浸式歌词应该有很多可调节的选项吧，比如歌词样式、背景类型之类的。当然，如果考虑到性能问题，你可以跟我提出哪些可以因为性能优化掉。」

#### ① 先纠正一个预期差：classic 专属 `ClassicTuning` 其实 6 项已经全部补回并生效了

去读 Folia 原版实现（`src/components/visualizer/classic/`、`settingsPanels.tsx`、`src/types.ts`）核对：

- `ClassicTuning` 类型定义（`src/types.ts:493-502`）与默认值（`:504-511`）：

| 字段 | 类型 / 取值范围 | 原版默认值 | 原版设置面板（`settingsPanels.tsx:38-119` `ClassicSettingsPanel`） | 拾音沉浸面板是否已接入（`ImmersiveClassicPage.tsx` 行号） |
|---|---|---|---|---|
| `lyricAlign`（歌词对齐，拾音新增字段，`types.ts:500-501`） | `'auto' \| 'left' \| 'center' \| 'right'` | 原版 `auto`；拾音默认 `'center'`（`pickupStore.ts:119`） | `:87-98` Segmented（自动/左/中/右） | **已接入**（`:281-295`，`classicTuning.lyricAlign` 透传 `:187`；实测 `lyricAlign` 切左/中/右真实改变整行 `justify-start/center/end`，`Visualizer.tsx:173-176`） |
| `enableWordRotation`（逐字旋转） | `boolean` | `true` | `:61-66` Toggle（+ 快捷控制 chip） | **已接入**（`:338-348` `data-pk-tuning="wordRotation"` → `classicTuning.enableWordRotation` `:182`） |
| `useLegacyLayout`（排版模式 自适应/旧版） | `boolean` | `false` | `:67-76` Segmented | **已接入**（`:350-356` `layout-adaptive`/`layout-legacy` → `:184`；切旧版会禁用单词间距与防重叠 `:373/:385`） |
| `breathingFloatMultiplier`（呼吸浮动倍率） | `number` 0–2，步长 0.05 | `1`（`1.00×`） | `:77-86` SliderRow 0..2 step .05 | **已接入**（`:358-366` range 0..2 step .05 → `:183`） |
| `wordSpacing`（单词间距倍率） | `number` 0–2，步长 0.05 | `0.7`（`0.70×`） | `:100-109` SliderRow（`Reveal` 在 `!useLegacyLayout` 内） | **已接入**（`:368-377` range 0..2 step .05 → `:185`，旧版时 disabled） |
| `avoidOverlap`（防止文字重叠） | `boolean` | `false` | `:110-115` Toggle（`Reveal` 在非旧版内） | **已接入**（`:379-390` `data-pk-tuning="avoidOverlap"` → `:186`） |

- 另外还有 3 个不属于 `ClassicTuning` 但已接入的项：**字体** `lyricFontStyle`（黑体 sans / 宋体 serif / 等宽 mono，`:43-47, :322-336`，透传到 `theme.fontStyle` `:178`）；**歌词字号** `lyricFontScale` 四档（`:297-311`）；**歌词时间偏移** `lyricOffsetMs`（`:313-320`，拾音自有功能，原版 classic 没有）。这些状态都由 `pickupStore.ts` 持久化在 localStorage（`pickup_lyric_*` / `pickup_classic_tuning`），注意：**它们存在拾音自己的 key 里，与原版 Folia 的 `classic_tuning`（`classic/tuning.ts:29`）是两套存储 key，互不冲突**。

- **那用户觉得「原版应该有很多歌词样式、背景类型」是从哪来的？**——来自原版 Folia 除了 `ClassicSettingsPanel` 之外，在**设置窗口「歌词样式」页**（`VisPlaygroundSettingsPanel.tsx`）和**播放面板「外观」区**（`AppearanceSection.tsx`）提供的**通用外观项、背景类型选择、各背景专属参数、副字幕/和声/性能开关**。这些在拾音的 `ImmersiveClassicPage.tsx` 里**大部分被写死了**（比如 `IMMERSIVE_THEME` `:21-29` 把 `animationIntensity` 写死为 `'normal'`、`fontWeight` 写死 `700`（`:179`）、`background.mode` 写死 `'common'`（`:232`）、`useCoverColorBg: true`、`disableGeometricBackground: true`、`disableVignette: false`（`:234-236`）——**背景参数里的 `opacity` 没传，导致用 `common` 默认罩层透明度 `0.75`（`:common/entry.tsx` 里 `common?.opacity ?? 0.75`），这就是为什么当前沉浸背景看起来像一块「75% 深紫色灰罩、只隐约透一点封面色」的灰蒙背景，封面柔光色被深紫底色盖掉了 75%**！）。

#### ② 原版实际提供的可调项全集 + 拾音现状 + 三档分组建议

下面把与 **classic 沉浸层**真实相关（对 classic 的 `Visualizer.tsx` 或其宿主 `VisualizerRenderer / VisualizerBackdrop / VisualizerSubtitleOverlay / VisualizerHarmonyOverlay` 生效）的可调项**逐项列出：名称、类型与取值、原版默认值、影响范围、拾音是否已覆盖/写死**，并给出三档建议：**① 建议补回**、**② 建议不做（因性能优化掉或视觉冲突）**、**③ 可做但有性能代价（给开关/降级设计）**。

##### A. 歌词样式类（作用于 classic 主歌词 `theme` / `lyricsFontScale` / `classicTuning`）

| 编号 | 可调项（原版名称 / 字段） | 类型与可选值 | 原版默认值 | 影响范围与代码依据 | 拾音现状 | 建议档位与理由（成本 + 与现有项是否冲突） |
|---|---|---|---|---|---|---|
| A1 | 字体风格 `theme.fontStyle` | `'sans' \| 'serif' \| 'mono'`（原版另有 `'custom'` 自选系统字体族，`VisPlaygroundSettingsPanel.tsx:374-386`） | 主题默认（拾音 `'sans'`） | 影响整行字体栈（`resolveThemeFontStack`），`classic/Visualizer.tsx:183,374` | **已覆盖**（黑体/宋体/等宽 3 档，`:43-47`） | **① 已覆盖**；其中「自定义系统字体」列为 **② 建议不做**：需要 `fontFamily` 字符串选择器或系统字体枚举 API（兼容性差，Web 上只能列常见中文字体名），且用户已定字体风格克制。 |
| A2 | 字号 `lyricsFontScale` | 数值倍率（原版 slider 常用 0.85–1.4，拾音四档） | `1` | 主歌词 `clamp(2.25*scale rem, 6*scale vw, 4.5*scale rem)`（`Visualizer.tsx:146`） | **已覆盖**（四档 `0.85/1.0/1.15/1.3`，`:55-60`，第三轮已定） | **① 已覆盖，不动**（四档是第三轮拍板结果，严禁改回连续滑杆或改数值）。 |
| A3 | **字重 `theme.fontWeight`（字体粗细）** | 数值 `100–900`（步进 10 或预设档 `400/500/600/700/800`） | 跟随主题（拾音当前写死 `700`） | 主歌词与单词测量宽度（`resolveThemeFontWeight(theme, 700)`，`Visualizer.tsx:184/193`、`GlowWord.tsx:80`） | **写死 `fontWeight: 700`**（`:179`） | **① 建议补回（推荐第一批）**。理由：classic 逐字旋转+辉光风格下，700 粗体在浅色/复杂背景上略「糊成一团」，很多用户喜欢 500/600 清秀字重；不同字重对 `measureWordWidth` 影响已被 `Visualizer.tsx:193` 原生纳入字宽计算，不破坏排版。实现成本极低（store 加 `lyricFontWeight`，持久化，四档分段按钮 `常规 500 / 中黑 600 / 粗体 700` 三档即可，默认保持 `700` 不改用户当前观感）。 |
| A4 | **动效强度 `theme.animationIntensity`** | `'calm' \| 'normal' \| 'chaotic'`（平静 / 标准 / 张扬） | `'normal'`（`AppearanceSection.tsx:62` `ANIMATION_INTENSITIES = ['calm','normal','chaotic']`，`:171-175` 切换） | 影响每行随机水平/垂直排布范围、词间随机偏移、最大旋转幅度、整体呼吸距离与周期（`Visualizer.tsx:156-196, 195-196, 325-331`，以及 `glowWordVariants` 离场 rotation 速度） | **写死 `'normal'`**（`IMMERSIVE_THEME:28`） | **① 建议补回（推荐第一批，但放次级位置）**。用户原话点名「歌词样式」时，原版 classic 最典型的样式差异就是「平静居中不旋转 vs 标准流光 vs 夸张散跳」三档。成本：把 `theme.animationIntensity` 绑定到 store 一个枚举值并传 3 档小按钮 `平静 / 标准 / 灵动`。注意与现有「对齐方式」的相互作用：`calm` 时 `justifyOptions` 只有 `justify-center`（`:163-165`），但 `lyricAlign` 固定左/右时 `fixedJustify` 仍会生效（`:176` 三元判断：`alignPref === 'auto'` 时才走 `justifyOptions`，固定 left/right 优先），所以**不与已验收的对齐功能冲突**。性能代价：`calm` **更省**（baseSpread=0、baseRotate=0，位移更小）；`chaotic` 动画幅度大些但仍是 transform/opacity，不会显著增加重排（前提是先修下面性能预算里的 `theme` 引用问题）。 |
| A5 | 逐字旋转、呼吸浮动、单词间距、排版、防重叠、对齐 | `ClassicTuning` 6 项 | 见上表 | classic 专有排版与逐词动效 | **已 6/6 覆盖** | **① 已覆盖，保持不动**。唯一小提示：原版 `settingsPanels.tsx:99-116` 在 `useLegacyLayout=true` 时是把「单词间距/防重叠」**整行隐藏（`Reveal`）**，拾音是「保留但 `disabled` 变灰」（`:373/:385`）。两种都可接受，拾音的「变灰」对用户更可见（知道旧版模式下这两项不可用），不用改。 |
| A6 | 歌词/画面整体不透明度 `visualizerOpacity` | 数值 `0.2–1.0`（默认 `1`） | `1`（`VisPlaygroundSettingsPanel.tsx:424-432`） | **作用于整个背景 + 歌词 + 舞台层的父容器 opacity**（`VisualizerBackdrop.tsx:128` `style={{ opacity: props.visualizerOpacity ?? 1 }}`），**不是只调歌词字透明度**！ | 未传（默认 `1`） | **② 不建议补回（语义与名字不符）**：原版这个 prop 名叫 `visualizerOpacity`，但挂在 `VisualizerRenderer` 上时，它会作用于 `VisualizerBackdrop` 容器（包含背景层与歌词一起变淡），在拾音沉浸层里把背景也一起变淡只会透出后面的黑底/兜底色，意义不大；如果用户想要的是「歌词本身淡一点」，靠字色或字重即可。若后续确认为调背景透明度，用下面 B2 的 `background.common.opacity` 或局部遮罩代替。 |
| A7 | 辉光强度 / 彩虹色词色等 `wordColors` / 辉光样式 | 拾音主题固定 `IMMERSIVE_THEME`（`backgroundColor: #120d16, primaryColor: #fff, accentColor: #ffd9c7, secondaryColor: #f4bfa8`） | 主题自带 | `resolveWordColor(word.text, theme.wordColors, theme.accentColor)`（`Visualizer.tsx:388`）：无 `wordColors` 时走 `accentColor` 暖杏色高亮；`GlowWord` 辉光半径固定（`wordGlow.ts:71`：normal 模式 `text-shadow` 半径 `20px / 40px`） | 固定暖白+暖杏配色（**没有任何用户开关**） | **② 不建议补「辉光强度滑杆」**：因为 classic 的辉光半径写死在 `wordGlow.ts`（`glowRadii` 20/40px），并没有暴露 `glowIntensity` prop 给 classic（`ClassicTuning` 里没有 `glowIntensity`，`CadenzaTuning` 才有），要做得改 Folia 原版 `GlowWord`/`wordGlow` 核心——改动面大、且动态改 text-shadow/滤镜半径正踩下面「Linux fd 泄漏与逐帧重栅格化」的性能大坑。**不碰**。 |
| A8 | 智能动感 / 节拍特效 `smartBeat` | 对象 `{ mode: 'off'\|'on'\|'auto', effects: {...} }`（`types.ts:776-785`） | `mode: 'off'` | 原版由 `services/beatFx` 驱动节拍分析（Web Worker WASM / GPU 模型），classic 的注册项没有声明自己的 `beatEffects`（只有 Latent 背景有一个 `retired: true` 的旧效果） | 未开启（默认 `off`） | **② 建议因性能与复杂度砍掉（明确不做）**。仓库 `types.ts:771-775` 注释说明节拍特效依赖 `beat_this` 节拍或 `htdemucs` 鼓点分离模型，涉及后台音频模型推理与 GPU/Worker 分析（precache 里还能看到 `beatThisGpu.worker`、`automixAnalysis.worker` 等），对 classic 歌词本身收益极小、对低配电脑/手机性能与内存负担大。默认 `off` 状态最省，保持关闭、不进面板。 |

##### B. 背景类型与各背景参数（用户点名的「背景类型」）

原版背景模式枚举：`src/types.ts:1141` `BuiltinVisualizerBackgroundMode = 'common' | 'monet' | 'nomand' | 'latent' | 'url' | 'sora'`（6 种内置）。原版播放面板「背景」切换器在 `AppearanceSection.tsx:292-301`（`ModeStepperRow` 切换 `visualizerBackgroundMode` + 「更多」按钮 `openBackgroundSettings` 打开各背景设置卡），原版的各背景配置通过 `VisualizerRenderer` 的 `background` prop（`VisualizerBackgroundConfig` 类型，`backgrounds/definition.ts:16-30`）传入。

**当前拾音怎么传的**（`ImmersiveClassicPage.tsx:231-238`）：
```tsx
background={{
    mode: 'common',
    common: {
        useCoverColorBg: true,
        disableGeometricBackground: true,
        disableVignette: false,
    },
}}
```
同时页面底层还有一层自己写的静态兜底渐变 `fallbackBg`（`:191-192, :204`，用 `COVER_PALETTES[song.cover % 12]` 三个大 radial-gradient 画的暖色团）和 `pk-im-vignette` 暗角层（`:243`）。

**先实测说明为什么现在的沉浸背景是「灰紫块」**：`common/entry.tsx` 在 `useCoverColorBg: true` 时先画 `FluidBackground`（封面模糊柔光 canvas，320px 宽小画布烘焙放大，很轻量），然后在它上面盖一层 `backgroundColor: theme.backgroundColor` 的不透明色块，`opacity: useCoverColorBg ? common?.opacity ?? 0.75 : 1`。拾音传了 `useCoverColorBg: true` 但没传 `common.opacity`，于是用默认 `0.75`（75% 不透明的 `#120d16` 深紫黑盖在封面柔光上！），并且设了 `disableGeometricBackground: true`（关掉了原版 `common` 特色的几何漂浮图形，`GeometricBackground.tsx`）。**因此用户看不到封面的颜色氛围，只看到一个暗紫色背景 + 少数白色光斑（那几颗白色光斑其实是 `GeometricBackground` 还是别的？——注意：`:235` `disableGeometricBackground: true` 传给 `GeometricBackground` 的 `hideShapes` 属性，查 `GeometricBackground.tsx` 里 `hideShapes` 只隐藏 shapes 还是连粒子一起隐藏？前面读到 `:15` `hideShapes?: boolean` 与 `BackgroundParticle` 粒子接口并存，实测截图里确实有白色模糊圆点光斑在漂，说明粒子层还在动，只是多边形 shapes 被关了）。**

**6 种背景逐项评估 + 三档建议**：

| 背景模式 | 原版效果与实现（文件） | 各背景专属参数（原版设置卡） | 网络/加载成本（**本次线上实测**） | 运行时性能代价 | 三档建议（①补回 / ②不做 / ③有代价可做）与开关设计 |
|---|---|---|---|---|---|
| **`common`（通用背景 / 封面柔光）** | `FluidBackground`（封面色 canvas 模糊层）+ `theme.backgroundColor` 半透明罩 + `GeometricBackground`（几何漂浮图形 + 粒子，按 bass/lowMid/mid/treble 音频能量缩放）+ 暗角（`common/entry.tsx`） | `CommonBackgroundSettingsCard.tsx`：① 关闭暗角 `disableVignette`（bool，默认 `false`）② 关闭几何图形 `disableGeometricBackground`（bool，默认 `false`）③ 封面色背景 `useCoverColorBg`（bool）④ 封面色上层罩透明度 `opacity`（0–1，默认 `0.75`，越小封面色越明显！） | **已加载**：已在首屏闭包与当前沉浸层使用，0 增量下载 | 低。`FluidBackground.tsx:124-130` 注释明确优化过：全屏 1.5x 模糊层曾每层约 **100 MB** Chromium tile 内存（切歌双份会撑爆显存导致整层掉帧），原版改成宽 `320px` 小 canvas（`COVER_CANVAS_WIDTH = 320`）烘焙后「as one small texture」合成，非常省内存。主要开销是 `GeometricBackground` 的若干图形 DOM 按音频 `MotionValue` 做 transform（开启音频响应时有 GPU 合成层更新，关闭 `hideShapes` 后更省） | **① 建议补回（第一批优先）**：不只是加开关，而是**把现有 `common` 背景的参数暴露出来并修掉「灰紫罩」**。<br>• 加「封面柔光浓度」滑杆/档位（控制 `common.opacity`，建议档位 `清透 35% / 适中 50%（推荐默认 50%）/ 经典 75%`）——让用户能把封面颜色透出来，而不是现在死板的 75% 深紫罩；<br>• 加「几何漂浮装饰」开关（`disableGeometricBackground` 三态或二态 `开启 / 关闭`，默认保持当前的 `关闭` 几何形状以免违背「黑白灰为主」审美，只留粒子/柔光；若想更纯净提供「关闭粒子几何层」）；<br>• 加「暗角」开关（`disableVignette`，与拾音自己的 `.pk-im-vignette` 二选一避免双重暗角）。成本：3 个小控件直接映射到 `background.common`，**零新依赖、低性能代价**。 |
| **`sora`（空 · 星点星空）** | `SoraBackground.tsx`：WebGL 着色器星空，`PARTICLE_COUNT = 150` 个 `GL_POINTS` 点精灵（`SoraBackground.tsx:22` 注释「Refactored to use GL_POINTS for massive performance gains, resolving blur CPU usage issues」），颜色随主题色混合，跟随歌曲不切画面 | `SoraBackgroundSettingsCard.tsx`：只有一个 `blank` 开关（纯色无星点静态帧，跳过 WebGL） | **几乎零增量下载**：实测 `playerOverlayLayout-DJthqO_f.js`（245 KB raw，已在首屏加载和 SW precache 内）里**直接内联了 `SoraBackground` 组件本体与 twgl 程序编译函数**（偏移约 230187 处可见源码字符串 ``console.error(`SoraBackground twgl program error:`,e)``，星空 fragment shader 的 `gl_PointCoord` 与 `a_index` 也在同一文件内命中），不是懒加载分包。切到 `sora` **0 额外 JS 下载** | **低到中**：WebGL 全屏 quad + 150 个点精灵，每帧 GPU 绘制量很小（比 canvas 粒子、比 3D 歌词轻得多）；代价是**占用一个 WebGL context**（手机浏览器同时活跃 WebGL context 通常上限 8–16 个，单个站点 1–2 个完全安全），以及持续 GPU 帧循环（60fps 时耗电略增）；暂停/静态时 `paused \|\| staticMode` 会停帧（`sora/entry.tsx` `render` 传 `paused: paused \|\| staticMode`） | **③ 可做但有性能代价（可选第二批，白名单式精简背景之一）**。推荐理由：星点视觉很干净、不抢黑白灰歌词主体，很多人喜欢在干净星点背景看歌词。<br>**开关/降级设计**：① 背景类型选项里提供「星空」一项；② `prefers-reduced-motion: reduce` 或手机省电模式下自动传 `staticMode: true`（或利用 `sora.tuning.blank` 只给纯黑静态底）；③ 组件卸载（退出沉浸层）时 React 自动卸载 `<SoraBackground>` 释放 WebGL 资源（切到 `sora` 时才挂载，**不常驻在 DOM 里偷偷跑**——通过 `background.mode` 条件渲染即可保证只有选中时才跑）。 |
| **`monet`（莫奈 · 封面油画风处理背景）** | `MonetBackgroundLayer.tsx`：把封面图做模糊、半屏/全屏分切、洗色叠加、灰度/饱和度、竖向纹理条纹、缓慢缩放漂移，并使用 `monetBackground.worker` 在 Worker 里烘焙画布图（`types.ts:1150-1167`） | `MonetBackgroundSettingsCard.tsx` + `MonetBackgroundTuning`（`types.ts:1150-1167`）共 13 项：`backgroundSource`（cover-derived / uploaded-global）、`backgroundLayout`（full-overlay / half-pane）、`backgroundBlurPx`（默认 6）、`backgroundOverlayOpacity`（默认 .74）、`backgroundGrayscale`、`backgroundSaturation`（1.05）、`backgroundWash`（.34）、`backgroundHalfPaneOffsetX`、`backgroundWashColorMode`（theme / custom）+ `backgroundWashCustomColor`、`backgroundDriftEnabled`（true）+ `backgroundDriftStrength`（.5）、`backgroundStreaksEnabled`（true） | **已预缓存**：`assets/monetBackground.worker-BdbhyxNv.js` 已在 `sw.js` 128 条 precache 里，且 `MonetBackgroundLayer` 代码在 `playerOverlayLayout` 包内，**0 或接近 0 网络增量**；但切到 `monet` 会请求 `getOriginalCoverUrl(coverUrl)` 的**原图尺寸封面**（`monet/entry.tsx:23` 注释：刻意不用 backdrop 的 1024 尺寸而是取原图，可能多下载一张 1–3 MB 的高清封面） | **中**：换歌或换参数时用 Worker 重新烘焙整张背景位图（CPU 密集型图像处理，Worker 里跑不占主线程但吃 CPU 和内存，烘焙完生成 ImageBitmap 解码占显存）；开 `backgroundDriftEnabled` 时是纯 CSS 合成层 transform 漂移（注释明确写「纯 CSS 合成层动画，不参与背景烘焙」`types.ts:1161`），运行时动画本身**很省**！ | **③ 可做但有性能代价（适合作为第二批「氛围封面背景」补回，但只暴露 3–4 个简单参数，不给 13 项大全）**。<br>• 只提供：`背景模糊`（3 档：轻微 6px / 朦胧 16px / 重度 30px）、`深色遮罩浓度`（`backgroundOverlayOpacity`，0.5–0.85，保证歌词可读）、`缓慢呼吸缩放`开关（`backgroundDriftEnabled`）、布局（全屏 / 半屏，二选一）。其余 `washColor`、`halfPaneOffsetX`、`streaks` 等高级细节不进面板（用默认值）。<br>• **性能开关**：`prefers-reduced-motion` 时强制 `backgroundDriftEnabled: false`；移动端小屏默认 `backgroundBlurPx` 适度、限制原图请求用 `getSizedCoverUrl(coverUrl, 1024)` 而不是超大原图（避免 3 Mbps 弱网下切歌多下 2 MB 原图）。 |
| **`nomand`（漫游 · 纸面着色器图像特效：抖动/半调网点/ASCII/毛玻璃/纸张）** | `NomandBackgroundLayer.tsx` 依赖 `@paper-design/shaders` / `@paper-design/shaders-react`（WebGL Shader 实时处理封面图像，支持 dithering / halftone / flutedGlass / paperTexture / lensDistortion / ascii 等 7+ 种着色器效果） | `NomandBackgroundTuning`（`types.ts:1169-1199`）共 **26 个参数**（7 种 effect 各自的 size、steps、contrast、radius、roughness、fiber、bulge、dispersion、asciiMotion 等）+ `overlayEnabled`/`overlayOpacity` | **已部分在首屏包**：`@paper-design/shaders` 的 `ShaderMount` 类已确认在 `playerOverlayLayout` 首屏包内，切过去无大库下载 | **中高**：全屏 WebGL 片元着色器**逐像素**跑复杂算法（尤其 `flutedGlass` 多次采样 + `blur`、`halftone` 点阵、`paperTexture` 噪声纤维），在 Retina（DPR 2–3）全屏分辨率下像素填充率极高（手机 1170×2532 像素 = 近 300 万像素/帧，60fps 约 1.8 亿像素采样/秒），**手机容易发热、掉帧、耗电快**；切换歌曲时 `song` key 变化导致整个 shader 组件重新挂载重建 WebGL 程序（`nomand/entry.tsx:52` 注释「rebuilt for every new image」） | **② 建议因性能不做（或只留 1 个最轻的静态像素效果做降级，推荐直接不做）**。理由：① 效果本身是强风格化的像素块/网点/故障条纹，和用户「黑白灰为主、色彩交给封面与极淡光晕、克制安静」的审美方向**直接冲突**；② 参数多达 26 个，塞进 300px 窄面板会又挤又长，违背第三轮「面板小、不竖排、不啰嗦」的验收口径；③ 手机上全屏逐像素 shader 发热耗电明显。若用户特别喜欢「像素画封面」一种，可作为 `③` 的极窄入口（只给「像素颗粒大小」一个滑杆），但默认建议**整组不做（因性能与审美双重原因砍掉）**。 |
| **`latent`（隐现 · 音频响应着色器背景：dithering + 流体 mesh）** | `LatentBackground.tsx` + `@paper-design/shaders`：音频驱动速度脉动的 dithering 点阵 + mesh 流体扭曲着色器，`MAX_SHADER_PIXELS = 1280 * 720`（`LatentBackground.tsx:44` 把渲染像素上限限制在 1280×720 约 92 万像素，避免高 DPR 下像素爆炸——这点原版做了保护） | `LatentBackgroundTuning`（`types.ts:1201-1216`）共 **15 个参数**：`displayMode`（dithering/mesh/both）、`colorSource`（cover-theme/cover-only）、`dynamicOnlyInPlayer`、`enhancedBeatResponse`、`ditheringSpeed`、`ditheringAudioSpeed`、`ditheringSize`、`ditheringOpacity`、`meshSpeed`、`meshAudioSpeed`、`meshDistortion`、`meshSwirl`、`overlayEnabled`、`overlayOpacity` | 着色器代码已在首屏包内（`hasLatentShaderUniforms: true`），`ShaderMount` 也已加载，0 大库下载 | **中高**：WebGL 全屏每帧跑噪声/流体/dithering 片元 shader，且有多个音频频段 uniform（`audioPower`/`audioBands` 实时驱动 shader uniform 更新）。虽然限制了 `1280×720` 像素上限（比 nomand 友好），但在手机上仍是一个 60fps 持续跑的 fragment shader，GPU 占用和功耗明显高于纯 CSS/静态封面背景。 | **③ 可做但有性能代价（不建议首批；若用户想要「会随音乐动的背景」才加，且必须默认低参数）**。代价说明：比当前 `common` 背景（小 canvas 静态烘焙 + CSS 合成）**GPU 占用高数倍**。<br>**开关/降级设计**：① 只在用户主动从「背景类型」选了「律动流体（Latent）」时才挂载 `<LatentBackground>`（不选不挂载，零常驻开销）；② 提供「降低动态强度」开关（对应 `dynamicOnlyInPlayer` 或 `staticMode` 静态化：只在播放时动、暂停即静止；或直接给 `背景动态效果` 总开关，关闭时强制 `staticMode: true` 冻结画面）；③ 不暴露 15 个滑杆，最多给 `显示样式`（点阵 / 流体）两档分段，其余用默认。 |
| **`url`（嵌入外部网页 iframe 背景）** | `UrlBackgroundLayer.tsx`：在沉浸层背景里嵌一个用户填写的 URL 网页 `<iframe>` | `UrlBackgroundSettingsCard.tsx`：添加/删除/编辑 URL 列表（`items: UrlBackgroundItem[]`，`id / url / note`）并选择当前项 | 取决于外部 URL，可能加载任意第三方重型网页/3D 站点（几 MB 到几十 MB 外链请求 + 第三方追踪脚本/Cookie 风险） | **高**：等于在页面里常驻一个跨源 iframe，独立 JS 主线程/合成器与内存开销（轻松多出 **80–200 MB 内存**和一个完整页面渲染进程开销），还受第三方 X-Frame-Options/CSP 限制经常白屏 | **② 建议不做（明确因性能、安全与产品边界砍掉）**。拾音是一个音乐网站，让用户往背景里嵌任意外链网页既容易白屏又带来第三方内容安全/隐私隐患，还会被 SW/浏览器安全策略拦截。不作为内置可调项补回。 |
| **歌词样式切换（切换到非 classic 的其他 18 种歌词渲染模式：cadenza/partita/fume/diorama/cappella/hanabi/nebbia/sonnet/tilt/tempera/lumiere…）** | `src/components/visualizer/registry.tsx` 的 19 种视觉模式（`definition.ts:209` 注释：13 个 renderer 共 183 个模块含 three.js，只有 lazy 分包） | 每种模式有自己的 `Tuning`（diorama 3D 粒子数量/辉光、partita 分步、claddagh 圆环等） | **高**：虽然不在 SW precache 里（`pickupPrecachePlugin.mjs` 白名单只保留 classic），首次点选每种模式都要现下载对应懒加载 chunk；其中 `three.js` 单库 **832 KB raw / 232 KB gzip**，diorama chunk **232 KB raw**，还有 4.49 MB 的 `nebbia-strokes.json` 像素笔画数据 | **很高**：three.js 3D 场景、WebGL 多重后处理、pixi 2D 粒子池、`fume` 每帧 canvas 离屏栅格化（见性能依据）——手机上极易卡顿发热、3D 字幕逐字扫光还会牺牲 classic 原有的逐词高亮手感 | **② 建议不做（因性能与产品定位砍掉，仅保留 classic 歌词样式）**。用户已明确「Folia 只保留 classic 全屏沉浸动态歌词层」的产品定位（事项简报「在线听歌的前端要重做…Folia 只保留 classic 全屏沉浸动态歌词层…classic 歌词层原样复用」），在沉浸层再加 18 种视觉模式切换既违背定位又会引入大量懒加载 chunk 和重型依赖。**本次「歌词样式」只解释 classic 自己的排版/字重/动效强度/对齐/字间距，不扩展成换 18 种渲染器**。 |

**背景类型选择的建议收敛（重点回答用户「背景类型之类的」）**：
- 原版内置 6 种背景里，**URL 嵌入（url）**、**Nomand 重度 shader 滤镜（nomand）** 建议直接不做（性能与安全/审美原因）；
- **Common（封面柔光 + 可调浓度 + 可调几何装饰）建议第一批就补**（顺带修好现在 75% 深紫罩太闷的问题，让封面颜色真正柔出来，符合「色彩交给封面与极淡光晕」的既定审美）；
- **第二批可从 `Sora（星空）` 和 `Monet（封面氛围模糊背景）` 里挑 1–2 个加入「背景类型」切换**（这两项代码都已在首屏预缓存里，切换**不需要额外下载 JS 库**；Sora 轻量干净、Monet 有氛围但换歌时 Worker 烘焙略耗 CPU，且都能挂「减弱动效时静止」降级开关）；
- **Latent** 放在第③档「可做但有 GPU 代价」供用户拍板是否想要「随音乐流动的动态背景」（代价是持续 WebGL shader 帧循环，比静态/半静态背景耗电，需明确给出开关）。

##### C. 副字幕、翻译、罗马音、和声与性能通用项（原版通用面板项）

| 编号 | 原版可调项（字段） | 类型 / 取值 | 原版默认 | 影响范围与依据 | 拾音现状 | 三档建议（①补回 / ②不做 / ③有代价可做） |
|---|---|---|---|---|---|---|
| C1 | **翻译/副字幕显示内容 `subtitleContentMode`** | `'translation' \| 'romanization' \| 'both' \| 'none'`（`types.ts:51`） | `'translation'` | **注意：`VisualizerSubtitleOverlay.tsx:47` 注释明确写「The shared bottom subtitle overlay does not read 副字幕内容 (SubtitleContentMode)」**——classic 底部共享字幕只读 `subtitleOverlayLayout`（`SubtitleContentMode` 只被 `VisualizerHarmonyOverlay` 用于和声副字幕的译/罗马音选择）！ | 写死 `subtitleContentMode="translation"`（`:229`） | **① 建议补回用户真正能感知到的「翻译开关」，但要改对 prop**：对 classic 底部字幕，直接控制 `hideTranslationSubtitle`（`:228` 当前写死 `false`）和 `subtitleOverlayLayout` 才是真正生效的 prop！不要只接一个 `subtitleContentMode` 然后发现 classic 不翻译切换了——**这是实施轮最容易踩的「假开关」坑**。建议补一个「翻译」开关（开/关 → `hideTranslationSubtitle: false/true`）。 |
| C2 | **底部副字幕行布局 `subtitleOverlayLayout`** | 字符串组合（`types.ts:54-67`）：行来源 `'current'`（当前行原文）、`'next'`（下一句）、`'translation'`（当前行译文）、`'romanization'`（罗马音），用 `+` 连 1–3 行（如 `'current'`、`'translation'`、`'translation+next'`、`'current+translation'`），后缀 `'\|only'` 表示「没有译文时不拿后面歌词替补」 | `DEFAULT_SUBTITLE_OVERLAY_LAYOUT = 'translation'`（`utils/lyrics/subtitleOverlayLayout.ts`） | `VisualizerSubtitleOverlay.tsx:67/81/103` 按行布局渲染底部字幕。**拾音当前没传 `subtitleOverlayLayout`**（`:429` 在 classic `Visualizer.tsx` 里透传 `props.subtitleOverlayLayout`，`ImmersiveClassicPage` 没传所以是 `undefined` → 默认 `'translation'`），所以**当前沉浸层只显示一行底部翻译，不显示「下一句预览」**（原版 Folia 的沉浸感一部分来自底部淡显的下一句预告） | 未传（等效默认 `'translation'`） | **① 建议补回（推荐第一批，价值高、成本低）**：给 3–4 个预设布局小按钮（不要给 40 种排列组合让用户挑花眼）：
  - `仅译文`（`'translation'`，默认，保持现状观感）；
  - `译文 + 下一句`（`'translation+next'`，接近很多用户熟悉的经典沉浸歌词底部「译文 + 下句预告」排版）；
  - `原文 + 译文`（`'current+translation'`）或 `下一句` 预览开关。
  性能代价：每行只是 1–3 个 `<motion.div>` 文本，开销极小，不影响主歌词逐词高亮。 |
| C3 | 副字幕缩放 `subtitleFontScale` | 数值 `0.85–1.4`（步长 .05） | 跟随歌词字号或独立（原版 `VisPlaygroundSettingsPanel.tsx:572-582`） | 底部字幕 `resolveSubtitleFontSizes`（`subtitleFontSizes.ts:22-28`：`translationFontSize` 与 `upcomingFontSize` 两组 clamp） | 写死 `Math.min(1.3, Math.max(0.85, lyricFontScale))`（`:226`）——即**跟随主歌词字号档位一起缩放** | **② 建议不做（跟随主字号更协调）**：已经随主歌词四档缩放，单独再给一个副字幕字号滑杆会让用户调乱比例，面板变长。 |
| C4 | 副字幕不透明度 `subtitleOverlayOpacity` / 底板 `subtitleOverlayBackground` / 下一句模糊 `subtitleUpcomingLyricsBlur` | 数值 0.2–1.0 / bool / bool（原版默认开启模糊预览 `getUpcomingLyricsClassName(blur=true)` 用 `blur-[1px]` 1px CSS 模糊，开销极小） | 见 `VisPlaygroundSettingsPanel.tsx:464-487` | `VisualizerSubtitleOverlay` 底部文字样式 | 未传（组件默认） | **③ 可选可不做（低优先）**：若补了 C2「下一句预览」，「下一句模糊」可以保持默认开启（1px 模糊非常轻，让下一句像景深一样虚掉，高级好看）；不需要把 3 个控件都塞进窄面板，最多给一个「下一句预览」开关合并进 C2 选项即可，保持面板简洁。 |
| C5 | 和声字幕（顶部和声行）`showHarmonySubtitle` / `harmonySubtitleBackground` | `boolean`（组件默认 `showHarmonySubtitle = true`、`harmonySubtitleBackground = true`，`VisualizerHarmonyOverlay.tsx:184-185`） | `true` / `true` | `VisualizerRenderer.tsx:89-102` 挂载 `<VisualizerHarmonyOverlay>`，渲染 TTML 歌词里的背景人声（和声小字，显示在顶部安全区 `HARMONY_TOP_PX = 76`，`VisualizerHarmonyOverlay.tsx:37`） | **没传这两个 prop** → 用组件默认 `showHarmonySubtitle = true` 运行中！ | **① 建议补回一个开关（价值在于「关掉顶部和声小字」！）**：虽然拾音没显式传，但 Folia 组件**默认开着和声字幕**（如果歌曲 TTML 含和声数据，屏幕顶部 `y=76px` 处会冒出和声小字，有可能和拾音顶部「返回播放页 / 调节」工具栏（`top: 22px`，高约 40px，到 y=62）或歌词产生视觉重叠/干扰）。给一个「和声字幕」开关（开/关，默认开或关可拍板；建议默认**开**保持现状、用户嫌乱可关），传到 `showHarmonySubtitle` 与 `harmonySubtitleBackground`（关底板更清爽）。成本极低（纯条件渲染 overlay）。 |
| C6 | 静态模式 `staticMode`（关闭所有背景/舞台动效，保留歌词扫光） | `boolean`（`GraphicsPage.tsx:114-116`、`definition.ts:90`） | `false` | `VisualizerBackdrop` / `VisualizerBackgroundRenderer` / 各背景的 `paused`（如 `common` 静态时不渲染 `GeometricBackground`，`sora` 冻结星点） | 未传（`false`）；暂停播放时只传了 `paused={!isPlaying}` | **③ 可做且有明确性能收益（建议作为「省电 / 减少背景动态」开关补回，推荐放第二批或并入背景设置）**：当开启时背景动画冻结，**GPU/CPU 明显下降**（对笔记本电池和手机发热改善直接），主歌词逐字高亮与扫光保留（`staticMode` 只冻结背景/舞台层，`VisualizerBackdrop` 里 `staticMode` 控制背景子层，classic 歌词本身仍按 `currentTime` 走）。**这不是性能代价，而是性能收益开关！** |
| C7 | 帧率上限 `visualizerFrameRate` | `'off' \| 60 \| 90 \| 120`（`frameRateLimiter.ts:22`） | `'off'`（不限制，跟随屏幕刷新率） | **注意 `frameRateLimiter.ts` 是全局 RAF 门控**：`setGlobalVisualizerFrameRate` 改的是共享 RAF 队列（模块级单例），而 classic 的字号测量和 framer-motion 走的是 framer 自己的循环——**在拾音沉浸层里改这个全局 store 设置会全局影响全站所有 RAF 组件（包括歌词引擎/音频桥）** | 未使用（`frameRate` 默认 `'off'`） | **② 不建议放进歌词调节面板**：全局副作用大（会把 `pickupAudioEngine` 或音频可视化 RAF 一起限帧），用户预期是「这个背景顺不顺」，不是「全站锁 60 帧」。若做省电，用上面的 `staticMode` 或降低背景自身复杂度更精准。 |
| C8 | 歌词渲染分辨率/抗锯齿 `lyricRenderQuality` | `{ scale: 0.5\|0.75\|1\|1.5\|2, antialias: 'auto'\|'on'\|'off' }` | `scale: 'global'`、`antialias: 'global'` | **只作用于 Canvas / WebGL 歌词渲染器**（注释 `types.ts:163-175`「各样式默认跟随它」，实际是给 cadenza/diorama/fume/canvas 类用的），**classic 是 DOM `<motion.div>` + `<span>` 文本渲染，根本不读 `lyricRenderQuality`**（grep `classic/Visualizer.tsx` 与 `GlowWord.tsx` 无 `lyricRenderQuality`） | 未使用 | **② 不做（对 classic 完全无效）**：classic 用浏览器原生 DOM 文字排版，不存在「画布分辨率/MSAA 抗锯齿」概念，放进面板是个假开关。 |
| C9 | 辉光模糊量化 `glowBlurQuantize`（Linux 修复开关） | `boolean` | Linux 默认 `true`，其他平台（含 Windows/macOS/**Android/iOS 手机浏览器**）默认 `false`（`utils/glowBlurQuantize.ts:34` 明确 `!/Android/` 排除安卓） | 决定 classic 辉光层用固定 `text-shadow` + 动画 `opacity`（关时，`wordGlow.ts:77-82`）还是 `filter: drop-shadow()`（开时，`wordGlow.ts:85-89`） | 按 store 默认值读 | **② 不放 UI 开关，但要在性能预算里知道它的影响**：详见下方性能量化依据——classic 当前的 `wordGlow` 在关闭量化时**已经不再逐帧改 `text-shadow` 半径**（`glowKeyframes` 非量化分支返回的 `textShadow` 固定半径、只动 `opacity`），所以经典模式在桌面 Win/Mac 浏览器上用 `text-shadow` 不会引发逐帧改半径泄漏；只有开量化时才走 `drop-shadow`。因此**不需要在沉浸面板加这个开关**（且开量化在低端手机上 `filter: drop-shadow` 反而更吃 GPU 光栅化带宽）。 |

#### ③ 性能代价的量化依据（引用仓库与线上实测数据）

1. **预缓存与分包预算（为什么补这些背景不调「下载成本」而调「运行时成本」）**
   - 历史基线（`C:\Users\<user>\trackferry-upgrade\folia-ui-options.md` §4「体积代价」与 §4.3 表）：
     - 原版未裁剪产物 **1915 个文件、29.15 MB raw / 13.04 MB gzip**，其中 `three.js` 单库 **832 KB raw / 232 KB gz**，`diorama` 232 KB、`nebbia-strokes.json` 4.49 MB raw（`:179-200`）；首屏 workbox 预缓存一度把几乎全部 assets 拉下，首访约 **13 MB gzip / 29 MB raw**，在 3 Mbps 带宽下约 **78 秒**（`:195, :228`）。当时方案里建议的「裁剪非当前模式 precache、去掉 `aistudiocdn` 外链 importmap、`/assets` 加 `immutable` 长缓存」三条（`:211, :232`）**现在都已经落地了**。
   - **本轮对线上当前产物的实测复核**：
     - 线上 `sw.js` 的 `precacheAndRoute` 条目实测为 **128 条**（由 `dev/build/pickupPrecachePlugin.mjs` 依赖闭包白名单裁剪，白名单种子只有 `bootstrap.tsx`、`src/components/pickup/`、`src/components/visualizer/classic/`）；
     - 逐个 HEAD 请求线上这 128 个文件累加 `Content-Length`（含 gzip 压缩后的线上传输量）实测合计 **10,055,850 字节 ≈ 9.59 MiB**（其中 `.js` 110 个共 8.83 MiB、`.css` 7 个共 0.45 MiB、图标图片约 0.28 MiB），比理想目标 3–5 MiB 仍偏大，但已经把 18 种重型视觉渲染器移出了预缓存（进入沉浸层时额外现加载的只有 6 个小 JS 文件：`Visualizer-*.js` 7 KB、`textDirection`、`VisualizerShell`、`VisualizerSubtitleOverlay`、`subtitleFontSizes`、`useOverlapFit`，全部加起来只有几十 KB raw，实测很快）；
     - **与第⑨条直接相关的关键事实**：虽然 6 种背景模式的 `entry.tsx` 由 `backgrounds/registry.tsx:11` 的 `import.meta.glob('./*/entry.tsx', { eager: true })` **同步打包**，这些背景渲染器代码被打进了 `playerOverlayLayout` chunk（线上 `playerOverlayLayout-DJthqO_f.js` **245,063 B raw**），而实测它**已经出现在线上 `sw.js` 的 precache 列表里并在首屏加载完成**。我下载这个 chunk 实测里面已经包含：`ShaderMount`（`@paper-design/shaders` 挂载器，字符串 `data-paper-shader` 与 `ShaderMount` 均在）、Latent 的 shader uniform（`ditheringSize`/`meshDistortion` 命中）、Sora 星空片元 shader（`gl_PointCoord` 与 `a_index` 命中）、Monet 背景模糊参数与 Worker 引用（`backgroundBlurPx`、`monetBackground.worker` 命中），且 `monetBackground.worker-*.js` 本身也在 SW 预缓存里。
     - **结论**：在拾音当前沉浸层里提供 `Common / Sora / Monet / Latent` 背景类型切换，**不会增加任何需要新下载的重型 JS 库**（不像 three.js/diorama/nebbia 需要现下几百 KB～几 MB），网络代价仅为 `Monet` 取高清封面原图（可用 `getSizedCoverUrl(coverUrl, 1024)` 限制在 1024 避免原图几 MB）——**它们的成本几乎全部在运行时 GPU/CPU/显存，所以性能取舍的重点应放在「每帧怎么算、用不用 WebGL、切歌要不要重烘焙、是否默认只挂载选中的那一种背景」，而不是担心 bundle 下载量**。

2. **逐字辉光与文本重绘的实测性能教训（`docs/linux-glyph-cache-fd-leak.md` + `wordGlow.ts`）**
   - 文档 §1/§2：Chromium GPU 光栅化按字形 strike 缓存，缓存键含字体、字号、设备缩放与 `text-shadow` 的模糊 sigma；若动画每帧改变模糊半径或缩放后的设备字号，就会不断新建字形 strike（每个 strike 带一个 4 KiB 共享内存块与内存映射，永不归还），Linux 上每千个组合多 1 个 fd，renderer 默认软上限 1024 fd 在播放 **30–40 分钟后耗尽导致合成器冻结**（音频照常，画面定格）。
   - 文档 §4 实测表（`monet` 背景、120 fps、每项 180 秒，renderer fd/s）：

     | 模式 | 开关关闭（传统 text-shadow / canvas shadowBlur） | 开关开启（`drop-shadow` / 量化） |
     |---|---|---|
     | `classic` | **0.835–0.925 fd/s** | **−0.003**（基本不涨） |
     | `partita` | 0.802 fd/s | −0.009 |
     | `cadenza` | 0.129 / 0.111 fd/s | 0.002 |
     | `claddagh` | 0.558 fd/s | −0.003 |
     | `fume`（canvas） | **0.575–0.609 fd/s**，且 **renderer 主线程 CPU 约 55%**（修复后降到约 32%，但 GPU 进程多约 20%，显存少约 22 MiB、renderer PSS 多约 25 MiB） | −0.001 |

   - `wordGlow.ts` 头注释补充：cadenza 叠加词若带 `text-shadow` 且外层逐帧 `scale()` 又没提升合成层，120Hz Mac 上光栅化线程每秒耗 **150–220 ms**（加 `will-change: transform` 后降到约 **50 ms/s**，页面中 classic 的主容器在 `Visualizer.tsx:357` 已带 `will-change-transform`，单词项在 `GlowWord.tsx:77` 也带 `will-change-transform`，**这点 classic 原版已经做了合成层保护**）。
   - 对当前拾音的准确判断：
     - 当前 `wordGlow.ts:77-82` 在非量化分支把 `textShadow` 固定为半径 20/40px、只用 `opacity` 做关键帧插值，**已经避开了「逐帧改 text-shadow 半径」这个 fd 泄漏主因**（所以 Win/Mac 浏览器默认关 `glowBlurQuantize` 也不会每秒涨 0.8 个 fd）；
     - 但 `GlowWord.tsx:122` 的 `bodyVariants`（`glowWordVariants.ts`）在 `waiting` 态有 **`filter: blur(10px)`**、`active` 态过渡到 `filter: 'none'`：在换行与每个词唱到的瞬间，**每个字的正文层都会做 blur 10px → 0 的滤镜动画**，一个 15 字的长句（或制作人员名单长句「录音工程：杨瑞代（Alfa Studio）」）同时会有 **16–30 个带 `filter: blur()` 和 `will-change` 的合成层**在屏幕上做模糊半径插值——这是 classic 本身的 GPU 光栅化开销来源（也是第⑧条里用户在经典大字号下偶尔觉得「字刚出来有点糊、吃显卡」的原因）。
     - **所以若用户要求「因性能优化掉某些东西」**：相比砍 classic 核心的逐词点亮（不能砍，用户要的就是它），**最能省性能的是：① 砍掉额外的全屏逐像素 shader 背景（Nomand/Latent 当非必要默认项）或给背景静态化开关 `staticMode`；② 修掉拾音层自己造成的每秒 5 次全行字宽重算（见下条）；③ 限制 `chaotic` 动效强度在非 `reduced-motion` 下才开放**。

3. **拾音沉浸层当前自己制造的一个隐藏性能问题（比砍背景收益更大，强烈建议本轮顺手修）**
   - **问题链**：
     - `ImmersiveClassicPage.tsx:65`：`const positionSec = usePickUpStore(s => s.positionSec);`
     - `positionSec` 用来给底部进度条算 `ratio`（`:104` `positionSec / durationSec`）和显示时间文字（`:396` `fmtTime(positionSec)`）。
     - 但 `pickupAudioEngine.ts:648` 里引擎每 **`200ms`** 上报一次 `onTimeUpdate`（`if (now - this.lastStoreSyncAt >= 200 || !playing)`），`pickupStore.ts:2028-2032` 收到就 `set({ positionSec: pos, durationSec: ... })`。
     - 于是 **`ImmersiveClassicPage` 每秒整棵子树重新渲染 5 次**（包括 `<VisualizerRenderer>` → `<VisualizerBackdrop>` → `classic/Visualizer`）。
     - 更严重的是 `:176-180` 和 `:181-188` 每次渲染都**新建 `theme` 和 `classicTuning` 对象字面量**，并且 `<VisualizerRenderer mode="classic" …>` 没有 `React.memo`（导出 `classic/Visualizer.tsx:450` 就是 `export default Visualizer`，无 memo；`VisualizerRenderer.tsx:25` 也是普通 FC）。
     - 结果传到 `classic/Visualizer.tsx:152` 的 `useMemo(() => { … displayWords.map(w => measureWordWidth(w.text, pxFontSize, fontStack, fontWeight)) … }, […, theme, lineFontScale, viewportWidth])`（依赖数组 `:313` 里有对象 `theme`）：**因为 `theme` 每 200ms 换一个新引用，`useMemo` 每 200ms 失效一次**！于是每秒 5 次重新测量整行所有单词宽度（canvas `measureText` 逐个词测量，还乘以 `lineFontScale` 等）+ 重建所有词布局对象 `wordConfigs` + 重新执行 `buildGlowWordLayoutVariants`。
     - **这每秒 5 次的布局重算**在句子长或低端手机上会直接和逐词高亮抢主线程，也是用户觉得「沉浸层偶发小卡」的潜在根源，而且后面若补回更多视觉项会让它更吃力。
   - **修法（成本小、零视觉变化、收益立竿见影）**：
     1. 把 `<VisualizerRenderer>` 那整块（`:205-242` 的 `.pk-im-canvas` 子树）抽成一个独立子组件 `<ImmersiveLyricsCanvas … />` 并用 `React.memo` 包裹，props 只传 `lines`、`activeLineIndex`、稳定的 `theme`（`useMemo(() => ({ ...IMMERSIVE_THEME, fontStyle, fontWeight, animationIntensity }), [lyricFontStyle, lyricFontWeight, lyricIntensity])`）、稳定的 `classicTuning`（`useMemo(..., [classicWordRotation, classicBreathing, classicLegacyLayout, classicWordSpacing, classicAvoidOverlap, lyricAlign])`）、稳定的 `background` config（`useMemo`）和稳定的 `handleSeekLyric`（`useCallback` 已做）；**不把 `positionSec` 传进去**（`<audio>` 的 `lyricCurrentTime` / `audioPower` / `audioBands` 都是 ref 持有的 framer `MotionValue` 实例，`const engine = getPickupAudioEngine()` 每次返回同一引擎单例，这些 MotionValue 引用是稳定的！）。
     2. 底部进度条（显示 `fmtTime(positionSec)` 和进度 `ratio`）保留在订阅 `positionSec` 的外层小组件里正常每 200ms 更新（底部文字进度更新 5Hz 很顺滑且只重渲染底部那几行 DOM，开销极小）。
     3. 这样 `VisualizerRenderer` 子树在播放中**只在「切行（约每 3 秒一次）或用户改设置」时才重渲染**，从「每秒 5 次全行重排字宽测量」降到「平时 0 次」，直接释放主线程预算给补回的视觉项和第⑩条的按钮平滑淡隐。
   - **量化预期**：以一句 12–20 个词的 typical 歌词计，原来每秒约 `5 次 × 20 词 = 100 次/秒` 的 `canvas.measureText`（长句如制作人员名单 20+ 词时更多）加上每次全量对象分配，改成 memo 后播放稳态下测量次数降为 **0 次/秒（仅在切行瞬间测 1 次，约 3 秒一次）**，削减约 **90% 以上的非必要歌词布局计算**。这是纯 `useMemo` + `React.memo` 的结构性修复，不改任何视觉。

4. **内存与服务端内存预算提醒（仓库历史预算结论仍有效，引用说明）**
   - 桌面/前端选型早期预算（`folia-ui-options.md:234, :263`）：服务器整机 2 GiB 内存、swap 紧张，当时新增 sidecar 容器预算定为每个 ≤64–96 MB 且必须设 `mem_limit`/`memswap_limit`——**这条针对的是后端容器内存，本轮第⑨条全是前端浏览器内渲染选项，不新增任何服务端容器，所以服务端内存预算 0 影响**（符合「不动线上容器、不加常驻服务」约定）。
   - 浏览器端内存预算依据（来自仓库注释实测值）：
     - 全屏 1.5x 模糊封面图层每张曾约 **100 MB** tile 内存（`FluidBackground.tsx:125-127`），原版用 320px 小 canvas 烘焙规避了——所以选背景时**坚持走原版组件、不要自己写一个全屏 `filter: blur(40px)` 的大 div 封面背景**（自己写大 div blur 正是原版避坑前的 100MB/层做法！）。
     - 切歌双缓冲/风格切换时，`VisualizerStyleTransition` 和 `VisualizerBackgroundTransition` 在过渡瞬间可能同时存在新旧两层背景（`definition.ts` 注释说明保持旧层到新层首帧就绪）——若 `animateStyleSwitch` 在 `ImmersiveClassicPage` 里保持默认 `false`（当前 `ImmersiveClassicPage.tsx:207-240` 没传 `animateStyleSwitch`，默认 `false` `VisualizerRenderer.tsx:25`），切换背景/参数**不做额外软聚焦双层叠加过渡，只切 `background` props**，可以避免短暂双份背景内存（尤其 Monet/Fluid 切歌时少一层并发）。建议保持 `animateStyleSwitch` 为 `false`（或背景切换只让背景自身 `crossfade`，不开启 `softFocus` 双层快照）。

#### ④ 三档分组汇总（便于用户一眼挑要哪些）

**第①组 · 建议补回（价值高、性能几乎无负担，建议分 2 小批落地）**

| 项 | 具体内容 | 默认推荐值 | 批次 |
|---|---|---|---|
| 封面柔光背景调优（Common 背景参数） | `common.opacity`（封面色上方深色罩浓度，即背景通透度）3 档：`清透 35% / 适中 50% / 经典 75%`；「几何装饰层」开关（默认保持当前关闭）；「暗角」开关（默认保持当前开启） | `opacity` 默认 `0.50`（让封面色比现在明显柔出；若想严格不改首次进入观感可默认 `0.75`，把调淡作为用户选项——**报告推荐默认改 `0.55` 左右，用户一看就是「通透封面色」，不喜欢可一键切回 `经典 75%`**；列入 Q8 确认默认值） | 第一批 |
| 字重 `theme.fontWeight` | 三档：`清秀 500 / 适中 600 / 粗体 700` | 默认 `700`（保持现状观感，用户喜欢清秀自己切） | 第一批 |
| 动效强度 `theme.animationIntensity` | 三档：`平静 calm / 标准 normal / 灵动 chaotic`（`calm` 还能省动画位移计算） | 默认 `normal`（保持现状） | 第一批 |
| 副字幕（底部翻译/下一句） | 合并成一行 3 档预设：`仅译文`（`'translation'` + `hideTranslationSubtitle:false`）/ `译文 + 下一句`（`'translation+next'`）/ `关闭`（`hideTranslationSubtitle:true`） | 默认 `仅译文`（保持现状） | 第一批 |
| 和声字幕开关 | 「和声字幕」开关 → `showHarmonySubtitle` + `harmonySubtitleBackground`（关闭时连背景底板一起不渲染） | 默认开（保持原版当前默认 `true` 行为，也可拍板默认关以省顶部空间） | 第一批（或随第二批一起） |
| 背景静态化 / 省电开关 `staticMode` | 「背景动画」开关（开=背景随音乐动，关=`backgroundStaticMode: true` 只冻结背景层动画，主歌词扫光照走；注意：`staticMode` 在 `VisualizerBackdrop` 会连歌词子树外层的舞台层一起判断，**更精准的做法是给背景 prop 传 `backgroundStaticMode`（`definition.ts` 与 `VisualizerBackdrop.tsx:83` 专门给背景的静态开关）**，让 `backgroundStaticMode` 只冻结背景、不碰主歌词渲染器！**写报告时明确用 `backgroundStaticMode` 而不是 `staticMode`，避免把歌词动画也关了**） | 默认关（背景正常动） | 第一批 |
| **前置：沉浸 canvas 渲染树 memo 化** | 第①组任何项上线**之前先做**（§性能依据 3），修掉 200ms 重渲染导致的每秒 5 次字宽重测 | — | **第一批最先做（性能地基）** |

> 说明：`backgroundStaticMode` 的正确性已核对 `VisualizerBackdrop.tsx:83`：`staticMode: staticMode || (sharedProps?.backgroundStaticMode ?? false)` —— 它确实会把 `backgroundStaticMode` 传进 `VisualizerBackgroundRenderer` 的背景 `inputs.staticMode`，而歌词渲染子树 `<VisualizerStyleTransition>` 在 `children` 里渲染（`:86`），它的 `props.staticMode` 仍是 `props.staticMode`（false）！所以传 `backgroundStaticMode` 给 `VisualizerRenderer` **只静态化背景、不静态化歌词高亮**，完全精准。实施时用 `backgroundStaticMode={!bgMotionEnabled}` 即可。

**第②组 · 建议不做（因性能或产品/审美冲突明确砍掉）**

| 项 | 不做的理由（简洁给用户看） |
|---|---|
| 切换到 classic 以外的 18 种歌词渲染模式（cadenza / diorama / fume / claddagh / partita…） | 用户早已定调沉浸层只保留 Folia classic；其他模式含 three.js（232 KB gz）、Pixi、Nebbia 4.5MB 笔画数据等重型分包与 3D 场景，手机上发热卡顿且破坏 classic 逐词高亮手感 |
| 背景类型 `url`（嵌入外部网页 iframe） | 内嵌第三方网页带来 80–200 MB 额外页面内存、跨源 X-Frame-Options 白屏风险与第三方脚本隐私风险 |
| 背景类型 `nomand`（漫游 · 26 个参数的像素/半调/ASCII 着色器背景） | 强像素/网点风格与拾音「黑白灰、色彩交给封面淡光晕」审美冲突；26 个参数挤进 300px 窄面板必然又挤又乱；全屏逐像素 shader 在手机高 DPR 下像素填充负担重、发热耗电 |
| `smartBeat` 智能节拍分析特效 | 依赖音频节拍模型/鼓点分离推理 Worker，默认 `off` 最省，classic 本身收益小，开启会增加后台模型内存与 GPU 开销 |
| `lyricRenderQuality`（渲染分辨率/抗锯齿）、帧率上限 `visualizerFrameRate` | 前者只对 canvas/WebGL 歌词模式生效、对 DOM 渲染的 classic **完全无效**（假开关）；后者改全局共享 RAF 限帧器，会误伤全站 RAF 循环 |
| `visualizerOpacity`（原版「整体不透明度」）、辉光半径滑杆、`lyricContentMode` 假接 | `visualizerOpacity` 会把背景+歌词一起变淡失去意义；classic 未暴露 `glowIntensity` prop（要改上游辉光核心，风险大）；副字幕已用 `hideTranslationSubtitle` / `subtitleOverlayLayout` 正确实现，不接对 classic 无效的假开关 |
| 自定义系统字体输入框（`fontFamily` 手填字体名） | 需要字体枚举/自由输入 UI，不同用户电脑字体不一致容易设了没变化，保持黑/宋/等宽三档足够 |

**第③组 · 可做但有性能代价（若要补「背景类型」多选，建议从这组里挑 1–2 项，给开关与降级）**

| 背景项 | 性能代价具体说明 | 建议开关 / 降级设计 | 建议批次 |
|---|---|---|---|
| `Sora` 星空星点背景（WebGL 150 点精灵） | GPU 持续 60fps 绘制一个全屏 WebGL quad（着色器本身很轻，150 个点很少，远轻于粒子/shader 滤镜），**代码已在首屏包内零增量下载**；代价主要是保持 WebGL context 活跃带来的一点 GPU 功耗（手机比纯 CSS 静态略费电） | 加入「背景类型」四选一里的「星空」；不选时不挂载组件（条件渲染，WebGL 随退出即销毁）；`prefers-reduced-motion` 或「背景动画关」时传静态帧（`sora.tuning.blank` 或暂停 `u_time`）；限制 DPR 为 `Math.min(window.devicePixelRatio, 2)`（可在挂载容器上处理，或直接用组件自带 resize 逻辑） | **第二批首选 A（如果要补「背景类型」下拉/分段选择）** |
| `Monet` 封面油画氛围背景（模糊封面 + 洗色 + 漂移） | 换歌或换参数时 Worker 后台烘焙封面位图（吃 CPU、占用 ImageBitmap 显存）；若按原版默认请求原尺寸封面 `getOriginalCoverUrl`，每次换歌可能多下载 1–3 MB 图片流量 | 只暴露 3 个参数：`模糊程度`（3 档）、`遮罩浓度`（3 档）、`缓慢漂移`开关（`backgroundDriftEnabled`，尊重 `prefers-reduced-motion` 自动关漂移）；封面图 URL 用 `getSizedCoverUrl(coverUrl, 1024)` 限到 1024（不拉超大原图）；后台烘焙时显示现有 `fallbackBg` 兜底（`useFirstFrameDrawn` 机制原版自带） | **第二批首选 B（和 Sora 二选一或两个都进白名单）** |
| `Latent` 律动流体背景（音频响应 shader 点阵+网格） | 全屏 fragment shader 每帧计算（虽限在 `1280×720` 像素，仍比 Sora 150 个点重数倍），音频频段 uniform 实时驱动，手机上持续 GPU 占用和发热最明显；15 个可调参数不适合全放 | 仅在用户明确拍板「我想要会随音乐流动的高级动态背景」时才加；面板只给 `点阵 / 流体` 两档样式，其余参数锁默认低耗值；配合「背景动画」开关（关闭即冻结静态画面）与 `prefers-reduced-motion` 自动冻结；不选时绝不挂载 | **第三批可选（用户点名要动态背景再做）** |

#### ⑤ 「先补哪几项」的分批建议

- **前置批（随基础修复一起，不占用户拍板负担）**：沉浸 `<VisualizerRenderer>` 子树 `React.memo` + `theme`/`classicTuning`/`background` `useMemo` 固定引用（§性能依据 3）。理由：先把每秒 5 次的全行字宽重算干掉，后面加任何新调项都不会放大重算问题。
- **第一批（推荐，低风险高感知，约 2.5–3.5 小时含测试）**：
  - 背景仍用 `common`，但把「封面柔光浓度 `common.opacity`」3 档、「背景动画 `backgroundStaticMode`」开关、「暗角」开关补进调节面板（**先修好现在 75% 深紫罩遮死封面色的问题**，这是用户一进沉浸层最直观能感受到的背景变化）；
  - 字重 3 档（500/600/700）、动效强度 3 档（平静/标准/灵动）；
  - 副字幕 3 档（仅译文 / 译文+下一句 / 关闭翻译）；
  - （可选一并放）和声字幕开关。
  - **面板防变长设计（重要）**：现在面板已有 9 行、桌面高 `487.6px`，如果直接往末尾再堆 6 行会涨到 `700px`、在笔记本 768px 高屏幕上出现滚动条。建议：
    1. 把第⑧条右侧按钮字号缩到 `11px`（行高变紧凑，省约 35px）；
    2. 合并相关行：「字重」和「字体」可各 1 行，但「歌词微调（歌词时间偏移）」在沉浸层也可以学普通播放页变成**一个小入口或直接保留紧凑三按钮**（已定口径沉浸面板内微调保留原样，不动）；更好的做法是**把新增的「背景」相关项做成面板内的分段切换或独立二级页签/折叠组**：例如面板顶部加一个三档小页签 `歌词 ｜ 副字幕 ｜ 背景`（高 `28px` 一行），切到「歌词」只显示对齐/字号/字体/字重/旋转/动效强度等，切到「副字幕」只显示翻译/下一句/和声，切到「背景」只显示背景类型/封面柔光浓度/背景动画开关/暗角——**这样每个页签下只有 4–6 行，面板高度反而能从现在的 488px 降到约 `340–380px` 更紧凑，而且以后就算用户选第②批背景类型也塞得下，绝不会变成又臭又长的滚动面板**！
    - 这一结构改进和「保持宽 300px」完全不冲突（宽仍是 `300px` 窄面板，字号仍小、不竖排），只是给面板内部分类收纳，强烈推荐随第①组一起做。
- **第二批（拍板 Q8 选做，约 3–5 小时）**：在「背景」页签里加「背景类型」选择，首批白名单只放 **`柔光封面（Common，默认）` + `星空（Sora）` + （可选）`氛围封面（Monet）`** 三种，不放进 Nomand / URL / Latent（Latent 除非用户单独勾第三批）。每个背景各自只显示属于自己的 2–4 个参数（用页签内条件渲染，就像原版 `VisPlaygroundSettingsPanel.tsx:345`「Chosen background's own options」的做法），隐藏不相关参数。
- **第三批（仅当用户点名要「会随音乐动的背景」）**：把 `Latent` 以低耗预设加进背景类型白名单，配「背景动画」开关和 `prefers-reduced-motion` 自动静态降级。

#### ⑥ 影响面、回归项、工作量与风险

- **改动文件范围（若做第一批）**：
  - `ImmersiveClassicPage.tsx`（主题/调项 `useMemo`、抽出 memo 化 canvas 子组件、`theme.fontWeight`/`animationIntensity` 绑定、`subtitleOverlayLayout`/`hideTranslationSubtitle`/`showHarmonySubtitle`/`backgroundStaticMode`/`background.common` props、调节面板按页签或紧凑分组扩展）；
  - `pickupStore.ts`（新增持久化字段与 setter：如 `lyricFontWeight`（默认 700）、`lyricIntensity`（默认 `'normal'`）、`subPreset`（默认 `'translation'`）、`showHarmony`（默认 `true`）、`bgMotion`（默认 `true`）、`bgOpacity`（默认 `0.5` 或拍板值）；复用 `STORAGE_KEYS` 与 `safeSet/safeGet` 方式；「重置」按钮同步重置这些新项）；
  - `pickupTheme.css`（新选项仍复用 `.pk-im-set-row` / `.pk-im-set-label` / `.pk-im-seg` / `.pk-im-seg-btn` 既有小按钮样式，只需加几行页签样式，**不新造大号按钮**，确保右侧选项字号同样被 `11px` 约束）。
  - **不改 Folia 原版 `src/components/visualizer/` 下任何文件**（classic 渲染器、GlowWord、背景组件全都不动，只通过官方 `props` 传入），完全符合「不破坏 classic 逐词高亮、复用原版机制」。
- **回归项（硬指标）**：
  1. **逐词高亮与歌词时钟不受影响**：所有新调项只改 `theme` 的视觉属性（fontWeight/animationIntensity）与背景/副字幕 props，`currentTime` 仍传 `engine.lyricTime`（`:209`），`handleSeekLyric` 仍走 `audioSeekTargetForLyricTime`（`:106-109`），不触碰音频时钟或 `lyricOffsetMs` 注入点。
  2. **四档歌词字号不被改坏**：`0.85/1.0/1.15/1.3` 切档后歌词像素大小按比例变化；字重变化时（如 500 变细后字宽变小）逐行排版不溢出视口（`useOverlapFit` 在 `avoidOverlap` 开启时已对 `theme` 依赖重测，`classic/Visualizer.tsx:143` 依赖里含 `theme`）。
  3. **对齐方式与动效强度的组合**：测 `lyricAlign='left'/'right'/'center'/'auto'` 在 `animationIntensity='calm'/'normal'` 下的表现——确认固定左/右/中在 `calm` 下依然对齐（`fixedJustify` 逻辑保证），`auto` 在 `calm` 下按原版行为居中。
  4. **本机持久化与「重置」**：刷新页面后新调项保留；点「重置」回到推荐默认值；localStorage 不污染原版 Folia 的 `classic_tuning` key（继续存拾音自己的 `STORAGE_KEYS`）。
  5. **性能实测验收（实施轮用 Playwright `PerformanceObserver` 或 CDP `Performance.getMetrics` 测 `TaskDuration` / `LayoutCount`）**：播放一首有长句的歌，在不操作鼠标、不改设置的 10 秒稳态窗口内，对比修改前后 `LayoutCount` 或 JS 堆内存增长与 CPU 占用——memo 化后稳态 React commit 次数应显著下降（外层进度条仍 5Hz 更新但 canvas 子树不 re-render，可用 React Profiler 或临时计数器在本地验证 `classic/Visualizer` 的 render 次数在 5 秒内 ≤ 2 次而不是 25 次）。
  6. **背景切换性能与内存（若做第二批）**：Common → Sora → Common 来回切 5 次，确认 WebGL canvas 数量没有累积泄漏（`document.querySelectorAll('canvas')` 数量每次稳定）、切出沉浸层再回来无黑屏；`prefers-reduced-motion: reduce` 下背景漂移/星点转动按设计静止。
  7. `Esc` 只关面板/只关菜单的层级顺序：新增页签只是按钮切换 state，不影响 `[data-pk-panel="immersive-settings"]` 的 Esc 白名单。
- **工作量汇总（第⑨条各档估算）**：
  - 前置性能地基（memo + useMemo + 回归验证）：**45–60 分钟**；
  - 第一批调项（字重/动效强度/副字幕 3 档/背景 `common` 参数与 `backgroundStaticMode`/和声开关 + 面板内分类收纳 + store 持久化 + 重置逻辑）：**2.5–3.5 小时**（纯代码约 1.5–2 小时 + 双主题/多字号/持久化回归 1–1.5 小时）；
  - 第二批（背景类型白名单增加 `Sora` 与/或 `Monet` + 各自专属子参数 + WebGL/Worker 内存回归）：每加 1 种背景约 **60–90 分钟**（两种一起约 **2–3 小时**）；
  - 第三批（`Latent` 低耗预设与省电降级）：约 **1–1.5 小时**。
- **风险**：
  - `chaotic` 动效强度下随机偏移量大，若用户同时把 `wordSpacing` 拉大或开 `avoidOverlap=false`，长句可能在手机窄屏横向超出视口被裁切——缓解：窄屏（`window.innerWidth < 768`）下即使选 `chaotic` 也建议限制 spread 或在 UI 上对窄屏只提供「平静/标准」（把「灵动 chaotic」标注为桌面更合适的选项，或保留但开启默认 `avoidOverlap` 提示，不做强制）。简单处理：**窄屏不隐藏该选项，但回归测试专门截 `360×800` 在 `chaotic` + 长句下是否有单词超出屏幕左右边界**（`.pk-im-page` 有 `overflow:hidden` 会裁切而不产生横向滚动，只是美观问题）。
  - 把「和声字幕」默认值改动会改变当前表现——报告建议**默认保持 `true`（与原版当前行为一致）**，用户嫌顶部多字再关。

---

### ⑩ 沉浸歌词页鼠标几秒不动 → 所有按钮隐身；鼠标再移动 → 全部重新显示

#### ① 复现证据：当前线上「有 idle 机制，但只是变淡到 35%，且还能点、能 Tab 到」

**源码现状**：
- `ImmersiveClassicPage.tsx:95`：`const [idle, setIdle] = useState(false);`
- `ImmersiveClassicPage.tsx:132-148`：已有定时器 `useEffect`：
  - `arm()` 里先 `setIdle(false)`，`clearTimeout` 后 `setTimeout(() => setIdle(true), 4200)`（**4.2 秒**）；
  - 监听 `window` 的 **`pointermove`** 和 **`pointerdown`** 两个事件重置（`:141-142`）；
  - 关闭沉浸层（`open` 变 false）时 `setIdle(false)` 并清定时器。
- `ImmersiveClassicPage.tsx:196`：`className={\`pk-im-page ${open ? 'active' : ''} ${idle && !panelOpen ? 'pk-idle' : ''}\`}`——**注意这里已经写了 `!panelOpen`**：只要调节面板开着，就不进入 idle。
- `pickupTheme.css:925`：**唯一的一条 `.pk-idle` 样式**：
  ```css
  .pk-im-page.pk-idle .pk-im-top, .pk-im-page.pk-idle .pk-im-bottom { opacity: .35; }
  ```
  ——没有 `opacity: 0`、没有 `visibility: hidden`、没有 `pointer-events: none`、没有改 `tabIndex`！

**线上实测结果**（`r5_probe_out.json → immersiveActiveState / immersiveIdleState / immersiveWakeState`）：
- 鼠标移到画面中央 `(720, 450)` 静置 4.9s 后：
  - 根节点 class 变为 `pk-im-page active pk-idle`；
  - `.pk-im-top`（顶栏容器）与 `.pk-im-bottom`（底部容器）计算 `opacity` 变为 `0.35`（`transition` 属性实测分别是 `"all"` 和 `"opacity 0.28s"`）；
  - `.pk-im-top-left`、`.pk-im-top-right` 计算 `opacity: 1`、`pointerEvents: auto`；里面的每个按钮（返回播放页、调节、全屏、关闭 ×）和底部按钮（循环模式、上一首、暂停、下一首、返回普通播放页）计算 `opacity` 都是 `1`（合成到父级后视觉上只有 35% 亮度，**截图 `shots/12-dark-immersive-idle.png` 可见所有按钮都清晰可见，只是变暗了**）；
  - **`pointer-events` 依然是 `auto`**：鼠标移到按钮位置点击（例如想随便点一下画面唤起控件，结果正好点在按钮上）会**误触发按钮**（比如误点「下一首」切歌，或误点「×」直接退出沉浸层！）——这是当前 `.35` 方案的实际体验坑；
  - 9 个按钮全部 `tabIndex >= 0` 且 `disabled=false`：键盘按 `Tab` 会聚焦到这些半隐按钮上，焦点看不见边框位置；
  - 再次移动鼠标到 `(730,460)` / `(740,470)`：400ms 后 `pk-idle` 移除，`top` 和 `bottom` 的 `opacity` 回到 `1`（唤回功能本身是通的）。
- 移动端触控实测（`r5_mobile_supp_out.json` 四组窄屏结果一致）：tap 屏幕空白处触发 `pointerdown` 后，静置 4.9s 进入 `pk-idle`（`top/bottom opacity: 0.35`），再 tap 一次空白处 450ms 后 `pk-idle` 移除、opacity 回到 `1`（触控 `pointerdown` 已能唤回）。

#### ② 需要隐藏的全部控件清单（以实际 DOM 为准）

用户点名：「包括退出全屏、调节等按钮，以及底部播放、上一曲、下一曲等调节控件」。按 `ImmersiveClassicPage.tsx` 实际 DOM 逐个列出（**当前沉浸层没有音量控件**：`ImmersiveClassicPage` 全文无音量 DOM，实测 `hasVolumeInImmersive: false`）：

| 区块 | DOM 节点与位置 | 内容 / 控件 | 隐藏策略 |
|---|---|---|---|
| 顶部左组 `.pk-im-top-left`（`:246-251`） | 按钮 1（`:247`）：`.pk-im-pill` `data-pk-action="exit-immersive"` | 返回箭头 + 「返回播放页」文字（`closeImmersive`） | 整组 `.pk-im-top`（含左组、右组、品牌角标）在 idle 时一起 `opacity: 0` 隐藏 |
| 顶部左组（`:250`） | `<span className="pk-im-brand-tag">` | 品牌小标签「拾音 · 沉浸歌词」（移动端 `display:none` 隐藏） | 跟顶栏一起隐藏（用户说「所有按钮隐身」，品牌角标留着也会破坏纯享画面，一起隐最干净） |
| 顶部右组 `.pk-im-top-right`（`:252-271`） | 按钮 2（`:253-263`）：`.pk-im-pill` `data-pk-action="toggle-immersive-settings"` | 「调节」触发按钮（滑杆图标 + 文字） | 跟顶栏一起隐藏 |
| 顶部右组（`:264-267`） | 按钮 3：`.pk-im-pill`（无显式 data 属性，文字是「全屏」/「退出全屏」，title「切换浏览器全屏（F）」） | **全屏 / 退出全屏**切换钮（用户点名「退出全屏」） | 跟顶栏一起隐藏 |
| 顶部右组（`:268-270`） | 按钮 4：`.pk-im-pill` `aria-label="关闭沉浸层"`（× 图标） | 关闭沉浸层按钮（**注意它和按钮 1「返回播放页」的 `onClick` 都是 `closeImmersive`，功能完全一样**，两个都是退出沉浸层；底部还有第三个按钮 `openPlayer` 也是回普通播放页。三个「回普通播放页」入口并存，报告中如实指出，但本轮不擅自删按钮以免改变用户习惯，全部纳入 idle 隐藏） | 跟顶栏一起隐藏 |
| 调节面板 `.pk-im-settings`（`:275-391`） | `<div role="dialog" data-pk-panel="immersive-settings">` 内部所有按钮/滑杆 | 「歌词调节」面板整体 | **面板打开时默认不进入隐藏（保持现状 `idle && !panelOpen`）**，让用户调面板时面板不会突然消失；或者「面板开着也只在最后交互 8 秒后一起隐藏，鼠标一动面板回来」作为 Q9 选项 |
| 底部进度条 `.pk-im-bar`（`:395-412`） | `<div className="pk-progress-track" role="slider" aria-label="沉浸层播放进度">` + 两侧时间文字 | 进度条与当前时间/总时长（注意它有 `pointer-events: auto`，`:926`） | 跟底部一起隐藏（用户原话「底部播放…等调节控件」包含进度条） |
| 底部按钮行 `.pk-im-btns`（`:413-429`） | 5 个按钮：`循环模式`（`cycleLoopMode`）、`上一首`（`prevSong`）、播放/暂停（`togglePlay`，class `pk-im-play-main` 白圆大钮）、`下一首`（`nextSong`）、`返回普通播放页`（`openPlayer`，唱片图标） | 全部底部播放控制 | 整组 `.pk-im-bottom` 一起隐藏（`.pk-im-bottom` 还自带 `linear-gradient(180deg, transparent, rgba(0,0,0,.28))` 的底部渐变背景，隐藏时建议连这个渐变一起淡掉，画面才真干净） |

补充：Folia `VisualizerRenderer` 内部挂载的 `usePlayerChrome` 返回的左上角 hover 返回钮（`usePlayerChrome.tsx:148-168`）在拾音沉浸层中**没有渲染**——因为 `ImmersiveClassicPage.tsx` 给 `VisualizerRenderer` 传的 props 里**没有传 `onBack`**（`usePlayerChrome.tsx:148` `onBack ? … : null`），所以沉浸层里不会有 Folia 自带的那个左上角悬浮返回钮，不用考虑它。`VisualizerHarmonyOverlay` 顶部和声小字属于歌词内容（不是按钮），不参与隐藏（若开了和声且用户希望连和声也保留，保持显示即可）。

#### ③ 实现方案（状态、事件、CSS、无障碍完整设计）

**1. 触发与计时逻辑（改 `ImmersiveClassicPage.tsx:132-148` 那段 `useEffect`）**

- 建议隐藏延迟：**3.5 秒**（默认推荐值；Q9 给用户选 `3s / 3.5s / 4s`）。用户原话「几秒不动」，3.5s 比现在的 4.2s 响应更利落，也不会像 2s 那么神经质。
- 事件监听挂在 **`section.pk-im-page` 元素自身**（或用 `sectionRef.current` 在 `useEffect` 里 `addEventListener`），**不要挂在 `window` 上并在隐藏时给 `section` 设 `pointer-events: none`**！原因：
  - 如果把 `.pk-im-page` 本身设成 `pointer-events: none`，鼠标移动到画面上时事件会直接穿透到下面的普通播放页 DOM，沉浸层收不到任何 `pointermove`，**用户动鼠标就唤不回来**（这正是用户提示里担心的 `pointer-events` 陷阱）。
  - 正确结构：**`.pk-im-page` 根容器永远保持 `pointer-events: auto`（active 态本来就是 `pointer-events: auto`，`pickupTheme.css:916`）**，只给它下面的子容器 `.pk-im-top`、`.pk-im-bottom` 在 idle 时设 `pointer-events: none`；根容器 `.pk-im-page` 铺满全屏（`position: absolute; inset: 0`）且在最顶层 `z-index: 80`，任何鼠标移动、点击、触摸都会落在 `.pk-im-page` 或它的后代上（事件冒泡到 `.pk-im-page` 就能捕获）。
  - 不需要额外造一个不可见监听层（`.pk-im-page` 本身就是铺满全屏且永不禁用 `pointer-events` 的天然监听层）；监听在根节点上用冒泡阶段即可，连点击按钮也会自然冒泡触发 `arm()`（点按钮后重新计时 3.5s，符合直觉）。
- 监听的事件集合（覆盖鼠标、触控、键盘与焦点）：
  - `pointermove`（**节流**：鼠标高频移动时每 50–80ms 最多重置一次定时器即可，避免每像素移动都 `clearTimeout/setTimeout`；注意 `pointermove` 每帧都触发时如果每次都 `setIdle(false)` 调用 React setState，React 虽对相同 `false` 值有 bailout，但仍产生调度开销——**节流 + 仅在 `idle` 为 true 时才 `setIdle(false)`**：用 `idleRef` 记录当前状态，避免无效 `setState`）；
  - `pointerdown`（点击立即唤回）与 **`touchstart`**（`{ passive: true }`，双保险确保手机/平板 touch 事件直接唤回——尽管现代浏览器 touch 会先触发 pointerdown，加上 `touchstart` 可在极少数 Safari 模式下更早响应；被动监听不阻塞滚动）；
  - `mousemove`（**可选**：`pointermove` 在现代 Chrome/Safari/Firefox 都覆盖鼠标，用户提示里点名 `mousemove`，两个都注册并用同一节流函数处理、互不冲突，更保险）；
  - `keydown`（**键盘可恢复性**：用户在按钮隐藏后按任意键——比如按方向键想调进度、按 Space 想暂停、按 Tab——**先唤醒按钮显示**。注意只做唤醒，不要拦截按键默认行为；Space/方向键仍交给 `PickUpShell.tsx:167-189` 原有快捷键执行播放暂停/±5s 快退快进，用户既操作了功能又看到控件，一举两得）；
  - `focusin`（键盘 Tab 到控件上时强制显示，保证焦点可见）；
  - `mouseleave` / `pointerleave`（**鼠标移出窗口/沉浸层边界立即隐藏**：当 `e.relatedTarget` 为 `null`（鼠标离开浏览器窗口）时立即 `setIdle(true)`，不用等 3.5s——用户把鼠标移到别的显示器或窗口外时歌词区立刻干净）；
  - `visibilitychange`（页面切到后台时直接设 `idle = true`，切回来时若没移动鼠标仍是干净的；切回来时用户一动鼠标就显示）。
- **拖拽与菜单/滑杆保护（防「手还在用，按钮却没了」）**：
  - `panelOpen` 为 true 时按 Q9 选择处理（推荐：面板开着时**触发按钮「调节」保持常显以便关闭面板**，或者简单维持现状 **`panelOpen` 时整组不隐藏**——最简单、绝不会让用户找不到关面板的地方，报告推荐保持 `!panelOpen`）；
  - 进度条拖动期间（`pointerdown` 在 `[role="slider"]` 上按下到 `pointerup`/`pointercancel` 之间）设 `draggingRef.current = true`，定时器到点时若 `draggingRef.current` 为 true 就重新 arm 而不是隐藏，防止拖着进度条超过 3.5s 按钮突然缩掉导致 `pointerup` 丢失；
  - 窗口重新获得焦点 `window.addEventListener('focus', arm)` 也可加上。

**2. CSS 隐藏与唤回过渡（只用 `opacity`，`visibility` 只做延迟切换）**

替换 `pickupTheme.css:925` 那一行，改为：

```css
/* pickupTheme.css:924-925 调整：给 .pk-im-top 与 .pk-im-bottom 补统一过渡与可见性延迟 */
.pk-im-top {
    /* 原有 position/.../pointer-events:none 保持不变 */
    transition: opacity var(--dur-out) var(--ease), visibility 0s linear 0s;
}
.pk-im-bottom {
    /* 原有属性保持不变（含自带底部渐变，隐藏时一并淡出） */
    transition: opacity var(--dur-out) var(--ease), visibility 0s linear 0s;
}
/* 注意：.pk-im-top 本身 pointer-events 已是 none（:919），子按钮 .pk-im-top-left/.pk-im-top-right 是 auto（:920）；
   隐藏时只改父容器 opacity 不会阻止子按钮 pointer-events，所以必须显式把左右子组、进度条、按钮行一起设 pointer-events:none */
.pk-im-page.pk-idle .pk-im-top,
.pk-im-page.pk-idle .pk-im-bottom {
    opacity: 0;
    visibility: hidden;
    transition: opacity var(--dur-out) var(--ease), visibility 0s linear var(--dur-out);
}
.pk-im-page.pk-idle .pk-im-top-left,
.pk-im-page.pk-idle .pk-im-top-right,
.pk-im-page.pk-idle .pk-im-bar,
.pk-im-page.pk-idle .pk-im-btns {
    pointer-events: none !important;   /* 保证隐藏时绝不会误点到底下的按钮 */
}
```

- **为什么不用 `pointer-events: none` 在 `.pk-im-page` 上**：如上所述，只放在按钮的父容器上（`.pk-im-top-left` 等），根容器 `.pk-im-page` 保持 `pointer-events: auto`，mousemove/pointermove 永远收得到，唤回 100% 可靠（不需要额外监听层，根容器本身就是监听层；同时在报告中给出可选的 `.pk-im-canvas` 透明兜底层说明：即使按钮隐藏，`.pk-im-page` 仍然覆盖全屏承接指针事件）。
- **`visibility` 延迟 `var(--dur-out)`（220ms）的作用**：淡出时先花 220ms 把 `opacity` 从 1 平滑降到 0（只动 `opacity`，符合 transform/opacity 过渡约定），220ms 结束后才把 `visibility` 切成 `hidden`——`visibility: hidden` 后浏览器**自动把内部所有子元素从 Tab 顺序中剔除（不可聚焦）且不接受鼠标点击**，从根本上解决了「隐藏后还能 Tab 到、还能点」的无障碍与误触问题！唤回时（非 `pk-idle`）：`transition: opacity var(--dur-in) var(--ease), visibility 0s linear 0s`（`visibility` 延迟 0s 立即变 visible，然后 `opacity` 220–260ms 淡入）。
- **双保险（推荐顺手加）**：虽然 `visibility: hidden` 在现代浏览器已能阻止 Tab 聚焦，为了兼容特殊键盘导航插件，可在 JSX 里给主要按钮按 `idle && !panelOpen` 动态设 `tabIndex={isControlsHidden ? -1 : 0}`（或给 `.pk-im-top`、`.pk-im-bottom` 加 `inert={isControlsHidden || undefined}`，React 19 / 现代 Chrome 原生支持 `inert` 布尔属性——若项目 TS 类型对 `inert` 报错，用 `...(isControlsHidden ? { inert: '' } : {})` 或只用 `tabIndex` + `visibility:hidden` 即可，最简单是只靠 CSS `visibility:hidden` + 隐藏时确保焦点不在被隐藏的按钮上：**若 `document.activeElement` 恰好是当前按钮，在隐藏瞬间 `blur()` 或把焦点移到 `sectionRef.current`（给 `<section tabIndex={-1}>`）**，避免焦点悬空在 `visibility:hidden` 的按钮上导致下一次 Tab 顺序异常）。
- **与 `prefers-reduced-motion` 的配合**：`pickupTheme.css:1208-1216` 已有全局规则 `.pk-root * { transition-duration: 1ms !important; transition-delay: 0ms !important; }`——在 `prefers-reduced-motion: reduce` 下按钮会在 1ms 内完成淡隐/淡现，**状态切换完全保留、不卡状态**（`:1207` 注释写的就是「关闭非必要动画与过渡（保留透明度/可见性切换，避免状态错乱）」），符合无障碍约定。

**3. 「几秒」取值建议与「完全隐身 vs 留极低轮廓」**

- **建议值**：**3.5 秒**（折中「想专心看歌词时不用等太久」与「看一眼控制栏时不会正看着就突然没了」——实测 3 秒略急，尤其鼠标悬停在按钮上正要读文字时，因此加一条重要保护：**当鼠标指针悬停在任意可见控制按钮上时（`e.target.closest('.pk-im-pill, .pk-im-play-main, .pk-progress-track')`）不启动隐藏倒计时或保持唤醒**！这是 macOS/iOS 视频播放器通用做法：鼠标停在暂停键上不动时按钮绝不能自己消失，只有鼠标停在画面空白歌词区域不动才 3.5s 隐藏。这一条加进 `arm`/`onLeave` 判断里，体验会好非常多）。
  - 实现细节：鼠标移入按钮区域（`pointerover` 命中按钮）时 `clearTimeout(timer)` 且保持 `idle=false`；鼠标移出按钮区域回到画面其他位置时重新开始 3.5s 倒计时。
- **是否保留极低透明度轮廓 / 首次提示**：用户原话是「把所有按钮全都隐身掉」，所以**推荐直接 `opacity: 0` 完全隐身**（不留 `.35` 也不留 `.06` 鬼影），**不弹「控件已隐藏，移动鼠标恢复」之类的提示文字**（避免又加一条 AI 解释文案，也符合第④条精神）。这已是视频播放器（YouTube、B站、Infuse）用户都懂的标准交互：鼠标轻动或手指轻点即回。首次使用担心用户不知道的话，最多让**鼠标第一次移动时淡入稍慢一点（如 300ms）**给人「唤出」的反馈感，不需要任何文字提示。

#### ④ 与逐词高亮渲染开销的关系（结合第⑨条）

- `idle` 的 true/false 切换每次只是给根节点改一个类名（`pk-idle`）并触发 CSS `opacity` 过渡。CSS `opacity` 在合成层上完成（`.pk-im-top` / `.pk-im-bottom` 已是 `position: absolute; z-index: 5` 的独立层），**不会触发布局重排、不影响 `.pk-im-canvas` 歌词的逐词扫光帧率**。
- **但前提是给 `.pk-im-top` / `.pk-im-bottom` 加上明确的 `transition: opacity …` 且把 canvas 渲染子树 memo 化（第⑨条前置地基）**：否则每次 `setIdle(true/false)` 都会让 `ImmersiveClassicPage` 重渲染一次，又因内联 `theme` 对象换引用而带着 classic 全行重算字宽一次（一次掉帧就会卡在淡入的第 1 帧上）。先修第⑨条的 `useMemo` / `React.memo`，`setIdle` 切换对歌词动画的影响就是 **0 帧率影响**。
- 另外注意 `pointermove` 节流：鼠标在画面上疯狂划动时若不节流，每 4ms 一次 `clearTimeout + setTimeout` 虽然不重排，但也没必要——按 60ms 节流后定时器开销忽略不计，同时保证连续移动时定时器被稳定推迟不会中途隐藏。

#### ⑤ 影响面、回归项、工作量与风险

- **影响文件**：仅 `ImmersiveClassicPage.tsx`（idle effect 重写、容器 ref、`activeElement` 处理）、`pickupTheme.css`（`:919/924-925` 过渡与 `pk-idle` 规则）。不改 `FloatingDock`、不改普通播放页、不动 Folia 原版组件。
- **回归清单（全部要真实鼠标/键盘/触控实测，不能只看 class）**：
  1. 桌面鼠标移到画面中央空白处静止 3.5s+300ms：顶栏（返回、调节、全屏/退出全屏、×、品牌标签）与底部（进度条、时间、循环、上一首、播放/暂停、下一首、唱片钮）**计算 `opacity` 均为 `0`、`visibility` 均为 `hidden`**，截图确认画面只剩纯净歌词背景；
  2. 隐藏后鼠标点原按钮所在位置 → **不会触发按钮行为**（不退出沉浸层、不下一首），而是唤醒显示按钮（若点在按钮原位置，第一次点击只唤回按钮不执行按钮动作——**这一点非常好**：因为隐藏时 `pointer-events: none`，点击落在 `.pk-im-page` 上触发 `pointerdown` 唤醒，不会误触隐藏按钮；鼠标只是轻微移动唤回后再点才会执行按钮功能，完全符合直觉）；
  3. 隐藏后按 `Tab`：焦点**不会**落到隐藏的按钮上；按 `Space`：唤醒按钮并播放/暂停（既有快捷键正常）；
  4. 鼠标移出浏览器窗口：立即隐藏；移回窗口内：立即显示；
  5. 鼠标停在「暂停」按钮上不动 5s：**按钮不隐藏**（悬停保护）；移开后 3.5s 隐藏；
  6. 打开「调节」面板：按 Q9 设定不隐藏；按 `Esc` 先关面板（不关沉浸层）；拖动进度条滑块超过 4s 不松手：不隐藏、松手后才重新计时；
  7. 移动端触控：静置 3.5s 全部按钮隐藏，手指轻点屏幕任意空白处立即全部显示；点按钮正常执行（显示状态下点按钮执行功能）；
  8. `prefers-reduced-motion: reduce` 下能隐藏也能唤回（无过渡延迟卡住 `visibility`）；
  9. 全屏模式下隐藏（包括「退出全屏」按钮消失）与按 `F` 快捷键退出全屏仍正常（`PickUpShell.tsx:189` 的 `KeyF` 快捷键与按钮互不影响）。
- **工作量**：JS 逻辑约 50–70 行（节流定时器 + 多事件 + 悬停/拖拽保护）+ CSS 8 行 + 桌面/移动/键盘/reduced-motion 实测回归 = **50–70 分钟**（纯代码约 30 分钟 + 回归测试 25–40 分钟）。
- **风险**：
  - **中风险点（必须防住）**：`pointer-events` 配置错误导致隐藏后鼠标移动唤不回——严格按「只把 `pointer-events: none` 加在隐藏的按钮子容器上、根容器 `.pk-im-page` 保持 `pointer-events: auto`」实现即可 100% 避免；上线前必须在无头/有头浏览器里真鼠标移入测试 `elementFromPoint` 确保 `pointerdown` 落在 `.pk-im-page` 内。
  - **低风险点**：用户首次发现控件没了不知如何恢复（视频播放器标准交互 + 任意移动/点击/按键即回，风险低）；调节面板关闭按钮隐藏时机（默认 `panelOpen` 时不隐藏，杜绝关不掉面板）。

---

### ⑪（移动端 A-11）移动端顶部搜索栏太小太窄，和下面「今日热门」「热榜电台」宽栏对比显得局促

#### ① 窄屏实测（真实 viewport + `isMobile`/`hasTouch`，非桌面页缩放）

**DOM 结构**（`PickUpShell.tsx:280-312`）：
```tsx
<div className="pk-main">
  <header className={`pk-topbar ${scrolled ? 'scrolled' : ''}`}>
    <div className="pk-back-fwd">…返回钮…</div>                 {/* 窄屏 display:none（:1040） */}
    <div className="pk-search-box" data-pk-region="search-box">
      <button className="pk-search-mag-btn">…</button>
      <input type="search" placeholder="搜索歌曲、歌手或歌单" … />
      <span className="pk-search-kbd">/</span>                    {/* 窄屏 display:none（:1045） */}
    </div>
    <div className="pk-top-right">
      <button className="pk-icon-btn pk-bordered" …>主题切换</button>
      <button className="pk-platform-pill" …><span className="pk-avatar-sm">游</span>…</button>
    </div>
  </header>
  <main className="pk-content">…</main>
</div>
```

**CSS 来源**：
- 基础 `.pk-topbar`（`:428-437`）：桌面 `height: var(--topbar-h)` = `68px`，`padding: 0 32px`（完整见 `:426-437`）。
- 基础 `.pk-search-box`（`:460-474`）：`flex: 1; max-width: 460px; height: 40px; border-radius: var(--r-pill)`（999px），`padding: 0 12px 0 8px`，`gap: 10px`。
- 基础 `.pk-search-mag-btn`（`:477`）：`width: 28px; height: 28px`；基础 input `:479` `font-size: var(--fs-md)`（`13px`）。
- 移动端断点 `@media (max-width: 767.98px)`（`:1033-1095`）：
  - `:1039` `.pk-topbar { height: calc(56px + env(safe-area-inset-top, 0px)); padding: calc(env(safe-area-inset-top, 0px) + 10px) 12px 0; background: var(--bg-glass); … blur(28px) saturate(1.7); gap: 8px; }`
  - `:1041` `.pk-top-right { gap: 6px; flex-shrink: 0; }`（`margin-left: auto` 仍从 `:482` 生效）
  - `:1042-1043` `.pk-platform-pill { padding: 4px; } .pk-platform-pill .pk-plat-pill-txt { display: none; }`
  - `:1044` `.pk-search-box { height: 36px; padding: 0 8px 0 4px; }`（注意没改 `max-width: 460px` 和 `flex: 1`，在 390 宽下本来能分到 282px）
  - `:1046` `.pk-content { padding: 12px 16px 24px; }`（内容卡左右边距是 **16px**，搜索框所在顶栏左右边距却是 **12px**，不对齐！）

**三种窄屏实测值汇总**（`extraHomeRuns` 与 `r5_mobile_probe_out.json`）：

| 指标 | 360×800（安卓窄屏） | 390×844（iPhone 14） | 430×932（大屏 iPhone） | 下方对照栏「今日热门」快捷卡（同屏实测） |
|---|---|---|---|---|
| 顶栏 `.pk-topbar` 宽 × 高 | `360 × 56` | `390 × 56` | `430 × 56` | — |
| 搜索框 `.pk-search-box` 位置 x | `12`（右端 `264`） | `12`（右端 `294`） | `12`（右端 `334`） | 卡片 x = **`16`**（左缘比搜索框右偏 4px，不在一条竖线上） |
| **搜索框宽 × 高** | **`252 × 36 px`** | **`282 × 36 px`** | **`322 × 36 px`** | **`328 / 358 / 398 px` 宽 × `86 px` 高** |
| 搜索框宽 / 快捷卡宽（宽度比） | **76.8%** | **78.8%** | **80.9%** | 100% |
| 搜索框高 / 快捷卡高（高度比） | **41.9%** | **41.9%** | **41.9%** | 100% |
| 搜索框圆角 vs 快捷卡圆角 | 胶囊 `999px`（半径 18px） | `999px` | `999px` | `24px` 大圆角矩形（`--glass-radius`） |
| 输入文字字号 | `13px` | `13px` | `13px` | 标题 `17px / 700`；副标题 `12px` |
| 放大镜钮尺寸 / 图标尺寸 | `28 × 28px` / svg `15×15` | 同左 | 同左 | 封面缩略图 `56 × 56px`（`--fs` 圆角 16px） |
| 搜索框 padding | `0 8px 0 4px` | 同左 | 同左 | 卡片 `padding: 14px` |
| 右侧挤压占用的横向空间 | 主题钮 `34×34` + gap 6 + 「游」胶囊 `36×36` + 顶栏 gap 8 等 ≈ **84px + 左右留白 24px = 108px 不可用于搜索** | 同左（实测 `topLogin` 右端 x=378，搜索框右端 x=294，中间区域 294..342 是主题钮和 margin） | 同左 | — |
| 与「今天听点什么」标题块的纵向间距 | 搜索框底 `y=50.5` → 首页 H1（`今天听点什么` 28px）顶 `y=72`；H1 下副句底 `y=126` → 第一张快捷卡顶 `y=146`；搜索框底到快捷卡顶 = **95.5px** | 同左 | 同左 | 快捷卡宽 358px 横贯全宽、内含 56×56 大色块 + 17px 粗标题 + 12px 两行感副句 |

**为什么用户觉得它「太小太窄、跟下面宽栏不协调」——量化归因**：
1. **横向体量差 21–23%**：下方快捷卡左右各 16px 通栏排布，搜索框被右侧两个独立小圆/胶囊（34px 主题钮 + 36px「游」胶囊）硬生生挤掉近 1/4 宽度，在 360px 小屏上只剩 **252px**（不到屏幕宽 70%），而它下面一屏的卡都是 328px 宽的大横卡。一窄一宽上下错位（搜索框左右留白 12px vs 下面卡片 16px，左边缘差 4px 不在一条竖线上），看上去像「小框叠在大楼上面」。
2. **纵向体量比只有 42%**：搜索框高 36px（还被塞在 56px 高的半透明顶栏里、上下不对称：`padding-top: 10px`，顶栏内容垂直中心在 `10 + 18 = 28px`，而顶栏高 56px 的中心是 28px，所以框底到顶栏底只有 `56 - 50.5 = 5.5px`、框顶距顶栏顶 14.5px，**视觉重心明显偏下、下沿几乎贴住内容区**），而下方快捷卡高 86px、内图 56×56，视觉重量是搜索框的 **2.4 倍（按高度）/ 5 倍以上（按色块面积）**。
3. **字号层级倒挂**：搜索框是用户「最常用主动作」，输入 placeholder 却是 13px 细字，图标只有 15px；下面快捷卡标题是 **17px 加粗**、首页 H1 是 **28px 加粗**，搜索框字（13px）比快捷卡副文字（12px）只大 1px、比标题小 4px，自然显得「小气、单薄」。
4. **圆角语言不一致**：搜索框是细长全圆角胶囊（宽 282 高 36，长宽比 7.8:1，像一颗小药丸），下面快捷卡是 24px 圆角方卡（长宽比 4.2:1），一细长一敦厚，放在一起对比更强。
5. 附带发现（第④条相关）：搜索框下面还紧挨着 28px 大标题「今天听点什么」+ 11px 灰副句「好歌正在路上」+ 93×28 小按钮「随便听听」，顶部 **72–126px** 这一大块纵向空间全给了问候语，挤压了内容卡的位置，让搜索框更显得只是顶部一个小配件。

**聚焦样式实测基线（改造时绝不能改坏）**：在手机 390 视口 tap 搜索框聚焦后实测（`searchFocus` JSON）：
- `searchBox` 阴影：`rgba(255,255,255,.62) 0px 1px 0px 0px inset, …, rgba(255,255,255,.55) 0px 0px 0px 2px, rgba(255,255,255,.22) 0px 0px 0px 6px`（浅色玻璃柔光环，来自 `:269-277` 的 `:has(input:focus-visible)` 与 `:focus-within` 规则）；
- `searchBox` 边框：`1px solid rgba(255,255,255,.34)`（亮色透明边框，**无黑框**）；
- `input` 自身：`outline: 3px none`、`box-shadow: none`、`background: rgba(0,0,0,0)`（输入框本身干净透明，截图 `390x844-dark-04-search-focus.png` 可见漂亮的浅色发光胶囊）。

#### ② 放大方案 3 档（全部只作用于 `@media (max-width: 767.98px)` 内，桌面端零改动）

> 先注意 **iOS Safari 聚焦自动放大页面的坑**：iOS Safari 在 `<input>` 计算字号 **小于 16px** 时，用户一点聚焦会强行把视口放大到该字号比例，导致输入完页面左右错位。当前输入字 13px 在真 iPhone 上是**会触发自动缩放**的。本次趁放大搜索框顺手解决：把窄屏搜索输入框 `font-size` 提到 **`16px`**（placeholder 同色 15–16px，或直接统一 16px）即可彻底免疫 iOS 自动缩放。如果你觉得 16px 字偏大，备选是用 15px（iOS 部分版本 15px 也会缩，只有 16px 是官方确定阈值），所以**推荐直接 16px 输入字号**——实测对比 16px 在 44–46px 高的搜索框里非常标准（iOS 原生搜索框 `UISearchBar` 就是 16–17px 字）。

**方案 A（推荐）·「顶行工具条 + 独立通栏大搜索框」双行头部布局**
- 做法：窄屏下把 `.pk-topbar` 改为两行容器（`flex-wrap: wrap` 或 CSS grid 两行，`height: auto`），第一行放左右品牌小字/标题与右侧「主题切换 + 登录头像」按钮（或者第一行左放小字标「拾音」、右放主题和登录），**第二行 `.pk-search-box` 独占一整行通栏**。
- 具体参数（写在 `@media (max-width: 767.98px)` 内）：
  ```css
  .pk-topbar {
    height: auto;
    padding: calc(env(safe-area-inset-top, 0px) + 8px) 16px 10px;
    flex-wrap: wrap;
    row-gap: 10px;
    column-gap: 8px;
  }
  /* 第一行：左侧补一个小品牌名（可选，纯 CSS 用 .pk-topbar::before 或复用现有 DOM，推荐 DOM 里加一个窄屏专用的 span.pk-m-brand 显示「拾音」15px/700，仅窄屏显示） */
  .pk-m-brand { display: none; }
  @media (max-width: 767.98px) {
    .pk-m-brand { display: inline-flex; align-items: center; font-size: 15px; font-weight: 700; letter-spacing: .3px; margin-right: auto; min-height: 40px; }
    .pk-top-right { margin-left: 0; gap: 8px; }      /* 抵消桌面 :482 的 margin-left:auto */
    .pk-search-box {
      order: 3; flex: 1 1 100%;                     /* 排到第一行元素下方，占满整行 */
      width: 100%; max-width: none;                 /* 解除桌面 max-width: 460px 限制，但只在窄屏解除 */
      height: 46px; padding: 0 14px 0 8px; gap: 8px;
      border-radius: 16px;                          /* 16px 圆角（介于胶囊和快捷卡 24px 之间，更接近宽卡语言） */
      background: var(--glass-card-bg);
      box-shadow: var(--glass-inset);               /* 去掉外圈重阴影，小屏更干净（hover 阴影不动桌面） */
    }
    .pk-search-box input { font-size: 16px; }       /* 防 iOS 聚焦缩放 */
    .pk-search-mag-btn { width: 32px; height: 32px; }
    .pk-icon-btn.pk-bordered { width: 38px; height: 38px; } /* 主题钮略放大至 38px（触屏更好按） */
    .pk-platform-pill { height: 38px; padding: 4px 6px; }   /* 游头像圆块更协调 */
  }
  ```
- **与下方宽栏的协调关系（量化对比）**：
  - 搜索框宽度 = **`358px`（390 屏）/ `328px`（360 屏）**，与「今日热门」快捷卡宽度 **100% 完全一致**，且左右边缘都是 `x=16px`，**严格对齐同一条竖线**！
  - 搜索框高度 `46px` 对快捷卡高 `86px`，比值从 41.9% 提升到 **53.5%**；加上搜索框与快捷卡同宽同圆角风格、输入字号 `16px`（达到快捷卡标题 17px 的 94%，不再是小字），视觉重量立刻从「一颗小药丸」变成「通栏搜索栏」，主搜索功能名副其实成为页面上方最重要的入口。
  - 首屏高度代价：顶栏总高从 `56px` 增至约 `8(顶pad) + 40(第一行) + 10(行距) + 46(搜索框) + 10(底pad) = 114px`（增加 **58px**）。补偿办法（可选）：把首页问候语区 `.pk-home-titlebar` 在窄屏下压紧（如删掉「好歌正在路上」副句省 19px、`margin: 4px 0 12px` 省 8px，合计省约 **27–30px**），并配合第④条精简首页副文案——**这样第一屏内「今日热门」卡的位置只比现状下移约 28px**（仍在首屏一眼可见的 `y≈174` 处，卡片底 `y≈260`，在 800px 屏高里依然轻松露出第 2–3 张快捷卡），损失极小。
- **搜索交互与焦点环**：`.pk-search-box:focus-within`（`:273-277`）和 `.pk-root .pk-search-box:has(input:focus-visible)`（`:269-272`）与 `:focus-visible` 白柔光 `box-shadow` **原样保留生效**（因为只是容器变宽变高，`box-shadow` 与 `:has()` 无关尺寸，手机 tap 聚焦实测已验证无黑框）；`.pk-search-mag-btn` 放大后点击搜索更准。
- **桌面影响**：所有规则都在 `@media (max-width: 767.98px)` 或新增窄屏专用类 `.pk-m-brand` 内，桌面 1440 的 `.pk-topbar`（单行 68px 高、搜索框 `max-width: 460px`、高 40px）**完全不变**。只有 DOM 里新增一个默认 `display:none` 的 `<span className="pk-m-brand">拾音</span>`，桌面隐藏、不参与 flex 布局（`display: none` 不占空间），桌面零影响。

**方案 B（保守少改布局）·「保持单行头部，搜索框加高加宽 + 字号放大」**
- 做法：不改顶栏单行结构，只在窄屏把搜索框加高、压缩右侧两个按钮的占位、对齐留白。
- 参数（窄屏媒体查询内）：
  - `.pk-topbar`：`height: calc(60px + env(safe-area-inset-top, 0px)); padding: calc(env(safe-area-inset-top, 0px) + 9px) 14px 9px; gap: 8px;`（顶栏高度 `56→60px`，只多 4px！）
  - `.pk-search-box`：`height: 44px; max-width: none; padding: 0 10px 0 6px; gap: 8px; border-radius: 16px;`（高 `36→44px`）
  - `.pk-search-box input`：`font-size: 15px` 或 `16px`（推荐 16px 防缩放）
  - 右侧按钮紧凑化：主题钮 `32×32px`（外框改无边框轻图标或用透明 `hit-area` 把触控区扩到 40×40，见审美 12 项第 2 条）、登录胶囊 padding `2px`（外框尺寸约 `32×32px`），`.pk-top-right` `gap: 4px`。
- **与下方宽栏的协调**：
  - 在 390 屏可用宽度 = `390 - 左右28 - 右侧(32+4+32+8=76)` = **`286px`**（和现状 282 几乎没宽多少！因为字号加大后要把右侧挤到很小才能换宽度）；如果保留右侧两个钮现状宽度，搜索框在 390 下只能到 `390-28-88 = 274px`（反而更窄！）。
  - **所以方案 B 有个物理死结：单行里右侧只要留着两个 34px 按钮，搜索框宽度就上不去（最多 280px 左右，仍是快捷卡宽度的 78%）**。若一定要 B 方案变宽到 310px 以上，必须把「主题切换」按钮移走（例如主题切换放到「我的」页或底部 Tab 长按/搜索页里），只留一个「登录」入口在右边，这样 390 屏搜索框宽可达 `390 - 32(左右16) - 48(登录钮+间距) = 310px`（快捷卡 358px 的 **86.6%**），高度 44px（比值 51.2%）。
  - 首屏高度代价：极小（顶栏只高 4px）。

**方案 C（最大搜索框、隐藏右侧全部次级钮）·「近满宽胶囊/圆角框（宽 358px，高 48px）」**
- 做法：窄屏顶栏右侧的两个小钮（主题、游头像）**从搜索行移走**——主题切换移进「我的」页（或底部 Tab「我的」里），登录入口通过点击底部 Tab「我的」或首页快捷卡（未登录点「本机喜欢」会引导登录）进入；顶栏**只放一个通栏大搜索框**。
- 参数：搜索框 `width: 100%`（左右各 16px 与卡片对齐，宽 **358px**）、高 **`48px`**、圆角 `16px`、字号 `16px`；顶栏高 `calc(68px + env(safe-area-inset-top, 0px))`（比现状只高 **12px**）。
- 与下方宽栏协调：宽度 **100% 对齐**、高度比 **55.8%**，字号比 `16/17 = 94%`，视觉非常大气统一，首屏高度几乎不损失。
- **代价（需拍板知悉）**：移动端顶部失去了「一键切换深浅色主题」和「一键弹出登录窗」的顶栏快捷按钮（尤其用户第四轮前刚验收过主题切换按钮和右上角登录入口，隐藏它们虽然不在搜索行，但入口变深一层可能不符合用户习惯——**所以列为 C 档选项，不作为默认推荐**；若用户愿意只把「主题切换」挪进「我的」页、把「登录」改成右上角一个小 32px 文字「登录」按钮而非大胶囊，也能让搜索框宽到约 `290–310px`，算 C 的折中变体）。

#### ③ 推荐结论与桌面保护回归

- **默认推荐方案 A（独立通栏大搜索框，高 46px，字号 16px，左右 16px 与下方宽卡 100% 对齐）**，同时配「删除首页『好歌正在路上』副句（第④条）+ 收窄标题行下边距」把首屏高度损失补回一半以上。
- 若用户不想多占首屏纵向空间 → 选 **方案 C 的「只留一个登录小钮、主题移入我的页」变体**，或接受 **方案 B 宽度小幅放大到约 290px、高 44px**。
- **桌面端不受影响验证项（实施轮单列必做）**：
  1. 视口 `1440×900`、`1280×800`、`768×1024`（平板断点 `< 1200` 与 `< 768` 交界）下，桌面 `.pk-topbar` 高度仍是 `68px`（1200–767 断点内按原有 `:1028` 规则）、搜索框仍是单行、高 `40px`、`max-width: 460px`、右侧「登录同步歌单」胶囊完整文字显示（`.pk-plat-pill-txt` 在 ≥768 不被隐藏）；
  2. 窄屏断点严格用 `@media (max-width: 767.98px)`（与项目现有断点一致，不用 `max-width: 768px` 以免 768 平板误命中）；
  3. 窄屏聚焦搜索框：检查 `:focus-within` 浅色玻璃高光与 `:focus-visible` 外发光环正常、**无黑框**（截图与 computed `boxShadow/outline` 双重确认），输入 `font-size: 16px`（iOS 不自动缩放），回车能搜索、点放大镜按钮能搜索（`.pk-search-mag-btn` 仍调 `doSearch()`）。

#### ④ 工作量与风险

- **工作量**：方案 A 含 JSX 一个小品牌 span + 约 25 行窄屏 CSS + 首页标题间距微调 + 360/390/430 明暗主题截图与聚焦回归 = **45–60 分钟**；方案 B/C 约 **25–35 分钟**。
- **风险**：方案 A 顶栏变高会增加 `~30–58px` 纵向占用（靠压缩问候副句和标题间距缓解）；键盘弹出时（手机软键盘高 300px+）顶栏双行较单行高 50px，但在窄屏 CSS 中搜索框位于顶部固定头内、软键盘从底部弹起顶起可视区时 `.pk-search-box` 仍在屏幕顶部可见，不受影响。

---

### ⑫（移动端 A-12）移动端播放状态栏太小

#### ① 先确证「播放状态栏」到底是哪一块 DOM（避免改错对象）

- 移动端顶部 `.pk-topbar` 里**没有任何正在播放状态条**（只有搜索框、主题切换钮、登录/平台胶囊，`PickUpShell.tsx:281-312` 已核实）。
- 窄屏可见的播放相关横条**只有底部那条 `.pk-bottombar`**（`<footer className="pk-bottombar" id="pickupBottomBar" aria-label="播放控制条">`，`FloatingDock.tsx:104-224`），它在窄屏下退化成 mini 播放条：
  - CSS `:1070` 把桌面中央的循环/上一首/进度条 `.pk-bb-center` 和右侧的音质/歌词/沉浸/音量 `.pk-bb-right` 全部设为 `display: none`；
  - 只保留左边的封面+歌名歌手+心形 `.pk-bb-left` 和一组窄屏专用的 `.pk-bb-mini-controls`（`FloatingDock.tsx:135-142`，仅含 **「播放/暂停」和「下一首」两个按钮**）。
- 用户原话：「播放状态栏也有同样的问题，太小了。尤其是和底部的首页歌单 Dock 栏，以及上面的『今日热门』『热门榜单』菜单栏对比，显得都有点太小了。」——
  - 用户说的「底部的首页歌单 Dock 栏」＝**底部导航 Tab 栏 `.pk-tabbar`**（上面四个按钮文案就是「首页 / 歌单 / 榜单 / 我的」，`FloatingDock.tsx:226-239`；注意用户把底部导航叫「Dock 栏」，而产品代码里把上面那条播放条叫 `Dock`，所以报告里把两个名字对应关系写清楚，实施轮才不会改反！）；
  - 用户说的「播放状态栏」＝夹在 Tab 导航栏上方、悬浮在页面底部的 **mini 播放状态条 `.pk-bottombar`**；
  - 用户说的「上面的『今日热门』『热门榜单』菜单栏」＝首页内容区的 `.pk-quick-cards` 三张快捷卡片（`.pk-quick-card`）与下方「热门榜单」区块。

#### ② 窄屏实测数据与同口径量化对比

（以 390×844 为例，360 与 430 等比，数据来自 `r5_mobile_probe_out.json → home` 与 `extraHomeRuns`）

| 对比对象 | DOM / CSS 来源 | 实测宽度 × 高度 | 圆角 / 留白 / 位置 | 主文字字号字重（实测） | 次级文字字号（实测） | 图标/封面尺寸 | 实测玻璃底色与 blur |
|---|---|---|---|---|---|---|---|
| **mini 播放状态条（用户点名的对象）** `.pk-bottombar` | `FloatingDock.tsx:105`；`pickupTheme.css:1066-1071, 1068-1069`；`--mini-h: 58px`（`:57`） | **`366 × 58 px`**（360 屏 `336×58`，430 屏 `406×58`） | `left: 12, right: 12`，`bottom: calc(60 + 18) = 78px`（即 `y=708..766`）；圆角 `20px`；`padding: 0 12px 0 8px` | 歌名 `.pk-bb-title` **`14px / 600`**（`:827` `--fs-body:14px`） | 歌手 `.pk-bb-artist` **`11px` / 400**（`:828` `--fs-xs`） | 封面 `42 × 42px`（`:1068`）；播放/下一首 svg `20×20` 装在 `34×34` 圆钮里（`:444 .pk-icon-btn` 34×34），两钮间距 `gap: 2px` | `rgba(30,32,42,.60)`（亮 `rgba(255,255,255,.6)`）+ `blur(28px) saturate(1.7)`，1px 外边框 `--glass-rim`（暗 `.28` 白，其实边缘白框很亮） |
| 下方「首页/歌单/榜单/我的」Tab 栏（用户说的「底部 Dock 栏」） `.pk-tabbar` | `FloatingDock.tsx:226`；`pickupTheme.css:1072-1074`；`--tabbar-h: 60px` | **`390 × 68 px`**（满宽贴底，`y=776..844`，比 mini 播放条高 **10px**，且满宽 390 > mini 的 366） | 满宽通栏、直角、`padding-bottom: 8px`、顶部 1px 分割线，与 mini 条之间有 **10px** 间隙（766..776） | Tab 文字源码写 `11px`（`:1073`），**实测全是 `14px`**（被 `font: inherit` 压）！激活项 `.pk-m-tab.active`（`:1074`）**实测 `14px / 600`** | — | 图标 svg `20×20` | `rgba(25,27,36,.88)`（亮 `rgba(255,255,255,.9)`）——**比 mini 播放条浓得多（88% 不透明白/黑底），像一条实心灰条**，而 mini 播放条只有 60% 透明 |
| mini 播放条右侧「播放/下一首」小圆钮 | `FloatingDock.tsx:136-141` | 各 **`34 × 34 px`**，两钮紧挨 `gap: 2px` | 在 58px 高条内上下各留 12px | — | — | — | 透明背景（`.pk-icon-btn` 无底色） |
| mini 条里的心形按钮 | `FloatingDock.tsx:132` `HeartButton size=16` | **`32 × 32 px`** | 位于歌名右侧 | — | — | 心形 svg `16×16` | 透明背景 |
| 上方「今日热门 / 热榜电台 / 本机喜欢」快捷卡 `.pk-quick-card` | `PickUpPages.tsx:87-141`；`pickupTheme.css:557, 590-591, 1048-1050` | 每张 **`358 × 86 px`**（满宽减 32px，比 mini 条还宽） | `padding: 14px`、圆角 **`24px`**（比 mini 条 20px 更圆润大气）、卡间距 `12px` | 标题 **`17px / 700`**（`:590`） | 副描述 **`12px`**（`:591`） | 色块缩略图 **`56 × 56px`**（`:1050`） | `rgba(28,30,40,.4)` + 高光 sheen + `blur(28px)` |

**为什么 mini 播放条显得「太小了」——四个对比维度**：
1. **高度比 Tab 栏还矮**：mini 播放条 `58px` 高，下面只是导航的 Tab 栏却有 `68px` 高（因为 `height: calc(60 + 8px)` + 图标 20 + 文字实测 20.3 + 间距 3 把内容撑得很满）；mini 条像个「附属小条」吊在导航栏上面，主从关系颠倒——**播放控制应该是底部最重要的一层，现在却比纯导航条矮 10px、字还小（歌手 11px）、按钮只有 34px**。
2. **字号层级被下方 Tab 字追平甚至反超**：mini 播放条歌名是 `14px / 600`，Tab 栏文字本设计 `11px` 却被 `font: inherit` 顶成了 `14px / 400`（激活 `14px / 600`）——**底部导航的字跟歌名一样大一样粗**；上方快捷卡标题 `17px / 700` 又比歌名大 3px。于是播放条在字号层级里成了「夹心层里的小字」。
3. **玻璃浓淡反差导致「悬浮播放条像透明鬼影、导航栏像实心水泥板」**：Tab 栏底色是 `--glass-overlay-bg`（`rgba(25,27,36,.88)`，88% 黑），非常实；上面 mini 播放条却只有 60% 黑，再叠加下方的透明间隙和 88% 深色导航板，mini 条在对比下显得单薄发虚。
4. **左右与底部悬空距离偏大**：mini 条左右各留 12px、悬浮在 Tab 栏上方 18px 处（`bottom: calc(60+18)=78px`，而 Tab 栏从 `60px` 高处还有额外 8px padding，视觉上 mini 条底边距 Tab 栏顶边只有 `10px`），加上 `AGPL` 行（`bottom: calc(60+58+24) = 142px`）单独悬在 mini 条左上方（y=689）——底部形成了一个「AGPL 小灰字浮空 → mini 播放条 → Tab 栏」的三明治散层，层与层之间逻辑关系不紧凑。

#### ③ 放大方案与 2 个小屏 Dock 形态候选（QM2 拍板）

**前置必做（与第⑤⑧条同源根因）**：修 `.pk-root button { font: inherit }` → `font-family: inherit`。修完 `.pk-m-tab` 自动回到设计的 **`11px`**（激活 `11px` / 600），底部 Tab 栏不再用 14px 大字抢歌名风头。同时 mini 播放条把歌手字号从 `11px` 提到 `12px`、歌名从 `14px` 提到 `15px`，层级立刻变成「歌名 15 > 歌手/时间 12 > 底部导航 11」。

**小屏玻璃参数建议（呼应第②条 Q2 与移动端审美第 6 项「玻璃在小屏容易像一块灰」）**：
- 小屏屏幕窄、容器小，圆角 20px + 大面积 blur 28px + 60% 灰底会让 mini 条看起来像一颗「灰胶囊」。建议窄屏 mini 播放条的玻璃**比桌面略清爽**：
  - 若 Q2 选了全局/桌面 Dock 更透参数，小屏 mini 播放条单独写一组小屏参数（只写 `.pk-bottombar` 在窄屏的 `background-color` 与 `backdrop-filter`）：
    - 暗色：`background-color: rgba(26, 28, 38, .56)`（在 Q2 推荐 `.46` 基础上小屏略保一点点底，或者跟随 Q2 同步降到 `.48`——若配下面「与 Tab 栏合并通栏」则因为不再叠在卡片上而可以更低 alpha `.45`）；`backdrop-filter: blur(24px) saturate(170%)`（blur 28→24 在小屏上更透亮、减少「一团灰雾」感）；
    - 亮色：`background-color: rgba(255, 255, 255, .72)` 或按 Q2 联动（亮色在纯白/浅色背景下 `.60` 白和 Tab 栏 `.90` 白反差明显，把 mini 条亮色 alpha 提到 `.72` 并配内高光白边反而更通透干净，小屏「白玻璃」清爽）；
  - 保留 1px 内高光白边（`--glass-inset`），外阴影减轻一档（`0 4px 16px -6px rgba(0,0,0,.35)`，避免在 60px 窄条下面吊一团重黑影显脏）。

**形态候选 1（推荐）·「悬浮加高胶囊 mini Dock + 精简协调的 Tab 栏」**（保留现有双层悬浮结构，改动小、视觉升级明显）
- 窄屏 CSS 参数（`@media (max-width: 767.98px)`）：
  - 把 `--mini-h` 在窄屏覆盖为 **`68px`**（`:1066` `height: var(--mini-h)` 自动跟随；或者在窄屏 `.pk-root` 设 `--mini-h: 68px`）；
  - `.pk-bottombar`：`left: 12px; right: 12px; bottom: calc(var(--tabbar-h) + 8px + env(safe-area-inset-bottom, 0px)); border-radius: 22px; padding: 0 12px 0 10px; gap: 8px;`（高度 `58→68px`、圆角 `20→22px`、与下方 Tab 栏间距收紧到 `8px` 更紧凑成组）；
  - `.pk-bb-cover-btn`：`width: 50px; height: 50px; border-radius: 12px;`（`42→50px`）；
  - `.pk-bb-title`：窄屏 `font-size: 15px; font-weight: 600;`（`14→15px`）；`.pk-bb-artist`：`font-size: 12px; margin-top: 3px;`（`11→12px`）；
  - `.pk-bb-mini-controls`：`gap: 4px`；按钮用 `.pk-bb-mini-controls .pk-icon-btn { width: 40px; height: 40px; position: relative; }` 并加伪元素热区 `::after { content:""; position:absolute; inset:-4px; }` 使可点热区达到 **`48×48px`**（视觉图标仍是 20px，但手指好按；或直接 `width: 42px; height: 42px`）；
  - 左侧 `.pk-bb-left` 里的心形按钮（`HeartButton`）在窄屏 mini 条里**默认挤在歌名右边（`32×32px` 热区）**，窄屏上歌名长一点就被它挤省略，建议窄屏 mini 条里**隐藏左侧心形**（`@media (max-width:767.98px){ .pk-bb-left > .pk-heart-btn { display: none; } }`），给歌名/歌手让出至少 **34px** 横向空间（喜欢功能在播放页和列表行都有），这样 mini 条左侧文字宽度大幅增加，更清爽。
  - **Tab 栏协同缩小/安全区适配**：`.pk-tabbar` 高度由写死 `68px` 改为 `height: calc(var(--tabbar-h) + env(safe-area-inset-bottom, 0px)); padding-bottom: env(safe-area-inset-bottom, 0px);`（即普通安卓 60px、iPhone 有 home indicator 时 60+34=94px 把 home indicator 完整让出来），Tab 文字在根因修复后自动为 `11px`、图标 20px，上下留白更匀称。
  - AGPL 行位置联动：现在窄屏 `:1075` 写 `bottom: calc(var(--tabbar-h) + var(--mini-h) + 24px)`，因 `--mini-h` 改为 `68px` 它会自动上移 10px——需要实测确认它不再与滚动内容文字打架，或者**窄屏直接把 AGPL 行挪进「我的」页面底部 / 顶栏极小字 / 保持原位微调 bottom**（注意 AGPL 链接在窄屏本来就要求可访问以符合 §13 精神，**AGPL 链接本身不能删**；可以放在 mini 条上方空白角或 Tab 栏旁，也可保留原位 `bottom: calc(var(--tabbar-h) + var(--mini-h) + 18px)`，实施时截图确认不与列表最后一行文字重叠即可；首页内容底部预留高度 `.pk-app-shell` 在 `:1037` 是 `calc(var(--tabbar-h) + var(--mini-h) + 28px + 28px)`，`--mini-h` 一变它会自动多让 10px，公式自动跟随，这点写得很好）。

**形态候选 2（一体化底部播放器 + Tab 栏合并组，最省空间、小屏原生感最强）·「贴底通栏一体化」**
- 做法：窄屏下把 mini 播放条和底部 Tab 栏**在视觉上合并成一个贴底通栏的两层组件**（DOM 不动，只用 CSS 消除两者之间的间隙与圆角边界：`.pk-bottombar` 改为 `left: 0; right: 0; bottom: calc(var(--tabbar-h) + env(safe-area-inset-bottom, 0px)); border-radius: 0; border-left: 0; border-right: 0; height: 66px;` 紧贴下方 `.pk-tabbar` 顶边，两者之间只留一条 1px `--glass-divider` 分割线；或者在 `.pk-bottombar` 下方与 `.pk-tabbar` 包一个共同背景的容器）。
  - 参数：mini 播放层高 **66–68px**、封面 **48×48px**、歌名 **15px / 600**、歌手 **12px**、播放/下一首按钮 **44×44px** 热区；`.pk-tabbar` 高 **56px + safe-area**、文字 **11px**、图标 **20px**；底部合计高度 `68 + 56 + safe-area`（无刘海时 **124px**，对比现在双层加空隙 + AGPL 占掉的 **174px**，**首屏内容区多出 50px 高度**——现在内容区被挤到只有 614px 高，合并后内容区能扩到约 `664–680px`，首屏能多露出近一张卡片！）。
  - AGPL 处理：窄屏把 AGPL 那行小字从悬浮半空移进 `.pk-tabbar` 旁或**放在「我的」页内 + 播放页角落**（`index.html` 里 Folia 原有的 `#folia-agpl-notice` 与左下角 `.pk-agpl-line` 在窄屏合并组里没有空闲角落，可以放到底部 Tab 栏正上方一条极窄的 12px 高细条里？不，最好放在「我的」页内明显位置 + 保留 `?source` 合规入口——不过 AGPl §13 要求网络交互用户能便捷获取源码，隐藏进二级页需谨慎，**稳妥做法是窄屏保留 `.pk-agpl-line` 在合并组顶边内侧左下角 9px 小字或放在 mini 播放条歌名行上方右上角小角标**；简单方案：把 `.pk-agpl-line` 放在合并组顶部细条 `height: 14px` 居中或居左 10px 灰字，总占用仅 14px，依然省 36px）。此项若用户选形态 2，实施时给一个干净的具体摆位截图即可。
- **与桌面 Dock 是否重复**：小屏候选 2 与桌面悬浮胶囊形态差异较大（桌面保持 88px 玻璃悬浮大胶囊不动），手机端两个层共用同一块玻璃背景、中间一条细分隔线，看起来像一个原生的「底部播放条 + Tab 导航」整体，**不会显得重复，反而解决了现在两条玻璃叠放重复的问题**。

**两候选对比小结（供 QM2 拍板）**：
- **候选 1（悬浮加高 68px 胶囊，推荐稳妥项）**：改动小（纯窄屏 CSS 数值 + 隐藏 mini 心形），保留第四轮已验收的「悬浮液态玻璃胶囊」DNA，与桌面视觉语言一致；底部占用高度比现状略增约 4–10px（AGPL 行可微调到贴近 mini 条右上方消除散乱），靠 `font: inherit` 修复让 Tab 栏字变小后层次就非常协调。
- **候选 2（与 Tab 栏合并通栏一体化）**：更省纵向空间、原生 App 感最强、彻底解决「两块玻璃叠一起」；改动稍大（需处理圆角/外边框/底部背景统一与 AGPL 小字摆位），需要多一轮窄屏视觉核对。
- 本报告在 QM2 给两个明确选项，默认推荐 **候选 1（加高至 68px 悬浮胶囊 + 修 Tab 字号 + 放大触控热区）**，若用户更追求极致清爽省空间则选候选 2。

#### ④ 影响面与回归项

- **必须联动改的 CSS 变量引用处（避免加高后底部遮挡内容）**：
  - 窄屏 `--mini-h` 当前在 `.pk-root` 定义 `:57` 为 `58px`，被 3 处公式引用：
    1. `:1037` `.pk-app-shell { bottom: calc(var(--tabbar-h) + var(--mini-h) + 28px + 28px); }`（内容区底部预留）；
    2. `:1075` `.pk-agpl-line { bottom: calc(var(--tabbar-h) + var(--mini-h) + 24px); }`；
    3. `:1091` `.pk-queue-drawer { bottom: calc(var(--tabbar-h) + var(--mini-h) + 28px); }`（窄屏列表抽屉底边，刚好落在 mini 条上方 28px，加高 `--mini-h` 后列表抽屉自动上移，不会盖住 mini 条，**这三处公式都引用 `var(--mini-h)` 所以全部自动联动，改 `--mini-h: 68px` 一个变量即可全跟着走**！非常干净）。
  - 注意把 `env(safe-area-inset-bottom, 0px)` 引入 `bottom` 计算（如 `index.html` 加 `viewport-fit=cover` 后生效）：`.pk-tabbar`、`.pk-bottombar`、`.pk-agpl-line`、`.pk-app-shell`、`.pk-queue-drawer` 的 `bottom` 公式里统一加上 `+ env(safe-area-inset-bottom, 0px)`（在 `env` 为 0 的桌面/安卓无手势条环境下数值与现在完全一样，**零回归**）。
- **回归项**：
  - 桌面 1440×900、1280×800、768×1024：底部 `.pk-bottombar` 仍是 `height: 88px`（`--bb-h: 88px`）、桌面三栏 grid（左歌名封面/中控制进度/右音质沉浸音量）完整显示、`.pk-tabbar` 保持 `display: none`、`.pk-bb-mini-controls` 保持 `display: none`（`:1096` 桌面默认 `display:none`，只窄屏 `:1071` `display: flex !important`——桌面检查一遍确认没被误改）。
  - 窄屏下点 mini 播放条封面或歌名（非按钮区域）打开普通播放页（`FloatingDock.tsx:82-86` `handleBarClick` 排除 `button, a, input, .pk-progress-track` 后调 `openPlayer()`）正常；点「播放/暂停」「下一首」按钮**不会冒泡触发 `openPlayer`**（它们本身是 `<button>`，`handleBarClick` 的 `target.closest('button…')` 直接 `return`，已验证逻辑安全）。
  - 窄屏 mini 条隐藏左侧心形后，普通播放页和列表行心形仍能正常收藏/取消收藏（第④条喜欢的测试路径不受影响）。
  - 放大 mini 条后在 360×800 窄屏下：歌名（15px）+ 歌手（12px）文字省略正常不换行、右侧两个 40–42px 播放键不挤到文字（`.pk-bb-left` 有 `flex: 1; min-width: 0` `:1069`，长歌名自动省略）。
- **工作量与风险**：
  - 候选 1：窄屏 `--mini-h` + 约 15 行 CSS（含安全区与心形隐藏）+ 三种窄屏尺寸实测截图回归 = **35–50 分钟**。
  - 候选 2：合并通栏样式约 35–50 行 + AGPL 摆位 + 三层高度与抽屉/滚动联动验证 = **60–80 分钟**。
  - 风险：低到中低（主要是 `--tabbar-h`/`--mini-h` 公式耦合和 home indicator 安全区叠加，严格使用 `var(--mini-h)` + `env(safe-area-inset-bottom, 0px)` 即可自动同步）。

---

## 第三部分 · 整站移动端适配审美评估（范围追加 B，独立大节）

> 评估基准：**真实窄屏 viewport**（Playwright `isMobile: true, hasTouch: true, deviceScaleFactor: 3`，不是把桌面页拉窄的截图）：
> - **390×844**（iPhone 14）：暗色、亮色两套完整页面流程；
> - **360×800**（常见安卓窄屏）：暗色、亮色两套完整页面流程；
> - **430×932**（大屏 iPhone）：首页与布局比值暗/亮两套；
> - 补充横屏 **844×390** 检查横屏断点与安全区。
> 覆盖页面：品牌开场页（splash）、约 1 秒自动弹出的登录窗、首页（顶部/滚到底部）、搜索聚焦态、搜索结果页（单曲 Tab 与专辑 Tab）、歌单广场、排行榜、「我的」页、歌单详情、歌手筛选页、普通播放页、列表抽屉（`QueueDrawer`）、沉浸歌词页、沉浸调节面板。共 95 张窄屏截图位于 `r5-eval/shots-mobile/`，计算样式 JSON 位于 `r5_mobile_probe_out.json`、`r5_mobile_supp_out.json`、`artist_album_mobile.json`、`diag_imm_pos.json`。

### M0. 先汇总：移动端审美问题分级清单总表

严重级别定义：**阻断**＝功能/布局坏到看不清内容、误触或无法正常使用；**明显不协调**＝一眼看上去失衡、粗糙或不像为手机设计的界面；**轻微**＝细节质感问题，不影响主流程但拉低精致度。
优先级定义：**P0**＝建议本轮第一批修；**P1**＝建议本轮第二批（移动端专项批）修；**P2**＝可选打磨。

| 编号 | 对应检查项 | 问题一句话 | 严重级别 | 优先级 | 是否波及桌面端（若按本报告断点方案改） | 预估工作量 |
|---|---|---|---|---|---|---|
| **M-01** | 3 / 5 / 11（间距/播放页/变形） | **移动端普通播放页歌词叠在封面和歌手名上**：歌词视口被撑到 4713–5066px 高，歌词轨道向上/向下漫过封面 | **阻断** | **P0** | **无**（全部包在 `@media (max-width: 767.98px)` 内） | 25–35 分钟 |
| **M-02** | 1 / 7 / 12（字号/按钮/Tab） | **`font: inherit` 压掉全站按钮字号**：底部 Tab 字从 11px 变 14px 压过 mini 播放条，分类标签/筛选胶囊全变 14px 粗胖 | **明显不协调** | **P0** | **有**（根因本身是全站规则，但恢复的是各按钮原本设计的字号；1.2 已列全量回归表，桌面也是正向恢复而非走样） | 含在公共根因（5 分钟改码 + 40 分钟全站按钮回归） |
| **M-03** | 9（列表信息） | **手机搜索结果/歌单列表不显示歌手名**：`.pk-hide-m` 把歌手列隐藏，搜「周杰伦」满屏只有歌名和平台小标 | **明显不协调** | **P0** | **无**（桌面保留现有歌手/专辑列；窄屏改在歌名下加副行） | 25–40 分钟 |
| **M-04** | 4（安全区） | **viewport 缺 `viewport-fit=cover` + 底部写死 8px、顶部写死 24/48px**：刘海屏和 home indicator 没有真正适配；横屏断点失效 | **明显不协调** | **P0/P1** | **无**（`env(..., 0px)` 在桌面和方屏恒为 0，数学上与原值完全一致；`viewport-fit=cover` 不影响非刘海设备） | 40–60 分钟 |
| **M-05** | 3 / 4 / 7（底部堆叠密度） | **底部四层堆叠吃掉 174px**：AGPL 悬字 + 58px mini 条 + 10px 缝 + 68px 浓底 Tab 栏，首屏内容区只剩 614px（72.7%） | **明显不协调** | **P1** | **无**（仅窄屏断点） | 含在第⑫条 QM2 内（35–80 分钟） |
| **M-06** | 2（触控热区） | **大量可点元素 < 44×44px**：最小的是窄屏播放页返回钮被挤成 **20×34px**，放大镜 28×28、心形 32×32、主题 34×34、mini 播放钮 34×34、关闭弹窗钮 30×30、进度条高 14px | **明显不协调** | **P1** | **无**（用窄屏断点或 `pointer: coarse` 扩展热区，视觉尺寸与桌面不变） | 40–60 分钟 |
| **M-07** | 5（横向/纵向局部溢出） | **窄屏播放页顶栏文字挤爆返回钮**：左侧「正在播放 · 来自 新歌与热歌」把返回箭头挤成 20px 宽并文字叠印；歌词视口纵向溢出（同 M-01） | **明显不协调** | **P1（与 M-01 同批）** | **无**（仅窄屏断点） | 15–20 分钟（与 M-01 一起做） |
| **M-08** | 8（竖屏沉浸歌词） | **竖屏主词 36px 下限+随机偏移过大，前奏/名单词组像散落的抽象字符**；主容器 `p-8` 内边距在 360 屏吃掉 64px；底部译文 clamp 下限 18px 偏大；面板 `top:62px` 贴死顶栏按钮、内部滚动无提示 | **明显不协调** | **P1** | **无**（窄屏 CSS / props 条件覆盖） | 45–60 分钟（若 Q8 加页签收纳面板更彻底） |
| **M-09** | 1 / 9 / 3（列表与网格层级） | 来源标签 10px 挤在 46px 列、序号「01」白占 26px 列、心形 32px 挤最后 32px 列导致歌名省略过早；歌单卡播放浮钮只靠 hover 显示、触屏看不见 | **明显不协调** | **P1** | **无**（窄屏列模板调整；play-fab 用 `hover: none` 媒体查询显示） | 35–50 分钟 |
| **M-10** | 6 / 12（小屏玻璃与深色） | 4 颗 760–870px 大光斑在 360px 小屏叠满全屏，卡片 `blur(28px)` + `.40` 底在柔光上变成均匀灰粉色块；暗色下列表外框 1px `.28` 白实线框偏重；装饰浮标重阴影在窄屏显脏 | **轻微～中** | **P1/P2** | **无**（仅窄屏覆盖 blur/光斑透明度/卡片边色） | 30–40 分钟 |
| **M-11** | 10（开场页与登录弹窗） | 开场卡片在 390 屏只有 `198×190px`（横向 padding 固定 48px 吃掉近半宽），字标 44px 偏小；登录窗平台卡 4 行竖排总高 472px 偏长，关闭钮 30×30 偏小 | **轻微** | **P2** | **无**（窄屏 CSS 覆盖 splash 与 modal） | 30–40 分钟 |
| **M-12** | 11（字体渲染与缩放文字） | 普通播放页歌词行常驻 `transform: scale(.95)` / 行内 `scale(1.02)` 造成文字非整数像素栅格化发虚；`.pk-page` 与 `.pk-im-page` 常驻 `will-change: transform` 使文字长期停留在合成层灰阶抗锯齿 | **轻微** | **P2** | **去常驻 `scale` 后非激活行 19px 真实字号会略大一点（桌面也更清晰）；若只想零桌面变化则仅窄屏去 scale** | 20–30 分钟 |

> **另有一处经核实不是 bug 的说明（防止实施轮误改）**：审计脚本报出的「超视口元素」里包含 `.pk-queue-drawer`（关闭态矩形 `left: 402, right: 768`），这是它关闭时 `transform: translate3d(calc(100% + 24px), 0, 0)`（`pickupTheme.css:937`）有意滑出屏幕右侧的设计，且外层 `.pk-root` 有 `overflow: hidden`（`:196`），**不会产生页面横向滚动条**。实测首页、搜索、广场、榜单、我的、歌单详情、歌手筛选各页 `document.documentElement.scrollWidth` **全部等于视口宽（390 或 360），无横向滚动溢出**。真正会「跑出框外吓人」的是 M-01 的播放页歌词纵向溢出。

---

### M1. 字号层级（检查项 1）

**① 现状证据（实测 px）**
- 全局字号 token（`pickupTheme.css:8-17`）：`--fs-2xs: 10px`、`--fs-xs: 11px`、`--fs-sm: 12px`、`--fs-md: 13px`、`--fs-body: 14px`、`--fs-lg: 16px`、`--fs-xl: 20px`、`--fs-2xl: 24px`。`.pk-root` 根字号 `font-size: var(--fs-body)` = `14px`（`:200`）。
- 窄屏实测主要文字字号：
  - 首页 H1「今天听点什么」：**`28px / 700`**（`.pk-hero-title` / `.pk-home-title` 固定 px，`:1047`）；搜索页 H1 `28px`；排行榜 H1 走 `.pk-hero-title`（实测首页标题 28px）。
  - 快捷卡标题：**`17px / 700`**（`:590`）；快捷卡副句：**`12px`**（`:591`）；快捷卡缩略图上角标 `.pk-qa-label`：**`11px / 700`**（`:589`）。
  - 首页问候副句 `.pk-home-tagline`「好歌正在路上」：**`11px`**（`:531`）；`.pk-eyebrow` 角标「我的音乐/全站搜索/官方榜单…」：**`11px / 600`**（`:536`）。
  - 列表歌名 `.pk-st-song-name`：**`13px / 500`**（继承 `.pk-st-row` 的 `--fs-md: 13px`，`:705`，实测 `nameStyle.fontSize: "13px"`）；序号 `01`：12px（`--fs-sm`）；来源标签 `.pk-src-tag`：**`10px`**（`:660`）；「VIP / 试听」角标 `.pk-tag`：**`10px / 700`**（`:653`）；「原唱」徽标 `.pk-orig-badge`：约 10–11px。
  - 歌单卡标题 `.pk-pl-name`：**`13px / 600`**（`:618`，实测小字号统计里歌单卡名为 `13px`），歌单元信息 `pl.count · author`：约 11px。
  - 按钮类：原设计是 11–12px，但被 `font: inherit` 全部变成 **`14px`**（Tab 栏文字实测 `14px`、分类 chip 实测 `14px`、平台筛选 chip 实测 `14px`、搜索右侧「歌词」chip 实测 `14px`）。
- 正文字号是否 ≥14px：**大部分列表/卡片正文是 `13px`（歌名、歌单卡名），未达到 14px**；次要文字大量使用 **10px 和 11px**（来源 10px、歌手 11px、tag 10px、eyebrow 11px），在手机上偏小。同时**层级倒挂**：按钮字（14px）比列表主文字（13px）还大 1px，底部 Tab 字（14px）和播放条主标题（14px）一样大。

**② 问题判断**：字号层级在移动端呈现「两头跑」——列表主信息偏小（13px、次要信息 10–11px），而按钮和标签被根因错误顶成 14px，导致「辅助按钮比正文重、底部导航比歌名显」。**严重级别：明显不协调；优先级 P0（根因修复）+ P1（列表层级）**。

**③ 方案与推荐**：
- **不推荐「小屏整体统一降一档字号」**（把正文字也降到 12px 会更难读，且按钮根因修好后本来就会小下来）；
- **推荐「先修 `font: inherit` 根因（按钮全部回到设计的 11–12px），再对小屏正文/副文做「两级微调」**：
  - 列表主文字（歌名 `.pk-st-song-name`）：窄屏从 `13px` 提到 **`14px` / 500**（如果加歌手副行，则歌名 14px、歌手副行 **12px** `--text-3`，两行总高约 `20+17 = 37px`，54px 行高正好放下）；
  - 歌单卡标题 `.pk-pl-name`：窄屏从 `13px` 微调到 **`13.5px` 或保持 `13px` / 600**（两列网格宽 173px，13.5px 会导致「2026有品必听…」第二行更易折行，**推荐保持 13px / 600、行高 1.4**，但把歌单卡元信息字号从 11px 保持 11px，卡片视觉重心在 160px 大封面上，字太挤反而丑）；
  - 来源标签 `.pk-src-tag` 在窄屏列表里从 `10px` 提到 **`11px`**（如果按 M-09 把来源缩成窄徽标，则保持 10px 也可，见 M-09 配套）；
  - `.pk-home-tagline` / `.pk-eyebrow` 小眉标：`11px` 保留（眉标本来就是辅助装饰，11px 合适；若删「好歌正在路上」则首页更干净）。
- **桌面影响**：上述 px 微调全部写进 `@media (max-width: 767.98px)`，桌面零影响；`font: inherit` 根因修复对桌面按钮是恢复设计值（1.2 已列清单）。

---

### M2. 触控热区（检查项 2）

**① 现状证据（实测可见可点元素矩形，标准 ≥ 44×44px）**

**首页（390×844）不达标的元素**（实测 `smallTargets` 列表共 11 个未达标项，其中 1 个是 input 高度）：
- 放大镜按钮 `.pk-search-mag-btn`：**`28 × 28px`**（`pickupTheme.css:477`）；
- 搜索 `<input>` 本身高：**`18.8px`**（虽然整行 `.pk-search-box` 高 36px，但 `.pk-search-box` 是 `<div>` 不是 `<label>`，**点搜索框空白区域或放大镜右边 padding 位置并不会自动聚焦 input**，只有点中中间那 18.8px 高的 input 才弹键盘！这是一个真实可用性细节：把 `<input>` 高度设为 `100%`（`align-self: stretch`）就能让输入文字区域吃满整个胶囊高度）；
- 主题切换按钮 `[data-pk-action="toggle-theme"]`：**`34 × 34px`**（`:444`）；
- 右上角「游」登录胶囊 `[data-pk-action="top-login"]`：**`36 × 36px`**（`:1042`）；
- 「随便听听」按钮 `.pk-home-shuffle`：**`93 × 28px`**（`:532` 写死 `height: 28px`）；
- 「查看更多」按钮 `.pk-section-more`：**`92 × 30.3px`**（`:542` padding `5px 10px`）；
- 歌单卡播放浮钮 `.pk-pl-play-fab`：视觉 **`40 × 40px`**（且触屏 hover 不显示）；
- AGPL 链接 `.pk-agpl-line`：**`151.7 × 13px`**（字号 10px，高仅 13px——**注意它是合规源码入口，不能删，但热区可加大到高 28px 透明扩展区而不改变小字外观**）；
- 列表/条内心形按钮 `.pk-heart-btn`：**`32 × 32px`**（`:744`）；
- mini Dock 的「播放或暂停」「下一首」按钮：**各 `34 × 34px`**（`:444`）。

**搜索页额外不达标**（搜索页实测 22 个未达标，首页 11 个之外多出 11 个）：
- Tab 按钮 `.pk-tab-btn`（单曲/歌手/歌单/专辑）：宽 **`32px`**、高 **`43.3px`**（`:691` padding `10px 2px 13px`，左右 padding 只有 **2px**！`width 32 = 2字24px + 左右各4px`），相邻 Tab 间距靠 `.pk-tabs` 的 `gap: 26px`（`:690`）——**点一个字右边 5px 和隔壁字左边 21px 处都没反应，热区窄且断续**；
- 相关歌手胶囊 `.pk-artist-chip`：高 **`32.3px`**（`:1360`）；
- 每行列表的心形 `.pk-heart-btn`：全部 **`32 × 32px`**。

**其他页面实测不达标**：
- 歌单广场分类胶囊 `.pk-tag-cat`：高 **`34.3px`**（`:656` padding `6px 14px`；修 `font: inherit` 后字号 12px 行高 17.4 + 12 = **29.4px，会更矮**！修根因后务必同步把窄屏 `padding` 纵向补回 `9px 14px`，否则按钮会缩到 29px 更难按——**这是一个非常关键的联动坑：现在分类胶囊 34.3px 高是靠着被错误的 14px 字号撑起来的，根因修好后不加 padding 反而更矮！**）；
- 歌手筛选平台胶囊 `.pk-plat-filter-chip`：高 **`34.3px`**（同理，修字号后纵向 padding `6px` 会变约 `30px`）；
- 歌单详情筛选框 `.pk-inline-filter`：高 **`27.9px`**、输入框高 **`11px`**、输入字号 **`11px`**（`:699-700` 写死 `font-size: var(--fs-xs)` = 11px；iOS 聚焦必触发自动放大页面！）；
- 登录弹窗关闭按钮 `.pk-modal-close`：**`30 × 30px`**（`:953`）；「跳过登录」按钮高 **`42.3px`**（`:992`）；
- 普通播放页（窄屏实测 `player`）：
  - **返回钮 `.pk-player-top-left .pk-icon-btn` 实测宽仅 `20px`、高 `34px`**（被右侧按钮挤压）——全场最小、最难点的返回键！
  - 右上角「列表」按钮宽 `70.4`、高 `40.3`；「沉浸歌词」按钮宽 `144`、高 `44.3`（上面字体被压成 14px 所以宽达 144px，根因修复后 `.pk-im-entry-lg` 字号若回 14px 保持不变）；
  - 封面下操作心形：**`32 × 32px`**；
  - 底部播放控制行按钮：循环模式 **`34×34`**、上一首 **`42×42`**、播放 **`62×62`**、下一首 **`42×42`**、列表 **`34×34`**；
  - 播放页进度条 `.pk-progress-track` 高 **`14px`**（`:845`），内轨道只有 4px 高（`:846`）。
- 沉浸层（窄屏实测）：
  - 顶部胶囊按钮「返回播放页 / 调节 / 全屏 / ×」高均为 **`38.3px`**（修根因后字号回 11px，高度会降到 `11×1.45 + 16 ≈ 32px`！**同根因联动坑**：窄屏沉浸按钮修复字号后高度会从 38px 掉到约 32px，必须同步把窄屏 `.pk-im-pill` 的 padding 纵向加大到 `8px` 或给 `min-height: 38–40px` 并配透明热区）；
  - 右上角 `×` 关闭钮 **`38 × 38px`**；
  - 底部循环/上一首/下一首/唱片按钮 **`44×44`** ✅（桌面也是 44，`.pk-im-pill-play` `:930`），播放主键 **`56×56`** ✅；
  - 沉浸进度条 `.pk-im-bar .pk-progress-track` 高 **`14px`**（位置 y=`731`）。

**② 问题判断**：**明显不协调、可用性受损；优先级 P1（但根因字号修复引起的按钮变矮必须在同一批同步修 padding，不能分两次部署让用户在两次之间点到更小按钮）**。

**③ 方案与推荐（扩大 padding vs 透明 hit-area 怎么选）**
- **优先用「增大真实盒子（min-height/min-width）」**的控件：搜索框（窄屏输入 `height: 100%`、框高 ≥44px，见⑪）、列表 Tab（`.pk-tab-btn` 窄屏改为 `padding: 10px 10px 12px; min-width: 48px` 使点击宽度 ≥48px 而不是 32px；Tab 之间的视觉间隔依然大，热区连成排）、分类标签 `.pk-tag-cat`（窄屏 `padding: 9px 13px; min-height: 40px`）、平台筛选 chip（同 `min-height: 40px`）、沉浸顶栏胶囊（窄屏 `.pk-im-pill { min-height: 38px; padding: 8px 12px; }` 配 `::after` 上下各扩 3px 到 **44px** 视觉热区）、歌单详情筛选框（窄屏 `min-height: 38px`，input `font-size: 14px` 或 `15px` 并整行可点——15px 以下 iOS 会缩放，干脆给窄屏 inline-filter input 设 `font-size: 15px` 或 `16px` 宽度自适应，或点击框聚焦后外部 label 扩大）。
- **用「透明伪元素 hit-area（`::after`）」扩展、不改变视觉大小的控件**（心形、返回圆钮、mini 播放钮、进度条、AGPL 小字、弹窗关闭钮）：
  ```css
  /* 伪元素扩展热区通用写法（只在窄屏断点内开启，避免桌面按钮热区互相重叠） */
  @media (max-width: 767.98px) {
    .pk-root .pk-heart-btn { position: relative; }
    .pk-root .pk-heart-btn::after { content: ""; position: absolute; left: -6px; right: -6px; top: -6px; bottom: -6px; }
    /* 32×32 心形 + 上下左右各扩 6px = 44×44 热区！相邻心形间距 >12px 时热区不会重叠 */
  }
  ```
  - **伪元素热区的两个铁律（踩坑预案收录）**：
    1. **被 `overflow: hidden` 祖先裁切就失效**：`::after` 超出 `.pk-song-table`（`:702` `overflow: hidden`）、`.pk-pl-card`、`.pk-modal` 的圆角/边框边界时，超出部分不响应点击。心形在表格最右列 `x≈325..357`，表格内边距 `padding: 8px 12px` 留出了 12px 余量，向左/上下扩 6px 完全在表格内部，没问题；但**最左/最右贴边的按钮向右扩出屏幕或裁切边界无效**——所以返回钮要先修 flex 挤压让真实宽度回到 `36px`，再用 `::after` 左右各扩 `4px` 达到 44px。
    2. **相邻热区不能互相重叠**：mini Dock 的两个播放钮 `34×34` 如果左右各扩 `6px`，两钮间距只有 `2px`（`gap: 2px`），扩出来的 6px 会互相覆盖导致点「播放」误触「下一首」！**因此 mini Dock 两钮应先把真实宽度提到 `40px`、间距 `gap: 4px`（总宽 84px），再上下扩 4px 到高 48px，左右各扩 2px（不超过间距一半）**，保证热区互不重叠。所有用 `::after` 扩热区的位置都要遵守「扩展量 ≤ 相邻按钮间距的一半」。
  - 进度条（普通播放页与沉浸层）：`.pk-progress-track` 保持视觉轨道 4px 不变，窄屏把容器 `height` 从 `14px` 提到 **`28px`**（flex align-items: center 让 4px 轨道仍然居中、视觉不变），热区从 14px 翻倍到 **28px 高**（若同时上下用 `::after` 再各扩 6px 可达 40px，且不与其他按钮重叠因为进度条左右两侧是时间文字不可点）。
  - AGPL 小字：字体和颜色不动（尊重用户「不显眼」的已定口径），给 `::after { inset: -6px -8px }` 把可点区域从 13px 扩到 **25px** 高。
- **桌面影响**：所有 `::after` 热区扩展与尺寸调整都放在 `@media (max-width: 767.98px)` 内（或 `@media (pointer: coarse)` 内，但注意部分触屏 Windows 笔记本宽度 ≥1024 也希望热区大，`max-width` 断点更可控，推荐只用宽度断点确保桌面像素级不变）。

---

### M3. 间距与密度（检查项 3）

**① 现状证据**
- **列表行**：窄屏 `.pk-st-row` 高 `54px`（`:1060`）、内部 padding `0 4px`、列间距 `gap: 6px`（`:1058`）。行本身高度 54px 合理（38px 封面缩略图上下各 8px 呼吸空间），**但列分配不合理**：序号列 `26px` + gap 6 = 32px 只放一个灰色 `01`；右侧来源列 `46px` + 心形列 `32px` + 3 个 gap `18px` = `96px` 被右侧吃掉；中间歌名列实测在 390 屏只有 **`202px`**（`gridCols: "26px 202px 46px 32px"`），还要在里面塞封面缩略图 **`38px`** + gap `12px`（`:725`）= **50px 固定开销**，真正留给歌名文字的宽度只剩 **`152px`**（`202 - 50 = 152px`）！在 152px 宽里 13px 汉字只能放约 **11 个字**，再塞一个「原唱」或「VIP」徽标（约 32px），歌名只剩 **8–9 个字**就省略号了——这就是列表「又空又挤」的原因：左边 32px 给了没用的序号，右边 96px 给了标签和小心形，中间歌名反被缩略图和徽标挤干。
- **首页密度**：
  - 顶栏 56px 后，问候标题区从 y=72 一直到 y=126（标题 34.7px + 副句 14.3px + 间距 5px），再 `margin-bottom: 20px`（`:528`）到 y=146 第一张快捷卡；
  - 三张快捷卡每张高 `86px`、`gap: 12px`（`:1048`），3 张一共占 `3×86 + 2×12 = 282px` 纵向高度（从 y=146 排到 y=428）！也就是说**手机首屏一进来，前 3 张同质化的「入口大卡」就占掉了屏幕将近一半高度**，真正的「热门榜单 / 新歌与热歌」列表要滑过一屏才能看到——这属于「桌面三列卡片布局简单改成 `1fr` 竖排三行」导致的移动端首屏密度失衡（典型「桌面布局直接压缩到小屏」）。
- **「我的」页密度**：未登录横幅卡（`padding: 28px 32px`）+ 按钮后，紧接着一张 `352.3px` 高的三栏「localStorage / IndexedDB / 服务端」说明卡（`grid-template-columns: 1fr` `:1057` 竖排），总共占掉近 600px，**我的喜欢列表在第 700px 以下才被推到屏幕底缘之外**（实测 `library` 页在 844 屏下「我喜欢的音乐」空态框已经贴着 mini Dock 区域）。删掉/压缩说明卡（第④条第 21 项）后立刻释放 300px 空间。
- **榜单卡片**：`.pk-charts-grid` 窄屏 `1fr`（`:1052`），每张卡 `padding: 20px`、高 `285.8px`，内部曲目行与预览区在小屏宽松合适。

**② 问题判断**：**明显不协调（首页快捷卡占位过重、列表列宽错配、我的页说明卡臃肿）；优先级 P0/P1（列表列宽与说明卡精简放 P1 与文案批合并，首页快捷卡紧凑化放 P1）**。

**③ 方案与推荐**：
1. **首页快捷卡移动端不要「3 张 86px 竖排大卡」全占首屏**，推荐改成**「1 张主卡 + 2 个紧凑半宽卡」或「紧凑横向小卡」**：
   - 最稳方案（不改网格结构只调尺寸）：窄屏保持单列但把 `.pk-quick-card` 高度从 `86px` 压到 **`68px`**（`padding: 10px 12px`），封面缩略图 `.pk-quick-art` 从 `56px` 缩到 **`46×46px`**，副句（12px）删掉或缩成一行（快捷卡标题 16px、副句 11px 单行 `line-height: 1.3`）——3 张卡总高从 `282px` 降到 **`3×68 + 2×10 = 224px`**（省 58px）。
   - 更协调的方案（推荐）：**第 1 张「今日热门」保留横卡（宽满、高 72px、缩略图 48px），第 2、3 张「热榜电台」「本机喜欢」并排成两列紧凑小卡**（两列各约 `173px` 宽、高 `64–72px`，隐藏副描述只留标题 + 小缩略图）——这样「三大入口」总纵向高度从 `282px` 直接压到 **`72 + 10 + 68 = 150px`**（**省下 132px = 一整张卡的高度！**），第一屏就能露出下方的「新歌与热歌」列表。实现上只需给窄屏 `.pk-quick-cards` 改 `grid-template-columns: 1fr 1fr`，`:nth-child(1) { grid-column: 1 / -1; }` 让第一张跨两列即可（约 8 行 CSS，DOM 完全不用动！）。
   - **推荐采用后者（第一卡跨两列 + 后两卡并排）**，首屏信息效率大幅提升，而且卡片层级（1 主 + 2 次）比三个一模一样的大横条更有主次节奏。
2. **列表列宽重分配（窄屏）**：去掉窄屏序号列 `26px` 列（或把序号合并进封面左下小角标，最简单是窄屏 `.pk-st-num { display: none }` 并把 grid 模板改 3 列），把省下的 `32px` 补给歌名：
   - 新窄屏 `.pk-st-row` 模板：`grid-template-columns: minmax(0, 1fr) auto auto; column-gap: 8px; padding: 0 8px;`（**3 列**：歌名列｜来源列｜喜欢列）；
   - 歌名列 `.pk-st-song`（缩略图 38px + gap 10px + 右侧两行文字：歌名 14px、歌手 12px）——可用宽度从 152px 涨到 **`240px` 左右**（390 屏减来源 ~52px、心形 44px 热区、间距与 padding 后，歌曲文字区可用约 `390 - 32(页padding) - 16(表padding) - 50(缩略图) - 10 - 52(来源) - 44(心形) - 16(列gap) ≈ 170px`；若窄屏把来源标签改成**只显示平台色点小圆点**（tooltip/aria-label 保留平台全名，宽 10px 代替 52px），歌名文字区可用宽度立刻达到 **`212px`（可完整放下 15 个汉字）**！**推荐窄屏列表来源列改平台色点（保留 `.pk-src-dot` 小圆点+平台简称或仅色点）**——考虑到用户要求音频源统一「聚合通道」，列表行右侧 `SrcTag` 显示的是「网易云/QQ音乐」这类**曲库来源平台标签**（第三轮验收项），若改成纯圆点用户看不出是哪个平台，所以**不要改成无文字色点，保留平台简称（网易云 / QQ / 酷狗 / 波点 2 字简称）**！看 `PLATFORMS[src].short` 当前值：从界面实测来源列显示的是「网易云」3 字，说明 `.short` 是「网易云」（3 字），可以把窄屏 `SrcTag` 显示简化（例如「网易」「QQ」「酷狗」「波点」或保留「网易云」但去掉左侧小圆点和边框 padding，让 3 个字只占约 **33px** 而不是 46px）。**推荐：保留文字简称（避免用户认不出平台），只去掉来源徽标的外框背景，让它像一行普通 11px 浅灰小字，占宽降到约 `36px`**——这样来源仍然清晰可读，同时给歌名让出 10–16px，又不会像彩色药丸那样把 3 个字框得死死的。
   - 喜欢心形热区按 M-2 扩展到 44×44（视觉 16px 心形图标不变，容器在 44px 列内右对齐）。
3. **「我的」页说明卡压缩**：按第④条 Q4 精简（删三格技术说明，把清除本地登录态做成一行高 40px 的窄条或直接放进登录弹窗的「已登录管理」里），把「我喜欢的音乐」直接顶到首屏上半部。
- **桌面影响**：以上全部包在 `@media (max-width: 767.98px)`，桌面三列快捷卡（3×18px gap）与七列完整表格（序号/歌名/歌手/专辑/来源/时长/心形）**完全不动**。

---

### M4. 安全区（检查项 4）

**① 现状证据（代码 + 实测）**
- `index.html:5` 的 viewport meta 实测为：`width=device-width, initial-scale=1.0`——**缺少 `viewport-fit=cover`**（同时缺 `interactive-widget=resizes-content` 可选，Android Chrome 软键盘默认 `resizes-visual` 在 fixed 定位壳里的行为见下）。
- CSS 中所有 `safe-area` 引用（全 `pickupTheme.css` 检索结果只有 **3 处**）：
  - `:1039` `.pk-topbar` 高度与顶部 padding 用了 `env(safe-area-inset-top, 0px)`；
  - 其他仅有的安全区引用在更早的行里？——grep 输出显示只有 `:1039` 一处（`:1039` 包含两次 `env(safe-area-inset-top, 0px)`）。**底部区域（`.pk-bottombar`、`.pk-tabbar`、`.pk-agpl-line`、`.pk-app-shell`、`.pk-queue-drawer`）没有任何 `env(safe-area-inset-bottom)`**，全部是写死的 px（Tab 栏写死 `height: calc(60+8px)` + `padding-bottom: 8px`）。
  - **左右横向安全区 `env(safe-area-inset-left)` / `env(safe-area-inset-right)` 全文件 0 处使用**。
  - 普通播放页顶栏 `.pk-player-top` 窄屏写死 `padding: 48px 16px 12px`（`:1078`），沉浸层顶栏 `.pk-im-top` 窄屏写死 `padding: 24px 16px 0`（`:1087`），沉浸层底部 `.pk-im-bottom` 写死 `padding: 14px 16px 24px`（`:1090`）。
- **真机后果**：
  - 在**没加 `viewport-fit=cover`** 的 iPhone 上，网页布局视口本身就落在刘海与 home indicator 之间的安全矩形内（iOS 自动内缩），`env(safe-area-inset-*)` 恒为 0，所以：
    - 首页顶栏 `env(safe-area-inset-top)` 是 0，不会额外留白（暂时没事）；
    - 但普通播放页和沉浸页是全屏覆盖页，底部按钮 `padding-bottom: 24px`、Tab 栏 `padding-bottom: 8px` 在 iOS 默认安全视口下勉强不会被 home indicator 压住（因为 iOS 已经帮忙缩了），**代价是屏幕顶部刘海区域会露出一圈空白/黑边而不是背景延伸，看起来不像原生全屏 App**；
  - 一旦为了让背景延伸到刘海区而加上 `viewport-fit=cover`（如果不加底部公式就会出事），现有写死 `padding-bottom: 8px` 的 Tab 栏和写死 `24px` 的沉浸底部按钮**立刻会被 iPhone 底部 34px 高的 home indicator 白条压住**（34px > 24px 和 8px）！所以**加 `viewport-fit=cover` 与补全 `env(safe-area-inset-*)` 公式必须捆绑一起上线**，不能只加 meta。
- **横屏实测（844×390）**：`matchMedia('(max-width: 767.98px)')` 返回 **`false`**（`isMobileMq: false`），于是横屏手机直接套用了**桌面布局**：顶栏高 `68px`（搜索框高 `40px`）、底部悬浮 Dock 高 `88px` 位于 `y=288..376`（距屏幕底只剩 14px，几乎贴在 home indicator 上）、左侧栏宽 76px，留给中间内容的净高只有 `390 - 68 - 88 - 14 ≈ 220px`——手机横过来几乎没法浏览列表（截图 `shots-mobile/landscape-844x390-home.png`）。

**② 问题判断**：**明显不协调（竖屏刘海 home 条适配不完整、横屏手机完全套用桌面高 Dock 挤压内容）；优先级 P0（viewport + 竖屏底部安全区公式）/ P1（横屏专项高度断点）**。

**③ 方案与推荐**
1. `index.html:5` 改为：
   `<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />`（不加 `user-scalable=no`，保留用户双指放大无障碍能力）。
2. 竖屏底部安全区统一公式（在窄屏 `@media (max-width: 767.98px)` 内）：
   - `.pk-tabbar`：`height: calc(var(--tabbar-h) + env(safe-area-inset-bottom, 0px)); padding-bottom: env(safe-area-inset-bottom, 0px);`
   - `.pk-bottombar`（mini 播放条）：`bottom: calc(var(--tabbar-h) + 8px + env(safe-area-inset-bottom, 0px))`（与第⑫条 68px 加高方案联动）；
   - `.pk-app-shell` 底部预留：由于 `bottom` 是用公式算高度（`bottom: calc(var(--tabbar-h) + var(--mini-h) + 56px + env(safe-area-inset-bottom, 0px))`），只要加上 `env(safe-area-inset-bottom, 0px)` 这一项，内容区底部就永远不会伸进 home indicator 区域；
   - `.pk-agpl-line`、`.pk-queue-drawer` 的 `bottom` 公式同样加 `+ env(safe-area-inset-bottom, 0px)`。
3. 顶部与覆盖层安全区：
   - 普通播放页 `.pk-player-top` 窄屏：`padding: calc(12px + env(safe-area-inset-top, 0px)) calc(16px + env(safe-area-inset-right, 0px)) 12px calc(16px + env(safe-area-inset-left, 0px));`（无刘海环境 `env=0` 时上边距为 12px 而非现在的 48px——注意：现在写死 48px 就是为了躲刘海，在有刘海且 `viewport-fit=cover` 的设备上 `12 + 47(刘海高) = 59px` 刚好躲刘海；在无刘海设备上 12px 合适，推荐基准值用 `calc(20px + env(safe-area-inset-top, 0px))` 即无刘海 20px、刘海约 67px，更稳）；
   - 沉浸层 `.pk-im-top` 窄屏：`padding: calc(12px + env(safe-area-inset-top, 0px)) calc(16px + env(safe-area-inset-right, 0px)) 0 calc(16px + env(safe-area-inset-left, 0px));`；`.pk-im-bottom` 窄屏：`padding: 14px calc(16px + env(safe-area-inset-right, 0px)) calc(20px + env(safe-area-inset-bottom, 0px)) calc(16px + env(safe-area-inset-left, 0px));`；
   - 桌面顶栏 `.pk-topbar` 的左右 padding 也可顺手加 `max(32px, env(safe-area-inset-left, 0px))`（桌面 `env` 为 0，结果仍是 32px 原值不变）。
4. **手机横屏（`max-height: 500px` 且 `orientation: landscape`）专门断点**：不要试图让横屏也塞竖屏三层底栏，给一条简短规则：
   - 横屏隐藏左侧 `.pk-sidebar`（`.pk-sidebar { display: none }`）、顶栏压到 `height: 48px`、搜索框高 `34px`；底部 mini Dock 高 `50px`、`left: calc(12px + env(safe-area-inset-left, 0px)); right: calc(12px + env(safe-area-inset-right, 0px)); bottom: 6px`、隐藏 `.pk-tabbar`（横屏空间不够放双底栏，导航用搜索/返回即可）或只留一排 `44px` 紧凑 Tab；内容区 `.pk-app-shell` `bottom` 相应调整为 `64px`（让内容区净高从 220px 提升到约 `390 - 48 - 64 = 278px`）。横屏属于次要使用场景，做一组约 15 行的安全横屏紧凑规则即可，列入 P1。
- **桌面影响**：`env(safe-area-inset-*, 0px)` 在桌面浏览器、非刘海显示器上**恒等于 `0px`**，所有 `calc(原值 + 0px)` 数值与现在**完全相等**；横屏新规则严格限定 `@media (max-height: 500px) and (orientation: landscape) and (pointer: coarse)`（加 `pointer: coarse` 防止桌面 1366×500 矮窗口被误判为手机横屏！这点很重要，一定要加 `pointer: coarse`）。

---

### M5. 横向溢出与越界（检查项 5）

**① 现状证据**
- **页面级横向滚动**：在 360×800、390×844、430×932 下，首页、搜索结果、歌单广场、排行榜、我的、歌单详情、歌手筛选页的 `document.documentElement.scrollWidth` 实测**全部等于视口宽度**（360 或 390 或 430），**没有出现整页左右横滚**（外层 `.pk-root` `position: fixed; inset: 0; overflow: hidden` `:191-196` 兜住了）。
- **但是存在以下「元素越界/挤压/被裁」问题（有截图与 px 实证）**：
  1. **【阻断】普通播放页歌词区纵向溢出 5 倍屏高**（M-01）：实测 360×800 下歌词视口 `.pk-p-lyrics-viewport` 高 **`5066px`**、top **`-1924px`**、bottom **`3142px`**（视口本身只有 800px 高），轨道内联 `transform: translate3d(0px, 1921px, 0px)`；因为 `.pk-overlay-page`（`:868`）`overflow` 为 **`visible`**，这些歌词没有被裁剪在播放页框内，直接画在封面（y=108..318）和歌名上，甚至画到屏幕外。截图：`390x844-dark-supp-player-clean.png`、`360x800-dark-supp-player-clean.png`、`390x844-light-supp-player-clean.png`。
  2. **普通播放页顶部工具行横向挤爆返回钮**（M-07）：在 390×844 播放页实测 `.pk-player-top` 总宽 `390`，内部 `.pk-player-top-left` 文本 `正在播放 · 来自 新歌与热歌`（`white-space` 与 `.pk-ellipsis` 交互问题）与返回按钮 `flex` 竞争：
     - `.pk-player-top` 有 `padding: 48px 16px 12px`（`:1078`），内容宽只有 `390 - 32 = 358px`；
     - 右侧 `.pk-player-top-right` 三个按钮实测占据 `x = 105.6` 到 `374`（宽 **268.4px**，其中「沉浸歌词」大胶囊 `144px` 宽 + 「列表 12」`70.4px` + 全屏钮 `34px` + 2 个 gap `20px`）；
     - 于是留给左边「返回钮 + 正在播放 · 来自 xxx」的空间只剩 `105.6 - 16 = 89.6px`！结果返回钮被压缩成 **`20px` 宽**（本来 34px），左边来源文字挤在 x=36..105 之间直接和按钮/右侧重叠（实测 `.pk-player-top` 内文本 `"正在播放 · 来自 新歌与热歌列表 12沉浸歌词"` 连成一团，截图 `390x844-dark-supp-player-clean.png` 顶部可见左上一行小字重叠压在箭头和「列表」按钮边沿上，「列表」按钮的胶囊圆角只露出一半）。
  3. **沉浸层歌词在窄屏上的左右裁切风险**：
     - classic 主歌词容器 `className="… h-[70vh] … p-8"`（`src/components/visualizer/classic/Visualizer.tsx:357`），Tailwind `p-8` = **32px 四边内边距**，在 360px 手机上左右各吃掉 32px（共 **64px = 17.8% 屏宽**），实际歌词可用宽只有 **`296px`**；
     - 实测 36px 字号下单个汉字的 transform 包围盒宽达 **`45–59px`**（因随机旋转与 `scale`），10–12 字一句的普通歌词在 `normal` 强度下横向偏移（`baseSpread = 20` × 2 = ±20px 随机 x 偏移）加上 36px 字宽，排布宽度轻松超过 296px，在两侧被 `.pk-im-page { overflow: hidden }` 静默裁掉边缘半个字（实测 `diag-imm-mobile-360.png` 中「合声编」三字占据 x≈46..135，后面被分散的词超出视野或在 blur 中，长句「吉他：蔡科俊Again」在底部字幕中因为单行 `truncate` 显示完整但主歌词大字分散布局会挤边）。
  4. **已核实正常的网格/控件横向表现**：
     - 歌单广场两列 `.pk-pl-grid` 计算列宽 `173px 173px`（390 屏，`gap: 12px`，两边 16px：`16+173+12+173+16 = 390` 精确吻合，**无超出**）；360 屏为 `158px 158px`（`16+158+12+158+16=360`），无超出。
     - 歌手筛选标题 H1（含歌手名 + 平台徽标 + `命中 18 首`）实测宽 `326.7px`，在 360 屏 `x=16..342.7 < 360` **无超出**（因为 H1 允许 `flexWrap: 'wrap'` 换行，徽标和计数会自动折到下一行——但注意 `height: 34.16px` 实测只有一行高，说明「周杰伦 + 网易云 + 命中18首」在 360 下勉强挤在一行 326.7px 内，如果换成 4 字歌手名加「命中 100 首」就会折行，折行后行距 `gap: 10px` 正常不会重叠，表现合格）。
     - 歌单详情标题 23px、副标题与内联筛选框（`inlineFilter` 宽 163px、高 27.9px）未超视口。

**② 问题判断**：页面级横滚（body 左右滑）没有，但**普通播放页存在阻断级的纵向内容越界叠字（M-01）和顶栏横向挤压重叠（M-07）**，沉浸大字在窄屏存在内边距过大+随机偏移导致的裁边。**严重级别：阻断（M-01）/ 明显不协调（M-07、沉浸裁边）；优先级：P0（M-01）/ P1（M-07 同批修、沉浸边距 P1）**。

**③ 方案与推荐（含精确 CSS 参数）**
1. **M-01 播放页歌词溢出修复（P0，最高优先）**——窄屏断点内：
   - `.pk-overlay-page` 窄屏：加 `overflow: hidden`（`:868` 或窄屏覆盖 `.pk-overlay-page { overflow: hidden; }`），把播放页严格锁在视口内；
   - 窄屏 `.pk-player-body`（当前是 grid 单列，`:1080`）：改为
     `grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); align-content: stretch; min-height: 0; gap: 8px; padding: 0 16px 4px;`；
   - 封面左列 `.pk-p-cover-col` 作为 grid 第 1 行（`auto`）自身限高：窄屏把 `.pk-big-cover-wrap` 从 `min(210px, 26vh)` 调整为 **`min(160px, 19vh)`**（390×844 下 `19vh = 160px`，360×800 下 `19vh = 152px`，封面缩小约 50px 但仍是清晰的大封面；或者保持 `170px` 让用户拍板），`margin` 紧凑；
   - **关键**：窄屏 `.pk-p-lyrics-viewport` 覆盖 `:1085` 的 `height: auto; flex: 1`，改为：
     `height: 100%; max-height: none; min-height: 0; flex: none;`（它是 grid 的第二个 `minmax(0, 1fr)` 行，高度被 grid 轨道严格限定在剩余空间内，`height: 100%` + `min-height: 0` 让它**绝不再被内容撑开**；同时把 `mask-image` 保持原样即可，溢出歌词在上下边缘渐隐）；
   - 检查 `centerTrack()`（`StandardPlayerPage.tsx:172-180`）：它用 `vp.clientHeight / 2` 计算居中位移——当 `vp.clientHeight` 从错误的 4713px 变成真实的约 `200–260px` 后，`baseTyPx` 自动把当前行放到视口中线，**逻辑代码一行不用改就恢复正常居中**（这就是为什么根因纯在 CSS 高度）；另外打开播放页时的 `centerTrack` 监听 `open` 和 `resize` 已有（`:200-219`），尺寸稳定后调用正常。
   - 预估修后纵向预算（390×844）：顶栏（修 M-07 后高约 `52px + safe-area`）→ 封面 `160px` + 歌名 26px + 歌手 22px + 来源胶囊 26px + 心形/操作 32px（约 `280px` 含间距）→ **剩余给歌词视口的高度约 `844 - 60 - 290 - 110(底部控制) = 384px`**（如果 `offset` 挪进 `.pk-p-action-row` 第⑦条方案 B，可再省 36px 达到 **400px+ 歌词可视高**——比桌面视窗在 900 高度下的 540px 比例更协调，窄屏能舒适显示 4–6 行歌词）。
2. **M-07 播放页顶栏挤压修复（窄屏断点内）**：
   - `.pk-player-top` 改 `padding: calc(12px + env(safe-area-inset-top, 0px)) 12px 8px; align-items: center;`（约 48–52px 高，不再写死 48px 顶 padding）；
   - 左侧 `.pk-player-top-left`：窄屏**只显示返回图标按钮 + 精简来源短文本或直接隐藏来源长文本**（来源歌单名在左上角 390px 宽的手机上和 3 个功能按钮抢一行本来就放不下，建议窄屏把「正在播放 · 来自 xxx」文字块隐藏（`.pk-player-top-left > .pk-ellipsis { display: none; }`）——点歌名下方来源胶囊或专辑歌手仍能跳来源，功能不丢，而且第④条本来就想精简文字！这样左上只留返回钮）；
   - 返回按钮显式加 `flex-shrink: 0; width: 36px; height: 36px;`（禁止再被压成 20px）；
   - 右侧 `.pk-player-top-right`：窄屏把「列表」按钮上的数字 `queue.length` 保留但压缩 padding（`padding: 6px 10px; font-size: 12px;`），「沉浸歌词」大胶囊（`.pk-im-entry-lg` 在窄屏宽 144px 太占地方）在窄屏改为**紧凑胶囊** `padding: 8px 12px; font-size: 13px; gap: 6px`（文字仍「沉浸歌词」四字可见，宽约 `96px` 而非 `144px`）——这样右侧总宽降到约 `56(列表) + 96(沉浸) + 36(全屏) + 20(间距) = 208px`，左侧返回钮 36px，左右合计 `244px` 在 360 屏内（可用 336px）绰绰有余，零重叠。
3. **沉浸窄屏歌词内边距与随机幅度收敛（P1）**：
   - 不修改上游 `classic/Visualizer.tsx` 文件，通过拾音层作用域 CSS 覆盖其主容器内边距（选择器稳健写法：在 `.pk-im-canvas` 内命中带 `h-[70vh]` 或第一个 `relative.z-10.w-full` 的歌词舞台容器，给 `ImmersiveClassicPage` 的 `.pk-im-canvas` 内加一个稳定的 wrapper 类，再用 `.pk-im-page .pk-im-canvas [class*="h-[70vh]"] { padding: 12px 14px !important; }`——属性选择器匹配 `class` 里包含 `h-[70vh]` 即可精准命中 `Visualizer.tsx:357` 这个唯一元素，不改源码）：
     ```css
     @media (max-width: 767.98px) {
       .pk-im-canvas div[class*="h-[70vh]"] { padding: 12px 14px !important; height: 64vh !important; }
     }
     ```
     把窄屏左右内边距从 64px 降到 **28px**（可用宽从 296px 增到 **332px**）；
   - 建议用户在窄屏把动效强度默认设为 `calm` 或在 Q8 补回「动效强度」选项时把 `calm` 放进第一批——`calm` 下 `baseSpread = 0`、`baseRotate = 0`（`Visualizer.tsx:195-196`），词不再东倒西歪乱飞，长句在手机上整齐居中，视觉效果好得多（见 M-08 进一步说明）。

#### ④ 影响面与桌面回归
- 以上 CSS 全部包在 `@media (max-width: 767.98px)` 内，桌面 `.pk-player-body`（两列 grid、`height: min(540px,64vh)`）、桌面 `.pk-player-top`（`padding: 22px 36px`、144px 沉浸胶囊）、桌面 `.pk-overlay-page`（不加 `overflow:hidden` 也不会溢出，因为桌面歌词视口限高 540px）**均完全不变**。上线回归桌面播放页 1440×900 截图对比确认零变化。

---

### M6. 玻璃观感小屏化（检查项 6）

**① 现状证据**
- 窄屏首页同一时刻挂载了哪些 `backdrop-filter` / `filter: blur` 层：
  - 背景层 `.pk-ambient` 里 **4 颗直径 `760–870px` 的巨大光斑**（`--pk-orb-1..4` 宽度 `760px / 870px / 850px / 600px`，`filter: blur(72px)` `:306`、位置延伸到屏幕外各方向，暗色 alpha `.28–.36`、亮色 alpha `.50–.63` `:316-324`）——在宽只有 `390px`（窄屏可视宽度不到光斑直径的一半）的手机上，**4 颗巨型光斑把整屏底色彻底染成均匀的粉紫/蓝橙色雾**，人眼在小屏上根本分辨不出「光斑各自的形状」，只看到一整片彩色渐变幕布；
  - 在这层彩色雾上，搜索框、`主题` 按钮、`登录` 胶囊（3 个顶栏玻璃元素）+ 3 张快捷卡（`.pk-quick-card` `blur(28px) saturate(1.7)` + `background-image: var(--glass-sheen)` + `border: 1px solid rgba(255,255,255,.28)` + 外阴影 + 折射 `::after`）+ 下方榜单卡 / 列表容器 `.pk-song-table` + mini 播放条 + Tab 栏——**同一小屏同时叠着 12–20 个 `backdrop-filter: blur(28px)` 表面**（实测首页 DOM 中 `.pk-pl-card:hover` 虽不占，但静态玻璃卡有 3 张快捷卡 + 3 张榜单卡/多个面板 + 顶栏 3 件 + 底部 2 件 ≈ **12+ 个实时背景模糊层**）。
  - 后果：① 每个小胶囊/小卡片底下模糊的都是同一层彩色雾，透上来的局部色差几乎为零，所以玻璃失去了「映射背后景物折射」的灵动感，看起来像**一块块均匀的灰紫色亚克力片/白雾片**；② `blur(28px)` 在小尺寸按钮（34px 圆钮、252px 小搜索框）上滤波半径接近按钮自身高度，把按钮边缘的折射感抹平；③ 手机 GPU 同时跑 12–20 个 `backdrop-filter` 采样 + 4 个 72px 大模糊光斑，滚动页面时是移动端 GPU 功耗与掉帧的主要来源之一（尤其安卓中端机滚动长列表会发热掉帧）。

**② 问题判断**：**轻微～中度审美与性能双重问题（小屏玻璃「不像玻璃、像一片灰/粉片」，同时 backdrop 层过多费电）；优先级 P1/P2**。

**③ 方案与推荐（只在窄屏断点内调整，桌面第四轮 Q1=A 分层玻璃一根手指都不碰）**
1. **降低小屏背景光斑的存在感（让玻璃背后有「对比色」可折射）**：
   - `@media (max-width: 767.98px)` 内给 `.pk-ambient-dark` 设 `opacity: .72`（暗色 4 颗光斑整体淡 28%）、`.pk-ambient-light` 设 `opacity: .78`，并把 `.pk-glow-orb` 的 `filter: blur(72px)` 在窄屏改为 **`blur(48px)`**（小屏模糊半径 48px 依然完全化开，却比 72px 少耗约一半模糊采样像素）。
2. **小屏减少「玻璃叠玻璃」和重阴影**：
   - 小尺寸纯图标按钮（主题钮、mini 播放条内播放键）**去掉自己的 `backdrop-filter`**，改为实心感更强的淡色内高光底（例如主题钮用 `background: var(--glass-panel-bg)` 或小胶囊直接叠在顶栏玻璃上不再二次模糊）——顶栏 `.pk-topbar` 本身已经有 `backdrop-filter: blur(28px)`（`:1039`），里面再放 2 个带 `backdrop-filter: blur(28px)` 的圆钮是**玻璃里嵌玻璃**（既浪费 GPU 又因底层已是模糊后的颜色而显得更灰！）。**去掉嵌套在玻璃容器内的子按钮 `backdrop-filter` 是小屏玻璃变清爽最有效的一招**（搜索框同理：`.pk-topbar` 已有毛玻璃底，`.pk-search-box` 在窄屏可以保留轻 blur 或直接 `background: rgba(255,255,255,.08)` 内嵌凹槽质感，更像 iOS 原生「毛玻璃栏里挖一个半透明搜索槽」的设计）。
   - 窄屏列表外框 `.pk-song-table`：暗色下把外圈 `border: 1px solid var(--glass-rim)`（28% 白）减弱为 `border: 1px solid var(--glass-rim-subtle)`（11% 白）或 `border-color: transparent` 只留 `box-shadow: var(--glass-inset)` 内高光，减少手机屏幕上「一圈亮白线框住一块灰」的线框感。
   - 小屏 `.pk-quick-card` 的 `backdrop-filter` 从 `blur(28px)` 降到 **`blur(20px)`**（`-webkit-backdrop-filter` 同步），外阴影减弱（覆盖为 `box-shadow: var(--glass-inset), 0 6px 18px -10px rgba(0,0,0,.35)`），保留 1px 内高光白边与微弱 sheen——卡片更有通透厚度感、不那么像磨砂亚克力。
- **桌面影响**：全部写在 `@media (max-width: 767.98px)` 里，桌面 1440 的玻璃 blur 28 / sheen / 光斑与阴影完全维持第四轮已验收的 Q1=A 观感。

---

### M7. Dock 在小屏的形态（检查项 7）

> 完整量化数据、2 个候选形态的具体参数、与第⑫条的关系已在 **第二部分第⑫条** 详述，本节给出「Dock 小屏审美形态二选一」的最终归纳与安全区补充，避免两份内容重复改错地方。

- **现状一句话**：桌面是悬浮液态玻璃大胶囊（宽 1412×高 88，左右下各 14px）；窄屏是悬浮 58px mini 胶囊（左右 12px、悬在 68px 高实色 Tab 栏上方），同时存在「层级比 Tab 栏矮、字号被 Tab 追平、玻璃透明度和下方 88% 实色底反差大、圆角偏大在 58px 窄条上像胶囊药丸」的问题（实测高度比 `58/86 = 67.4%` 于快捷卡，标题字号比 `14/17 = 82.4%` 于快捷卡）。
- **是否有滚动条溢出**：窄屏 mini 播放条本身无滚动条溢出（`overflow: visible` `:819` 用于向上弹音质/音量弹层，但其内部 `.pk-bb-center/.pk-bb-right` 在窄屏 `display: none` 所以没有横向滚动）。
- **2 个候选形态与推荐**（与 QM2 一致）：
  1. **候选 1 · 悬浮加高胶囊（推荐稳妥档）**：高 `68px`、圆角 `22px`、左右留 `12px`、封面 `50×50px`、歌名 `15px/600`、歌手 `12px`、播放/下一首真实热区 `40–42px` 加伪元素扩到 44px 互不重叠、隐藏左侧心形腾字宽、下方 Tab 栏恢复 `11px` 字并适配 home indicator；mini 条玻璃 blur 窄屏用 `24px`、sheen 用 Dock 弱 sheen（与 Q2 协调）。
  2. **候选 2 · 与底部 Tab 栏合并的贴底通栏双层播放器**：mini 播放层高 `68px` 通栏贴底（`left:0; right:0; border-radius: 0`），底部紧贴一条 `56px` 高的 Tab 导航栏，中间一条 1px 细分隔线，最底下接 `env(safe-area-inset-bottom)` 安全区——外观像原生 iOS 音乐 App 的「播放条长在 Tab 栏上面」，省出约 **36–50px** 首屏纵向空间、完全消除两块玻璃叠放的重复感。
- **推荐**：保守视觉统一选 **候选 1**（若用户喜欢第四轮定下来的液态玻璃悬浮感，候选 1 把它修得比例正常即可）；若用户觉得手机上「悬浮条 + 底导航」太厚太重复，选 **候选 2** 更干净大气。两者在 QM2 拍板，不在本报告替用户定。

---

### M8. 竖屏沉浸歌词页（检查项 8）

**① 现状证据（真实播放《晴天》与热门歌曲实测 + 截图）**

- **歌词字号与显示行数**：
  - classic 主歌词字号公式 `clamp(2.25rem * s, 6vw * s, 4.5rem * s)`（`classic/Visualizer.tsx:146`，s = `lyricFontScale`）：
    - 桌面 1440 宽：`6vw = 86.4px` 被上限 `72px` 封顶 → **实测主词 `72px`**（`diag_imm_pos.json → desktop-1440`）；
    - 手机 390 宽：`6vw = 23.4px`，低于下限 `2.25rem = 36px` → **被下限钳在 `36px`**（实测 `mainWordMaxFs: 36`）；切「小 0.85」档时 `2.25*0.85 = 1.9125rem = 30.6px`（实测切档可降到约 30.6px）；切「特大 1.3」档时下限变成 `36*1.3 = 46.8px`。
  - 36px 本身在 390px 宽手机上并不大（一行纯排能放 8–10 个汉字），**问题在于 classic 是「只渲染当前 1 行歌词（`activeLine`）+ 每个字随机旋转/缩放/位移 + 未唱到的字 `opacity: 0 / blur(10px)`」**：
    - 主歌词区高 `70vh`（`:357`），只放当前一行字 → **屏幕中上部 60% 大片空白**；
    - 每个字外面 `.motion.div` 有 `will-change-transform` 且 `active` 态 `scale` 达到 `config.scale (1.1–1.3) × GLOW_WORD_ACTIVE_SCALE (1.4)` ≈ **1.54–1.82 倍缩放**（`glowWordVariants.ts`），再叠加 `rotate`（`normal` 强度 `baseRotate = 5`，角度 `±5°`，passed 后再叠 `passedRotate` 最高 ±22.5°）和 `marginInlineEnd` 按 `wordSpacing 0.7` 计算出的额外字间距，**实际绘制出来的一个汉字视觉外框接近 50–70px 宽，一个 10 字的短句实际占宽 500px 以上必然折成 2–3 行**（实测「镜头里…」一句单字外框宽 `45–56px`，y 坐标分散在 `337 / 343 / 360 / 363` 高低错落）。所以竖屏看起来不是「显示两三行大歌词」，而是**「中央散落着 4–8 个大小不一的漂浮大字，其他字是透明模糊残影」**。
    - 歌曲开头 0–28.5 秒如果碰上制作人员名单（《晴天》前 13 行每 2.25 秒一行全是「词：周杰伦」「编曲：周杰伦」），连续快切 + 长串拉丁字符分词，采样中多次出现屏幕上只剩模糊光斑或 2–3 个孤立大字（截图 `390x844-dark-supp-immersive-clean.png`、`diag-imm-mobile-360.png` 与 80 帧采样 `credits_rhythm.json`）——**桌面 72px 字下也有同样机制，但竖屏 36px 字叠加窄屏折行，显得「空而乱」更明显**。
  - **对齐与逐词高亮**：实测正常。固定对齐 `lyricAlign`（`data-pk-lyric-align`）作用在 `justifyContent`（`Visualizer.tsx:176`），逐词高亮通过 `active` 态白色清晰字 + `passed` 态 `opacity: 0.82` 余晖字实现（`glowWordVariants.ts`），点击歌词行可触发 `onLyricLineSeek`（`ImmersiveClassicPage.tsx:106-109, 230`）并正确加回时间偏移量。
  - **底部副字幕字号偏大**：`resolveSubtitleFontSizes(lyricFontScale)`（`subtitleFontSizes.ts:25-26`）的 `translationFontSize = clamp(1.125rem * s, 2.6vw * s, 1.25rem * s)`，下限 `1.125rem = 18px`（在 390 宽下 `2.6vw = 10.1px` 远低于下限，所以被钳在 **18px**！）；`upcomingFontSize` 下限 `0.875rem = 14px`。实测在手机上底部译文有 **18px**（几乎逼近 36px 主歌词的一半高度，在截图 `diag-imm-mobile-390.png` 下方两行粉色文字「合声编写：周杰伦 / 吉他：蔡科俊Again」相当显眼，甚至比主歌词里的单字残影更清楚）。位置表现良好：底部字幕渲染在 `y≈648–682`，位于底部进度条（`y=731`）上方，**没有和进度条/按钮重叠**（`usePlayerSubtitleBottomPx` 钩子定位正确）。
- **调节面板在竖屏高度内是否超出**：
  - 实测 **不超出屏幕**（`outOfViewport: false`）：390×844 下面板 `x=12, y=62, w=358, h=422`（`max-height: 50vh` 生效 = 422px，`overflow-y: auto`），`scrollH = 486, clientH = 420`；360×800 下 `x=12, y=62, w=328, h=400`（`max-height: 50vh` = 400px），`scrollH = 486, clientH = 398`。
  - **但有两个体验细节问题**：① 面板内部有约 **`66px`（一行半）内容需要滚动才能看到**——截图 `360x800-light-supp-immersive-panel.png` 显示「单词间距 0.70×」一行被面板底边**拦腰截断一半**，最后一行「防止文字重叠」完全在可视区外，而手机浏览器滚动条默认自动隐藏，用户很容易以为面板到「单词间距」就结束了、不知道下面还有「防止文字重叠」和重置项；② 面板顶边 `top: 62px` 紧贴顶栏按钮行底边 `62.3px`（实测重叠 `0.3px` 贴死），截图上「调节」按钮下沿直接压着面板上边框，显得局促。
- **控件隐藏/唤回在触控设备上的逻辑**：
  - 实测触控 tap 能解除 `pk-idle`（`pointerdown` 已监听）；但若第⑩条改为 `opacity: 0` 隐藏且把 `pointer-events: none` 加到按钮组，只要**根容器 `.pk-im-page` 保持可接收 pointer/touch 事件 + 补 `touchstart` 监听**，手机上轻点任意位置就能唤回按钮（与桌面动鼠标等价）。需要注意：手机上用户点空白处想「暂停」，但沉浸层目前点空白处不会暂停（只会触发唤回）——这与视频播放器一致，且底部「播放/暂停」大圆钮（56×56px）唤出后很好点。

**② 问题判断**：**明显不协调（竖屏主词散落难读、名单时段像花屏光斑、副字幕 18px 偏重、面板最后一行被截且无滚动提示）；优先级 P1（面板贴边与截断提示放 P1，与第⑨条第一批一起做可顺手解决；窄屏歌词默认动效收敛放 P1）**。

**③ 方案与推荐**
1. **竖屏主歌词可读性优化（不改 classic 核心算法，只调传入参数与窄屏边距）**：
   - 窄屏歌词容器内边距从 `p-8`（左右 64px）降为 **`padding: 12px 14px`**（可用宽增加 36px，见 M-5）；
   - **强烈建议借第⑨条 Q8 把「动效强度」补回（平静 `calm` / 标准 `normal`），并推荐窄屏初始观感更稳**：`calm` 模式下 `baseSpread = 0`、`baseRotate = 0`、`alignOptions = ['items-center']`（`Visualizer.tsx:163-168, 195-196`），每行词不再上下乱飞、不再倾斜散落，而是**整整齐齐排成一行（或按字宽自然折成整齐的 2 行）**，逐字点亮与呼吸浮动保留——竖屏长句可预测性高得多。是否把窄屏**默认**动效强度设为 `calm` 放进 Q8 拍板（默认选项推荐：窄屏默认 `calm`、桌面默认保持 `normal`，这样桌面已验收观感零变化，手机一上来就整齐易读；如果用户不想区分平台默认值，也可统一默认 `normal`，仅让用户手动可切 `平静`）；
   - 字号四档保持 `0.85/1.0/1.15/1.3` 不动（用户前三轮已定，不能借审美之名改档位数值）；对于 36px 下限折行问题，因为 `fontStyle` 和 `wordSpacing` 已可调，窄屏默认 `wordSpacing` 保持 `0.7` 即可，开启 `避免重叠 avoidOverlap` 在窄屏可选提示用户开（`avoidOverlap` 会触发 `useOverlapFit` 自动把超宽行字号缩小到刚好放下——**原版自带的防溢出自适应缩放 `useOverlapFit`（`Visualizer.tsx:139-145`）就是为「长句折行超宽」设计的！如果用户在窄屏打开「防止文字重叠」，超长句会自动缩字号保证一行放下不溢出**，报告建议在窄屏把 `avoidOverlap` 的默认开启与否放入 Q8 或保持默认关闭不改动，只向用户说明这个现成开关的作用）。
2. **底部副字幕窄屏字号收敛（窄屏 CSS 覆盖）**：底部字幕组件的行元素是 Tailwind 内联 `fontSize`（`VisualizerSubtitleOverlay` 用 `resolveSubtitleFontSizes` 的内联 style），`min` 下限 18px 导致手机上译文比预期大——不建议改 `subtitleFontSizes.ts`（会影响所有模式），可在窄屏用 CSS 给底部字幕容器内的文字节点覆盖一个 max 上限或微调比例（或更简单：通过 `subtitleFontScale` 在窄屏乘一个 `0.85` 系数——例如窄屏传 `subtitleFontScale={Math.min(1.1, Math.max(0.8, lyricFontScale * 0.85))}`，`18px × 0.85 ≈ 15.3px` 接近理想副字幕大小，只改 `ImmersiveClassicPage.tsx:226` 一处 prop，桌面仍传原公式完全不变！**推荐这个纯 prop 微调法**，无需 CSS 硬覆盖内联样式）。
3. **调节面板竖屏体验（与 Q8 页签收纳联动，最优雅的解法）**：
   - **若用户拍板 Q8 第一批（推荐）**：面板内部分 `歌词 ｜ 副字幕 ｜ 背景` 三个小页签后，每个页签下只有 3–6 行，`scrollH` 降到 **`≈ 320–360px`**，在 360×800 手机上（`max-height: 50vh` = 400px）**所有行一屏完整显示、不再需要内部滚动，「防止文字重叠」不会再被截掉一半**！
   - **若用户 Q8 不选页签、只想保留现在的单层列表**：窄屏把 `.pk-im-settings` 的 `max-height` 从 `50vh` 提到 **`min(64vh, calc(100dvh - 150px - env(safe-area-inset-bottom, 0px)))`**（390×844 下 64vh = `540px` > 486px 内容总高，面板可以直接展开到约 `500px` 全部显示完；360×800 下 64vh = `512px` 也能放下全部 486px 内容且底边 y=62+500=562 在屏幕 800 内、位于底部进度条上方！），同时把 `top` 从 `62px` 改为 **`70px`**（给顶栏按钮行留出 8px 呼吸缝，不再贴死 `62.3px`）；并保留 `overflow-y: auto` 兜底 + 底部加一条细渐变淡出提示下方可滚（仅在内容超出时出现）。
   - 桌面端面板宽度仍 `300px`、位置仍 `top: 74px; right: 28px`（`:1154-1155`）不动。
4. **竖屏顶部按钮精简（可选、顺手解决三个重复退出键）**：窄屏顶部现在同时有「返回播放页」文字胶囊（x=16..132）、右侧「调节/全屏/×」，底部还有唱片图标钮，**三个控件做同一件事（退出沉浸回普通播放页）**。建议窄屏（或全端，看用户意愿——为不动桌面已验收项，建议只在窄屏 `@media` 下 `.pk-im-top-left .pk-back-txt` 隐藏文字只留返回箭头，或直接隐藏 `.pk-im-top-left` 整个冗余返回胶囊保留右上角 `×`？最稳的是窄屏把左上角「返回播放页」文字胶囊改成**只显示箭头小圆钮**（隐藏 `.pk-back-txt` 文字，按钮宽度从 116px 缩到 `38×38px`）——释放顶部 **78px** 横向空间，顶部按钮排不再挤，「调节」「全屏」「×」右边三个按钮间距更舒展，「返回」语义靠箭头 + `title/aria-label` 保留（无障碍不受影响））。桌面顶部按钮保持不变。
5. **触控唤回**：第⑩条按「根容器保留 pointer-events + `touchstart/pointerdown` 监听 + 隐藏按钮 `pointer-events:none/visibility:hidden`」实施，已实测 tap 可正常唤回（当前 4.2s 变淡机制实测 4 组窄屏全部 tap 后 450ms 恢复）。

#### ④ 桌面保护回归
- 主歌词 `lyricsFontScale` 四档数值、`theme.fontWeight` 默认值（700）、`subtitleFontScale` 桌面公式、`Visualizer` 容器桌面 `p-8` 均不变；`immersive` 歌词逐词高亮、`onLyricLineSeek` 跳转、`lyricAlign` 四档对齐、面板 `Esc` 只关面板不关沉浸层（已实测通过）全部回归通过。

---

### M9. 列表页与搜索结果（检查项 9）

**① 现状证据**
- **列表列模板与信息缺失**：窄屏 `.pk-st-head, .pk-st-row` 为 `26px minmax(0,1fr) 46px 32px; gap: 6px; padding: 0 4px`（`:1058`），第 3 列 `.pk-hide-m`（歌手）与第 4 列（专辑）与时长列全部 `display: none !important`（`:1059`）：
  - 实测搜索结果行单元格（`r5_mobile_probe_out.json → search.trackTable.cells`）：
    - 序号格 `01`：x=33, w=26；
    - 歌名格 `.pk-st-song`：x=65, w=`202px`（内部缩略图 `38px` + 文字）；文字内容为「屋顶 PICKUP SELECT 屋顶 原唱」（SVG 封面里的 `PICKUP SELECT` 字样也被 `textContent` 读到），歌名右侧带「原唱」徽标（`:273` `showOrig && s.pop`）或「VIP」「试听」徽标（`TagBadge`）；
    - 歌手格：x=0, w=0, **`display: none`**；
    - 专辑格：`display: none`；
    - 来源格 `.pk-st-src-cell`：x=273, w=`46px`，里面 `SrcTag` 文字「网易云」（10px）；
    - 心形格：x=325, w=`32px`，心形按钮 `32×32`。
  - **后果**：用户搜「周杰伦」或点进歌单，列表上**每行只有「歌名（还可能被原唱/VIP 徽标挤掉一半）+ 来源平台 + 心形」，看不到是谁唱的！**在聚合跨平台搜索结果里同名歌多，看不到歌手名是严重的信息层级缺陷（桌面有独立歌手列，手机把歌手信息彻底弄丢了，而不是合并进副行）。
- **换行错位检查**：歌名 `.pk-st-song-name` 有 `white-space: nowrap; overflow: hidden`（`:728`），内部 `.pk-st-txt` 有 `text-overflow: ellipsis`（`:729`）——单行省略正常，**不会换行错位**；歌手页平台筛选按钮（`全部平台（仅查看，不合并同名）` 文字长达 13 个字，`width` 实测未超屏但胶囊文字在 360 屏会占很宽一行，字号实测 14px）属于 `flex-wrap: wrap`（`:1398`）自动换行，排版本身没错位只是按钮文字太啰嗦（第④条改「全部平台」后胶囊宽度从约 200px 缩到约 75px，一行就能放下全部 5 个平台筛选 chip——现在 390 屏第一排 5 个平台 chip 因为太宽而 2 行换行占掉约 80px 高度！改为「全部平台 + 各平台简称」后总宽大幅缩小，更紧凑）。
- **歌单广场卡片网格列数**：窄屏 2 列（`repeat(2, minmax(0,1fr))`，`:1051`），封面 `aspect-ratio: 1/1`（`:610`）在 390 屏为约 `161×161px`（卡片外框 173px 减 12px padding），标题 `13px` 两行截断（`:618` `-webkit-line-clamp: 2`）；**排行榜 `.pk-charts-grid` 窄屏为 1 列**（`:1052`）。
  - **歌单卡播放按钮触屏不可见**：`.pk-pl-play-fab`（`PickUpShared.tsx:142`，40px 圆形播放键）默认 `opacity: 0`（CSS `:615`），只在 `:hover` 或 `:focus-visible` 时 `opacity: 1`（`:616`）——**在触屏手机上永远不会 `:hover`（除非点按后粘滞 hover），而且 `.pk-pl-play-fab` 是 `<span role="button">` 不是 `<button>`（`:141-144`）**，平时半透明/透明状态下用户根本不知道歌单封面右下角可以直接点播放（必须先进详情页再点播放）。注：它是 `<span>`，默认点击会冒泡还是触发自身？看 `PickUpShared.tsx:147-153` 它有 `onClick`（带 `stopPropagation` 先取歌单详情再入队播放），所以功能是好的，只是**触屏上按钮隐身看不见**。

**② 问题判断**：歌手名在手机列表里消失是**明显不协调（信息结构不合理）**；来源标签偏小挤压歌名、封面播放浮钮 hover 隐藏属中轻度可用性/审美问题。**优先级 P1（歌手名回行强烈建议随本轮 P1 一起做）**。

**③ 方案与推荐**
1. **把歌手名放回每行歌名下方（两行式列表）**：
   - JSX 最小改动（`PickUpShared.tsx:270-277` 歌名块内部）：在 `<div className="pk-st-song-name">…</div>` 下方、以及跨源提示（`:275-277`）旁边，增加一行**只在窄屏显示**的副行：
     ```tsx
     <div className="pk-st-artist-mobile">{s.artist}{s.album ? ` · ${s.album}` : ''}</div>
     ```
     默认 CSS `.pk-st-artist-mobile { display: none; }`（桌面隐藏），窄屏 `@media (max-width:767.98px)` 内设：
     `.pk-st-artist-mobile { display: block; font-size: 12px; color: var(--text-3); line-height: 1.35; margin-top: 3px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }`。
     （如果该行已经有「已切换来源」提示 `:275-276`，窄屏让副行优先显示歌手，切源提示可在窄屏不另起一行或合并，避免三行撑高行高。）
   - 窄屏列表行高 `.pk-st-row` 从 `54px` 微调到 **`58px`**（两行文字 `19px + 17px = 36px` + 上下各 11px 呼吸 = 58px，配 38px 封面居中仍宽松），保证不挤。
   - 窄屏列模板按 M-3 改为 **去掉 `01` 序号列**（`.pk-st-num { display: none; }` 窄屏生效，列模板改 `minmax(0, 1fr) auto auto`），表头 `.pk-st-head` 同步隐藏序号列与多余表头格（或者窄屏隐藏整个 `.pk-st-head` 表头行——歌单列表上面已经有 H1 标题和数量，「歌名 / 来源」表头在窄屏两行列表上意义很小，隐藏表头还能再省 **38px** 垂直高度（`:704` `.pk-st-head { height: 38px }`）！**推荐窄屏隐藏 `.pk-st-head`**，清爽直接）。
   - 窄屏来源 `.pk-src-tag` 去掉药丸外框底色只留浅灰小字（`background: transparent; border: 0; padding: 0; font-size: 11px;`）占宽约 34px；心形列宽给 `44px` 并用 `::after` 保证 44×44 热区。
2. **网格列数推荐结论**：
   - **歌单广场 / 歌单卡片 `.pk-pl-grid`：保持 2 列**（手机上网格封面浏览 2 列最经典、浏览效率高；1 列会让封面变 330px 巨大且一屏只能看 2 个歌单，3 列封面只有约 110px 配 13px 字太挤。保持 2 列，只需把 `.pk-pl-card` 的封面 `border-radius` 从 14px 微调至 12px、间距 `12px` 保持即可）；
   - **排行榜 `.pk-charts-grid`：保持 1 列**（内含曲目列表，单列最合理）。
3. **歌单卡播放按钮在触屏可见**：
   - 用媒体查询 `@media (hover: none), (pointer: coarse)`（或窄屏断点内）给 `.pk-pl-play-fab` 设置 **`opacity: 1; transform: none;`**（直接常显右下角圆形小播放键，桌面鼠标未 hover 时保持隐藏不变！）。注意：部分桌面触屏笔记本 `(hover: none)` 可能为 false，想更精准就在 `@media (max-width: 767.98px)` 内常显，确保手机用户能看到；按钮视觉尺寸可保持 `38–40px` 圆形，其右上角外缘不贴卡片边缘（位于 `right: 10px; bottom: 10px` 在封面图内部 `inset` 位置，点击区域在封面内不被外层裁剪）。

#### ④ 桌面回归
- 桌面 `TrackTable` 七列完整表头与行结构不动，`.pk-st-artist-mobile` 默认 `display: none` 桌面不占高度；桌面 `.pk-pl-play-fab` hover 显隐逻辑不动。

---

### M10. 首屏在移动端：开场页（Splash）与登录弹层（检查项 10）

**① 现状证据**
- **品牌开场页（Splash）实测（390×844）**：
  - 结构（`index.html:356-392`）：全屏固定 `#app-splash` + 左右两组旋转/呼吸声波环 `.pickup-splash-rings` + 中央玻璃卡 `.pickup-splash-card`（内含字标 `拾音` `.pickup-splash-brand`、`PickUp`、装饰线、`静听此刻`）+ 底部小字 `拾音 PickUp`（`.pickup-splash-foot`）。
  - 实测参数（`390x844-dark` 在 domcontentloaded 后 360ms 采样，`splash` 对象）：
    - 字标字号：CSS `clamp(44px, 6.2vw, 86px)`（`index.html:162`）在 390px 下 `6.2vw = 24.2px` 触发下限 → **`44px`**；
    - 卡片实测尺寸：**`198 × 190.25px`**，位置 `(96, 307.2)`——**宽度只有屏幕宽度的 50.8%**，卡片高宽比接近 1:1（正方形小方块）；
    - 为什么只有 198px 宽？因为卡片横向内边距写的是 `clamp(48px, 6.4vw, 92px)`（`:123`）——在 390px 手机上 `6.4vw = 25px` 触发下限 **48px**，左右各 48px = **96px 纯空白内边距**，再加「拾音」二字宽（`44×2 = 88px` + 字距 `clamp(4px, 0.6vw, 10px)` = `4px` 约 4px）≈ **92px 内容宽**，`96 + 92 = 188px`（加上边框/字距 ≈ 198px）。桌面 1440 屏横向 padding `6.4vw = 92px`（上限 92px），配上 86px 大字时卡片宽 400px 比例舒展；**到了窄屏横向 padding 下限 48px 没跟着屏幕宽度下调，导致卡片又小又方**；
    - 声波环宽 `min(72vw, 860px)` = **280px**（`:72`），右侧环 `right: -6vw`（`:70`）大部分偏在右半屏，左环 `min(56vw,640px)` = 218px（`:84`）偏在左半屏——在窄屏上两个环大半叠在卡片后面，外圈声波扩散的轮廓感弱（截图 `390x844-dark-00-splash.png`：中央是一个小巧的正方形玻璃牌，外围声波环基本只露出一点弧线在屏幕两侧，品牌气势偏秀气）。
  - 停留时长：源码 `appSplash.ts:14` `MIN_HOLD_MS = 580ms`、`:13` `FADE_OUT_MS = 480ms`（品牌最短停留 ≥520ms 的约定已满足，实测 580ms 停留 + 480ms transform/opacity 汇聚过渡，未阻断交互且 `prefers-reduced-motion` 下退化为纯淡变 180–200ms）。**时长本身合适（总共约 1.06s 完成开场），不需要改长，手机上也不必为了比例把动画改慢**。
- **自动登录弹层（首访约 1s 后弹出）实测（390×844）**：
  - 首访不预置 `folia_login_prompt_seen` 时，约 1s 后 `.pk-modal` 自动出现，实测可见（`autoLoginModal.visible: true`），截图 `390x844-dark-01-auto-login-modal.png`（与 12:57/17:22 产品约定一致：约 1s 后再弹、不拦首屏）。
  - 尺寸与滚动：实测弹窗 **`350 × 472.3px`**，位置 `(20, 185.8)`，底边 `658.2`（距屏底 844 还有 186px，**纵向完全不超屏**）；`.pk-modal` 自身 `max-height: calc(100vh - 40px)`、`overflow-y: auto`（`:950`）+ 窄屏 `width: calc(100vw - 32px); padding: 22px 20px 20px`（`:1093`），在 390 屏里实际宽度 350px（受 `.pk-modal-backdrop` 的 `padding: 20px` `:948` 左右各 20 限制， flex item 收缩到 `390-40=350px` 而不是 358px——因为 backdrop 左右各垫了 20px 共 40px，所以 `:1093` 的 `width: calc(100vw - 32px)` 实际算出来 358px 被 flex 压到 350px，**结果左右留白变成了对称的 20px，视觉反而整齐**，但代码写法和最终值不一致，记录备查）。
  - 内容排版：标题「选择平台，扫码登录」`19px`（`:1094`），四个平台按钮 1 列 4 行竖排（`.pk-plat-grid` 窄屏 `1fr` `:1092`），每张平台卡高 **`62px`**（4×62 + 3×10 = **278px**），下面依次是凭据提示句（12px 左右，保留不动）和「暂不登录，直接听歌」按钮（高 **`42.3px`**）。
  - 体验问题：① 4 张 62px 高的大横条把弹窗撑到 472px 高（占屏幕高度 56%，在 360×800 矮安卓机上占比约 59%），显得登录窗「又长又满」；② 弹窗右上角关闭按钮 `.pk-modal-close` 只有 **`30 × 30px`**（`:953`），手指很难点中，只能靠点底部「暂不登录」大按钮或点弹窗外遮罩关闭；③ 如果用户进入「扫码二维码」第 2 步（`step === 2`），二维码框 `.pk-qr-frame` 宽 `176px`（`:996`）+ 状态文字 + 两个按钮在竖屏 472px 高度量级里可容纳，但如果手机横屏（高 390px）会超过 `max-height: 350px` 触发弹窗内部滚动（`overflow-y: auto` 可滚能用，不算阻断，只是要确认滚动时「返回」按钮跟着滚走稍不方便）。

**② 问题判断**：**轻微～中度（开场卡片偏方形小、关闭钮热区太小、平台列表可排成 2×2 小格让登录窗更紧凑有排版感）；优先级 P2（关闭钮热区可并入 P1 热区批）**。

**③ 方案与推荐**
1. **开场页小屏比例优化（纯 CSS，不动时长与动画曲线）**：
   - 在 `index.html` 内联 `<style>` 末尾加一段窄屏媒体查询（或复用现有 `@media`）：
     ```css
     @media (max-width: 767.98px) {
       #app-splash .pickup-splash-card {
         padding: 32px 40px 28px;                  /* 横向 48 → 40、纵向稍增，不再被横向大 padding 撑成窄条，也不会过宽 */
         border-radius: 26px;
         min-width: min(264px, calc(100vw - 64px)); /* 目标卡片宽约 264px（比现状 198px 宽 +33%，接近 2/3 屏宽） */
       }
       #app-splash .pickup-splash-brand { font-size: clamp(52px, 14vw, 60px); letter-spacing: 6px; padding-left: 6px; }
       #app-splash .pickup-splash-rings { width: min(105vw, 460px); height: min(105vw, 460px); right: -32vw; margin-top: min(-52.5vw, -230px); opacity: .42; }
       #app-splash .pickup-splash-rings.left { width: min(88vw, 380px); height: min(88vw, 380px); left: -38vw; margin-top: min(-44vw, -190px); }
     }
     ```
     效果：卡片宽约 `264px`（比现状 198px 舒展 33%），字标「拾音」约 `54.6px`（390 屏），声波环放大到接近 1 倍屏宽，外圈弧线能从卡片两侧露出来，视觉上更像一个「圆形声波场里的玻璃铭牌」而不是一个小方块。
2. **登录弹窗小屏紧凑与热区（不动文案，只调布局）**：
   - 窄屏平台卡网格从 1 列 4 行改为 **`2 列 × 2 行`**（`.pk-plat-grid { grid-template-columns: 1fr 1fr; gap: 8px; }` 覆盖 `:1092` 的 1fr）——四个平台每格宽约 `153px`、高约 `62px`，平台字标（圆块 `36×36`）+ 平台名（如「网易云音乐」5 个字 13.5px 约 68px）在 `153px` 宽格子里排得下（`153 - 24(padding) - 36(圆块) - 10(gap) - 16(右箭头) ≈ 67px`——5 字平台名 67px 刚好临界，可把窄屏平台卡右箭头隐藏 `.pk-plat-card > svg:last-child { display: none }` 或把 `.pk-plat-name` 窄屏字号设 `13px`，「网易云音乐」65px 轻松放下，`QQ音乐` 更短），这样 4 张卡总高从 **278px 降到 `2×60 + 8 = 128px`（省下 150px！）**，登录窗总高从 472px 降到约 **`330–350px`**——变成一个精致紧凑的正方形小弹窗（用户第三轮 13:01 本来就要过「登录弹窗元素小且有排版布局」，2×2 布局正是当初桌面 460px 弹窗 `grid-template-columns: 1fr 1fr`（`:961`）的样式，是窄屏断点 `:1092` 把它改成了 1 列！改回 2 列反而是恢复桌面同源排版语言）。**推荐 2×2**。
   - `.pk-modal-close` 视觉圆钮可保持 30px 但用 `::after` 热区扩到 **40×40px**（或直接 `width: 36px; height: 36px`），位置仍在右上角；
   - `.pk-btn-skip` 高度提到 **44px**（`padding: 12px 10px`）；
   - 保留凭据提示句一字不动，字号 `12px`（`.pk-privacy-line` `:1322`）在 350px 宽弹窗内自然一行或两行显示（实测原文 31 个汉字含空格，12px×31 ≈ 372px > 内容宽 308px，会自然折成两行居中/左对齐，实测截图里它分成两行显示整齐，不需缩小字号避免读不清）。
- **桌面影响**：Splash 修改全部在 `@media (max-width: 767.98px)` 内，桌面 198px→264px 不会出现、桌面 44–86px clamp 原样；登录弹窗 2×2 在桌面本来就是 2 列（`:961`），只有 `:1092` 窄屏改回 2 列，桌面不受影响。

---

### M11. 字体渲染与防锯齿（检查项 11）

**① 现状证据**
- 全局设置：`.pk-root` 已设置 `-webkit-font-smoothing: antialiased`（`pickupTheme.css:202`），实测根元素 `webkitFontSmoothing: "antialiased"`；`text-rendering` 计算值为默认 `"auto"`（未单独设置）。
  - 在 macOS / iOS 上 `antialiased` 让浅字在黑底上显得清瘦锐利（合适）；在 Windows Chrome 上 `-webkit-font-smoothing: antialiased` 基本无作用（用 ClearType 灰阶/次像素渲染）；在 Android Chrome 上也被忽略。**所以手机上「字发虚」的根源不在 `-webkit-font-smoothing`，而在下面 3 处真实的 transform 缩放和合成层提升**。
- **发虚根因 1：歌词行常驻非整数 `transform: scale()` 缩放文字**
  - `pickupTheme.css:897` `.pk-lyric-line`：非激活歌词行 `font-size: 19px` 同时带 **`transform: scale(.95)`**，`opacity: .76`；
  - `StandardPlayerPage.tsx:502`：激活行内联样式 `style={active ? { fontSize: 26, transform: 'scale(1.02)', padding: '18px 12px', color: 'var(--lyric-hi)' } : undefined}` —— **内联 `transform: scale(1.02)` 优先级高于 `.pk-lyric-line.active`（`:900`）的 `transform: scale(1)`**！所以当前播放行始终是 `26px` 字号经过 GPU `scale(1.02)` 放大成 `26.52px` 绘制，而非激活行是 `19px` 字号经 `scale(.95)` 缩小成 `18.05px` 绘制；
  - 浏览器对带 `transform` 的元素会把它提升为合成层（加上 `transition: transform …` 过渡提示），**按缩放后的非整数尺寸光栅化字形**（18.05px 在 DPR=3 的 iPhone 上是 `54.15` 物理像素，不是整数像素网格，字形边缘抗锯齿发虚，而且整行文字纹理先按 19px 画再拉伸到 0.95 倍）。
- **发虚根因 2：永久 `will-change: transform` 把整页钉在 GPU 合成层上**
  - `.pk-page`（`:515`）：`will-change: opacity, transform` 常驻写在基础类上（进场动画只有 260ms，动画结束很久后 `will-change` 仍然留着），`.pk-im-page`（`:915`）也有常驻 `will-change: opacity, transform`；`.pk-queue-drawer`（`:937`）常驻 `will-change: transform`；4 颗大光斑 `.pk-glow-orb`（`:306`）常驻 `will-change: transform`。
  - 其中 `.pk-page` 里装着**全部列表文字、歌名、歌手名、卡片文字**：一旦父级 `.pk-page` 长期处在独立合成层且其内部有 opacity/动画（`.pk-st-row` 有 `opacity` 入场动画 `pkRowIn` `both` 填充），文本在合成层上只能用**灰阶抗锯齿**绘制，不能走 LCD 次像素抗锯齿；如果图层纹理因 scale 动画或栅格化缓存被复用，文字边缘会有轻微发毛感。
- **DPR=3 窄屏小数尺寸元素普遍存在**：`.pk-search-box` 高 36px（整数），`.pk-privacy-line` 12px、`.pk-pl-name` 行高 `1.42 × 13 = 18.46px`、`.pk-st-cell-sub` 12px 行高 17.4px——**行高带小数本身在浏览器里是正常的**（浏览器按物理像素对齐 baseline），不要把正常的小数行高当 bug 改，真正要避免的是 `transform: scale` 缩文字。

**② 问题判断**：**轻微但确实影响手机歌词与列表字锐度的质感问题；优先级 P2（播放页歌词 `scale` 去缩放可并入 P0 播放页修复一起顺手改）**。

**③ 方案与推荐**
1. **去掉歌词行常驻的 `scale(.95)` / `scale(1.02)`，改用真实 `font-size` 做大小对比**：
   - `StandardPlayerPage.tsx:502` 激活行内联样式删掉 `transform: 'scale(1.02)'`（保留 `fontSize: 26` 或改 `fontSize: 25`、`padding: '16px 12px'`）；
   - `pickupTheme.css:897` `.pk-lyric-line` 去掉 `transform: scale(.95)` 与 `transform-origin`（非激活行本来就是 `19px`、激活行 `24–26px`，**19px vs 26px 本身就有 37% 的字号差距，已经够清楚了，不需要再叠 0.95 缩放**）；`.active`（`:900`）里的 `transform: scale(1)` 也可删（保持 `font-weight: 700; font-size: 24px` 即可，与内联 26px 协调）。
   - 这样既符合「避免 `transform: scale` 缩放文字」的原则，也让歌词行从 18.05px / 26.52px 的非整数渲染尺寸变成 **19px / 26px 的整数 CSS 像素渲染**，文字边缘立刻锐利一档。
   - `transition` 里保留 `transform` 无害（既然不再改 transform，不会触发过渡），保留 `opacity/color` 平滑过渡即可。
   - 桌面是否同步去？这个改动会让桌面非激活歌词行从「19px×0.95≈18px 偏小偏糊」变成清晰的 19px——**属正向清晰度提升、不改变布局结构**（行高由 padding 和 line-height 决定，几乎不变）；若用户要求桌面像素级零变化，也可只在窄屏媒体查询里加 `.pk-lyric-line { transform: none !important; }` + JSX 里窄屏不加 inline transform。报告**推荐全端去掉这处多余的 scale（视觉更清晰、代码更干净）**，并在回归里截图确认桌面播放页歌词行距整齐。
2. **去掉入场动画完成后的常驻 `will-change`（或限定在浮层上）**：
   - `.pk-page`（`:515`）的 `will-change: opacity, transform` 删除（`pkPageIn` 动画自带 transform/opacity，浏览器在动画运行期间会自动提升合成层，动画结束自动释放，不需要常驻 `will-change`！）；
   - `.pk-im-page`（`:915`）的 `will-change: opacity, transform` 同样删除（开合过渡时浏览器自动合成，平时纯静态不用钉在显存里）；
   - `.pk-glow-orb` 是 4 颗纯色径向渐变光斑，保留 `will-change: transform` 让它们常驻 GPU 合成层（**反而避免每次动画重绘 blur 72px**，光斑没有文字不需要灰阶抗锯齿，保留合理）。
   - 这条删除对视觉只有「文字抗锯齿更清晰」的正向作用，不改变动画效果（动画期间照样走 GPU transform 合成）。
3. 不需要改 `text-rendering: optimizeLegibility`（中文小字号下开 `optimizeLegibility` 反而可能触发额外连字/整形计算拖慢渲染，保持默认 `auto` 最佳）。

---

### M12. 深色模式小屏观感（检查项 12）

**① 现状证据（390×844 与 360×800 暗色实测 + 截图 `*-dark-02-home-top.png`、`*-dark-03-home-bottom.png`、`*-dark-05-search-result.png`）**
- 画布底色 `--bg-canvas` 是 `#0b0c11`（`pickupTheme.css:62`，接近黑的深蓝灰，不是刺眼纯黑，底子本身不错）。
- 但在窄屏暗色下，4 颗 `blur(72px)` 的彩色光斑（`.pk-orb-1..4` alpha `.28–.36`）叠满屏幕后，卡片 `.pk-quick-card` 用的玻璃底 `--glass-card-bg` 是 `rgba(28,30,40,.40)`（60% 区域让背后的彩色光透上来），再叠 `--glass-sheen`（起点 `rgba(255,255,255,.18)` 白高光）和 `border: 1px solid rgba(255,255,255,.28)`（**28% 白边框**）——在截图 `390x844-dark-02-home-top.png` 里能看到：
  - 三张快捷卡边框偏亮，尤其右上角在粉蓝光斑交汇处卡片底色偏灰蓝/灰粉，不如深黑底衬得高级；
  - 排行榜卡片 `.pk-chart-card`（同样走 `:549-555` 的 `.40` 底 + `.28` 亮边）在榜单列表里一排排画着明显的浅灰外框线，卡片内部子行再 hover/播放高亮，层级略显「框套框」；
  - 底部 mini 播放条底色 `.60`（比卡片 `.40` 深），而下方 Tab 栏 `.88`（更黑更实），形成「上方卡片灰亮 → mini 条中灰 → Tab 栏深黑」的三段灰阶，加上 mini 条四周 1px `.28` 白边，像三条明暗不同的灰带叠在一起，**统一感不如「统一深底 + 内高光勾边」干净**。
- 文字对比度在暗色卡片上的数值：主标题 `#f4f4f6`、正文 `--text-2: #c5c8d2`、辅助 `--text-3: #a4a9b8` 在 `.40` 深玻璃合成后的深灰底（亮度约 0.03–0.12）上 WCAG 对比度都能达到 **6–13:1（非常好）**，唯独压在光斑最亮处的 10–11px 浅色小字（如光斑亮斑上的浅色标签、占位封面上的白字）局部会发飘。
- 左下角 AGPL 小字 `--agpl-color: #6b7280`（暗色 `:122`）10px 在暗底上对比度约 4.2:1——这是用户明确要求「不显眼的小字」的既定口径，**报告不建议把它调亮或改位置**（遵守已拍板口径）。

**② 问题判断**：**轻微～中度（暗色小屏「灰亮边框偏多、色雾底透上来显灰」）；优先级 P2（可与 M6 小屏玻璃优化合并一次改完）**。

**③ 方案与推荐（全部窄屏断点内，桌面 Q1=A 暗色分层玻璃不动）**
- 配合 M6：窄屏把 `.pk-ambient-dark` 的整体透明度降到 **`.70`**（让背景更暗更深邃，卡片和歌词更突出，色彩只在暗处淡淡晕染而不是铺满全屏变成灰雾——**这一条同时强化第⑫条提到的「深色模式纯黑背景下玻璃卡是否成立」：让背景底色更沉，玻璃内高光白边才会像黑曜石上的亮边一样浮现，而不是灰上叠白线**）；
- 窄屏暗色下把卡片/列表外框 `.pk-quick-card, .pk-chart-card, .pk-song-table` 的 `border-color` 从 `--glass-rim`（`.28`）调淡到 `rgba(255,255,255,.14)`（或直接 `border: 0` 仅靠 `box-shadow: var(--glass-inset), var(--glass-shadow)` 的内高光双边），保留 `background-color` 略提一点点到 `rgba(24,26,35,.56)`（**暗色卡片底色 alpha 从 `.40` 微升到 `.52–.56`、同时把白色外框线和白 sheen 减淡**——这正好也是「暗色玻璃在小屏更显干净」的技巧：**暗色玻璃靠「略深的底 + 1px 亮内高光」显高级，而不是靠「透灰底 + 亮外白框」显脏**）；
- mini 播放条与 Tab 栏的底色阶差拉近：窄屏 Tab 栏底色在暗色下用 `rgba(20,22,30,.88)` 与 mini 条保持同族色温（避免 mini 条偏蓝灰 `rgb(30,32,42)` 而 Tab 栏偏暖灰黑），交界处分割线用 `--glass-divider`（`.08`）极淡处理，让底部看起来像「一块有层次的深色玻璃底盘」而不是三块不同灰度的板子。
- 亮色主题顺带提示（不在本条要求内但已一并实测截图 `*-light-*`）：亮色 `--glass-rim` 是 `rgba(255,255,255,.78)` 白边，在白底卡片上主要靠阴影区分，小屏卡片外阴影不要过重（M6 已给减轻方案）。

---

### M13. 移动端审美「桌面不受影响」验证总清单（实施轮单列回归项）

以下 6 组改动中，除**明确标注「全站按钮根因修复」和「歌词去 scale」**两项外，其余全部限定在窄屏媒体查询或 `env()` 安全区公式内。实施轮完成后，必须在 **`1440×900`（暗/亮双主题）、`1280×800`（暗色）、`768×1024`（平板断点边缘，确认未误进手机断点）** 下逐项截图并与第四轮上线验收截图（`deploy/pickup-acceptance/` 对应第四轮证据目录）比对：

1. **桌面首页**：顶部搜索框单行居中靠左、`max-width: 460px`、高 `40px`、右侧有主题圆钮 + 「登录同步歌单」完整文字胶囊（不显示 `.pk-m-brand`）；无大 banner；快捷卡三列并排（不是 1 主 2 次布局）；封面清晰。
2. **桌面底部 Dock**：高度 `88px`、底部三栏（左封面歌名心形 / 中控制进度 / 右音质歌词沉浸音量）完整，底部**不出现** `.pk-tabbar`（手机导航栏）或 mini 播放钮 `.pk-bb-mini-controls`，`.pk-bb-left > .pk-heart-btn` 仍显示。
3. **桌面列表与我的页**：`TrackTable` 表头与行是完整 7 列（序号/歌名/歌手/专辑/来源/时长/心形），**歌手列在桌面照常显示**，`.pk-st-artist-mobile` 副行 `display: none` 不占行高；普通页心形按钮热区在桌面仍为原 `32×32px`（不扩大导致桌面点击误触邻近按钮）；左下角 AGPL 小字位置与第四轮一致。
4. **桌面普通播放页**：左右两列布局（左大封面 350px + 歌名 + 偏移弱化入口 / 右歌词列表 `height: min(540px,64vh)`）、歌词滚轮浏览与「回到当前行」、偏移三档向上菜单、Esc 只关菜单不关播放页、歌名歌手专辑可点跳转且收起播放页（Q3=A 220ms 下沉 6% 动效）。
5. **桌面沉浸层**：classic 主歌词 72px（标准档）、四档字号 `0.85/1.0/1.15/1.3`、对齐四档、面板宽 `300px` 且右侧选项字号按 Q7 设置、左侧标签 `12px`；鼠标静止按钮全部隐藏、移动/点击/按键全部唤回（`Esc` 层级正确）；Folia 逐词高亮与切歌过渡正常。
6. **桌面聚焦与键盘焦点环**：搜索框聚焦无黑框（浅色玻璃高光）；Tab 键聚焦按钮 `:focus-visible` 外发光环正常；歌词偏移菜单 `.pk-offset-opt:focus-visible` 仍用背景底色表达焦点（不被 box-shadow 覆盖，见 `pickupTheme.css:1295` 注释与第四轮踩坑 4）。

---

## 第四部分 · 待用户拍板清单（编号选项表，含推荐与理由）

> 只列**真正需要用户选**的分支。以下事项用户已给明确指令或前几轮已定口径，**不需要拍板、直接执行**：
> - ① 删除「我喜欢的音乐」虚线框（`.pk-state-box` 与侧栏 `.pk-side-empty` 去虚线、改内高光/无底样式）；
> - ⑥ 删除播放页「点击歌词跳转…」提示 DOM 与 CSS，保留全部滚轮/触控/回到当前行功能；
> - ⑩ 沉浸层「鼠标静止几秒 → 所有按钮全隐藏，鼠标移动/触控/按键 → 全部重新显示」这个大方向本身（下面 Q9 只问「几秒」与「面板开着时的细节」）；
> - 已明确保护的口径：登录窗凭据那一句提示保留、歌词字号四档 `0.85/1.0/1.15/1.3` 不改、沉浸面板宽 300px（窄屏满宽）不改、音频源统一标「聚合通道」、偏移菜单向上弹三档且点选保持打开、Esc 只关菜单、AGPL 左下角小字与位置保留。
>
> 建议 Bunny 把下面 **Q2–Q9（8 项通用）+ QM1–QM4（4 项移动端）共 12 个编号**做成选项卡给用户；标「推荐」的选项即报告推荐值。

### 4.1 桌面与通用拍板（8 项）

| 编号 | 对应反馈 | 要拍板的问题 | 选项（含参数与说明） | **推荐项与理由** |
|---|---|---|---|---|
| **Q2** | ② Dock 玻璃更透 | Dock 透明度降到哪一档（每档都含「降 alpha + Dock 专属弱 sheen + blur/saturate」，**只改 `.pk-bottombar` 不改 `--glass-dock-bg` token**，避免波及播放页「沉浸歌词」按钮 `.pk-im-entry`） | **A. 稳妥透感档**：暗底色 `rgba(30,32,42,.52)`、亮底色 `rgba(255,255,255,.52)`；blur `32px`、saturate `170%`；Dock `::before` 弱 sheen 峰值暗 `.08`/亮 `.34`；文字色暂保持现状（`--text-3`）<br>**B. 均衡明显透档（推荐）**：暗底色 `rgba(30,32,42,.46)`、亮底色 `rgba(255,255,255,.48)`；blur `34px`、saturate `180%`；Dock `::before` 弱 sheen 峰值暗 `.06`/亮 `.26`；**暗色歌手/时间字色提至 `#cfd4df`，亮色歌手/时间字色加深至 `#2f3440`**（主标题色不动）<br>**C. 高透裸玻璃档**：暗 `rgba(30,32,42,.38)`、亮 `rgba(255,255,255,.42)`；blur `36px`、saturate `185%`；sheen 峰值暗 `.04`/亮 `.22`；歌手/时间字色同 B 提亮<br>**D. 只去奶感、不降 alpha**：维持 `.60` 底色，只把 Dock 的 sheen 降到 B 档水平 + blur `32px`（透明度外观变化最小，但奶白感减轻） | **B（均衡 .46）**。理由：① 用户第四轮已从 .72→.60 仍觉得不够透，`.52` 的步子偏小可能还不满意；② 实测 B 档比现状透亮约 40%，且把次级字色配套调整后，暗色在暗封面上的歌手字对比度从 4.4 升到 **9.6**、在中灰上从 2.37 升到 **3.81**（比现状好）；亮色暗封面歌手字从 2.16（纯降 alpha 时）救回到 **5.02**（达标 WCAG AA 4.5）；③ 如实告知取舍：**暗色主题碰到大块纯白封面区域时，白字主标题对比度会降到约 2.4–2.5**（比现状 3.0 略浅，任何不加底板的玻璃在纯亮背景上都会如此）；若用户特别在意纯白底上的字也够黑，可选 A（损失小些）或选 C 的反向加底板方案（本报告不推荐加底板因显脏） |
| **Q3** | ③ `/source/` 文案重写 | 确认页面文案与版本/构建说明口径 | **A. 采用报告 ③ 全文改写草案（推荐）**：页面只写「基于 Folia 二次开发 + 改动分类概述 + 一句『音频播放使用第三方聚合音源』+ 源码下载与构建 + 许可证与第三方版权」；**页面 HTML 完全不写版本号、commit 哈希、轮次、bug/根因、服务器路径**；精确 commit 仍记录在包内 `SOURCE_COMMIT` 和 `SHA256SUMS.txt` 中；包内 `BUILD_AND_DEPLOY.md` 保持现状（4.1–4.4 历史记录留在文档里不上网页）<br>**B. 同 A 草案，但页面顶部「获取地址」行保留一行最新完整 commit 哈希**：方便网页上一眼比对版本（代价：页面仍有一个版本哈希字符串，且 `verify_source_public.py` 的 `hasFullHead` 旧断言无需改也能过）<br>**C. 同 A 草案，但连包内 `BUILD_AND_DEPLOY.md` 里的 4.1–4.4「第几轮反馈/音源处置过程」章节也一起提炼重写**：网页和下载文档都没有过程记录（代价：包内文档改动需同步所有 10 个包的 `BUILD_AND_DEPLOY.md` 并重算 sha256，工作量 +40 分钟） | **A**。理由：最贴合用户原话「不要在公开页面里描述我要改了什么、哪个版本有什么问题，简单描述怎么基于 Folia 开发、修改了哪些内容即可，不要透露过多修改过程」；AGPL §13 并不要求在网页上展示 commit 哈希，只要提供对应源码下载（10 个链接与 SHA256 全保留，包内 `SOURCE_COMMIT` 照常精准记录 commit，合规与可追溯都不丢）。**另外两条随拍板一并知悉确认**：① 实测 `bodian-music-api@0.1.2` 许可证是 **AGPL-3.0**（包内 `package.json`、`LICENSE` 全文、`NOTICE` 均证实），事项简报里写的「MIT」是早期笔误，页面**必须按 AGPL-3.0 写**（草案已按 AGPL-3.0 写，且纠正原页「public/licenses/」为更准确的「根目录 LICENSE 随包保留」）；② 页面原来的「目录直达 `/source/files/`」线上实测是 **403 Forbidden**，草案已删掉这个坏链接 |
| **Q4** | ④ 界面解释性文字太多 | 全站说明性文案清理的力度（所有选项都**保留**登录窗那一句「登录状态只保存此设备浏览器 凭据仅在内存短暂过手、即转即丢」和左下角 AGPL 标识，**不动**歌曲业务数据来源平台标签「网易云/QQ音乐」和已拍板的「正在切换 →《歌名》」提示） | **A. 深度精简组合（推荐）**：<br>• 做第二部分 ④ 全部「A 组无争议清理」（删 `.pk-p-hint`、删 Dock 长 title、删「单击播放·双击打开播放页」教学、删「列表仅保存在当前浏览器会话」、删歌手筛选「不合并同名」括号、删专辑「专辑字段」术语、toast 去「仅存本机浏览器」括号等）<br>• 「我的」页删掉 `localStorage / IndexedDB / 服务端内存转发` 三格技术说明卡（352px 高），只保留一行窄条的「清除本地登录态」按钮<br>• 搜索页删掉 `.pk-search-meta` 说明大框（每行列表本来就有来源列，上方不再重复解释 ±2s 去重规则）<br>• 会员/无版权/失败提示卡改用**纯前端文案映射**（不动后端、不重启容器）：只显示短标题（`需要会员` / `暂无音源` / `网络繁忙，请稍后重试`）+ 一句正文（如 `《歌名》暂无法播放完整版`）+ 原有两个按钮，不显示后端「不会自动换歌/翻唱 Live 顶替/已尝试免费通道」长句和 `detail` 副行；有旧曲在播时的 toast 改为「需会员，未换歌 / 暂无音源」<br>• 删文艺 AI 副标题（首页「好歌正在路上」、歌单广场「按心情…遇见下一段循环」、搜索副标题、删重复的 `全站搜索/歌手筛选/专辑筛选` 小眉标）<br>• 播放页来源胶囊 `来源：聚合通道 · 1648kbps` 简化为 **`聚合通道`**（去「来源：」前缀和码率数字；账号取流显示 `账号取流`），`data-pk-play-via` 属性原样保留<br>• 歌单详情/空态教学句改短（见清单第 16/23/27 项）<br>**B. 中度精简**：包含 A 的删教学句、删 storage 三格说明、删搜索说明框副句（保留搜索框壳只写一行 `来源：…`）、删文艺副标题；但**会员提示卡只隐藏 `detail` 副行，后端 `message` 仍显示**（仍会带「不会自动换歌…」那句），播放页胶囊保留「聚合通道 + 码率」<br>**C. 轻度清理**：只做 A 里纯字面的删除/缩短（第 18、25/30、31、36、37、38、42、43 项），不删 `.pk-search-meta` 框、不动 VIP 卡、不动 `.pk-p-src-note` 格式与文艺副标题 | **A（深度精简）**。理由：用户这次语气很强（「正常人会写这么繁琐的垃圾话？」），说明前两轮只删零星句子没切到根；A 一次性把「工程存储说明、检索算法自述、报错免责解释、文艺副标语、鼠标教学」5 类 AI 腔清干净，而且 VIP 提示采用**纯前端映射**无需改后端容器。若用户还想在播放页看一眼码率，可选 A 后备注「保留码率」，报告已把码率写成独立的一行模板方便单独保留 |
| **Q5** | ⑤ 偏移按钮太大太突出 | 触发按钮的弱化程度（都先修 `font: inherit` 根因） | **A. 无底弱化小字按钮（推荐）**：去掉 `pk-pill-btn` 玻璃胶囊外框，透明底无边框无阴影；字号 `11px`、`padding: 3px 8px`（尺寸约 `60×22px`），常态 `opacity: .62` 浅灰字，hover/聚焦/菜单打开时 `opacity: 1`，偏移非 0 时常态 `opacity: .95` 并显示 `+0.3s` 小字；窄屏热区用透明伪元素扩到约 40px 方便手指按<br>**B. 小号轻玻璃胶囊**：保留胶囊玻璃底但缩到 `11px`、`padding: 4px 10px`（约 `72×26px`），边框改淡 `--glass-rim-subtle`，常态 `opacity: .8`<br>**C. 仅 hover 才显形**：平时 `opacity: .25` 接近看不见，鼠标移到附近才变实 | **A（无底弱化小字）**。理由：用户同时提了「太大太突出」（⑤）和「挪到不显眼的地方」（⑦），A 从根源去掉「白边玻璃胶囊」的抢眼感，只靠四个浅灰小字存在，视觉最安静；同时坚持「**常态微显 0.62 而不是完全 hover 隐藏**」是为了兼顾手机上没有 hover 的可发现性，非 0 偏移时自动变亮显示数值也防止调了忘归零。菜单外观与三档内容保持第四轮原样（只受益于根因修复自动回到 13px） |
| **Q6** | ⑦ 偏移按钮位置挪到不显眼处 | 触发按钮放哪（菜单三档内容、向上弹、点选保持打开、Esc 只关菜单全都不变） | **A. 歌词区右下角外侧（推荐）**：挪到右侧歌词列表容器内、歌词 `viewport` **外部**的右下角（右对齐外侧小字行，不吃 `mask-image` 渐变透明、不与「回到当前行 ↓」重叠、不压滚动歌词）；左封面列因删掉偏移独占行和 `.pk-p-hint` 净减约 80px，封面与歌名更居中挺拔<br>**B. 并入封面下方心形/音质行最右端**：放进 `.pk-p-action-row` 跟在心形/音质按钮右边，不独占一行；手机上离手指近，但仍在封面正下方视觉焦点区<br>**C. 原位不动只缩小弱化**：留在封面正下方现在的位置，只把样式按 Q5 缩小 | **A（歌词区右下角外侧）**。理由：最贴合「挪到不显眼的地方」的字面诉求（离开封面中心视线区），且放在 `viewport` 外部避开了两个已验证的 CSS 陷阱（`viewport` 的 `mask-image` 会把内部按钮底部透明度遮没、`.pk-back-current` 也在右下角内部）。菜单对齐用专用右对齐覆盖（配独立 keyframe 消除 `translateX(-50%)` 偏移，见踩坑 5），1440/390/360 实测菜单向上弹且不超屏；顺手加一行「开偏移菜单时关音质菜单、开音质菜单时关偏移菜单」的互斥，避免两个向上弹层叠一起 |
| **Q7** | ⑧ 沉浸面板右侧选项字大 | 右侧选项按钮的最终字号（左侧标签严格保持 `12px` 不动，歌词四档字号 `0.85/1.0/1.15/1.3` 不动） | **A. `11px`（推荐）**：修根因后 `.pk-im-seg-btn` 从源码 `11.5px` 定为 `11px`（`line-height: 1.35; padding: 3px 8px`），`.pk-im-offset-btn` 保持设计的 `11px`（`padding: 3px 6px`），「重置」按钮回到设计的 `11px`；激活项 `font-weight: 700` 微调为 `600`（可选但推荐，减弱白底粗字膨胀感）；窄屏按钮纵向 padding 设为 `5px` 保证好按<br>**B. `11.5px`**：只修根因不改源码数值，右侧选项恢复为源码原本的 `11.5px`（左侧仍 `12px`，只差 0.5px 可能用户觉得「还是跟左边差不多大」）<br>**C. `10.5px`**：最小档，比左侧 12px 小 1.5px，但手机上按钮内字偏小 | **A（11px，激活字重 600）**。理由：根因修复后右侧从实测 14px 直降 3px 到 11px，形成「左标签 12px > 右选项 11px > 数值 em 11px」的清晰主从关系，正中用户说的「左侧相对可以、降低右侧字号」；`padding` 微调后每行高度从 40.3px 收到约 35px，面板总高自然从 487px 缩到约 450px（若配合 Q8 页签则缩到 340–380px），不会出现空隙 |
| **Q8** | ⑨ 沉浸补回原版可调项与性能取舍 | 补回哪一组可调项，以及窄屏歌词动效默认值 | **A. 第一批精选包 + 性能地基 + 面板页签收纳（推荐）**：<br>① **先做性能地基**：沉浸 `<VisualizerRenderer>` 子树 `React.memo` 化 + `theme`/`classicTuning`/`background` 用 `useMemo` 固定引用（修掉现在每 200ms 重渲染导致每秒 5 次全行字宽重算）；<br>② 补 6 项实用调项：**字重**（清秀500/适中600/粗体700，默认 700）、**动效强度**（平静 calm / 标准 normal / 灵动 chaotic）、**副字幕**（仅译文 / 译文+下一句 / 关闭翻译）、**封面柔光浓度**（`common.opacity`：清透35% / 适中50% / 经典75%，**推荐默认 50%** 让封面色透出来，不再被 75% 深紫罩盖死）、**背景动画开关**（用 `backgroundStaticMode` 只冻结背景动画不影响歌词扫光，默认开）、**和声字幕开关**（`showHarmonySubtitle`，默认保持 true）；<br>③ 面板内部加一行 28px 小页签 **`歌词 ｜ 副字幕 ｜ 背景`** 收纳，宽保持 300px、右侧选项字号按 Q7，每页只有 3–6 行，面板反而比现在还矮（约 340–380px），手机上也不再出现底部一行被截一半的情况<br>**B. 第一批 + 第二批背景类型一起上**：在 A 的基础上，「背景」页签再加「背景类型」三选一：**`柔光封面（Common，默认）/ 星空（Sora）/ 氛围封面（Monet）`**（Sora 与 Monet 代码已证实全在首屏预缓存包内，切换 **0 额外 JS 下载**；Monet 只给模糊度/遮罩浓度/漂移开关 3 个参数，封面限 1024 尺寸不拉超大原图）。工作量和测试时间约多 2–3 小时<br>**C. 只修性能地基和面板字号，暂不补新可调项**：只做 memo 化性能地基 + Q7 右侧字号，维持现有 9 个调项，把视觉改动留到下一轮<br>（窄屏默认动效强度：A/B 均建议**窄屏默认 `平静 calm`、桌面默认保持 `标准 normal`**——因为 `normal` 随机偏移在竖屏 36px 字下容易折行散乱，`calm` 整齐排列在手机上明显好读；若用户希望明暗/两端完全一致，可备注「窄屏也用 normal」，不单独再列编号） | **A**（想要更多背景类型一步到位就选 **B**，两项都比 C 更符合用户「补回歌词样式、背景类型」的期待）。理由：用户点名「歌词样式、背景类型」，A 覆盖了歌词样式（字重/动效强度）和背景类型最核心的「封面柔光背景调优」（修好了当前 75% 深紫罩太闷的根子），而且页签化让面板更短不臃肿；B 多花约 2–3 小时就把用户字面期待的「背景类型切换」也直接给到位，且 Sora/Monet **不需要额外下载 JS 库**，性能上配了 `backgroundStaticMode` 开关与 `prefers-reduced-motion` 降级。**明确因性能/安全砍掉不做**的项（Url 嵌入网页、Nomand 26 参数重度滤镜、切到其他 18 种歌词渲染模式、smartBeat 节拍模型、对 classic 无效的 `lyricRenderQuality`、全局 RAF 限帧）无论选哪档都不做 |
| **Q9** | ⑩ 沉浸按钮自动全隐的秒数与细节 | 鼠标多久不动算「几秒」（悬停按钮上、拖进度条时均不隐藏，鼠标移出窗口立即隐藏，触控 tap/移动鼠标/按任意键唤回，隐藏用 `opacity` 淡出 + `visibility` 延迟切 `hidden` 防误点防 Tab） | **A. `3.5s` 彻底隐身，调节面板开着时不隐藏（推荐）**：`opacity: 0` 完全隐藏不留鬼影，过渡 220ms 淡入淡出（`prefers-reduced-motion` 下 1ms），面板开着保持现状不进入 idle<br>**B. `3s` 彻底隐身，调节面板开着时不隐藏**：隐藏更快，适合「一放鼠标就想立刻干净」的习惯，但看按钮文字稍停留要留意别超 3s（已有悬停保护，鼠标放在按钮上不隐，所以 3s 也不会闪手）<br>**C. `3.5s` 彻底隐身，但调节面板开着超过 `6s` 无任何操作也隐藏面板**：连面板都自动隐掉（面板隐藏后动鼠标连同顶栏一起回来；适合把调节面板开在屏幕上长时间看歌词的场景） | **A（3.5s）**。理由：比现在 4.2s 更利落，又不至于像 2–3s 那样容易在扫视按钮时消失；默认面板开着不隐最安全（不会让用户找不到关闭面板的地方）。**不弹任何「控件已隐藏，移动鼠标恢复」提示文字**（符合④不要 AI 解释文字的要求，视频播放器标准交互用户一看就懂） |

### 4.2 移动端专项拍板（4 项）

| 编号 | 对应反馈 | 要拍板的问题 | 选项（含参数与说明） | **推荐项与理由** |
|---|---|---|---|---|
| **QM1** | ⑪ 移动端顶部搜索栏太小太窄 | 小屏搜索栏形态（桌面端全部保持现状不动） | **A. 独立第二行通栏大搜索框（推荐）**：顶栏分两行——第一行小字标「拾音」+ 右侧主题切换和登录按钮；第二行 `.pk-search-box` 独占通栏，宽 **`358px`（390屏）/ `328px`（360屏）与下方快捷卡 100% 同宽同左边界（x=16px）**，高 **`46px`**、圆角 `16px`、输入字号 **`16px`**（防 iOS 聚焦自动放大页面）；同时删掉首页「好歌正在路上」副句、收紧标题行间距补偿约 30px 高度<br>**B. 保持单行头部、搜索框加高到 44px**：顶栏高 `60px`，搜索框高 `44px`、圆角 `16px`、输入字 `16px`，但保留右侧两个按钮时宽度仍只有 **`274–286px`**（仅与现状 282px 相当或略宽）；若把主题切换钮挪进「我的」页只留登录小钮，宽可达约 **`310px`**<br>**C. 顶栏只放一个近满宽大搜索框**：把主题切换和「游」头像从顶栏全部移入「我的」页，顶栏只有高 **`48px`**、宽 **`358px`（100% 与卡片同宽）** 的大搜索框，高度比现状只多 `12px`，首屏纵向损失最小 | **A（通栏 46px + 16px 字）**。理由：B 在保留右侧两个按钮时「高度加了、宽度几乎没变」，解决不了用户说的「太窄」；A 让搜索框宽度从 282px（卡片的 78.8%）直接变成 **358px（卡片的 100%）**、高度 36→46px、输入字 13→16px，与「今日热门」宽栏完全对齐同一条竖线，视觉上立刻协调；配合精简副文案后首屏实际只多占约 28px。只有当你极看重「首屏一点高度都不想加」且接受主题/登录入口挪进「我的」页时，才选 C |
| **QM2** | ⑫ 移动端播放状态栏太小 | 底部 mini 播放状态栏（`.pk-bottombar`）与下方 Tab 导航栏的形态（先修 `font: inherit` 让 Tab 文字从错误的 14px 回到设计的 11px） | **A. 悬浮加高 68px 胶囊（推荐）**：mini 播放条高 `58→68px`、圆角 `22px`、封面 `42→50px`、歌名 `14→15px/600`、歌手 `11→12px`、播放/下一首真实尺寸提到 `40px` 并用透明 `::after` 扩热区到 `44px` 且不重叠；窄屏隐藏 mini 条左侧的心形按钮（给歌名让出约 34px，喜欢功能在播放页/列表行保留）；Tab 栏高改为 `calc(60px + env(safe-area-inset-bottom))` 适配 home indicator；小屏玻璃 blur 用 `24px` 更清爽<br>**B. 与下方 Tab 栏合并成贴底通栏一体化播放器**：mini 播放层高 `68px` 通栏（`left:0; right:0` 无圆角外框）紧贴下方 `56px` 高 Tab 栏，中间一条 1px 分割线，最下面接 home indicator 安全区，外观像原生 App 的「播放条长在底部导航上」，省掉两条之间的空隙、首屏多约 36–50px 内容高度；AGPL 小字在合并组内做极窄一行收纳 | **A（悬浮加高 68px 胶囊）**。理由：保留第四轮已定的「液态玻璃悬浮胶囊」DNA，和桌面视觉语言一致、改动小、风险低；它之所以现在看着小，主因是「58px 比 Tab 栏 68px 还矮」+「Tab 字被 `font: inherit` 顶成了和歌名一样的 14px」——把 mini 条加到 68px、封面 50px、歌名 15px，再让 Tab 字回到 11px，主次关系立刻正过来。若用户本身觉得「悬浮播放条 + 底导航」在手机上太厚太重复，则选 B 更干脆 |
| **QM3** | 移动端审美修复范围（范围追加 B 的 12 项清单怎么落地） | 除了⑪⑫两个尺寸拍板外，第三部分 M0 里的审美问题打包做到哪一级 | **A. P0 全部 + P1 全部一次做完（推荐）**：包含——<br>• **P0**：① 修普通播放页歌词叠封面阻断 bug（M-01，歌词视口 4713px→合理 grid 高度）；② 修 `font: inherit` 按钮字号根因；③ 窄屏列表补回歌手名副行、去 26px 序号列、隐藏窄屏冗余表头让歌名文字区变宽（M-03/M-09）；④ `viewport-fit=cover` + 底部/刘海安全区公式<br>• **P1**：列表与分类/Tab/心形/进度条触控热区扩展（M-06，同时给修根因后变矮的 chip/沉浸钮补 padding）；播放页顶栏挤压修复（返回钮不再被压成 20px、沉浸胶囊窄屏紧凑化，M-07）；底部 Tab/AGPL/抽屉安全区联动；沉浸窄屏面板高度与页签（配合 Q8）及 `padding` 收纳（M-08）；首页快捷卡改「1 主跨行 + 2 次并排」紧凑布局（首屏省出约 130px 给歌曲列表，M-3）；小屏玻璃去「玻璃套玻璃」重模糊、背景光斑减量、暗色外框亮线减弱（M-6/M-12）；歌单卡播放浮钮在触屏常显可见（M-9）<br>**B. 只做 P0 + ⑪⑫拍板项 + 最急的三个 P1**（播放页顶栏挤压 M-07、热区关键项 M-06 中的返回/心形/播放钮、列表歌手副行 M-03）：工作量省约 2.5–3 小时，但首页快捷卡仍占三行大卡、小屏玻璃光斑重雾保持现状<br>**C. P0 + P1 + P2 全部一次做完**：在 A 基础上连 P2 打磨项（Splash 小屏卡片加宽到 264px、登录弹窗平台卡 2×2 紧凑排列、去掉歌词行常驻 `scale(.95)/scale(1.02)` 和常驻 `will-change` 让文字更锐利）也一起做 | **A（P0+P1 一次做完）**；如果想连登录窗 2×2 和文字锐利度一起到位，**C 也很值得（C 比 A 只多约 1–1.5 小时工作量，且登录窗 2×2 和 splash 加宽都是一眼可见的质感提升，报告其实非常推荐直接选 C 一次到位）**。**B 不推荐作为最终态**（首页快捷卡和手机玻璃观感留一半，下次还得再开一轮回归）。为避免用户纠结，把推荐明确写为：**C（P0+P1+P2 一次做完，移动端整体审美一次到位）**，预算紧再退 A。理由：所有 P1/P2 项都集中在 `pickupTheme.css` 窄屏断点与三四个组件的少量 class 上，一次做完只跑一轮「桌面不受波及 + 三尺寸窄屏」回归，比拆两次省一次部署和回归成本 |
| **QM4** | 移动端整体字号基调 | 移动端是否整体降一档字号 | **A. 不整体降档，采用「按钮恢复设计小字 + 正文主字微升」差异化调整（推荐）**：修根因后按钮/标签回到设计的 `11–12px`（比现在错误的 14px 反而整体小了一圈！），列表歌名 `13→14px`、新增歌手副行 `12px`，来源标签 `11px`，卡片标题/副句保持 `17/13` 与 `12` 不变<br>**B. 小屏在现有基础上整体降一档字号（如正文 14→13、标题 17→15、按钮统一再 -1px）**：界面会更「密」但正文/歌单卡名会掉到 11–12px，手机上费眼，不推荐 | **A（不整体降档）**。理由：实测当前移动端不是「所有字都太大」，而是「**按钮被错误顶成了 14px，列表正文反而只有 13px**」——整体降一档会让歌名从 13px 缩到 12px、来源从 10px 缩到 9px，本末倒置。A 方案修完根因后，按钮字自动变小（12px），正文主字变成 14px，正好同时满足「按钮别那么粗大」和「内容看得清」 |

---

## 第五部分 · 实施批次建议（分批、部署与回归、`/source/` 重打要求、风险排序）

> 背景约束（实施轮必读）：
> - 用户第四轮曾拍板「一次做完一次上线」，偏好**合并一次部署**，减少反复切换和 SW 更新次数。本报告因此给出「**代码按 3 个工作包顺序开发自测，但推荐合并为一次上线（或分两批上线）**」的建议：开发顺序按依赖关系排（先修公共根因，后做依赖它的按钮/字号/面板），部署节奏默认**一次做完一次上线**，但把「`⑥+①` 纯静态快改」随时可独立回滚；若用户时间紧想先看效果，也可按「批 1 上线、批 2 跟进」两批走，下面两种节奏都标清楚。
> - **每次改动前端 `src/` 都触发 AGPL 对应源码变化**：只要上线了新 `dist`，就必须同步重打 `/source/` 的 10 个源码包（以最新 commit HEAD 为基准统一重打，含 `SOURCE_COMMIT`、`frontend-changes.patch`（`git diff ec8b699..HEAD`）、包根目录 `BUILD_AND_DEPLOY.md` 与 `deploy/agpl/BUILD_AND_DEPLOY.md` 一致），更新 `SHA256SUMS.txt` 和 `/source/index.html`（用第③条新文案模板），公网 10 个包逐个 200 + sha256 匹配校验。**不能只改 dist 不重打 `/source/`**（第四轮已经犯过一次 `SOURCE_COMMIT` 不一致后来统一重打修正，这次直接一次对齐）。
> - **如果 ④ 选推荐的「纯前端映射 VIP 提示文案」**：后端 `deploy/docker/backend/pickup/*.mjs` 和 sidecar **一行不改、后端/sidecar 容器一个不重建、不重启**！上线只涉及：覆盖 `/opt/folia/dist` + gateway 内 nginx reload（`docker exec folia-gateway-1 nginx -c /tmp/nginx.conf -s reload`，按现有部署流程）+ `/source/` 包重打。服务器/容器内存零新增压力，不碰每日 05:30 巡检 cron。

### 5.1 代码开发与自测顺序（3 个工作包，严格按依赖先后写代码）

| 工作包 | 包含内容（对应反馈与移动端 M 编号） | 关键文件 | 为什么按这个顺序 | 纯开发 + 本地自测工作量 |
|---|---|---|---|---|
| **工作包 1 · 公共根因 + 基础视觉与文案清理（无拍板依赖或依赖少的先行）** | ① 删虚线（`.pk-state-box` / `.pk-side-empty`）；**`font: inherit` → `font-family: inherit` 根因修复**；⑥ 删 `.pk-p-hint` DOM+CSS；④ 按 Q4 精简说明文案（含 VIP 纯前端映射）；⑤⑦ 偏移按钮按 Q5/Q6 弱化与挪位（含与音质菜单互斥）；⑧ 沉浸面板右侧字号按 Q7 调整；② Dock 玻璃按 Q2 档位做（新增 Dock 专属 sheen/blur 规则，不改 `--glass-dock-bg` token）；⑩ 沉浸按钮自动隐藏按 Q9 实现 | `pickupTheme.css`、`StandardPlayerPage.tsx`、`ImmersiveClassicPage.tsx`、`PickUpPages.tsx`、`PickUpShell.tsx`、`QueueDrawer.tsx`、`FloatingDock.tsx`、`LoginModal.tsx`（不动凭据句）、`PickUpShared.tsx`、`pickupStore.ts`（文案/toast/vipNotice 映射，不动播放内核） | **`font: inherit` 根因必须第一个做**！⑤⑧⑪⑫ 以及所有按钮的真实高度都依赖它先落地，否则后面写的按钮 px 全是空中楼阁（改了不生效，还会因按钮变矮导致 padding 没补偿而误判）；⑩ 同时依赖⑧或⑨的 canvas memo 化以避免 `setIdle` 触发歌词重排 | **约 5.5–7 小时**（含全站按钮字号回归、歌词滚轮/点歌/偏移三档/Esc、VIP 卡真实/模拟分支自测） |
| **工作包 2 · 沉浸层性能地基与可调项（依赖 Q8 拍板）** | 先做前置：把 `<VisualizerRenderer>` 抽成 `React.memo` 子组件，`theme`/`classicTuning`/`background`/`subtitle*` props 全部 `useMemo`/`useCallback` 固定引用（`positionSec` 只留在底部进度条小组件订阅）；再按 Q8 做 A（第一批 6 项调项 + 页签收纳）或 B（再加 Sora/Monet 背景类型）或 C（只 memo 化）；窄屏默认动效强度与副字幕缩放按 Q8/M-8 方案；`prefers-reduced-motion` 联动 | `ImmersiveClassicPage.tsx`（主要）、`pickupStore.ts`（新增持久化调项字段与默认值/重置逻辑）、`pickupTheme.css`（页签样式与小屏面板高度） | **memo 化必须在加新调项之前先做**（否则新加的 `background`/`theme` 对象每次渲染都是新引用，重排更重）；全部走 `VisualizerRenderer` 官方 props，不改 Folia 原版 `src/components/visualizer/` 文件 | A：**约 3.5–4.5 小时**（含 memo 45–60 分钟 + 调项/页签/持久化/逐词高亮与字号档位回归）；B：在 A 上 **+2–3 小时**；C：**约 45–60 分钟** |
| **工作包 3 · 移动端专项适配与审美（依赖 QM1–QM4 拍板；部分纯 CSS 修复不依赖拍板可提前写）** | ⑪ 搜索框按 QM1（A/B/C）改；⑫ mini 播放条按 QM2 改（含安全区联动公式）；按 QM3 做 M 清单选定项：**P0 阻断修复 M-01 播放页歌词视口叠字**、M-07 顶栏挤压（返回钮不再 20px、沉浸胶囊紧凑）、M-03/M-09 窄屏列表歌手副行与列宽重分配、M-04 `viewport-fit=cover` + `env(safe-area-inset-*)` 全套公式与横屏 `pointer:coarse` 紧凑规则、M-06 触控热区扩展与变矮按钮 padding 补偿、M-3 首页快捷卡「1 主 + 2 次」、M-6/M-12 小屏玻璃与暗色观感、M-8 沉浸窄屏 padding/面板高度与左上返回胶囊收窄、（若选 C 还含 M-10 Splash 加宽与登录 2×2、M-11 歌词去常驻 `scale` 与 `will-change`） | `pickupTheme.css`（几乎全部在 `@media (max-width: 767.98px)` 内）、`PickUpShell.tsx`（窄屏 `.pk-m-brand`）、`PickUpShared.tsx`（`.pk-st-artist-mobile` 副行）、`StandardPlayerPage.tsx`（如选去内联 `scale(1.02)`）、`index.html`（`viewport-fit=cover` 与 Splash 窄屏 CSS） | 放在包 1 之后做，是因为根因 `font: inherit` 修完后按钮的真实字号和高度已经稳定，这时测出来的 44px 热区、搜索栏比值、mini 条比例才是最终值，不会二次返工 | **A 范围：约 5–6.5 小时**；C 范围（推荐）：**约 6–7.5 小时**（含 390×844 / 360×800 / 430×932 亮暗双主题全套截图与 1440/1280/768 桌面不受影响回归） |
| **收尾合并 · 构建部署、`/source/` 与验收（单列）** | git 规范提交（只 add 本任务文件，只推 fork `Piggya/folia-major` 的 `feat/pickup-shell`）→ 服务器前端 `npm run build` → 备份旧 dist → **保持 `/opt/folia/dist` 目录 inode 不变**原子覆盖（先放新 hash `assets`、再原子替换顶层文件、最后替换 `sw.js` 与 `index.html`；按用户 21:33 收尾要求清理无引用旧 hash 文件，保留回滚备份）→ gateway 内 nginx reload → 公网真实浏览器出声/切歌/滚轮/沉浸/移动端视口回归 → **`/source/` 全部 10 包按最新 HEAD 统一重打** + 新页面文案生成 + 改造后的公网校验脚本（去掉 `hasFullHead` 旧断言，加新文案禁词断言）验证通过 → 更新 `BUILD_AND_DEPLOY.md`（若仅作源码包说明记录新改动，可按仓库惯例增补章节，公开网页不出现过程即可）→ 记忆库与简报由 Bunny/实施轮统一同步 | 部署脚本、`deploy/agpl/build_source_page.py`（建议新建入库的公开页生成脚本）、`/source/` 生成脚本与校验脚本 | 所有包合并一次上线只需一次 dist 替换、一次 SW 更新、一次 `/source/` 10 包重打 | **约 3.5–4.5 小时**（构建约 8–15 分钟、打包上传重打 10 个包约 30–50 分钟、外网全项回归与截图取证约 2–2.5 小时） |

### 5.2 推荐上线节奏与 `/source/` 重打规则

- **首选节奏（贴合用户第四轮「一次做完一次上线」）**：三个工作包全部按拍板项写完 → 本地 `tsc --noEmit` + 本地构建 + 本地 `dist` 静态服务（不 mock 真实接口，用本地起在 `127.0.0.1` 的代理或直连线上只读接口测 UI，播放功能直接连线上同源接口测）跑完自动化 + 人工截图核对 → 一次性上线 → 外网真实账号/未登录回归 → `/source/` 10 包统一按上线 HEAD 重打并公网校验。
  - **是否重打 `/source/`**：**必须重打**（只要前端 `src/` 或 `index.html` 改了，对应源码就变了；且第③条页面文案本身就要重写发布）。
- **备选节奏（若用户想先看到前 8 条桌面小改效果）**：第一批先上「包 1（除 ⑨ 外）」，此时**也要重打 `/source/` 10 包**（因为前端源码变了，且第③条可以在这批就一起上，后面的批次再重打一次）。从成本看每次 `/source/` 重打要重传并重建约 **50 MB 前端包 + 2 MB patch + 其余子包**（公网下载校验约 50 MB 流量），所以**推荐首选一次上线，避免多轮重打和旧用户 SW 缓存切换**。

### 5.3 上线部署与回归要点（含必须遵守的既有纪律）

1. **不碰服务器基础设施与容器**：
   - 若第④条按推荐的纯前端 VIP 映射，**不重建任何 Docker 容器、不重启 Docker、不动 gateway 容器挂载、不停 Halo/MySQL/宝塔**；只在 gateway 容器内执行 `nginx -s reload`（沿用第三轮/第四轮既有做法，使新 dist 文件生效，静态文件覆盖本身 nginx 不需要重启进程也能读到，reload 只是确保 open file cache 等无残留）。
   - **探针纪律**：任何线上音源/接口巡检探针**严禁 `docker exec` 进生产 sidecar**，需要容器内网络环境时用一次性容器 `docker run --rm --memory 384m`，或宿主机 `curl`/`python3`；本报告里的评估全部在本地 Playwright + HTTPS 公网请求完成，从未碰过服务器容器。
   - **巡检避让**：服务器有每日 **05:30**（轻量）和每周一 **05:30**（全量）自动巡检 cron，部署与全量 `/source/` 重打安排在非 05:30 时段进行，**不修改、不删除服务器 crontab**。
2. **`/source/` 重打与校验纪律**：
   - 以最终提交的 HEAD（40 位完整哈希）为唯一基准生成 `SOURCE_COMMIT`（内容第一行 HEAD、第二行 `branch: feat/pickup-shell`）；
   - `frontend-changes.patch` 用 `git diff --binary ec8b699 HEAD` 生成，确保覆盖前端与后端/sidecar 已存在的全部修改；
   - 重打后运行**改造后的**公网校验脚本：`/source/` 200、10 个下载文件全部 200 且 `Content-Type` 不是 HTML 回退页、字节 sha256 与 `SHA256SUMS.txt` 10 行完全一致、`frontend-source.tar.gz` 内 `SOURCE_COMMIT` 首行等于 HEAD、根目录 `BUILD_AND_DEPLOY.md` == 树内 `deploy/agpl/BUILD_AND_DEPLOY.md`、不含 `.env`（非 `.env.example`）与 `node_modules`、`dist`，**页面 HTML 不含「第三轮/第四轮/根因/反馈 9 条/v0.8.3//opt/folia//www/wwwroot」等过程与环境词**（把对 `hasFullHead` 的强断言删掉——Q3 若用户选 B 保留哈希则保留原 `hasFullHead` 断言即可，脚本可写成按 `requireHashInPage` 参数切换）。
3. **外网真实验收（不以接口 200 代替出声）**：
   - 未登录状态：真实搜索并点歌，确认 `<audio data-pickup-audio="main">` `currentTime` 持续递增、出声通道标注为「聚合通道」；
   - 切歌方向一回归（第四轮已验收，本批没动内核，但仍需快速冒烟 3 首连切）：点歌即预取、旧声不断、`pendingSwitch` 期间主标题仍是旧曲、「正在切换 →《歌名》」在 Dock 歌手行/播放页来源行正常出现与消失、连点 3 次不串；
   - 歌词偏移：普通播放页按钮按 Q5/Q6 显示，菜单向上三档、点 `+0.1` 菜单保持开且显示 `+0.1s`、歌词高亮提前、点「归零」恢复、刷新页面非 0 偏移持久化；按 `Esc` 只关菜单不关播放页；沉浸层面板内「歌词微调」三按钮同样正常；
   - 歌词滚轮浏览：桌面滚轮上下滚 → 「回到当前行 ↓」出现 → 点击恢复跟随；确认页面里找不到「点击歌词跳转…」提示；
   - 歌词四档字号与对齐：`0.85/1.0/1.15/1.3` 切档字号真实变化、对齐自动/左/中/右生效且不破坏逐词高亮；
   - 第⑩条自动隐藏：真实鼠标静止 3.5s 后所有按钮不可见不可点、Tab 不会聚焦到它们，鼠标轻动/点击/按键后 220ms 内全部恢复；触控模拟 tap 唤回正常；
   - 移动窄屏：390×844 / 360×800 下普通播放页歌词不再叠封面、列表能看到歌手名、搜索栏与 mini 播放条比例符合拍板图、聚焦搜索框无黑框且 iOS 输入字号 16px、无横向滚动（`scrollWidth === innerWidth`）；
   - 桌面不受波及：按 M13 清单 1440×900 暗/亮、1280×800、768×1024 逐项核对；
   - `prefers-reduced-motion: reduce` 模拟（Playwright `reducedMotion: 'reduce'`）：开场页淡变退场、偏移菜单/弹窗无位移动画、沉浸按钮仍可正常隐藏与唤回、若选 Q8 则背景静态降级生效。

### 5.4 风险排序（高 → 低）

| 风险序 | 涉及项 | 主要风险 | 缓解与兜底 |
|---|---|---|---|
| **1（高）** | `font: inherit` → `font-family: inherit` 公共根因 | 波及全站所有按钮字号；部分按钮因字号恢复变矮后热区变小，或个别未写 `font-size` 的文字按钮回退到 UA 默认 `13.33px` | 修后第一时间在浏览器里跑全量按钮扫描（`getComputedStyle` 列出所有可见 button 的 `fontSize` 和 `height`），逐项与 1.2 表核对；变矮的 `.pk-tag-cat`、`.pk-chip-btn`、`.pk-plat-filter-chip`、`.pk-im-pill` 同步补 `min-height`/padding；对未显式设字号的文本型按钮显式补 `font-size: inherit`（写成 `.pk-root .pk-plat-card { font-size: inherit }` 这类明确类选择器而非依赖 UA） |
| **2（中高）** | 第⑨条补调项与背景类型（尤其 Q8=B） | 改到沉浸层渲染 props，若误传 `staticMode` 而非 `backgroundStaticMode` 会把歌词动画也冻结；若背景对象没 memo 化会导致背景反复重建；Monet 取原图费流量 | 严格用 `backgroundStaticMode`；背景配置全部 `useMemo` 且把 `getSizedCoverUrl(coverUrl, 1024)` 传入或控制 Monet URL；`background` 模式切换严格单选挂载（非当前模式的组件绝不渲染），切出沉浸层自动卸载释放 WebGL |
| **3（中）** | 第②条 Dock 透明度 | 暗色白字遇到大面积纯白封面/浅色段时对比度下降（物理必然） | 按 Q2 推荐的 B 档走「alpha + 弱 sheen + 小字提亮」组合；上线后用深浅两色真实专辑封面滚到 Dock 底下截图人工目检一次，若用户觉得纯白底白字吃力，下调/上调 `background-color` 的 alpha 一个参数（2 分钟热修）即可，不需要改架构 |
| **4（中）** | 第⑩条按钮全隐 | `pointer-events` 写错导致隐藏后鼠标移动唤不回，用户被困在沉浸页只能刷新 | **根容器 `.pk-im-page` 绝不设 `pointer-events: none`**，只给按钮子组设；隐藏时靠 `visibility: hidden`（延迟 220ms）同时屏蔽点击与 Tab；写自动化测试在隐藏后执行真实 `page.mouse.move` 断言按钮 `visibility` 回到 `visible` |
| **5（中）** | 移动端 M-01 播放页 CSS 修复 | grid 模板改错导致底部播放控制按钮被挤出屏幕或封面变形 | 只改窄屏 `.pk-player-body` 为 `grid-template-rows: auto minmax(0,1fr)` + `.pk-p-lyrics-viewport { height:100%; min-height:0; }` + `.pk-player-controls { flex-shrink: 0; }`；在 360×800 和 390×844 实测底部控制按钮 `bottom <= innerHeight`、进度条可见可点 |
| **6（低中）** | ④ 文案精简 | 旧验收脚本按文案选择器失配；误删 `data-*` 断言点 | 只改文字、保留所有 `data-pk-*` / `data-testid` 属性与按钮节点（除用户明确要求删的 `.pk-p-hint` 与 storage 格）；测试脚本改用属性断言 |
| **7（低）** | ①虚线、⑥删提示、⑤弱化样式 | 旧脚本找不到 `.pk-p-hint` 或 `.pk-pill-btn` 类名的偏移按钮 | 按用户明确指令更新测试选择器（保留 `[data-pk-offset-trigger="true"]` 不依赖 `.pk-pill-btn` 类） |

### 5.5 需要用户本人配合 / 无需配合

- **本批实施与上线无需用户本人操作**：不涉及扫码登录、账号凭据、支付、容器配置变更或密钥；波点/VIP 真实账号取流验证仍属此前遗留的「待用户本人真实账号验证」事项，与本批 UI 修改无关（本次评估未登录任何账号，也未用 mock 伪造账号成功）。

---

## 第六部分 · 工作量汇总表（12 条 + 移动端审美一览）

> 单位：**分钟**（纯代码/样式修改 + 对应项本地/线上验证时间，不含服务器打包上传等公共收尾，公共收尾单列在末尾）。人日按 1 人日 = 8 小时（480 分钟）折算。

| 条目 | 关键文件:行（精确行号见各条正文） | 规模 | 工作量（分钟） | 风险 | 建议所属包 |
|---|---|---|---|---|---|
| **公共根因** `font: inherit` → `font-family: inherit` | `pickupTheme.css:211-215`（波及全站按钮规则） | 极小改动、全站回归 | **45–55**（改码 5 + 全站按钮扫描与视觉回归 40–50） | 中高（面广但恢复设计值） | 包 1 最先做 |
| **①** 去「我喜欢的音乐」虚线框 | `pickupTheme.css:756`（`.pk-state-box`）、`:396`（`.pk-side-empty`）；`PickUpShared.tsx:320` | 极小（2 行 CSS） | **10–15** | 低 | 包 1 |
| **②** Dock 更透（按 Q2 档位） | `pickupTheme.css:78/143`（参考）、`:801-821`（`.pk-bottombar` 与 `::before`）、`:828/844`（小字色） | 小（约 18 行 CSS，隔离 `--glass-dock-bg`） | **30–45**（含 4 类背景明暗对比截图） | 中（白底白字物理取舍） | 包 1 |
| **③** `/source/` 文案重写与上线（不重打源码包单独上时） | 服务器 `update_source_page.py`（本地母版 `pickup-work/r4-impl/update_source_page.final.py`）、`verify_source_public.py`、可选新增 `deploy/agpl/build_source_page.py` | 中（整页 HTML 模板重写） | **60–80**（若把生成脚本收进 git 仓库再 **+25–35**） | 中（AGPL §13 完整性、旧校验脚本 `hasFullHead`） | 收尾合并时做（随包 1/收尾一次上线） |
| **④** 界面说明性文字精简 | `PickUpPages.tsx`（约 20 处）、`StandardPlayerPage.tsx:405/489`、`PickUpShared.tsx:344-350`、`pickupStore.ts:805-855/1130/1205`（toast/vipNotice 前端映射）、`QueueDrawer.tsx:36/66`、`FloatingDock.tsx:51/108`、`PickUpShell.tsx:222` | 中（约 30 处文案 + 2 小块精简 DOM + VIP 前端映射函数） | **55–75**（Q4 推荐 A 全量；若只选 Q4=C 轻度则 **20–25**） | 低（文案与旧测试选择器） | 包 1 |
| **⑤** 偏移按钮缩小弱化 | `StandardPlayerPage.tsx:460`（去 `pk-pill-btn`）、`pickupTheme.css:1261-1264` | 小 | **20–25**（不含根因） | 低（可发现性用非 0 高亮折中） | 包 1 |
| **⑥** 删「点击歌词跳转…」提示 | `StandardPlayerPage.tsx:476`、`pickupTheme.css:894, 1084` | 极小（删 1 JSX + 2 CSS） | **10–15**（含滚轮/回到当前行实测） | 极低 | 包 1 |
| **⑦** 偏移按钮挪位置 | `StandardPlayerPage.tsx:408/456-475`、`pickupTheme.css:1265/1284/1300`（对齐/专用 keyframe）、菜单互斥 2 行 | 小-中（移动节点 + 对齐 CSS） | **30–40** | 中低（窄屏菜单对齐与 `translateX(-50%)` keyframe） | 包 1（⑤⑥⑦一起做合计约 60–80 分钟更省） |
| **⑧** 沉浸面板右选项降字号 | `pickupTheme.css:1175, 1181, 1184, 1305`（左侧 `:1178` 不动） | 极小（4–5 行 CSS，根因已修） | **30–40**（含四档歌词字号、调项、不竖排回归） | 中低（根因波及见公共项） | 包 1 |
| **⑨** 沉浸可调项（分档估算） | `ImmersiveClassicPage.tsx:65, 176-188, 207-240, 225-238, 274-391`、`pickupStore.ts:106-128/1289/1905-1952`、`pickupTheme.css:1152-1192` | 中（全部通过官方 props 传入，不改 Folia 原版文件） | 前置 memo 地基：**45–60**<br>Q8=A 第一批调项+页签：**150–210**（含前置合计 **195–270**）<br>Q8=B 再加 Sora+Monet 背景：**额外 +120–180**（合计 **315–450**）<br>Q8=C 只做 memo 与字号：**45–60** | 中（Q8=B 涉及 WebGL 与 Worker 重挂载测试） | 包 2 |
| **⑩** 沉浸鼠标静止全按钮隐身/唤回 | `ImmersiveClassicPage.tsx:95, 132-148, 196, 245-272, 394-430`、`pickupTheme.css:919/924-925` | 中（事件/节流/拖拽与悬停保护 + CSS） | **55–75**（含桌面鼠标/键盘/触控/reduced-motion 实测） | 中（`pointer-events` 配置，按方案可防死） | 包 1 或包 2（建议放包 2 与 memo 一起，防 `setIdle` 重排） |
| **⑪** 移动端搜索栏放大（按 QM1） | `pickupTheme.css:460-481, 1039-1045`、`PickUpShell.tsx:287-302`（`.pk-m-brand` 可选）、首页标题间距 `:528-531` | 中（窄屏媒体查询） | QM1=A：**45–60**；B/C：**25–35** | 中低（首屏高度，桌面断点隔离） | 包 3 |
| **⑫** 移动端 mini 播放栏放大（按 QM2） | `pickupTheme.css:57, 1037, 1066-1075, 1091`（`--mini-h` 公式自动联动） | 小-中 | QM2=A：**35–50**；QM2=B：**60–80** | 中低（安全区与抽屉 bottom 联动） | 包 3 |
| **移动审美其余 P0/P1 项**（QM3=A 时，含 M-01 播放页歌词叠字阻断、M-07 顶栏挤压、M-03/09 列表歌手副行与列宽、M-04 安全区与横屏、M-06 触控热区补偿、M-3 快捷卡 1 主 2 次、M-06/12 小屏玻璃、M-8 沉浸窄屏适配） | `pickupTheme.css` 窄屏段、`PickUpShared.tsx:270-280`（歌手副行）、`index.html:5`（`viewport-fit=cover`） | 中-大（均为窄屏隔离样式，少量 JSX class） | **250–330**（其中光 M-01 阻断修复+播放页回归就值 30–40 分钟，四尺寸双主题截图回归占一半时间） | 中（项多但全部局限在窄屏断点，桌面零波及） | 包 3 |
| **移动审美 P2 项**（QM3=C 增量：M-10 Splash 小屏加宽与登录弹窗 2×2、M-11 歌词去常驻 scale 与常驻 will-change 提锐度） | `index.html` 内联 style、`pickupTheme.css:897/900/515/915/953/961, 1092`、`StandardPlayerPage.tsx:502` | 小 | **55–80**（若 QM3=C，在前面 250–330 基础上加这段） | 低 | 包 3 |
| **构建部署、10 包 `/source/` 统一重打、公网校验与全量外网回归** | 服务器 dist、`/opt/folia/agpl-build-20261225`、公网脚本、记忆库（由 Bunny 统一安排） | 流程性工作 | **210–270**（3.5–4.5 小时） | 中（部署流程与缓存，沿用第四轮已验证流程可控） | 收尾合并一次做 |

**总量估算（按组合汇总，数字为各区间相加的精确算术和）**：

| 组合场景（对应拍板选择） | 纯代码与验证工作量（不含部署收尾） | 加构建部署与 `/source/` 收尾后总计 | 折合人日（8 小时/日） |
|---|---|---|---|
| **保守包**：Q2=A、Q4=C、Q5=B、Q6=C（原位）、Q7=B、Q8=C（只 memo 化）、Q9=A、QM1=B、QM2=A、QM3=B（只做 P0 + 最急 P1） | 约 **1,040–1,380 分钟**（17.3–23.0 小时） | **1,250–1,650 分钟（20.8–27.5 小时）** | **约 2.6–3.4 人日** |
| **推荐包（Bunny 可直接推给用户的默认组合）**：Q2=B、Q3=A、Q4=A、Q5=A、Q6=A、Q7=A、Q8=A（第一批调项+页签+性能地基）、Q9=A、QM1=A、QM2=A、QM3=C（移动端 P0+P1+P2 一次到位）、QM4=A | 约 **1,450–1,920 分钟**（24.2–32.0 小时）——按工作包 1（360–440 分钟，其中公共根因与部分项复用去重后）核算见下方说明 | 纯开发去重后约 **1,320–1,700 分钟（22–28.3 小时）** + 收尾 **210–270 分钟** = **1,530–1,970 分钟（25.5–32.8 小时）** | **约 3.2–4.1 人日** |
| **全量包（推荐包 + Q8=B 补 Sora/Monet 背景类型）**：Q8 换成 B | 纯开发去重后约 **1,440–1,880 分钟（24–31.3 小时）** | + 收尾 210–270 分钟 = **1,650–2,150 分钟（27.5–35.8 小时）** | **约 3.4–4.5 人日** |

> **关于上表「去重」说明（保证数字诚实可核对）**：上面逐条分钟数里包含了各自独立的验证时间，合并成一个工作包一次部署时，像「打开页面截图、登录弹窗跳过、进入播放页和沉浸层」这类公共准备动作只跑一遍（⑤⑥⑦⑧合并后共享一次播放页与沉浸层回归），所以合并实施的实际总工时会比「逐条分钟数简单相加」省约 **15–20%**。上面「纯开发去重后」的数字就是按去重后各工作包相加再与逐项明细交叉核对得出的区间（例如推荐包：包 1 因⑤⑥⑦⑧已合并计 6 小时 = 360 分钟、包 2 的 Q8=A 去掉了⑩里与页面加载重复的测试约 210 分钟 + ⑩合并测试 55 分钟、包 3 的 QM3=C 已含⑪⑫则不重复加 QM1/QM2）。为避免表格让人困惑，下面给一张**去重后的工作包级精确工时表**作为唯一结算基准：

| 去重后的工作包 | 包含项 | 预估分钟区间 | 备注 |
|---|---|---|---|
| **包 1（桌面通用视觉/文案/偏移/字号/根因）** | 公共根因 + ① + ②（按 Q2）+ ④（按 Q4）+ ⑤ + ⑥ + ⑦（按 Q6）+ ⑧（按 Q7） | **360–460 分钟**（6.0–7.7 小时） | ⑤⑥⑦共享一次播放页回归，根因与⑧共享全站按钮扫描，已去重 |
| **包 2（沉浸性能地基、调项与自动隐藏）** | ⑨ 前置 memo + ⑩ 按钮自动隐藏 | 选 Q8=C：**100–130 分钟**<br>选 Q8=A（推荐）：**250–330 分钟**<br>选 Q8=B：**380–510 分钟** | ⑩ 的隐藏动效验收依赖 memo 防卡顿，与⑨同一环境回归 |
| **包 3（移动端专项 ⑪⑫ + 审美）** | ⑪ + ⑫ + QM3 选定的审美项 | 选 QM3=B：**230–300 分钟**<br>选 QM3=A：**350–440 分钟**（QM1=A 与 QM2=A 已含其中，不另加）<br>选 QM3=C（推荐）：**410–520 分钟** | QM3=A/C 的审美工作量基数已含搜索框与 mini 播放条的 CSS 改动，合并后去掉了重复测试 |
| **③ `/source/` 页面文案改写（本地模板与校验脚本准备，非服务器执行部分）** | 新页面模板替换、本地静态渲染核对、生成脚本入 git（可选） | **50–70 分钟** | 服务器端生成、重打与公网校验已包含在「收尾合并」里，不重复计 |
| **收尾合并（一次上线）** | git 提交推 fork、构建、备份覆盖 dist、nginx reload、`/source/` 10 包重打、公网校验改造执行、外网全项回归取证 | **210–270 分钟**（3.5–4.5 小时） | 只需一次上线；若分两批上线则每批约 **150–210 分钟** |

- **推荐组合（包 1 + 包 2 选 Q8=A + 包 3 选 QM3=C + ③ + 收尾一次上线）总工时**：
  `360–460 + 250–330 + 410–520 + 50–70 + 210–270` = **1,280–1,650 分钟 = 21.3–27.5 小时 ≈ 2.7–3.4 人日**。
- 若 Q8 选 B（多补 Sora/Monet 背景类型），总工时变为 **1,410–1,830 分钟 = 23.5–30.5 小时 ≈ 2.9–3.8 人日**。

---

## 第七部分 · 踩坑预案（实施轮必读，共 27 条）

1. **`font: inherit` 改 `font-family: inherit` 后的三大连锁反应（本批最容易翻车的地方）**：
   - **变矮连锁**：`.pk-tag-cat`（`:656` 原 `padding: 6px 14px` + 11/12px 字）、`.pk-im-pill`（`:1089` 窄屏 padding `8px 11px` + 11px 字）、`.pk-chip-btn`（`:850` padding `5px 9px`）、`.pk-plat-filter-chip`（`:1399` padding `6px 12px`）现在显示的 34px 高度是**被错误的 14px 字号撑起来的**；根因一修，它们的字变回 11–12px，高度立刻掉到 **28–32px**！窄屏断点里**必须同步补 `min-height`（如 38–40px）或增大纵向 padding**，不能改完根因就收工。
   - **UA 默认字号回退**：凡是没有显式写 `font-size` 的非按钮类容器按钮（如 `.pk-plat-card`）内部纯文本节点，去掉 `font: inherit` 后按钮自身不再从 `.pk-root` 继承 `14px`，会采用浏览器 UA `button` 默认的 `13.3333px`——若发现某按钮文字莫名其妙变成 `13.33px`（出现 `.666px` 小数），给该类显式写 `font-size: inherit` 或设计值即可（用类选择器 specificity `(0,1,0)` 写 `font-size` 不会被 `:213` 的 `font-family` 影响，因为只有 `font-family` 了）。
   - **`:focus-visible` box-shadow 优先级**：根因修复不影响 `:255-261` 的焦点环（specificity `0,2,1`），但 `.pk-offset-trigger` 若新写 `:hover { box-shadow: ... }` 不要写 `outline`；键盘焦点环继续交给 `:255-261`。
2. **`backdrop-filter` 必须 `-webkit-` 在前、标准属性在后**（第二轮/第三轮踩过 lightningcss 丢标准属性的坑）：任何新加的 `.pk-bottombar` `backdrop-filter: blur(34px) saturate(180%)` 或移动搜索框规则，都成对写 `-webkit-backdrop-filter` 在前、`backdrop-filter` 在后；build 完成后到 `dist/assets/PickUpShell-*.css` 里 grep 确认两者成对存在，没有被压缩器吞掉其中一个。
3. **Dock 透明度的三个隔离原则（防改坏第四轮卡片玻璃和「沉浸歌词」胶囊）**：
   - **不要直接改全局 `--glass-dock-bg` token**（`:78/:143`）——它同时被 `.pk-im-entry`（`:781`）使用！改 `.pk-bottombar` 自身的 `background-color`（暗色直接在 `:807` 块写，亮色加 `.pk-root[data-theme="light"] .pk-bottombar { background-color: … }`）。
   - **不要直接改 `--glass-sheen` token**（`:89/:154`）——卡片 `:551` 也在用！只改 `.pk-bottombar::before`（`:821`）的 `background` 为 Dock 专属弱渐变。
   - 实测教训：`backdrop-filter` 里加 `brightness()` **压不到 `.pk-bottombar` 自身的 `background-color`**（底色画在滤镜之后），也压不到 `::before` 的白 sheen（它在滤镜上层）；而且白色背景透过暗色 `.60` 玻璃后本来就是中灰 `rgb(140,141,146)`（白字天生难读），不要试图靠加亮 `background-color` alpha 解决——那是让玻璃更不透的反方向。
4. **菜单向上弹的对齐与 `keyframe` 陷阱**：
   - `.pk-offset-menu`（`:1265-1284`）定位写死 `left: 50%; transform: translateX(-50%)`，`@keyframes pkOffsetMenuUp`（`:1284`）的 `from` 和 `to` 也都写死了 `translate(-50%, …)` 且 `animation-fill-mode: both`——**如果只改 `.pk-offset-menu { left: auto; right: 0; transform: none }` 而不改 keyframe，动画结束后会被 `to` 帧的 `translate(-50%, 0)` 拉回左偏半个菜单宽**！要么不改 `left/transform`（通过放置按钮的位置让居中菜单自然落在屏幕内），要么新增 `.pk-offset-menu.pk-align-right` 并配独立 keyframe `pkOffsetMenuUpRight`（`from { opacity:0; transform: translate3d(0,8px,0) scale(.96) } to { opacity:1; transform: none }`），且 `prefers-reduced-motion`（`:1220`）里已有的 `.pk-offset-menu { transform: translateX(-50%) !important }` 也要给 `.pk-align-right` 对应覆写为 `transform: none !important`。
   - 窄屏断点 `:1299` 有 `@media (max-height: 560px) { .pk-offset-menu { bottom: auto; top: calc(100% + 8px); } }`（矮屏翻转向下），改动菜单定位时别把这个矮屏兜底覆盖没了（把 `.pk-align-right` 的 `bottom/top` 也写清楚优先级）。
5. **歌词偏移菜单与音质菜单同时打开的 `Esc` 抢占**：`StandardPlayerPage.tsx:92` 与 `:133` 都在 `window` 捕获阶段注册 `keydown` 且都调 `e.stopImmediatePropagation()`；若两个菜单同时开着按 Esc，先注册的会先拦截，另一个菜单还留在屏幕上。在打开偏移菜单时加 `setQualityMenuOpen(false)`、在打开音质菜单时加 `setOffsetMenuOpen(false)`（2 行互斥），既防止两个向上弹层重叠遮挡，又保证 `Esc` 行为永远符合预期。
6. **删 `.pk-p-hint` 时严禁碰的代码区间**：只删 `StandardPlayerPage.tsx:476` 一行 JSX 和 CSS `:894`、`:1084`；**`:222-271`（`wheel` 监听、`manualOffsetRef`、2.6s 恢复计时、`handleTouchStart`/`handleTouchMove`/`resumeFollow`）和 `:538` 的「回到当前行」按钮一行都不要动**。旧测试里断言 `.pk-p-hint` 文案的断言改为断言 `.pk-p-hint` 不存在，另写功能断言验证滚轮后 `.pk-back-current` 出现。
7. **不要给歌词偏移按钮包进歌词 `viewport` 内部**：`.pk-p-lyrics-viewport` 有 `mask-image: linear-gradient(transparent 0%, #000 18%, #000 82%, transparent 100%)`（`:895`），放它内部的按钮在靠近底部时会被 mask 遮成半透明甚至不可见；同时它上面挂着 touch/wheel 滚动浏览监听，内部按钮触摸可能误触歌词浏览。放在 viewport **外部**的同级右下容器里最稳。
8. **VIP / 会员提示精简优先用「纯前端映射」，别改后端 `playback.mjs`**：`playback.mjs:578/585/615/617` 那些长文案是在后端组装的，改后端就要重建并 `--force-recreate` `backend` 容器（会影响线上正在播放/取流的短暂可用性、触发 sidecar 依赖检查与 AGPL 后端包连带变动）。而前端 `pickupStore.ts` 在拿到 `result` 时本来就能拿到 `result.vip`（布尔）和后端返回的 `code`（如 `'subscription-required' | 'auth-required' | 'network-error' | 'not-playable'`，只需在 `pickupDataService.ts` 的 `ResolvePlaybackResult` interface 里补声明 `code?: string`），前端按 `code` / `vip` 自己生成短 `title` / 短 `message` 并令 `detail` 为空（或 `PickUpShared.tsx` 不渲染 `vipNotice.detail`），效果和后端改文案完全一样，**后端容器零重启**。同时保留 `data-testid="pickup-vip-toast"`、`data-pk-action="dismiss-vip"` 和「登录 XX 音乐听完整版」按钮（登录按钮由 `vipNotice.platform` 决定，别删 `vipNotice.platform` 传参）。
9. **界面不出现「精选/推荐/公共聚合/兜底」字样 vs 歌单广场分类 `'推荐'`**：广场分类 `'推荐'` 是 `EXPLORE_CATS` 的接口查询参数 key（`pickupStore.ts:1640-1643` 传给 `getExplore`），不要图省事把它改成 `'热门'` 导致请求分类不存在而变空列表；`pickupStore.ts` 里默认 `exploreCat` 和空态回退 `setExploreCat('推荐')` 保持原值。只精简空态描述句（`PickUpPages.tsx:225`）。
10. **沉浸层性能地基（memo 化）的正确切法**：不要把整个 `ImmersiveClassicPage` 包 `React.memo`（它的 props `lines` 和 `activeLineIndex` 每切行就变，包了整个组件也拦不住组件内部 `usePickUpStore(s => s.positionSec)` 触发的自更新！）。必须**在组件内部把 `<VisualizerRenderer>` 所在的 JSX 子树拆成独立的 `React.memo` 子组件**（例如 `const ClassicCanvas = React.memo(function ClassicCanvas(props) { return <VisualizerRenderer … /> })`），让 `positionSec` 的订阅留在父组件底部进度条里，父组件重渲染时只要传给 `ClassicCanvas` 的 props 引用稳定，`React.memo` 浅比较通过就直接跳过渲染——这才拦得住 200ms 一次的父级重渲染。同时 `theme`、`classicTuning`、`background`、`classic` 回调函数（`handleSeekLyric` 已 `useCallback`，确认依赖数组不变）全部用 `useMemo`/`useCallback` 固定引用。
11. **背景「静态化」要传 `backgroundStaticMode`，不要传 `staticMode`**：`staticMode` 是给整个 `VisualizerSharedProps` 的（会连歌词子树的行为都改掉），而 `VisualizerBackdrop.tsx:83` 支持 `sharedProps?.backgroundStaticMode`——传 `backgroundStaticMode` 只冻结背景层渲染（`VisualizerBackgroundRenderer` 收到的 `staticMode` 变 true），classic 主歌词的逐词扫光与呼吸照常。省电开关绑这个 props 最准。
12. **副字幕不要只接 `subtitleContentMode`（对 classic 底部字幕是无效开关）**：`VisualizerSubtitleOverlay.tsx:47` 明确写了底部共享字幕不读 `subtitleContentMode`，只读 `subtitleOverlayLayout` 与 `hideTranslationSubtitle`（`hideTranslationSubtitle` 在 `:69` 直接决定是否渲染整个底部字幕）。所以「关闭翻译」开关必须映射到 `hideTranslationSubtitle={true}`（关掉整个底部副字幕区）；「译文 + 下一句」映射到 `subtitleOverlayLayout="translation+next"` 且 `hideTranslationSubtitle={false}`。如果误只改 `subtitleContentMode`，点开关 classic 底部字会纹丝不动，用户会认为又做了个假按钮。
13. **不要把 `lyricRenderQuality` 或 `visualizerFrameRate` 塞进沉浸面板**：`lyricRenderQuality` 只对 canvas/WebGL 渲染器生效，classic 是 DOM `<span>`，传了不生效；`visualizerFrameRate` 改的是 `frameRateLimiter.ts` 的全局共享 RAF 门控单例，会把全站共享该 RAF 队列的动画一起限帧，有跨页面副作用。
14. **第⑩条隐藏按钮的 `pointer-events` 铁律与 `visibility` 延迟**：
    - `.pk-im-page` 根容器（`:916` active 态 `pointer-events: auto`）**永远保持可接收指针事件**，它是全屏唤回监听层；`pointer-events: none` **只能加在隐藏的按钮子容器上**（`.pk-im-top-left/.pk-im-top-right/.pk-im-bar/.pk-im-btns`），千万别图省事写成 `.pk-im-page.pk-idle { pointer-events: none }`，否则鼠标移动直接穿透到下层播放页，沉浸层永远收不到 `pointermove` 无法唤回！
    - 隐藏态写 `opacity: 0; visibility: hidden; transition: opacity var(--dur-out) var(--ease), visibility 0s linear var(--dur-out);`，唤回态写 `transition: opacity var(--dur-in) var(--ease), visibility 0s linear 0s`——保证淡出是渐变的（不是瞬间消失），且淡出结束后 `visibility: hidden` 自动禁止 Tab 聚焦和鼠标命中。若改用 `inert` 属性，注意 React/TS 类型兼容（可写 `aria-hidden={isHidden || undefined}` 并优先靠 `visibility: hidden` 本身已能移出 Tab 序，无需强依赖 `inert`）。
    - `prefers-reduced-motion` 下 `:1213` 会把 `transition-duration` 压到 `1ms !important`、`transition-delay` 压到 `0ms !important`（延迟被清零），此时 `visibility` 与 `opacity` 一起 1ms 切换，依然能正常隐藏和显示，不会卡在隐藏态。
15. **窄屏普通播放页歌词叠字（M-01）的根因是 `grid` 里写了 `flex: 1`**：`.pk-player-body` 在窄屏是 `display: grid`（`:883/1080`）不是 flex，所以在 `.pk-p-lyrics-viewport`（`:1085`）上写 `flex: 1` 完全无效，`height: auto` 让视口被全部歌词撑成几千像素，且 `centerTrack` 按 `vp.clientHeight/2`（2000+px）算出上千像素位移。修法是在窄屏给 `.pk-player-body` 写 `grid-template-rows: auto minmax(0, 1fr)`、视口写 `height: 100%; min-height: 0;`（grid 的 `minmax(0, 1fr)` 才是防止内容撑破行轨道的标准写法，只写 `1fr` 默认 `minmax(auto, 1fr)` 还是会被内容撑开！**`minmax(0, 1fr)` 里的 `0` 绝对不能省**），再给 `.pk-overlay-page` 加 `overflow: hidden`。JS 一行都不用改。
16. **伪元素扩展热区的两个边界**：`::after` 扩出来的热区①会被 `overflow: hidden` 祖先（如 `.pk-song-table` `:702`、`.pk-modal` `:950`）裁掉超出部分；②如果相邻两个按钮间距只有 `2px`（如 mini 播放钮 `gap: 2px`），左右各扩 6px 会互相覆盖导致点「播放」触发「下一首」——凡是扩热区，必须保证扩展尺寸不超过最近相邻可点元素间距的一半，或优先扩大真实盒子宽度。
17. **`viewport-fit=cover` 和 `env(safe-area-inset-bottom)` 必须捆绑上线**：只给 `index.html` 加 `viewport-fit=cover` 而不同步改 Tab 栏/mini Dock/沉浸底部按钮的 `env(safe-area-inset-bottom, 0px)` 公式，会让原本被 iOS 自动内缩保护的页面立刻伸进 home indicator 白条区域被压住！反过来，只写 `env(safe-area-inset-bottom)` 不加 `viewport-fit=cover`，iOS 上 `env` 恒为 0 等于白写。两处放同一批改。
18. **横屏媒体查询必须加 `pointer: coarse`**：手机横屏高度 < 500px，桌面笔记本把窗口拉矮时高度也可能 < 500px；如果只写 `@media (max-height: 500px) and (orientation: landscape)`，用户把桌面浏览器窗口拉扁就会把侧栏和底部 Tab 藏掉。务必写成 `@media (max-height: 500px) and (orientation: landscape) and (pointer: coarse)`，确保只作用于触屏手机横屏。
19. **`--mini-h` / `--tabbar-h` 变量联动（好工具要用对）**：窄屏 mini 播放条加高只要改窄屏作用域的 `--mini-h`（如在 `.pk-root` 或 `:1066` 内赋新值），`.pk-app-shell` 底部留白（`:1037`）、`.pk-agpl-line` 的 `bottom`（`:1075`）、`.pk-queue-drawer` 的 `bottom`（`:1091`）都已经写了 `var(--mini-h)` 公式会自动跟着抬升；手动改死某一个的 `bottom` 而不改变量，会造成 mini 条压住列表抽屉或内容底部。把 `env(safe-area-inset-bottom, 0px)` 也统一加进这几个 `calc()` 里。
20. **`.pk-topbar` 是 flex 容器，往第一行加品牌字标要用默认 `display: none` 的独立元素**：`.pk-m-brand` 在桌面和基础样式里必须写 `display: none`（不在 DOM 里占 flex item 位置），只在 `@media (max-width: 767.98px)` 里 `display: inline-flex`；同时窄屏顶栏改为 `flex-wrap: wrap` 两行后，注意 `.pk-search-box` 原来的 `flex: 1` 和 `.pk-top-right` 的 `margin-left: auto`（`:482`）要按方案重新指定（`.pk-top-right { margin-left: 0 }` 或让品牌字标 `margin-right: auto` 推开右侧按钮），否则 `.pk-top-right` 的 `margin-left: auto` 和搜索框 `order` 配合不当会导致第一行布局跑偏。
21. **AGPL `/source/` 改写的合规与脚本三坑**：
    - **坑 A：旧公网校验脚本 `hasFullHead` 断言**——`pickup-work/deploy-stage/verify_source_public.py:47-50` 断言页面必须含完整 HEAD，页面按用户要求不含 commit 后必须先改校验脚本再跑验收，别把 commit 塞回页面糊弄脚本。
    - **坑 B：一次性发布脚本里的硬编码哈希与轮次断言**——`publish_agpl_round4.sh` 里写死了 `EXPECTED_HEAD="90ceb176f…"`、grep `16da9f9` 和 `assert '第四轮' in bd.decode('utf-8')`。新一轮重打若直接抄第四轮旧脚本不改硬编码，会在第 16 行 `[ "$HEAD" = "$EXPECTED_HEAD" ]` 直接退出失败！写新发布脚本时 HEAD 一律从打包产物 `manifest.json` / `git rev-parse HEAD` 动态读取，不硬编码历史 commit。
    - **坑 C：AGPL §13 与许可证不能精简掉**——10 个源码包下载链接（或至少完整对应源码总包 + 补丁 + 许可证包等对应源码全部组件，本报告草案保留了全部 10 个链接最稳）、无需登录获取说明、AGPL-3.0 许可声明、上游 Folia 链接、`LICENSE` 与第三方 `LICENSE/NOTICE` 保留说明、第三方 LX 脚本不随源码分发的版权说明、构建说明文档链接，一个都不能删。`bodian-music-api@0.1.2` 实测许可证是 **AGPL-3.0**（不是简报里写的 MIT），写错成 MIT 属于虚假许可声明。
    - **坑 D：`/source/files/` 目录直达是 403**——服务器 nginx 对 `/source/files/` 没开 autoindex，原页那个「目录直达」链接点进去是 403，新文案里删掉它，只保留具体文件的直接下载链接和 `SHA256SUMS.txt`。
    - **坑 E：只改文案不换源码时无需重打 10 个包，但同批前端代码改了就必须全部按最新 HEAD 统一重打**——不能出现 `index.html` 或页面声称对应当前线上版本、包里 `SOURCE_COMMIT` 还是上一轮旧 commit 的情况（第四轮专门修过一次 10 包统一重打，这次避免再分裂）。所有包统一刷新 `SHA256SUMS.txt`、原子替换（先写 `.tmp` 再 `os.replace`）、保留修改前备份目录但绝不在公开网页里写备份路径。
22. **包内 `BUILD_AND_DEPLOY.md` 一致性断言**：`verify_source_public.py` 与 `verify_agpl_final_head.py` 都断言源码包根目录的 `BUILD_AND_DEPLOY.md` 与包内 `deploy/agpl/BUILD_AND_DEPLOY.md` **逐字节相等**（`rootBdEqualsTreeBd`）。如果实施时只改了仓库里 `deploy/agpl/BUILD_AND_DEPLOY.md` 而忘了把同一个文件同步放进所有 tar.gz 根目录，校验必挂——重打脚本要统一从同一份 `README` 源写入 tar 根目录和 `deploy/agpl/` 路径（仓库 `git archive` 本身含 `deploy/agpl/BUILD_AND_DEPLOY.md`，打包脚本往根目录再 add 同一份即可）。
23. **前端 dist 原子覆盖保持目录 inode 不变**：`/opt/folia/dist` 是目录 bind mount（`BUILD_AND_DEPLOY.md` 与第③条原页都提过），**不能 `rm -rf dist && mv 新目录 dist`**（inode 变了容器内挂载点还指着旧 inode，会造成容器内看不到新文件或空目录）——必须在 `/opt/folia/dist` 目录内操作：先 `rsync/cp` 新 `assets/`（带新 hash 不冲突）、再原子替换顶层文件、最后替换 `sw.js` 和 `index.html`；替换前先备份旧 dist 到 `/opt/folia/backup-pre-pickup-round5-<时间戳>`，上线后清理未被新 `index.html`/`sw.js` 引用的旧 hash 文件（用户 21:33 收尾要求清理旧 hash 资源，但保留回滚备份）。注意先确认没有新 `index.html` 引用旧 hash 资产后再删旧文件，避免线上瞬间白屏。
24. **SW（Service Worker）缓存导致验收浏览器拿到旧壳**：`sw.js` 和 `index.html` 在宝塔已配 `no-cache`（沿用既有配置），上线后用 Playwright 新起的全新 browser context（不带旧 profile 的 SW 存储）做验收，或先 `context.clearCookies()` / 检查 `navigator.serviceWorker.getRegistration()` 已激活新 `sw.js`；别让自动化探针连着旧 SW 缓存跑完一遍然后误判「我改了怎么没生效」。普通用户端 `sw.js` 的 workbox `skipWaiting/clientsClaim` 会在导航刷新后更新。
25. **git 提交纪律（实施轮才执行，本评估轮严禁）**：本评估轮**不 commit、不 push**。实施轮提交时只 `git add` 本任务实际修改的文件（`src/components/pickup/*`、`index.html`、`deploy/agpl/BUILD_AND_DEPLOY.md` 若更新、`deploy/pickup-acceptance/ROUND5_FEEDBACK_ASSESSMENT.md` 及实施验收报告/证据等本任务文件），**不要 `git add -A`** 误收本地探针或无关改动；**只推 fork `Piggya/folia-major` 的 `feat/pickup-shell`，绝不推上游**。记忆库 `02-Folia听歌站.md` 与 `总览.md` 本轮评估**只读不写**，统一由实施轮在上线完成后写入（防止多线覆盖）。任务收尾按用户 21:33 三要求：① 提交并只推 fork；② 记录齐全（验收报告、简报、记忆库与日志同步）；③ 清理垃圾（本地临时调试脚本与后台预览进程、服务器 `/tmp` 巡检临时文件、exited 容器残留、巡检日志按份数/天数轮转、dist 旧 hash 资源清理；保留回滚备份、`.js` 源脚本与正式证据）。
26. **测试口径别为了兼容旧脚本而留旧 UI**：本批用户明确要求删 `.pk-p-hint`、删虚线、改文案、弱化偏移按钮，因此第三轮/第四轮那些断言 `.pk-p-hint` 存在、`.pk-offset-trigger` 有 `.pk-pill-btn` 类、页面含「localStorage」字样、页面含 `同名同歌手` 的旧脚本必然会失败——**这是预期中的口径更新，不是产品回归**。实施验收报告里写清楚「旧断言差异清单（因第几轮用户新指令主动改变）」，不要把旧 UI 塞回去糊弄脚本；新验收脚本尽量用 `data-*` 属性断言（偏移按钮用 `[data-pk-offset-trigger="true"]` 而非 `.pk-pill-btn.pk-offset-trigger`，喜欢心形用 `[data-pk-offset-value]` 同理保留）。
27. **本批新增的 6 条高危「误伤 / 回退」红线（实施轮动 CSS 前先读，改完逐条回归）**：
   - **降字号不得误伤歌词四档档位 `0.85 / 1.0 / 1.15 / 1.3`**：Q7 只改 `.pk-im-seg-btn`（右侧选项按钮显示字）的 `font-size`，**严禁碰 `FONT_SCALE_STOPS`（`ImmersiveClassicPage.tsx:55-60`）、`lyricFontScale` prop、`pickupStore.ts:1905-1908` 的 `[0.85, 1.3]` 钳制与 `subtitleFontScale` 映射**；也不要把 `.pk-im-settings` 面板字号做成 `em` 相对歌词倍率——面板字号必须与 `lyricFontScale` 完全解耦。回归：依次点 `[data-pk-font-scale="0.85"]/[1]/[1.15]/[1.3]`，实测沉浸主歌词 px 仍按 0.85/1.0/1.15/1.3 倍缩放（1440 屏基准 72px → 61.2 / 72 / 82.8 / 93.6px）。
   - **隐藏控件时 `pointer-events: none` 只能加在按钮子容器、绝不能加在 `.pk-im-page` 根容器**：根容器是全屏唯一的 `pointermove/mousemove` 监听层，若给根容器或覆盖全屏的伪元素写 `pointer-events: none`，鼠标移动会穿透到下层播放页，沉浸层再也收不到事件、**唤不回来只能刷新**；隐藏一律用 `opacity: 0` + `visibility: hidden`（延迟 220ms 在淡出之后切，兼防误点与 Tab 聚焦），唤回事件挂在根容器冒泡阶段（`pointermove` + `mousemove` 都注册）；回归：隐藏后执行真实 `page.mouse.move` 与 `touch tap` 断言按钮 `visibility` 回 `visible`。
   - **删 `.pk-p-hint` 不得碰第三轮已验收的歌词滚轮浏览代码**：只删 `StandardPlayerPage.tsx:476` 那一行 JSX 与 `pickupTheme.css:894`、`:1084` 的 `.pk-p-hint` 规则；**`:222-271`（`wheel` 监听 `passive:false`、`manualOffsetRef`、2.6s 恢复跟随计时、`handleTouchStart/Move`）与 `:538` 的「回到当前行」`.pk-back-current` 按钮一行不动**；旧测试里断言 `.pk-p-hint` 存在的用例改为断言其不存在，并另写「滚轮滚动后 `.pk-back-current` 出现且可点回当前行」的功能断言。
   - **`/source/` 改写不得删 AGPL §13 必需声明**：10 个对应源码下载链接（`href="/source/files/..."` 原样保留）、无需登录即可获取说明、上游 Folia 链接、AGPL-3.0 许可声明、第三方 `LICENSE/NOTICE` 保留说明、`SOURCE_COMMIT` 包内文件、构建说明入口（`BUILD_AND_DEPLOY.md` + `npm ci && npm run build`）一项都不能少；`bodian-music-api` 必须按实测写 **AGPL-3.0**（不能按简报笔误写 MIT）；页面不得出现 `/source/files/` 那个 403 坏链接；同时同步改旧校验脚本 `verify_source_public.py` 的 `hasFullHead` 断言（不能为了过旧脚本把 commit 塞回页面）；回归：上线后公网逐个 GET 10 个文件 200 且非 HTML 回退页、sha256 与 `SHA256SUMS.txt` 10 行一致、页面 HTML 无版本/轮次/根因/服务器路径等禁词。
   - **改共享 CSS 变量 / 断点会波及桌面端已验收效果**：`--glass-dock-bg`（同时被 `.pk-im-entry` 用）、`--glass-sheen`（同时被卡片 `.pk-quick-card` 用）、`--glass-blur`/`--glass-sat`、`--mini-h`/`--tabbar-h`（被 `.pk-app-shell`、`.pk-agpl-line`、`.pk-queue-drawer` 的 `bottom` 公式引用）都**不要直接改全局 token**，只在 `.pk-bottombar` 自身规则里写覆盖值、只改 `.pk-bottombar::before` 的 Dock 专属 sheen；移动端改动全部包在 `@media (max-width: 767.98px)`（与现有断点一致，别用 `768px` 以免 768 平板误命中），横屏规则必须加 `and (pointer: coarse)` 防桌面窗口拉矮误触；桌面端 `:focus-visible` 焦点环、第四轮已验收的 Q1=A 分层玻璃、切歌过渡、歌词四档与对齐一律不动；回归：1440×900 暗/亮、1280×800、768×1024 对照 M13 清单逐项核对。
   - **Dock 更透后亮色封面下文字读不清（实测教训）**：只降 alpha 而不调次级字色时，亮色主题叠在暗色封面上歌手小字对比度会掉到 **2.16**（远低于 WCAG AA 4.5），**必须按 Q2=B 配套把亮色歌手/时间字由 `--text-3`（`#646b7a`）加深到 `#2f3440` 才能救回 5.02**；暗色主题配套把次级字提到 `#cfd4df` 后，暗封面歌手字由 4.4 升到 **9.6**、中灰背景由 2.37 升到 **3.81**。同时要如实接受物理取舍：暗色主题遇到大块纯白封面时白字主标题对比度约 2.4–2.5（任何不加底板的玻璃皆如此），上线后务必用深/浅两色真实封面滚到 Dock 下方各截一张图人工目检，若仍吃力只调 `background-color` 的 alpha 一个参数即可（2 分钟热修，不动架构）。

---

## 附录 · 本次评估的只读性声明

- **本轮只做只读评估**：未修改 `src/` 下任何产品代码、样式或类型；未修改 `deploy/` 下任何会被部署的文件（本报告文件 `deploy/pickup-acceptance/ROUND5_FEEDBACK_ASSESSMENT.md` 是本轮唯一新建的文件，且只新增该文件、不提交 git）；未修改 `index.html`、`vite.config.ts`、后端 `playback.mjs` 或任何脚本源文件。
- **未执行 `vite build` / `npm run build`**，未生成或覆盖任何 `dist` 产物；**未部署任何东西到线上**，未连接服务器执行写操作、未重启任何容器、未修改服务器 nginx/crontab 或配置；服务器上每日 05:30 的自动巡检 cron 完全未碰。
- **git 状态**：评估开始时仓库 `feat/pickup-shell` HEAD 为 `0fc4ccf00cff6c6ff6a6cccbc746fcaef990dabc`，`git status --short` 为空；本报告写完后再次核对，除本报告（未跟踪新文件）外工作区无其他改动，**本轮没有执行任何 `git add` / `git commit` / `git push`**。（评估轮结束、报告交付时仓库仍为上述状态；此后事项另派「第五轮前端改造」实施任务开工，仓库里随后出现的 `src/components/pickup/*` 修改与新增 `deploy/agpl/build_source_page.py` 等改动均来自该实施轮，**不是本次评估轮所为**，本次评估轮自始至终只新建并写入本报告这一个文件。）
- **记忆库只读**：`02-Folia听歌站.md`（本机记忆库目录）与 `总览.md` 本轮**只读取未写入**；报告交付前已重新校验两文件的 SHA256 与 `mtime`，与评估开始时记录的基线完全一致（基线 SHA256 分别记录于 `r5-eval/memory_baseline.json`：`02-Folia听歌站.md` = `b8ff7b1436528f229d03996dea541e837a51eeb71b8e7c2810df573cbd960b1e`，`总览.md` = `b96d65b118e150c4acca4586b455cd805bdef053eec2d2f9e55064d45c0e9333`）。
- **线上访问与隐私**：仅用真实浏览器（Playwright + Chrome，`--mute-audio`）以访客身份只读打开 `https://music.xyspace.asia` 与 `https://music.xyspace.asia/source/`（另对公开取流接口发过 1 次只读 POST 验证 VIP 曲真实解析状态、若干静态资源 GET/HEAD 统计预缓存大小），**未 mock 任何真实取流接口伪造成功、未登录任何账号、未扫码、未上传凭据**；所有探针脚本、JSON 数据和截图都放在本机非仓库目录 `C:\Users\<user>\trackferry-upgrade\pickup-work\r5-eval\`，报告与截图中**不包含用户姓名、账号 ID、昵称、扫码信息或任何个人凭据**（线上未登录状态下昵称位置显示的是通用「游」字默认头像）。

**证据目录汇总（本机路径）**：
- 报告文件：`C:\Users\<user>\trackferry-upgrade\folia-deploy\build\folia-major-69dc5296b825fa23b737b58f2e1673b5abe5a6fe\deploy\pickup-acceptance\ROUND5_FEEDBACK_ASSESSMENT.md`
- 截图与探针证据目录：`C:\Users\<user>\trackferry-upgrade\pickup-work\r5-eval\`
  - `shots\`（桌面 22 张：首访登录窗、明/暗首页、明/暗「我喜欢的音乐」空态虚线大框与有喜欢曲目对照、搜索页、我的页、播放页与偏移菜单、沉浸调节面板、沉浸 idle 变淡现状、`/source/` 上下段截图）
  - `shots-mobile\`（窄屏 95 张：390×844 / 360×800 / 430×932 明暗双主题的开场页、自动登录弹窗、首页、搜索聚焦、搜索结果、广场、榜单、我的、播放页叠字、列表抽屉、沉浸歌词与面板、歌手筛选、歌单详情、横屏，以及播放页歌词视口实测和沉浸逐词采样对照图）
  - `shots-dock-wcag\` 与 `shots-dock\`（Dock 各透明度/sheen/字色档位在纯白/中灰/暗色/彩色背景上的 A/B 合成对比图，最终拍板档位对应 `final-*` 文件）
  - 关键机读数据：`r5_probe_out.json`、`r5_font_rootcause.json`、`r5_mobile_probe_out.json`、`r5_mobile_supp_out.json`、`artist_album_mobile.json`、`diag_imm_pos.json`、`credits_rhythm.json`、`dock_final_tiers.json`、`source_live.html`、`source_live_text.txt`、`verified_lines.txt`。
