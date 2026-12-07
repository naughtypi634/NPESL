# -*- coding: utf-8 -*-
"""Validate content/travel before it reaches the build.

    python -I apps/travel/source/validate.py

Checks the registry against the files on disk and field completeness.
Exits 1 on problems so build_all.py and tools/verify.py can gate on it.
"""

import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[3]
CONTENT = ROOT / "content" / "travel"
KINDS = ("dialogue", "phrases", "vocabulary")

# 明显英式拼写/用词：站点约定美式英语（validate 层拦截）。
BRITISH = re.compile(
    r"\b(colour|colours|centre|realise|organise|apologise|recognise|"
    r"travelled|travelling|programme|cheque|"
    r"whilst|amongst|towards|autumn\s+holiday|boot\s+of\s+the\s+car|"
    r"flat\s+to\s+let|post\s+code|tube|lorry)\b", re.I)


def load_registry():
    return json.loads(
        (CONTENT / "scenarios.json").read_text(encoding="utf-8"))


def check_scenario(entry, path, problems):
    sid = entry["id"]
    prefix = f"{path.name}:"
    for field in ("title_en", "title_zh"):
        if not str(entry.get(field, "")).strip():
            problems.append(f"{prefix} 缺少 {field}")
    if "group" not in entry or not entry["group"]:
        problems.append(f"{prefix} 缺少 group")
    for kind in KINDS:
        items = entry.get(kind, [])
        if not items:
            problems.append(f"{prefix} {kind} 为空")
            continue
        for item in items:
            if not str(item.get("en", "")).strip():
                problems.append(f"{prefix} {kind} 有空 en")
            if not str(item.get("zh", "")).strip():
                problems.append(f"{prefix} {kind} 有空 zh")
    text = str(entry.get("phrases", "")) + str(entry.get("dialogue", ""))
    m = BRITISH.search(text)
    if m:
        problems.append(f"{prefix} 疑似英式用词：{m.group(1)}")
    dialogue = entry.get("dialogue", [])
    speakers = {str(l.get("who", "")).strip() for l in dialogue}
    if "You" not in speakers:
        problems.append(f"{prefix} dialogue 缺少 You 行")
    if len(speakers) < 2:
        problems.append(f"{prefix} dialogue 需要两个说话人")


def main():
    problems = []
    registry = load_registry()
    seen = set()
    for entry in registry["scenarios"]:
        sid = entry["id"]
        if sid in seen:
            problems.append(f"注册表重复场景：{sid}")
        seen.add(sid)
        path = CONTENT / f"{sid}.json"
        if not path.exists():
            problems.append(f"注册表场景缺少文件：{sid}")
            continue
        data = json.loads(path.read_text(encoding="utf-8"))
        check_scenario(data, path, problems)

    extra = {p.stem for p in CONTENT.glob("*.json")} - seen - {"scenarios"}
    for name in sorted(extra):
        problems.append(f"孤儿场景文件：{name}.json（未注册）")

    if problems:
        print(f"问题 {len(problems)} 处：")
        for problem in problems:
            print(f"  {problem}")
        return 1
    print(f"content ok: {len(seen)} scenarios")
    return 0


if __name__ == "__main__":
    sys.exit(main())
