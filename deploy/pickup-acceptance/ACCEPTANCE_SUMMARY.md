# 拾音 PickUp 外网最终验收摘要（2026-12-25）

- 站点：https://music.xyspace.asia
- 验收环境：外网真实浏览器（HeadlessChrome / Playwright，1440×900），不 mock 接口
- 机读报告：`acceptance-report.json`（同目录）；截图与原始输出保存在本地 `pickup-work/evidence/online/final/`

## 1. sw.js precache 与静态资源
- 线上 `sw.js` 与本地 `dist/sw.js` SHA256 一致（`6B440EEE…`，7964 B，Last-Modified 12:11:25 GMT）
- `precacheAndRoute` 120 条（`revision:` 120 = `{url:` 120），逐条 GET 120/120 返回 200
- `index.html` 引用 `assets/main-DSY_qS3_.js`（200、`public, max-age=31536000, immutable`、34558 B）且在 precache 内；3 个 `/assets` 引用 0 个 404

## 2. 多平台真实出声（currentTime 递增、readyState=4、无 error）
| 平台/曲目 | 取流分支 | currentTime 采样（s） | readyState | 流响应 |
|---|---|---|---|---|
| 网易云《刀马旦》（李玟/周杰伦）→ 免费竞速切 QQ | qq-public | 2.383 → 3.914 → 5.433 → 7.064 → 8.581 → 10.104 | 全 4 | 206 `bytes 0-3085128/3085129` `audio/mpeg` |
| QQ《晴天》（01:56） | qq-public | 2.052 → 3.582 → 5.103 → 6.638 → 8.243 → 9.813 | 全 4 | 206 `bytes 0-1862180/1862181` `audio/mpeg` |
| 酷狗《海阔天空》（03:48） | 酷狗源 → 切网易云 | 2.435 → 4.003 → 5.613 → 7.131 → 8.673 → 10.194 | 全 4 | 206 `bytes 0-12995597/12995598` `audio/mpeg` |
| 网易云原生《起风了》 | 切 QQ（qq-public） | 2.412 → 3.982 → 5.592 → 7.155 → 8.681 → 10.233 | 全 4 | 206 `bytes 0-5215075/5215076` `audio/mpeg` |

- 播放页与 classic 沉浸歌词层均激活（`mode=classic`、品牌标签「拾音 · 沉浸歌词」）
- Dock 播放态：播放按钮图标 `#pk-i-pause`，暂停切 `#pk-i-play`，恢复播放回 `#pk-i-pause`；播放行带 `pk-st-row playing`

## 3. VIP 提示（不换歌）
- 搜索《海阔天空 Beyond》点击网易云 VIP 行：`[data-pk-vip-visible="1"]`，文案「VIP 会员曲 · 当前暂无完整播放权益 … 不会自动换歌、也不会用翻唱或 Live 版本顶替 … 登录 网易云音乐听完整版」
- `audioSrc=""`、`paused=true`、无「已切换来源」提示、dock 标题保持该曲并带 VIP 标

## 4. 搜索去重与来源标签
- 搜索「晴天 周杰伦」60 行、4 个来源标签（网易云 / QQ音乐 / 酷狗 / 波点）与 4 个平台 chips
- UI 同「歌名+歌手+时长」重复 0；`sameTrackVersion` 两两判定 4 个关键词合计 0 违规
- UI 无「公共聚合 / 兜底 / gksm / anonymous / 匿名源」字样

## 5. 未登录内容归属
- 首页 `data-pk-home-source="netease"`（推荐 12 卡、榜单 3 卡、新歌热歌 15 行）；广场 24 卡；排行榜 81 卡
- 后端未登录时 `homePayload/explorePayload/chartsPayload` 只走网易云公共接口；登录后切平台原生接口，空栏整栏回退

## 6. 波点按浏览器隔离
- 两个独立浏览器 Profile 各自写入的 canary 凭据互不可见；A 退出登录不影响 B
- `/api/pickup/auth/status` 携带 `X-Pickup-Bodian` 请求头、URL 不含 `?cookie=`/`?token=`
- 无会话头 `/bodian/login/status` 返回 `{"linked":false}`（服务端无共享会话回退）
- A/B 扫码句柄 key 与二维码图各自独立
- 真实账号扫码登录需用户本人手机完成，未实测

## 7. 旧 Folia 界面不回归
- `?legacy=1`：`#pickupStage` 不渲染、旧 AGPL 提示条可见、4 个外部 `web.mjs` 正常加载、`/netease/login/status` 200、无 JS 报错

## 8. 凭据与日志
- 8 个容器日志 unredacted 命中 0；全盘 docker json-log 扫描命中 0
- `/opt/folia/pickup-empty-state/` 与 `folia_bodian-api-state` 卷均为空、无 `session.json`
- 实时注入测试 `cookie=<redacted>` 生效且假 token 0 出现；gateway 日志 `cookie=` 计数 0

## 9. AGPL /source/
- `/source/` 200（17038 B）；10 个源码文件全部 HTTP 200 且 SHA256 与 `SHA256SUMS.txt` 匹配
- `frontend-source.tar.gz` 为 `git archive 4dafad9`（6425 项、无 node_modules/dist），`frontend-changes.patch` 为 `ec8b699..4dafad9`（46 文件）

## 备注
- 报告中出现的 `PROFILE_A_ISOLATION_CANARY_*` 为测试用假值，非真实凭据。
