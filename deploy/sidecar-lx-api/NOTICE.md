# Folia LX 音源聚合 sidecar（lx-api）说明

本目录是 Folia 听歌站（https://music.xyspace.asia）自部署的「洛雪（LX Music）自定义源脚本聚合通道」服务端胶水代码，随 Folia 以 **AGPL-3.0** 许可提供。

## 文件

| 文件 | 作用 |
| --- | --- |
| `server.mjs` | HTTP 服务：`/healthz` `/stats` `/search` `/song` `/audio` `/stream` `/lyric` `/cover` `/login/status` `/_folia/web.mjs` |
| `web.mjs` | Folia 外部网页音源模块（协议 v1），只向界面注册一个音源 `lx`（显示名「免费通道」） |
| `lib/runtime.mjs` | 洛雪运行时模拟层：每个第三方脚本一个独立 `vm` context，仅暴露 `lx` 契约所需对象 |
| `lib/guard.mjs` | 出站请求防护：只允许 http/https 的 80/443 端口，DNS 解析后拒绝回环/私网/链路本地/云元数据/CGNAT 地址，重定向逐跳复检，响应体上限 6 MiB |
| `lib/racer.mjs` | 按 `platform-best-order.json` 对同一 `(平台, 歌曲)` 并发竞速取流（含本家 ID 直取与竞速时间预算），返回的 URL 必须经 Range 校验（HTTP 200/206、非 HTML/JSON、音频魔数、体积合理）才算可播 |
| `lib/process-guard.mjs` | 进程级异常兜底护栏：捕获沙箱脚本未处理的 Promise rejection / 异常并做脱敏与限频日志，避免单个脚本异常导致服务进程退出 |
| `runtime-disabled-scripts.json` | 临时移出 `platform-best-order.json` 竞速位的脚本名单及原因（脚本文件与 `scripts-manifest.json` 原样保留） |
| `lib/mapping.mjs` | 把「歌名 + 歌手」映射到各平台本家 ID（酷我 / 酷狗 / 咪咕 / 网易云公开搜索；QQ 匿名搜索常被上游 2001 拒绝，失败如实跳过） |
| `lib/core.mjs` | 带超时取数、限速闸门、熔断器、TTL 缓存、标题/歌手归一化 |
| `platform-best-order.json` | 按平台的候选脚本顺序（`platformBestOrder` 字段记录各平台参与竞速的脚本顺序与实测耗时） |
| `scripts-manifest.json` | 接入的 23 个第三方脚本清单（原文件名、sha256、版本、作者、实测可播平台、来源说明）——**仅清单，不分发脚本本体** |

## 第三方 LX 脚本的合规与安全处理

- `scripts/` 目录下的 23 个 `.js` 是第三方作者发布的洛雪自定义源脚本，**不是本项目的自有源码**，不随本源码包分发，也不属于 Folia 修改版的一部分。
- 部署者在服务器 `/opt/folia/lx-api/scripts/` 按 `scripts-manifest.json` 列出的 sha256 校验后放置这些脚本；它们仅作为「调用第三方公开接口的胶水」在服务端最小权限沙箱内被调用，不向浏览器分发、不进入前端产物。
- 每个脚本在独立的 `node:vm` 上下文中运行，上下文以 `codeGeneration: { strings: false, wasm: false }` 创建，容器进程以 `--disallow-code-generation-from-strings` 启动；脚本**拿不到** `fetch` / `XMLHttpRequest` / `WebSocket` / `process` / `require` / `import`。
- 脚本的一切出站请求只能经 `lx.request` → `lib/guard.mjs`：仅 http/https 的 80/443 端口；拒绝 localhost / `.local` / `.internal` 等主机名；DNS 解析结果只要有一个落在回环（127/8、::1）、私网（10/8、172.16/12、192.168/16）、链路本地/云元数据（169.254/16、fe80::/10）、CGNAT（100.64/10）或保留段即拒绝；重定向最多 5 跳且每跳重新校验；响应体上限 6 MiB；请求超时 15 秒。
- 容器侧：`read_only: true`、`tmpfs /tmp`、`no-new-privileges:true`、`USER node`、`mem_limit 96m / memswap_limit 192m`、不映射任何宿主机端口、只加入 `folia-internal` 与 `folia-egress` 两个网络。
- 只调用公开、免登录的第三方接口，不破解会员校验，不写入任何个人账号 Cookie；VIP / 无版权曲目取流失败时如实返回 `subscription-required`（前端提示「需会员」），不拿别家翻唱或 Live 版本顶替。

## 修改记录（相对上一版本）

- 新增 `lx-api` 侧车（本目录全部文件），接入 Folia `FOLIA_EXTRA_SOURCES` 的 `lx=http://lx-api:3000`，与公共聚合（`neteaseapi.gksm.store`）通道并列；补充进程护栏 `lib/process-guard.mjs`、停用名单 `runtime-disabled-scripts.json`、本家 ID 直取与时长门槛匹配。

## 许可证

AGPL-3.0（与 Folia 相同）。本目录不包含任何第三方 LX 脚本本体；第三方脚本的版权归各自作者所有，使用风险由部署者自行承担。
