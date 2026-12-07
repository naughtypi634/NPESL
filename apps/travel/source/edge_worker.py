# -*- coding: utf-8 -*-
"""Synthesize clips with Microsoft Edge TTS (free, online).

Same jobs.json format as qwen_worker.py, so build.py can swap backends:
    [{"out": "...mp3", "text": "...", "voice": "f|m"}, ...]

Voices are natural neural American English voices:
  f -> en-US-AriaNeural   m -> en-US-GuyNeural

    python edge_worker.py jobs.json
"""

import asyncio
import json
import pathlib
import sys

import edge_tts

VOICES = {"f": "en-US-AriaNeural", "m": "en-US-GuyNeural"}


async def synth(job):
    out = pathlib.Path(job["out"])
    out.parent.mkdir(parents=True, exist_ok=True)
    communicate = edge_tts.Communicate(job["text"], VOICES[job["voice"]])
    await communicate.save(str(out))


async def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    jobs = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding="utf-8"))
    for n, job in enumerate(jobs, 1):
        await synth(job)
        if n % 10 == 0 or n == len(jobs):
            print(f"edge: {n}/{len(jobs)}", flush=True)


if __name__ == "__main__":
    asyncio.run(main())
