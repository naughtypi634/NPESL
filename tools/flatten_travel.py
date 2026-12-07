# -*- coding: utf-8 -*-
"""One-shot migration: flatten 3-level travel content into single-level.

Old model: each scenario has levels.easy/mid/hard, each with
  keywords / phrases / dialogue / listening
New model: each scenario has flat
  dialogue / phrases / vocabulary

  dialogue  <- mid-level dialogue (most natural length)
  phrases   <- union of all three levels' phrases (dedup by en)
  vocabulary <- union of all three levels' keywords (dedup by en)

Run from repo root:  python -I tools/flatten_travel.py
"""
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
CONTENT = ROOT / "content" / "travel"

registry = json.loads((CONTENT / "scenarios.json").read_text(encoding="utf-8"))
scenarios = registry["scenarios"]

for entry in scenarios:
    path = CONTENT / f"{entry['id']}.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    levels = data.get("levels", {})

    # dialogue: pick mid-level (falls back to easy then hard)
    dialogue = None
    for key in ("mid", "easy", "hard"):
        if key in levels and levels[key].get("dialogue"):
            dialogue = levels[key]["dialogue"]
            break

    # phrases: union of all levels, dedup by en
    seen = set()
    phrases = []
    for key in ("easy", "mid", "hard"):
        for p in levels.get(key, {}).get("phrases", []):
            en = p["en"].strip()
            if en and en not in seen:
                seen.add(en)
                phrases.append({"en": en, "zh": p.get("zh", "")})

    # vocabulary: union of all levels' keywords, dedup by en
    seen = set()
    vocabulary = []
    for key in ("easy", "mid", "hard"):
        for v in levels.get(key, {}).get("keywords", []):
            en = v["en"].strip()
            if en and en not in seen:
                seen.add(en)
                vocabulary.append({"en": en, "zh": v.get("zh", "")})

    new = {
        "id": data["id"],
        "title_en": data["title_en"],
        "title_zh": data["title_zh"],
        "group": data.get("group", ""),
        "group_zh": data.get("group_zh", ""),
        "dialogue": dialogue or [],
        "phrases": phrases,
        "vocabulary": vocabulary,
    }
    path.write_text(
        json.dumps(new, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"  {data['id']}: {len(dialogue or [])} dialogue, "
          f"{len(phrases)} phrases, {len(vocabulary)} vocab")

print(f"done: {len(scenarios)} scenarios flattened")
