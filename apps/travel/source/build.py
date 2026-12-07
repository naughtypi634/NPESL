# -*- coding: utf-8 -*-
"""Build the travel English app: one index page, one sprite per scenario.

Source of truth is content/travel/ — scenarios.json registry plus one
<id>.json per scenario. Each scenario is flat (no difficulty levels):
dialogue, phrases, vocabulary. All spoken strings are synthesized with
Edge TTS (AriaNeural / GuyNeural), concatenated into one sprite per
scenario per voice.

    python -I apps/travel/source/build.py
    python -I apps/travel/source/build.py --skip-audio
"""

import argparse
import asyncio
import hashlib
import json
import os
import pathlib
import shutil
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[3]
CONTENT = ROOT / "content" / "travel"
BASE = ROOT / "apps" / "travel"
AUDIO_DIR = BASE / "audio"

sys.path.insert(0, str(ROOT / "tools"))
import audio_sprite  # noqa: E402

VOICES = {"f": "en-US-AriaNeural", "m": "en-US-GuyNeural"}
KINDS = ("dialogue", "phrases", "vocabulary")


def clip_rel(text, voice):
    text = " ".join(text.split())
    if not text:
        return ""
    digest = hashlib.sha1(text.encode("utf-8")).hexdigest()[:16]
    return f"{voice}/{digest[:2]}/{digest}.mp3"


def load_scenarios():
    registry = json.loads(
        (CONTENT / "scenarios.json").read_text(encoding="utf-8"))
    scenarios = []
    for entry in registry["scenarios"]:
        path = CONTENT / f"{entry['id']}.json"
        if not path.exists():
            raise SystemExit(f"缺少场景文件：{path}")
        data = json.loads(path.read_text(encoding="utf-8"))
        if data.get("id") != entry["id"]:
            raise SystemExit(
                f"{path} 的 id 与注册表不一致：{data.get('id')} != {entry['id']}")
        scenarios.append(data)
    order = {entry["id"]: i for i, entry in enumerate(registry["scenarios"])}
    scenarios.sort(key=lambda s: order[s["id"]])
    return registry, scenarios


def scenario_texts(scenario):
    """Every spoken string in reading order: (kind, index, text, zh, who)."""
    out = []
    for kind in KINDS:
        items = scenario.get(kind, [])
        for item in items:
            text = str(item.get("en", "")).strip()
            if text:
                out.append((kind, text, item.get("zh", ""), item.get("who", "")))
    return out


def synth_edge(missing):
    """Synthesize missing clips via edge-tts (system Python, free online)."""
    manifest = ROOT / "build" / "tts" / "tv" / "jobs.json"
    manifest.parent.mkdir(parents=True, exist_ok=True)
    payload = [{"out": str(AUDIO_DIR / rel), "text": text, "voice": voice}
               for rel, text, voice in missing]
    manifest.write_text(json.dumps(payload, ensure_ascii=False),
                        encoding="utf-8")
    worker = pathlib.Path(__file__).parent / "edge_worker.py"
    subprocess.run([sys.executable, str(worker), str(manifest)], check=True)
    return [rel for rel, _, _ in missing if not (AUDIO_DIR / rel).exists()]


async def ensure_clips(scenarios):
    wanted = {}
    for scenario in scenarios:
        for _kind, text, _zh, _who in scenario_texts(scenario):
            for voice in VOICES:
                rel = clip_rel(text, voice)
                if rel:
                    wanted[rel] = (text, voice)
    missing = [(rel, text, voice) for rel, (text, voice) in wanted.items()
               if not (AUDIO_DIR / rel).exists()]
    print(f"audio: {len(wanted)} clips, {len(missing)} to synthesize (edge)")
    if not missing:
        return []
    failed = await asyncio.to_thread(synth_edge, missing)
    print(f"audio: {'done' if not failed else f'{len(failed)} failed'}")
    return failed


def build_scenario_sprite(scenario):
    """One sprite per voice for the whole scenario; spans are absolute."""
    texts = scenario_texts(scenario)
    spans = [[None, None] for _ in texts]
    urls = {}
    for voice_index, voice in enumerate(VOICES):
        picks = []
        for index, (_kind, text, _zh, _who) in enumerate(texts):
            rel = clip_rel(text, voice)
            path = AUDIO_DIR / rel
            if path.exists():
                picks.append((index, rel.replace("\\", "/"), path.read_bytes()))
        if not picks:
            continue
        blob, offsets = audio_sprite.concat([chunk for _, _, chunk in picks])
        name = audio_sprite.name_for([
            f"{rel}:{hashlib.sha1(data).hexdigest()[:10]}"
            for _, rel, data in picks
        ])
        rel = f"sprites/{name}.mp3"
        (AUDIO_DIR / rel).parent.mkdir(parents=True, exist_ok=True)
        (AUDIO_DIR / rel).write_bytes(blob)
        urls[voice] = rel
        for (index, _, _), span in zip(picks, offsets):
            spans[index][voice_index] = span
    return urls, spans


def build_data(scenarios):
    items = []
    spr = []
    meta = []
    for scenario in scenarios:
        urls, spans = build_scenario_sprite(scenario)
        if not urls:
            raise SystemExit(
                f"场景 {scenario['id']} 没有可用音频；先完成 TTS 合成")
        spr.append(urls)
        sid = scenario["id"]
        meta.append({
            "id": sid, "en": scenario["title_en"], "zh": scenario["title_zh"],
            "group": scenario.get("group", ""),
            "group_zh": scenario.get("group_zh", ""),
        })
        for index, (kind, text, zh, who) in enumerate(scenario_texts(scenario)):
            f_span, m_span = spans[index]
            items.append({
                "sid": sid, "kind": kind,
                "en": text, "zh": zh, "who": who,
                "sp": len(spr) - 1,
                "au": [f_span, m_span],
            })
    groups = []
    seen = set()
    for scenario in scenarios:
        key = (scenario.get("group", ""), scenario.get("group_zh", ""))
        if key in seen:
            continue
        seen.add(key)
        groups.append({"id": scenario.get("group", ""),
                       "zh": scenario.get("group_zh", ""),
                       "en": scenario.get("group_en", "")})
    return {"groups": groups, "scenarios": meta, "items": items, "spr": spr}


INDEX_STYLE = (pathlib.Path(__file__).parent / "index_style.css").read_text(
    encoding="utf-8")


def build_index(data):
    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    digest = hashlib.sha1(payload.encode("utf-8")).hexdigest()[:10]
    for old in BASE.glob("data.*.js"):
        if old.name != f"data.{digest}.js":
            old.unlink()
    (BASE / f"data.{digest}.js").write_text(
        "window.TRAVEL_DATA=" + payload + ";\n", encoding="utf-8")

    script = (pathlib.Path(__file__).parent / "index_script.js").read_text(
        encoding="utf-8")
    page = (
        '<!doctype html>\n<html lang="zh-CN">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1, '
        'viewport-fit=cover">\n<title>旅行英语 Travel English</title>\n'
        f"<style>{INDEX_STYLE}</style>\n</head>\n<body>\n"
        '<div class="page">\n<h1>旅行英语</h1>\n'
        '<div class="sub">Travel English · 场景点读 · 情景对话</div>\n'
        '<div class="topbar">'
        '<div class="seg" role="group" aria-label="音色">'
        '<span class="voice-ico" aria-hidden="true"><svg viewBox="0 0 24 24" '
        'width="14" height="14" fill="none" stroke="currentColor" '
        'stroke-width="2" stroke-linejoin="round">'
        '<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16 8a5 5 0 0 1 0 8"/>'
        '</svg></span>'
        '<button type="button" data-voice="f" aria-pressed="true">女声</button>'
        '<button type="button" data-voice="m" aria-pressed="false">男声</button>'
        '</div></div>\n'
        '<div class="chips" id="groups" role="group" '
        'aria-label="场景分组"></div>\n'
        '<div class="chips" id="scenarios" role="group" '
        'aria-label="场景"></div>\n'
        '<div id="view"></div>\n'
        '<div class="sr-only" id="live" role="status" aria-live="polite"></div>\n'
        '</div>\n'
        f'<script src="data.{digest}.js"></script>\n'
        f"<script>\n{script}\n</script>\n</body>\n</html>\n")
    (BASE / "index.html").write_text(page, encoding="utf-8")
    print(f"built index.html + data.{digest}.js "
          f"({len(data['scenarios'])} scenarios, {len(data['items'])} items)")


async def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser()
    parser.add_argument("--skip-audio", action="store_true")
    parser.add_argument("--only", help="只构建注册表里的一个场景（调试用）")
    args = parser.parse_args()

    registry, scenarios = load_scenarios()
    if args.only:
        scenarios = [s for s in scenarios if s["id"] == args.only]
        if not scenarios:
            raise SystemExit(f"--only: 注册表里没有 {args.only}")

    sprites = AUDIO_DIR / "sprites"
    if sprites.exists():
        shutil.rmtree(sprites)
    if not args.skip_audio:
        failed = await ensure_clips(scenarios)
    else:
        failed = []

    missing = sum(
        1 for scenario in scenarios
        for _kind, text, _zh, _who in scenario_texts(scenario)
        for voice in VOICES
        if not (AUDIO_DIR / clip_rel(text, voice)).exists())
    if missing:
        print(f"警告：{missing} 条音频缺失，相关条目暂不播放")

    build_index(build_data(scenarios))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
