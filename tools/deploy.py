#!/usr/bin/env python3
"""部署守卫：wrangler 发布前校验暂存区存在、且不比任何源文件旧。

防：跳过构建直接发布会发出缺文件或过期内容的包（宁报错不发坏包）。
部署契约：主站 build/cloudflare-site/，音频站 build/cloudflare-audio/，
两者都由 build_cloudflare_site.py 从 apps/ 装配。

    python -I tools/deploy.py            # 校验后部署两个站
    python -I tools/deploy.py --site    # 只部署主站
    python -I tools/deploy.py --audio   # 只部署音频站
"""

from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "build" / "cloudflare-site"
AUDIO = ROOT / "build" / "cloudflare-audio"

# 参与新鲜度比较的源：应用目录里的源文件（音频产物已移出 Git，
# 但它们也由内容生成，源内容变了就必须重新构建）。
SOURCE_DIRS = (
    ROOT / "apps",
    ROOT / "content",
)


def newest_mtime(paths: list[Path]) -> float:
    newest = 0.0
    for path in paths:
        if path.is_file():
            newest = max(newest, path.stat().st_mtime)
    return newest


def stale_reason(target: Path) -> str | None:
    """暂存区比任何源文件都旧时返回原因，否则 None。

    主站以 index.html 判定存在；音频站没有首页，以 audio/ 树判定。
    """
    if target == AUDIO:
        if not (target / "audio").is_dir():
            return f"{target} 不存在：先运行 tools/build_cloudflare_site.py"
    elif not (target / "index.html").is_file():
        return f"{target} 不存在：先运行 tools/build_cloudflare_site.py"
    tree_newest = newest_mtime(p for p in target.rglob("*")
                               if p.is_file())
    sources = []
    for src in SOURCE_DIRS:
        if src.is_dir():
            sources.extend(src.rglob("*"))
    src_newest = newest_mtime(sources)
    if src_newest > tree_newest + 1:
        return (f"源文件比 {target.name} 新（源 {datetime.fromtimestamp(src_newest):%F %T}"
                f" > 树 {datetime.fromtimestamp(tree_newest):%F %T}）："
                f"先运行 tools/build_all.py")
    return None


def deploy(target: Path, project: str) -> None:
    reason = stale_reason(target)
    if reason:
        print(f"FAIL  {reason}")
        sys.exit(1)
    npx = shutil.which("npx") or shutil.which("npx.cmd")
    if not npx:
        print("FAIL  找不到 npx：先装 Node.js，再重开终端。")
        sys.exit(1)
    print(f"部署 {project} ← {target}")
    subprocess.run(
        [npx, "--yes", "wrangler", "pages", "deploy",
         str(target), "--project-name", project, "--branch", "main"],
        check=True)


def main() -> int:
    ap = argparse.ArgumentParser(description="带守卫的 Cloudflare 部署")
    ap.add_argument("--site", action="store_true", help="只部署主站")
    ap.add_argument("--audio", action="store_true", help="只部署音频站")
    args = ap.parse_args()
    if not (args.site or args.audio):
        args.site = args.audio = True
    if args.site:
        deploy(SITE, "npesl")
    if args.audio:
        deploy(AUDIO, "npesl-audio")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
