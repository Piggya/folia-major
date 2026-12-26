#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成 /source/ 公开 AGPL 源码页（本地工具，仅供本轮在本地生成静态页面）。

用途
----
把「改写后的 /source/ 页面文案全文草案」（见
deploy/pickup-acceptance/ROUND5_FEEDBACK_ASSESSMENT.md 第 ③ 节第 ④ 小节）
实现成一个受版本控制的生成脚本：读取放有 10 个源码包与 SHA256SUMS.txt 的目录，
输出一份自包含的单文件 HTML（内联 CSS，无外部字体/脚本/CDN 依赖），供 nginx
以静态文件方式提供（线上地址 https://music.xyspace.asia/source/ ）。

为什么保留这些内容（AGPL-3.0 §13）
----------------------------------
上游 Folia 以 GNU Affero General Public License v3.0（AGPL-3.0）授权。依据
AGPL-3.0 第 13 条：以网络对外提供服务时，必须向与该修改版交互的用户提供
「修改版对应的完整源码」。因此本页必须保留：修改版对应源码的下载入口
（10 个链接 + SHA256SUMS.txt 校验清单）、无需登录/无需注册的说明、上游 Folia
出处与链接、AGPL-3.0 许可证声明、第三方组件（bodian-music-api、洛雪自定义源
脚本）的 LICENSE/NOTICE 与版权归属说明、以及构建修改版所需的说明入口
（BUILD_AND_DEPLOY.md 与基本前端构建命令）。

不透露版本 / 提交 / 修改过程
----------------------------
公开页只描述「这是基于 Folia 的二次开发、做了哪几类改动、音源来自第三方聚合
音源、源码怎么拿怎么构建」，不描述「哪个版本有什么问题、我改了什么 bug、第几
轮反馈」。因此页面内容里禁止出现：版本号（v0.8.3 等）、基线或提交哈希、轮次
措辞（第三轮/第四轮/第五轮）、问题与修复措辞（根因/修复）、服务器内部路径
（/opt/folia、/www/wwwroot）、容器与运维命令（docker exec 等）、以及任何用户
姓名 / 账号 / 昵称 / 扫码信息。精确的打包对应版本标识只保留在源码包根目录的
SOURCE_COMMIT 文件与 SHA256SUMS.txt 中，不出现在页面上。
`--check` 会对生成的 HTML 强制执行这份禁用清单。

怎么运行
--------
    # 生成页面（输出目录完全由调用方指定，脚本不会写到别处、不会联网）
    python deploy/agpl/build_source_page.py \
        --source-dir <含 10 个源码包与 SHA256SUMS.txt 的目录> \
        --out <输出目录>/index.html

    # 只做合规校验，不落盘（任一禁用词 / 缺少下载链接即以非 0 退出）
    python deploy/agpl/build_source_page.py \
        --source-dir <同上> --check

可选 `--base-url` 指定下载链接前缀（默认 /source/files）。脚本输出是确定性的：
同一份输入重复运行得到逐字节相同的 HTML（页面内不含时间戳）。
"""

from __future__ import annotations

import argparse
import html
import os
import sys
from pathlib import Path
from urllib.parse import quote

# ---------------------------------------------------------------------------
# 常量
# ---------------------------------------------------------------------------

SITE_URL = "https://music.xyspace.asia"
SOURCE_PAGE_URL = "https://music.xyspace.asia/source/"
UPSTREAM_URL = "https://github.com/chthollyphile/folia-major"

SUMS_FILENAME = "SHA256SUMS.txt"
DEFAULT_BASE_URL = "/source/files"

#: 10 个下载文件及其（已获批准的）卡片描述，顺序与文案草案一致。
DOWNLOADS: tuple[tuple[str, str], ...] = (
    (
        "frontend-source.tar.gz",
        "前端完整对应源码（含二次开发界面、播放与歌词适配、同源接口代码与部署脚本），"
        "不含 node_modules 与构建产物 dist。",
    ),
    (
        "frontend-changes.patch",
        "相对 Folia 上游基线的统一代码补丁（含前端与服务端改动，可用 git apply 应用）。",
    ),
    (
        "backend-pickup-source.tar.gz",
        "本站同源后端接口与部署辅助脚本源码（与线上运行的服务端代码对应）。",
    ),
    (
        "sidecar-bodian.tar.gz",
        "波点音源接入服务源码与构建配置，附其依赖 bodian-music-api 的 LICENSE 与 NOTICE。",
    ),
    (
        "sidecar-anonymous.tar.gz",
        "第三方聚合音源接入服务源码与构建配置。",
    ),
    (
        "sidecar-lx-api.tar.gz",
        "洛雪自定义源接入胶水代码、NOTICE.md 与第三方脚本哈希清单 scripts-manifest.json"
        "（不含第三方脚本本体）。",
    ),
    (
        "compose-overrides.tar.gz",
        "服务编排配置（Docker Compose 文件），已移除 .env 与密钥。",
    ),
    (
        "licenses-and-notices.tar.gz",
        "第三方组件许可证与版权声明合集（LICENSE、NOTICE 与脚本清单），以及构建与部署说明。",
    ),
    (
        "third-party-bodian-music-api.tar.gz",
        "第三方依赖 bodian-music-api 原样分发的源码包、LICENSE 与 NOTICE（AGPL-3.0）。",
    ),
    (
        "BUILD_AND_DEPLOY.md",
        "构建与部署说明文档（Markdown 格式，同时附于各源码压缩包根目录）。",
    ),
)

#: 页面内容中禁止出现的版本 / 过程 / 内部环境痕迹。
FORBIDDEN_TOKENS: tuple[str, ...] = (
    "第三轮",
    "第四轮",
    "第五轮",
    "根因",
    "修复",
    "v0.8.3",
    "/opt/folia",
    "/www/wwwroot",
    "docker exec",
)

#: 「主要改动概述」条目（仅描述改动分类，不含过程与版本）。
CHANGE_SUMMARY: tuple[str, ...] = (
    "界面与交互：重做为常规在线音乐播放器界面，包括首页内容、歌单广场、排行榜、"
    "搜索（支持歌曲、歌手、专辑、歌单）、音乐库与收藏、底部悬浮播放栏、普通播放页"
    "与沉浸歌词全屏切换。",
    "视觉与主题：采用液态玻璃风格与浅色 / 深色双主题，重绘品牌图标、网站标题与"
    "首屏品牌开场画面，界面配色以黑白灰为主并跟随封面色调。",
    "播放与歌词：接入同源音频流播放与逐词歌词同步，支持切歌平滑过渡与预加载、"
    "歌词滚轮浏览、歌词时间偏移微调、沉浸歌词常用参数调节（对齐、字号、字体等）与"
    "来源跳转。",
    "账号与数据：支持平台账号扫码登录与本机浏览器内保存登录状态，支持歌单同步与"
    "收藏；服务端日志对登录凭据字段做脱敏处理，不持久化保存用户登录凭据。",
    "音源说明：音频播放使用第三方聚合音源。",
)

#: 「许可证与版权声明」条目。
LICENSE_ITEMS: tuple[str, ...] = (
    "Folia 上游以 GNU Affero General Public License v3.0（AGPL-3.0）授权；本站基于 "
    "Folia 的修改版（含前端、服务端接入代码、音源接入胶水与部署编排脚本）同样以 "
    "AGPL-3.0 授权。上游根目录 LICENSE 全文随 frontend-source.tar.gz 原样保留，"
    "未删除或修改任何上游许可证声明。",
    "依据 AGPL-3.0 第 13 条，所有通过网络与修改版交互的用户均可通过本页面"
    f"（{SOURCE_PAGE_URL}）获得当前运行的修改版对应源码；包内根目录的 SOURCE_COMMIT "
    "文件记录了打包对应的源码版本标识。",
    "第三方组件许可：bodian-music-api（来源 Mintcolour/folia-major）以 AGPL-3.0 授权，"
    "其 LICENSE 与 NOTICE 随波点源码包、third-party-bodian-music-api.tar.gz 与 "
    "licenses-and-notices.tar.gz 原样分发。",
    "第三方自定义源脚本：洛雪自定义源脚本由各第三方作者发布并保留其各自权利"
    "（名称、版本、作者与 sha256 记录于 scripts-manifest.json）。这些脚本不属于 "
    "Folia 或其修改版的组成部分，本页仅提供其哈希与来源清单供核验，不分发脚本本体。",
)

PAGE_TEMPLATE = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="index,follow">
<title>拾音 PickUp — 基于 Folia 二次开发的源码与许可说明</title>
<style>
  :root {
    color-scheme: light dark;
    --bg: #ffffff;
    --fg: #17181a;
    --muted: #5b6068;
    --line: #e3e5e9;
    --soft: #f5f6f8;
    --code-bg: #f0f1f4;
  }
  @media (prefers-color-scheme: dark) {
    :root {
      --bg: #0d0e10;
      --fg: #e9eaec;
      --muted: #9aa1a9;
      --line: #26282d;
      --soft: #16181b;
      --code-bg: #1a1c20;
    }
  }
  * { box-sizing: border-box; }
  html { -webkit-text-size-adjust: 100%; }
  body {
    margin: 0;
    background: var(--bg);
    color: var(--fg);
    font: 15px/1.78 system-ui, -apple-system, "Segoe UI", "PingFang SC",
      "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  }
  main { max-width: 940px; margin: 0 auto; padding: 36px 20px 72px; }
  h1 { font-size: clamp(20px, 3.4vw, 26px); line-height: 1.4; margin: 0 0 10px; font-weight: 650; }
  h2 {
    font-size: 17px; margin: 38px 0 10px; font-weight: 650;
    border-bottom: 1px solid var(--line); padding-bottom: 7px;
  }
  p { margin: 8px 0; }
  .sub { color: var(--muted); margin: 0 0 8px; }
  a { color: inherit; text-underline-offset: 3px; }
  a:hover { text-decoration-thickness: 2px; }
  code {
    background: var(--code-bg); border-radius: 5px; padding: 1px 6px;
    font-family: ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", monospace;
    font-size: 13px; word-break: break-all;
  }
  ul { margin: 6px 0 6px; padding-left: 22px; }
  li { margin: 6px 0; }
  .files { margin-top: 12px; }
  .files a {
    display: block; padding: 12px 14px; margin: 8px 0;
    border: 1px solid var(--line); border-radius: 10px;
    text-decoration: none; background: var(--soft);
  }
  .files a:hover { border-color: var(--muted); }
  .files strong { display: block; font-weight: 620; word-break: break-all; }
  .files small { display: block; margin-top: 4px; color: var(--muted); }
  .files small.code-line { font-size: 12.5px; }
  .files small code { font-size: 11px; }
  .table-wrap { overflow-x: auto; -webkit-overflow-scrolling: touch; margin: 10px 0 6px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; min-width: 460px; }
  th, td {
    text-align: left; padding: 8px 10px; border-bottom: 1px solid var(--line);
    vertical-align: top; word-break: break-word;
  }
  th { font-weight: 620; white-space: nowrap; }
  td.num { text-align: right; white-space: nowrap; }
  td.sha code { font-size: 11px; }
  footer {
    margin-top: 46px; padding-top: 14px; border-top: 1px solid var(--line);
    color: var(--muted); font-size: 12.5px;
  }
  @media (max-width: 520px) {
    main { padding: 24px 16px 56px; }
    h2 { margin-top: 30px; }
    .files a { padding: 10px 12px; }
  }
</style>
</head>
<body>
<main>
  <h1>拾音 PickUp — 基于 Folia 二次开发</h1>
  <p class="sub">
    本站（<a href="https://music.xyspace.asia">https://music.xyspace.asia</a>）是在开源音乐播放器
    Folia 基础上进行二次开发的在线音乐站点。
    Folia 上游项目：<a href="https://github.com/chthollyphile/folia-major" rel="noopener noreferrer">https://github.com/chthollyphile/folia-major</a>
    （采用 GNU Affero General Public License v3.0，即 AGPL-3.0 授权）。
    根据 AGPL-3.0 第 13 条，凡通过网络与本修改版交互的用户，均可通过本页面免费获取当前线上运行的修改版完整对应源码，无需登录、无需注册。
    页面提供完整对应源码压缩包、统一补丁文件与 SHA-256 校验清单。
  </p>

  <h2>一、修改版源码下载</h2>
  <p>以下为本站当前运行版本的完整对应源码与补丁文件，可全部下载核对；SHA-256 校验值见页面底部清单及 SHA256SUMS.txt。</p>
  <div class="files">
@@CARDS@@  </div>

  <h2>二、主要改动概述</h2>
  <p>在保留 Folia 经典动态歌词渲染核心的基础上，本站主要做了以下二次开发：</p>
  <ul>
@@SUMMARY@@  </ul>

  <h2>三、文件 SHA-256 校验</h2>
  <p>也可直接下载 <a href="@@SUMS_LINK@@">SHA256SUMS.txt</a> 校验文件完整性。</p>
  <div class="table-wrap">
  <table>
    <tr><th>文件名</th><th>字节数</th><th>SHA-256</th></tr>
@@TABLE_ROWS@@  </table>
  </div>

  <h2>四、自行构建</h2>
  <p>完整构建与运行说明见 <a href="@@BUILD_LINK@@">BUILD_AND_DEPLOY.md</a>（已放入每个源码包根目录）。基本前端构建步骤：解压 frontend-source.tar.gz 后，在 Node.js 20 或更高版本环境下执行 <code>npm ci &amp;&amp; npm run build</code>。</p>

  <h2>五、许可证与版权声明</h2>
  <ul>
@@LICENSE@@  </ul>

  <footer>
    <p>拾音 PickUp · 基于 Folia（AGPL-3.0）二次开发 · 修改版源码获取：https://music.xyspace.asia/source/</p>
  </footer>
</main>
</body>
</html>
"""


# ---------------------------------------------------------------------------
# 工具函数
# ---------------------------------------------------------------------------


def e(value: object) -> str:
    """HTML 文本转义。"""
    return html.escape(str(value), quote=True)


def parse_sha256sums(path: Path) -> list[tuple[str, str]]:
    """解析标准 sha256sum 输出，返回 [(文件名, sha256 小写)]，保持文件内顺序。

    兼容两种分隔符：``<hex>  <name>``（文本模式，两空格）与 ``<hex> *<name>``（二进制模式）。
    """
    entries: list[tuple[str, str]] = []
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        parts = line.split(None, 1)
        if len(parts) != 2:
            continue
        digest, name = parts[0], parts[1].strip()
        if name.startswith("*"):
            name = name[1:]
        if len(digest) != 64 or any(c not in "0123456789abcdefABCDEF" for c in digest):
            continue
        entries.append((name, digest.lower()))
    return entries


def file_size(source_dir: Path, name: str) -> int | None:
    """取实际文件字节数；文件缺失返回 None。"""
    try:
        return os.path.getsize(source_dir / name)
    except OSError:
        return None


def fmt_size(size: int | None) -> str:
    """人类可读大小；缺失时用破折号占位。"""
    if size is None:
        return "—"
    if size >= 1024 * 1024:
        return f"{size / 1024 / 1024:.2f} MiB"
    return f"{size / 1024:.1f} KiB"


def file_href(base_url: str, name: str) -> str:
    """拼接下载链接（文件名做 URL 转义）。"""
    return f"{base_url}/{quote(name, safe='')}"


# ---------------------------------------------------------------------------
# 渲染
# ---------------------------------------------------------------------------


def render_page(source_dir: Path, sums: list[tuple[str, str]], base_url: str) -> tuple[str, list[str]]:
    """生成完整页面 HTML；同时返回缺失文件列表（不在目录中或未登记校验值）。"""
    sum_map = {name: digest for name, digest in sums}

    cards: list[str] = []
    missing: list[str] = []
    for name, desc in DOWNLOADS:
        digest = sum_map.get(name)
        size = file_size(source_dir, name)
        if digest is None or size is None:
            missing.append(name)
        sha_text = f"{digest[:16]}…" if digest else "—"
        size_text = fmt_size(size)
        cards.append(
            f'    <a href="{e(file_href(base_url, name))}" download>'
            f"<strong>{e(name)}</strong>"
            f"<small>{e(desc)}</small>"
            f'<small class="code-line">大小 {e(size_text)} · sha256 <code>{e(sha_text)}</code></small>'
            f"</a>"
        )

    rows: list[str] = []
    for name, digest in sums:
        size = file_size(source_dir, name)
        size_cell = f"{size:,}" if size is not None else "—"
        rows.append(
            f"    <tr><td><code>{e(name)}</code></td>"
            f'<td class="num">{e(size_cell)}</td>'
            f'<td class="sha"><code>{e(digest)}</code></td></tr>'
        )

    summary = [f"    <li>{e(item)}</li>" for item in CHANGE_SUMMARY]
    license_items = [f"    <li>{e(item)}</li>" for item in LICENSE_ITEMS]

    page = (
        PAGE_TEMPLATE.replace("@@CARDS@@", "\n".join(cards))
        .replace("@@SUMMARY@@", "\n".join(summary))
        .replace("@@TABLE_ROWS@@", "\n".join(rows))
        .replace("@@LICENSE@@", "\n".join(license_items))
        .replace("@@SUMS_LINK@@", e(file_href(base_url, SUMS_FILENAME)))
        .replace("@@BUILD_LINK@@", e(file_href(base_url, "BUILD_AND_DEPLOY.md")))
    )
    return page, missing


def validate(page: str, base_url: str) -> list[str]:
    """校验生成的页面：禁用词 / 必需下载链接 / 禁止的目录直达链接。"""
    problems: list[str] = []

    for token in FORBIDDEN_TOKENS:
        if token in page:
            problems.append(f"页面包含禁用内容：{token!r}")

    for name, _desc in DOWNLOADS:
        href = e(file_href(base_url, name))
        if f'href="{href}"' not in page:
            problems.append(f"缺少下载链接：{href}")

    sums_href = e(file_href(base_url, SUMS_FILENAME))
    if f'href="{sums_href}"' not in page:
        problems.append(f"缺少校验清单链接：{sums_href}")

    # 目录直达链接线上返回 403，禁止出现。
    for bad in (f'href="{e(base_url)}/"', f'href="{e(base_url)}"'):
        if bad in page:
            problems.append(f"页面包含失效的目录直达链接：{bad}")

    return problems


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="生成 /source/ 公开 AGPL 源码页 HTML（本地工具，不联网、不写调用方目录以外）。"
    )
    parser.add_argument(
        "--source-dir",
        required=True,
        help="包含 10 个源码包与 SHA256SUMS.txt 的目录",
    )
    parser.add_argument(
        "--out",
        help="输出的 index.html 路径（--check 模式下不需要）",
    )
    parser.add_argument(
        "--base-url",
        default=DEFAULT_BASE_URL,
        help=f"下载链接前缀（默认 {DEFAULT_BASE_URL}）",
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="只做合规校验（禁用词 + 10 个下载链接 + SHA256SUMS.txt 链接），不写出文件",
    )
    args = parser.parse_args(argv)

    source_dir = Path(args.source_dir).expanduser()
    sums_path = source_dir / SUMS_FILENAME
    if not sums_path.is_file():
        print(f"[错误] 未找到校验清单：{sums_path}", file=sys.stderr)
        return 2

    base_url = "/" + args.base_url.strip().strip("/")
    if base_url == "/":
        base_url = DEFAULT_BASE_URL

    sums = parse_sha256sums(sums_path)
    if not sums:
        print(f"[错误] 校验清单为空或格式无法识别：{sums_path}", file=sys.stderr)
        return 2

    page, missing = render_page(source_dir, sums, base_url)
    problems = validate(page, base_url)

    if args.check:
        print(f"校验模式：source-dir={source_dir}")
        print(f"  下载卡片数：{len(DOWNLOADS)}")
        print(f"  校验清单条目：{len(sums)}")
        if missing:
            print("  缺失文件：")
            for name in missing:
                print(f"    - {name}")
        else:
            print("  缺失文件：无")
        if problems:
            print(f"  校验未通过，共 {len(problems)} 项：")
            for item in problems:
                print(f"    - {item}")
            return 1
        print("  校验通过：无禁用内容，10 个下载链接与 SHA256SUMS.txt 链接齐全。")
        return 0

    if not args.out:
        print("[错误] 缺少 --out（仅 --check 模式可以不指定）", file=sys.stderr)
        return 2

    if problems:
        print("[错误] 生成结果未通过合规校验，已中止写出：", file=sys.stderr)
        for item in problems:
            print(f"  - {item}", file=sys.stderr)
        return 1

    out_path = Path(args.out).expanduser()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with open(out_path, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(page)

    print(f"已写出：{out_path}")
    print(f"  下载卡片数：{len(DOWNLOADS)}")
    print(f"  校验清单条目：{len(sums)}")
    if missing:
        print("  缺失文件：")
        for name in missing:
            print(f"    - {name}")
    else:
        print("  缺失文件：无")
    return 0


if __name__ == "__main__":
    sys.exit(main())
