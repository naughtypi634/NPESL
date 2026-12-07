# -*- coding: utf-8 -*-
"""Write workflow-generated content back to content/travel/<id>.json.

Reads a JSON array from stdin (or a file path argument), writes each
scenario to content/travel/<id>.json.

    python -I tools/write_travel_content.py results.json
    cat results.json | python -I tools/write_travel_content.py
"""
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
CONTENT = ROOT / "content" / "travel"

raw = sys.stdin.read() if len(sys.argv) < 2 else pathlib.Path(sys.argv[1]).read_text(encoding="utf-8")
scenarios = json.loads(raw)
written = 0
for s in scenarios:
    path = CONTENT / f"{s['id']}.json"
    path.write_text(
        json.dumps(s, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    written += 1
    print(f"  {s['id']}: {len(s.get('dialogue', []))} dialogue, "
          f"{len(s.get('phrases', []))} phrases, "
          f"{len(s.get('vocabulary', []))} vocab")
print(f"written: {written} scenarios")
