# -*- coding: utf-8 -*-
"""Build the travel English app: one page, one content-addressed mp3 per line.

Source of truth is content/travel/scenes.json — eight scenes, each with the
same five modules (say / ask / hear / conversations / problems). Every spoken
string, every keyword and every dialogue turn gets its own clip named after
sha256("voice|rate|text"), so re-running only synthesizes what is new and the
page can stream exactly the line the learner taps.

Outputs (both generated, never edited by hand):

    apps/travel/data.<hash>.js   window.TRAVEL_DATA + window.TRAVEL_RUNTIME
    apps/travel/index.html       source/index.html with {{DATA_JS}} filled in

    python -I apps/travel/source/build.py             # page + data, no network
    python -I apps/travel/source/build.py --audio     # also synthesize missing clips
    python -I apps/travel/source/build.py --check-audio

The page runs static-only in production: it reads the prebuilt audio map and
never calls an API. Speed changes are client-side playbackRate.
"""

import argparse
import asyncio
import hashlib
import json
import os
import pathlib
import sys
from concurrent.futures import ThreadPoolExecutor

ROOT = pathlib.Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "tools"))
from paths import AUDIO_URL, TRAVEL_APP, TRAVEL_AUDIO, TRAVEL_CONTENT  # noqa: E402

CONTENT_JSON = TRAVEL_CONTENT / "scenes.json"
TEMPLATE = TRAVEL_APP / "source" / "index.html"
DATA_PREFIX = "data."
RATE = "+0%"
CONCURRENCY = 4
# 音频和主站分开部署：页面只引用音频站，主站包体只装页面与数据。
AUDIO_BASE = f"{AUDIO_URL}/audio/travel/"


def audio_key(text: str, voice: str) -> str:
    raw = f"{voice}|{RATE}|{' '.join(text.split())}".encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def collect(scene_data: dict) -> tuple[dict, list[tuple[str, str, str]]]:
    """Return (uid -> key, [(uid, text, voice)]) for every spoken string."""
    audio_map: dict[str, str] = {}
    jobs: list[tuple[str, str, str]] = []

    for scene in scene_data["scenes"]:
        modules = scene["modules"]

        for module_key in ("say", "ask", "hear", "problems"):
            voice = "B" if module_key == "hear" else "A"
            for group in modules[module_key]["groups"]:
                for index, item in enumerate(group["items"]):
                    uid = f"{scene['id']}.{module_key}.{group['id']}.{index}"
                    audio_map[uid] = audio_key(item["en"], voice)
                    jobs.append((uid, item["en"], voice))
                    for kw_index, keyword in enumerate(item.get("keywords", [])):
                        kw_uid = f"{uid}.kw.{kw_index}"
                        audio_map[kw_uid] = audio_key(keyword["en"], voice)
                        jobs.append((kw_uid, keyword["en"], voice))

        for conv in modules["conversations"]["items"]:
            for index, turn in enumerate(conv["turns"]):
                uid = f"{scene['id']}.conv.{conv['id']}.{index}"
                voice = "B" if turn["speaker"] in ("staff", "system") else "A"
                audio_map[uid] = audio_key(turn["en"], voice)
                jobs.append((uid, turn["en"], voice))

    return audio_map, jobs


async def synthesize(text: str, voice_name: str, target: pathlib.Path) -> None:
    import edge_tts

    temp = target.with_name(target.name + ".part")
    communicate = edge_tts.Communicate(text, voice_name, rate=RATE)
    await communicate.save(str(temp))
    os.replace(temp, target)


def missing_clips(jobs: list[tuple[str, str, str]]) -> dict[str, tuple[str, str]]:
    """key -> (text, voice); one entry per clip, not per uid."""
    missing: dict[str, tuple[str, str]] = {}
    for _, text, voice in jobs:
        key = audio_key(text, voice)
        if not (TRAVEL_AUDIO / f"{key}.mp3").exists():
            missing.setdefault(key, (text, voice))
    return missing


def synthesize_missing(scene_data: dict, jobs: list[tuple[str, str, str]]) -> int:
    voices = scene_data["meta"]["voices"]
    missing = missing_clips(jobs)
    if not missing:
        return 0
    TRAVEL_AUDIO.mkdir(parents=True, exist_ok=True)
    print(f"合成 {len(missing)} 条缺失音频…")
    items = list(missing.items())

    def one(item):
        key, (text, voice) = item
        asyncio.run(synthesize(text, voices[voice], TRAVEL_AUDIO / f"{key}.mp3"))

    with ThreadPoolExecutor(max_workers=CONCURRENCY) as pool:
        list(pool.map(one, items))
    still = missing_clips(jobs)
    if still:
        raise SystemExit(f"仍有 {len(still)} 条音频生成失败，请重跑 --audio")
    return len(items)


def write_page(data_name: str) -> None:
    text = TEMPLATE.read_text(encoding="utf-8")
    if "{{DATA_JS}}" not in text:
        raise SystemExit("source/index.html 缺少 {{DATA_JS}} 占位符")
    (TRAVEL_APP / "index.html").write_text(
        text.replace("{{DATA_JS}}", data_name), encoding="utf-8", newline="")


def main() -> int:
    ap = argparse.ArgumentParser(description="构建旅行英语页面与数据")
    ap.add_argument("--audio", action="store_true", help="用 Edge TTS 补齐缺失音频")
    ap.add_argument("--check-audio", action="store_true",
                    help="只检查音频是否齐全，不写页面")
    args = ap.parse_args()

    scene_data = json.loads(CONTENT_JSON.read_text(encoding="utf-8"))
    audio_map, jobs = collect(scene_data)

    if args.check_audio:
        missing = missing_clips(jobs)
        print(f"引用音频 {len(set(audio_map.values()))} 条，缺失 {len(missing)} 条")
        return 0 if not missing else 1

    if args.audio:
        added = synthesize_missing(scene_data, jobs)
        print(f"新合成 {added} 条音频")
    else:
        missing = missing_clips(jobs)
        if missing:
            raise SystemExit(
                f"缺少 {len(missing)} 条音频：先跑 --audio 合成，再构建页面"
                "（页面不允许静默降级）")

    scene_data["audioMap"] = {RATE: audio_map}
    payload = (
        "window.TRAVEL_RUNTIME = 'static';\n"
        f"window.TRAVEL_AUDIO_BASE = {json.dumps(AUDIO_BASE)};\n"
        "window.TRAVEL_DATA = "
        + json.dumps(scene_data, ensure_ascii=False, separators=(",", ":"))
        + ";\n"
    )

    digest = hashlib.sha1(payload.encode("utf-8")).hexdigest()[:10]
    data_name = f"{DATA_PREFIX}{digest}.js"
    for old in TRAVEL_APP.glob(f"{DATA_PREFIX}*.js"):
        if old.name != data_name:
            old.unlink()
    (TRAVEL_APP / data_name).write_text(payload, encoding="utf-8", newline="")
    write_page(data_name)

    scenes = scene_data["scenes"]
    print(f"场景 {len(scenes)} 个｜发音条目 {len(jobs)} 条｜音频 {len(set(audio_map.values()))} 条")
    print(f"写出 apps/travel/{data_name} 与 index.html（音频前缀 {AUDIO_BASE}）")
    return 0


if __name__ == "__main__":
    sys.exit(main())
