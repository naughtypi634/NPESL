# -*- coding: utf-8 -*-
"""在新画风的场景图上自动重新对位物件范围框（不手工描框）。

    python -I tools/vv/realign_boxes.py --style real --page kitchen-appliances
    python -I tools/vv/realign_boxes.py --style real --all --write

做法：拿老框当种子，裁出框周围一块，交给本机 ComfyUI 的 BiRefNet 抠底；
在抠出的轮廓里挑「面积够大、重心离种子点最近」的那一块，用它真实的边界
替换老框。偏离过大（面积比或中心位移超阈值）的保留老框并报告出来，
人工只看这些异常。

因为 pt（白点）也是给点读用的，新框生成后 pt 同步挪到物件轮廓的重心。

输出 build/vv-work/qa/realign-<style>/<page>.png    每个场景一张对照图
     build/vv-work/qa/realign-<style>.json          改动清单
"""

from __future__ import annotations

import argparse
import json
import sys
import time
import urllib.parse
import urllib.request
import uuid
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from paths import VV_CONTENT  # noqa: E402

HOST = "http://127.0.0.1:8188"
ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / "build" / "vv-work"
COMFY_INPUT = Path("F:/AIProject/comfyui/input")
LABEL_W = 384          # 连通块标记用的缩略宽度（够用，快）
MIN_AREA_FRAC = 0.004  # 小于裁剪面积千分之四的块当噪点丢掉


def graph(image_name: str, prefix: str) -> dict:
    return {
        "1": {"class_type": "LoadImage", "inputs": {"image": image_name}},
        "2": {"class_type": "LoadBackgroundRemovalModel",
              "inputs": {"bg_removal_name": "birefnet.safetensors"}},
        "3": {"class_type": "RemoveBackground",
              "inputs": {"bg_removal_model": ["2", 0], "image": ["1", 0]}},
        "5": {"class_type": "MaskToImage", "inputs": {"mask": ["3", 0]}},
        "6": {"class_type": "SaveImage",
              "inputs": {"images": ["5", 0], "filename_prefix": prefix}},
    }


def post(body, url, timeout=60):
    req = urllib.request.Request(url, data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"})
    return json.loads(urllib.request.urlopen(req, timeout=timeout).read())


def get(url, timeout=60):
    return json.loads(urllib.request.urlopen(url, timeout=timeout).read())


def components(arr: np.ndarray):
    """四连通标记，返回每个连通块的像素列表。"""
    h, w = arr.shape
    seen = np.zeros_like(arr, dtype=bool)
    out = []
    for y in range(h):
        for x in range(w):
            if not arr[y, x] or seen[y, x]:
                continue
            q = deque([(y, x)])
            seen[y, x] = True
            cells = []
            while q:
                cy, cx = q.popleft()
                cells.append((cy, cx))
                for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                    if 0 <= ny < h and 0 <= nx < w and arr[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        q.append((ny, nx))
            out.append(cells)
    return out


def pick_component(alpha: np.ndarray, seed, old_box=None, min_frac=MIN_AREA_FRAC):
    """挑一块轮廓，返回 (掩膜, 摘要)。

    优先认「和老框重叠最多」的那块（物件挤在一起时不会认错邻居）；
    老框不再压住任何轮廓时，退回「重心离种子点最近」。"""
    h, w = alpha.shape
    sw = min(LABEL_W, w)
    sh = max(1, int(h * sw / w))
    small = np.array(Image.fromarray((alpha > 127).astype("uint8") * 255)
                     .resize((sw, sh), Image.NEAREST)) > 127
    sx, sy = seed[0] * sw / w, seed[1] * sh / h
    ox0 = oy0 = ox1 = oy1 = None
    if old_box is not None:
        ox0, oy0, ox1, oy1 = (old_box[0] * sw, old_box[1] * sh,
                              old_box[2] * sw, old_box[3] * sh)
    area_floor = min_frac * sw * sh
    diag = (sw * sw + sh * sh) ** 0.5 / 2
    best, best_score, best_info = None, -1.0, None
    for cells in components(small):
        area = len(cells)
        if area < area_floor:
            continue
        cy = sum(c[0] for c in cells) / area
        cx = sum(c[1] for c in cells) / area
        dist = ((cy - sy) ** 2 + (cx - sx) ** 2) ** 0.5 / diag
        if ox0 is not None:
            inside = sum(1 for c in cells
                         if ox0 <= c[1] <= ox1 and oy0 <= c[0] <= oy1)
            cover = inside / area          # 这块轮廓有多少落在老框里
            score = cover * 2.0 + max(0.0, 1.0 - dist) * 0.5
            if inside == 0:
                score = max(0.0, 1.0 - dist) * 0.2   # 老框没压住，弱候选
            info = {"area": area, "dist": dist, "cover": cover}
        else:
            score = (area / (sw * sh)) * max(0.0, 1.0 - dist)
            info = {"area": area, "dist": dist}
        if score > best_score:
            best_score, best, best_info = score, cells, info
    if best is None:
        return None, None
    keep = np.zeros((sh, sw), dtype=bool)
    for cy, cx in best:
        keep[cy, cx] = True
    up = np.array(Image.fromarray((keep * 255).astype("uint8"))
                  .resize((w, h), Image.NEAREST)) > 127
    return up & (alpha > 127), best_info


def crop_and_mask(img: Path, old_box, pad: float, W: int, H: int):
    """返回 (裁剪框像素坐标, 老框在裁剪图里的坐标 0..1)。"""
    x0, y0, x1, y1 = old_box
    pw = (x1 - x0) * pad
    ph = (y1 - y0) * pad
    cx0 = max(0, int((x0 - pw) * W)); cy0 = max(0, int((y0 - ph) * H))
    cx1 = min(W, int((x1 + pw) * W) + 1); cy1 = min(H, int((y1 + ph) * H) + 1)
    cw, ch = cx1 - cx0, cy1 - cy0
    local = ((x0 * W - cx0) / cw, (y0 * H - cy0) / ch,
             (x1 * W - cx0) / cw, (y1 * H - cy0) / ch)
    return (cx0, cy0, cx1, cy1), local


def to_percent(comp, crop_box, W, H):
    cx0, cy0, cx1, cy1 = crop_box
    ys, xs = np.nonzero(comp)
    return ((xs.min() + cx0) / W * 100, (ys.min() + cy0) / H * 100,
            (xs.max() + 1 + cx0) / W * 100, (ys.max() + 1 + cy0) / H * 100)


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("--page", action="append", default=[])
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--style", default="real")
    ap.add_argument("--pad", type=float, default=0.45,
                    help="裁剪时在框外多留的比例")
    ap.add_argument("--max-ratio", type=float, default=3.2,
                    help="新框面积 / 老框面积 超过这个值就保留老框")
    ap.add_argument("--min-ratio", type=float, default=0.25)
    ap.add_argument("--max-shift", type=float, default=22.0,
                    help="新框中心相对老框中心的位移上限（画面百分比）")
    ap.add_argument("--min-cover", type=float, default=0.5,
                    help="选中的轮廓至少要有这么大比例落在老框里，否则认为认错了邻居")
    ap.add_argument("--reuse", action="store_true",
                    help="不连 ComfyUI，直接复用 build/vv-work/tmp 里上次抠好的轮廓重算")
    ap.add_argument("--write", action="store_true", help="写回 scene JSON")
    args = ap.parse_args()

    paths = sorted((VV_CONTENT / "scenes").glob("*.json"))
    if not args.all:
        want = set(args.page)
        paths = [p for p in paths
                 if json.loads(p.read_text(encoding="utf-8"))["page"] in want]
    if not paths:
        ap.error("给出 --page 或 --all")

    client = str(uuid.uuid4())
    jobs = []
    metas = []
    for path in paths:
        spec = json.loads(path.read_text(encoding="utf-8"))
        img = WORK / "style" / args.style / f'{spec["page"]}.png'
        if not img.exists():
            print("跳过（没有图）", spec["page"])
            continue
        with Image.open(img) as im:
            W, H = im.size
            rgb = im.convert("RGB")
        metas.append((path, spec, rgb, W, H))
        for w in spec["words"]:
            if "box" not in w:
                continue
            old_box = tuple(float(v) / 100 for v in w["box"])
            crop_box, local = crop_and_mask(img, old_box, args.pad, W, H)
            if crop_box[2] - crop_box[0] < 8 or crop_box[3] - crop_box[1] < 8:
                continue
            if args.reuse:
                jobs.append((None, spec["page"], w["slug"], crop_box, old_box,
                             local, W, H))
                continue
            crop = rgb.crop(crop_box)
            COMFY_INPUT.mkdir(parents=True, exist_ok=True)
            name = f"vvalign_{spec['page']}_{w['slug']}_{uuid.uuid4().hex[:6]}.png"
            crop.save(COMFY_INPUT / name)
            tag = f"vv_align/{args.style}/{spec['page']}/{w['slug']}"
            r = post({"prompt": graph(name, tag), "client_id": client},
                     f"{HOST}/prompt")
            if r.get("node_errors"):
                print("  node error", spec["page"], w["slug"], r["node_errors"])
                continue
            jobs.append((r["prompt_id"], spec["page"], w["slug"], crop_box,
                         old_box, local, W, H))

    print(f"排队 {len(jobs)} 个物件", flush=True)
    work = WORK / "tmp"
    work.mkdir(parents=True, exist_ok=True)
    pending = {pid: rest for pid, *rest in jobs if pid}
    results = {}
    infos = {}
    started = time.time()
    done = 0
    while pending:
        for pid, rest in list(pending.items()):
            entry = get(f"{HOST}/history/{pid}").get(pid)
            if not entry:
                continue
            page, slug, crop_box, old_box, local, W, H = rest
            node = entry["outputs"].get("6")
            if not node:
                del pending[pid]
                continue
            imgs = node["images"]
            q = urllib.parse.urlencode({"filename": imgs[0]["filename"],
                                        "subfolder": imgs[0].get("subfolder", ""),
                                        "type": imgs[0].get("type", "output")})
            data = urllib.request.urlopen(f"{HOST}/view?{q}", timeout=120).read()
            tmp = work / f"align-{page}-{slug}.png"
            tmp.write_bytes(data)
            done += 1
            if done % 25 == 0:
                print(f"  {done}/{len(jobs)} {time.time()-started:.0f}s", flush=True)
            del pending[pid]

    for pid, page, slug, crop_box, old_box, local, W, H in jobs:
        tmp = work / f"align-{page}-{slug}.png"
        if not tmp.exists():
            results[(page, slug)] = None
            continue
        with Image.open(tmp) as im:
            alpha = np.array(im.convert("L"))
        cx0, cy0, cx1, cy1 = crop_box
        seed = ((old_box[0] + old_box[2]) / 2 * W - cx0,
                (old_box[1] + old_box[3]) / 2 * H - cy0)
        comp, info = pick_component(alpha, seed, local)
        results[(page, slug)] = None if comp is None else to_percent(comp, crop_box, W, H)
        infos[(page, slug)] = info
    if args.reuse:
        print(f"复用 {sum(1 for v in results.values() if v)} 个轮廓")

    qa_dir = WORK / "qa" / f"realign-{args.style}"
    qa_dir.mkdir(parents=True, exist_ok=True)
    report = []
    for path, spec, rgb, W, H in metas:
        page = spec["page"]
        old = {w["slug"]: tuple(float(v) for v in w["box"]) for w in spec["words"]
               if "box" in w}
        new = {}
        flags = []
        for slug, ob in old.items():
            nb = results.get((page, slug))
            if nb is None:
                flags.append(f"{slug}: 没抠出轮廓")
                continue
            oa = (ob[2] - ob[0]) * (ob[3] - ob[1])
            na = (nb[2] - nb[0]) * (nb[3] - nb[1])
            ratio = na / oa if oa else 99
            dx = (nb[0] + nb[2]) / 2 - (ob[0] + ob[2]) / 2
            dy = (nb[1] + nb[3]) / 2 - (ob[1] + ob[3]) / 2
            shift = (dx * dx + dy * dy) ** 0.5
            if not (args.min_ratio <= ratio <= args.max_ratio):
                flags.append(f"{slug}: 面积比 {ratio:.2f}")
                continue
            if shift > args.max_shift:
                flags.append(f"{slug}: 位移 {shift:.1f}%")
                continue
            if (infos.get((page, slug)) or {}).get("cover", 1.0) < args.min_cover:
                flags.append(f"{slug}: 认不准（重叠 {infos[(page, slug)]['cover']:.2f}）")
                continue
            new[slug] = (nb, ratio, shift)

        im = rgb.copy()
        dr = ImageDraw.Draw(im)
        try:
            font = ImageFont.truetype("arial.ttf", 20)
        except OSError:
            font = ImageFont.load_default()
        for w in spec["words"]:
            if "box" not in w:
                continue
            slug = w["slug"]
            ob = old[slug]
            dr.rectangle([ob[0] / 100 * W, ob[1] / 100 * H,
                          ob[2] / 100 * W, ob[3] / 100 * H],
                         outline=(230, 40, 40), width=2)
            if slug in new:
                nb = new[slug][0]
                dr.rectangle([nb[0] / 100 * W, nb[1] / 100 * H,
                              nb[2] / 100 * W, nb[3] / 100 * H],
                             outline=(20, 190, 80), width=3)
                px = (nb[0] + nb[2]) / 2 / 100 * W
                py = (nb[1] + nb[3]) / 2 / 100 * H
                dr.ellipse([px - 5, py - 5, px + 5, py + 5], fill=(255, 255, 255),
                           outline=(0, 0, 0))
            dr.text((ob[0] / 100 * W + 4, ob[1] / 100 * H - 22), slug,
                    fill=(230, 40, 40), font=font)
        im.resize((1400, int(H * 1400 / W)), Image.LANCZOS).save(
            qa_dir / f"{page}.png", "PNG")
        report.append({"page": page,
                       "changed": {k: [round(v, 2) for v in val[0]]
                                   for k, val in new.items()},
                       "flags": flags})
        if args.write:
            for w in spec["words"]:
                slug = w["slug"]
                if slug in new:
                    nb = [round(v, 2) for v in new[slug][0]]
                    w["box"] = nb
                    w["pt"] = [round((nb[0] + nb[2]) / 2, 2),
                               round((nb[1] + nb[3]) / 2, 2)]
            path.write_text(json.dumps(spec, ensure_ascii=False, indent=1) + "\n",
                            encoding="utf-8")

    (WORK / "qa" / f"realign-{args.style}.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    total = sum(len(r["changed"]) for r in report)
    flagged = sum(len(r["flags"]) for r in report)
    print(f"对齐 {total} 个物件，{flagged} 个保留老框")
    for r in report:
        if r["flags"]:
            print(" ", r["page"], "; ".join(r["flags"]))
    print("对照图", qa_dir)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
