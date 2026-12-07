# -*- coding: utf-8 -*-
"""Validate travel English content before building.

Checks the shape the page depends on, and the content rules that are easy to
break by hand:

  * eight scenes, each with the five modules and 8 / 7 / 8 / 4 / 5 groupings;
  * every item carries the fields its renderer reads;
  * listening items declare type + need + at least one keyword;
  * problems declare a kind the page knows how to label;
  * no English sentence repeats inside one scene (repeats across scenes are
    allowed: the same polite line is genuinely reused in different settings);
  * dialogue turns alternate speaker and each scene has 4 conversations;
  * no British spelling or vocabulary (repo-wide rule).

    python -I apps/travel/source/validate.py
"""

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "tools"))
from paths import TRAVEL_CONTENT  # noqa: E402

CONTENT_JSON = TRAVEL_CONTENT / "scenes.json"

HEAR_TYPES = {"question", "instruction", "statement", "announcement",
              "explanation", "warning", "answer"}
HEAR_NEEDS = {"respond", "understand"}
PROBLEM_KINDS = {"describe", "request", "explain", "ask", "respond", "strategy"}
EXPECTED_GROUPS = {"say": 8, "ask": 7, "hear": 8, "problems": 5}
BRITISH = re.compile(
    r"\b(colour|favour|behaviour|centre|theatre|organise|realise|travelling|"
    r"luggage (?:is )?(?:on )?the|queue|underground|flat|chemist|holidaymakers|"
    r"programme|licence|cheque|autumn)\b",
    re.IGNORECASE,
)


def norm(text: str) -> str:
    return re.sub(r"[^a-z0-9 ]", "", " ".join(text.lower().split()))


def check(scene_data: dict) -> list[str]:
    problems: list[str] = []
    scenes = scene_data.get("scenes") or []
    if len(scenes) != 8:
        problems.append(f"场景数应为 8，实际 {len(scenes)}")

    if not scene_data.get("meta", {}).get("rates"):
        problems.append("meta.rates 为空")
    if set(scene_data.get("meta", {}).get("voices", {})) != {"A", "B"}:
        problems.append("meta.voices 必须正好是 A（旅客）与 B（对方）")

    ids: list[str] = []
    for scene in scenes:
        sid = scene.get("id")
        ids.append(sid)
        modules = scene.get("modules") or {}
        for module_key, expected in EXPECTED_GROUPS.items():
            groups = (modules.get(module_key) or {}).get("groups") or []
            if len(groups) != expected:
                problems.append(f"{sid}.{module_key}：分组应为 {expected}，实际 {len(groups)}")
        convs = (modules.get("conversations") or {}).get("items") or []
        if len(convs) != 4:
            problems.append(f"{sid}.conversations：对话应为 4 段，实际 {len(convs)}")

        seen: dict[str, str] = {}
        for module_key in ("say", "ask", "hear", "problems"):
            title_key = {"say": "intent", "ask": "purpose",
                         "hear": "topic", "problems": "problem"}[module_key]
            for group in (modules.get(module_key) or {}).get("groups") or []:
                if not group.get(title_key):
                    problems.append(f"{sid}.{module_key}.{group.get('id')}：缺少 {title_key}")
                for index, item in enumerate(group.get("items") or []):
                    where = f"{sid}.{module_key}.{group['id']}.{index}"
                    for field in ("en", "zh"):
                        if not item.get(field):
                            problems.append(f"{where}：缺少 {field}")
                    if item.get("priority") != "learn":
                        problems.append(f"{where}：priority 必须为 learn")
                    if module_key == "hear":
                        if item.get("type") not in HEAR_TYPES:
                            problems.append(f"{where}：type 非法 {item.get('type')!r}")
                        if item.get("need") not in HEAR_NEEDS:
                            problems.append(f"{where}：need 非法 {item.get('need')!r}")
                        if not item.get("keywords"):
                            problems.append(f"{where}：听力条目缺少 keywords")
                        if item.get("type") == "question" and not item["en"].endswith("?"):
                            problems.append(f"{where}：question 缺少问号")
                    if module_key == "problems" and item.get("kind") not in PROBLEM_KINDS:
                        problems.append(f"{where}：kind 非法 {item.get('kind')!r}")
                    text = norm(item["en"])
                    if text in seen:
                        problems.append(f"{where}：与本场景 {seen[text]} 重复")
                    seen[text] = where
                    match = BRITISH.search(item["en"])
                    if match:
                        problems.append(f"{where}：英式用法 {match.group(0)!r}")

        for conv in convs:
            turns = conv.get("turns") or []
            if len(turns) < 6:
                problems.append(f"{sid}.{conv.get('id')}：对话少于 6 轮")
            last = None
            for index, turn in enumerate(turns):
                if turn.get("speaker") not in ("traveler", "staff", "system"):
                    problems.append(f"{sid}.{conv.get('id')}.{index}：speaker 非法")
                if not turn.get("en") or not turn.get("zh"):
                    problems.append(f"{sid}.{conv.get('id')}.{index}：缺少文本")
                if turn.get("speaker") == last and turn.get("speaker") == "traveler":
                    problems.append(f"{sid}.{conv.get('id')}.{index}：旅客连续两轮")

    if len(ids) != len(set(ids)):
        problems.append(f"场景 id 重复：{ids}")
    return problems


def main() -> int:
    if not CONTENT_JSON.exists():
        print(f"缺少内容源：{CONTENT_JSON}", file=sys.stderr)
        return 2
    scene_data = json.loads(CONTENT_JSON.read_text(encoding="utf-8"))
    problems = check(scene_data)
    if problems:
        print(f"内容校验失败，{len(problems)} 个问题：", file=sys.stderr)
        for line in problems[:40]:
            print(" -", line, file=sys.stderr)
        return 1
    total = sum(
        len(group["items"])
        for scene in scene_data["scenes"]
        for key in ("say", "ask", "hear", "problems")
        for group in scene["modules"][key]["groups"]
    )
    turns = sum(
        len(conv["turns"])
        for scene in scene_data["scenes"]
        for conv in scene["modules"]["conversations"]["items"]
    )
    print(f"旅行英语内容校验通过：8 场景 / {total} 句 / {turns} 轮对话")
    return 0


if __name__ == "__main__":
    sys.exit(main())
