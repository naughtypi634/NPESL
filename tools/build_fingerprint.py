#!/usr/bin/env python3
"""内容指纹：判断一个应用的输入是否变化，没变就跳过重建。

    python -I tools/build_fingerprint.py            # 打印全部应用的指纹 JSON
    python -I tools/build_fingerprint.py collocation

指纹 = sha256(全部输入文件的 (相对路径, 文件 sha256) 排序序列)。
输入范围按应用声明（见 APP_INPUTS），包含：内容源、源码脚本、
模板，以及上游应用的产物文件名集合（产物内容变了名字集合也会变，
所以上游重建后下游必然失效）。

build/fingerprints/<app>.json 存上次成功构建时的指纹；一致即 SKIP。
指纹文件本身不进 Git（build/ 已整体 gitignore）。
"""

from __future__ import annotations

import hashlib
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from paths import (BUILD, COLLOCATION_APP, COLLOCATION_CONTENT, CONVERSATION_APP,
                   CONVERSATION_CONTENT, DATA_VIZ_APP, DATA_VIZ_CONTENT, DRILL_APP,
                   DRILL_CONTENT, IPA_APP, PHENOMENA_APP, PHONICS_APP,
                   ROOT, TRAVEL_APP, TRAVEL_CONTENT, VISUAL_VOCAB_APP, VV_CONTENT)

PHONETICS_SOURCE = PHONICS_APP / "source"

FINGERPRINT_DIR = BUILD / "fingerprints"

# 每个应用的输入清单。新增共享路径请集中放 tools/paths.py，再在这里引用。
APP_INPUTS: dict[str, list[Path]] = {
    "ipa": [
        ROOT / "content" / "phonetics",
        IPA_APP / "index.html",          # 模板由 build_ipa_site.py 内嵌，
        ],                               # 页面重建时 TEMPLATE 常量已覆盖
    "phonics": [
        PHONETICS_SOURCE / "content",
        PHONETICS_SOURCE / "build.py",
        PHONETICS_SOURCE / "validate.py",
        PHONETICS_SOURCE / "template.html",
    ],
    "phenomena": [
        ROOT / "content" / "phenomena",
        PHENOMENA_APP / "source" / "build.py",
        PHENOMENA_APP / "source" / "validate.py",
        PHENOMENA_APP / "web" / "src",
    ],
    "collocation": [
        COLLOCATION_CONTENT,
        COLLOCATION_APP / "source" / "build.py",
        COLLOCATION_APP / "source" / "validate.py",
    ],
    "conversation": [
        CONVERSATION_CONTENT,
        CONVERSATION_APP / "source" / "build_site.py",
        CONVERSATION_APP / "source" / "pron.py",
    ],
    "travel": [
        TRAVEL_CONTENT,
        TRAVEL_APP / "source" / "build.py",
        TRAVEL_APP / "source" / "validate.py",
        TRAVEL_APP / "source" / "index_style.css",
        TRAVEL_APP / "source" / "index_script.js",
    ],
    "drill": [
        DRILL_CONTENT,
        ROOT / "tools" / "drill" / "make_audio.py",
        ROOT / "tools" / "drill" / "assemble.py",
        ROOT / "tools" / "drill" / "template.html",
    ],
    "visual-vocabulary": [
        VV_CONTENT,
        ROOT / "tools" / "vv" / "build_pages.py",
        ROOT / "tools" / "vv" / "build_topic_pages.py",
        ROOT / "tools" / "vv" / "build_actions_page.py",
    ],
    "data-viz": [
        DATA_VIZ_CONTENT,
        DATA_VIZ_APP / "web" / "scripts" / "build-content.mjs",
        DATA_VIZ_APP / "web" / "src",
        DATA_VIZ_APP / "web" / "index.html",
        DATA_VIZ_APP / "web" / "package.json",
        DATA_VIZ_APP / "web" / "vite.config.ts",
    ],
    # site 的输入就是上游全部应用产物（文件名集合），无自己的内容源。
    "site": [],
}

# 上游依赖：上游应用的产物目录作为本应用输入的一部分（文件名集合哈希）。
UPSTREAM_OUTPUTS: dict[str, list[Path]] = {
    "site": [APPS for APPS in [
        IPA_APP, PHONICS_APP, PHENOMENA_APP, COLLOCATION_APP,
        CONVERSATION_APP, TRAVEL_APP, DRILL_APP, VISUAL_VOCAB_APP,
        DATA_VIZ_APP,
    ]],
}

# 指纹输入里跳过的目录/文件：依赖与生成物不算输入。
SKIP_DIRS = {"node_modules", "dist", "__pycache__", ".git", "generated", "audio"}
SKIP_SUFFIXES = (".mp3", ".wav", ".png", ".jpg", ".webp", ".woff", ".woff2")


def _hash_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def hash_inputs(paths: list[Path]) -> str:
    """排序 (相对路径, sha256) 列表的 sha256；目录按文件递归。"""
    entries: list[tuple[str, str]] = []
    for p in paths:
        if p.is_file():
            entries.append((str(p.relative_to(ROOT)), _hash_file(p)))
        elif p.is_dir():
            for f in sorted(p.rglob("*")):
                if not f.is_file():
                    continue
                if any(part in SKIP_DIRS for part in f.relative_to(p).parts):
                    continue
                if f.suffix.lower() in SKIP_SUFFIXES:
                    continue
                entries.append((str(f.relative_to(ROOT)), _hash_file(f)))
    blob = json.dumps(entries, ensure_ascii=False, sort_keys=True)
    return hashlib.sha256(blob.encode("utf-8")).hexdigest()


def fingerprint(app: str) -> str:
    if app not in APP_INPUTS:
        raise SystemExit(f"未知应用：{app}；可选：{', '.join(APP_INPUTS)}")
    fp = hash_inputs(list(APP_INPUTS[app]))
    # 上游产物以「文件名集合」参与指纹：上游重建后名字集合变化，
    # 下游指纹随之失效，无需读上游大文件内容。
    for up in UPSTREAM_OUTPUTS.get(app, []):
        if up.is_dir():
            names = sorted(
                str(f.relative_to(up)) for f in up.rglob("*") if f.is_file()
            )
            fp = hashlib.sha256(
                (fp + "\n" + json.dumps(names, ensure_ascii=False)).encode()
            ).hexdigest()
    return fp


def all_fingerprints() -> dict[str, str]:
    apps = list(APP_INPUTS)
    with ThreadPoolExecutor(max_workers=min(8, len(apps))) as pool:
        return dict(zip(apps, pool.map(fingerprint, apps)))


def store(app: str, fp: str) -> None:
    FINGERPRINT_DIR.mkdir(parents=True, exist_ok=True)
    (FINGERPRINT_DIR / f"{app}.json").write_text(
        json.dumps(fp), encoding="utf-8")


def load(app: str) -> str | None:
    path = FINGERPRINT_DIR / f"{app}.json"
    if not path.exists():
        return None
    return json.loads(path.read_text(encoding="utf-8"))


def main() -> int:
    apps = sys.argv[1:] or list(APP_INPUTS)
    result = all_fingerprints() if len(apps) == len(APP_INPUTS) else {
        a: fingerprint(a) for a in apps}
    for app in apps:
        print(f"{app}: {result[app]}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
