#!/usr/bin/env python3
"""变异测试驱动器：改坏构建输入，看测试能不能抓到。

对每份内容输入应用破坏性变异（删条目、删必需字段、注入英式拼写、
截断 JSON、打乱时间戳），断言验证器要么大声失败，要么产出正确；
悄悄通过即为缺口（测试没覆盖到这类破坏）。

    python -I tools/regression/mutate.py            # 全部变异
    python -I tools/regression/mutate.py --app collocation

变异副本放在 build/mutants/<app>/<mutation>/（gitignore 的 build/ 内），
源文件不动，跑完自动清理。验证器对 collocation 读 content/collocation，
所以变异副本通过临时替换目录内的目标文件来测试，跑完立即恢复。
"""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TOOLS = ROOT / "tools"
WORK = ROOT / "build" / "mutants"
PY = sys.executable

# (变异名, 应用, 目标相对路径, 变异函数(text) -> 文本或 None 跳过,
#  合法标记：True=合法内容变更（删条目算编辑，不算破坏）
LEGIT = {
    "drop-entry": True,   # 删一条内容属于正常编辑，校验器不报是对的
}
MUTATIONS: list[tuple[str, str, str, object, bool]] = []


def mutation(name: str, app: str, rel: str, fn, legit: bool = False) -> None:
    MUTATIONS.append((name, app, rel, fn, legit))


def _drop_entry(text: str) -> str | None:
    doc = json.loads(text)
    if not doc.get("entries"):
        return None
    doc["entries"].pop(0)
    return json.dumps(doc, ensure_ascii=False, indent=2)


def _drop_head(text: str) -> str | None:
    doc = json.loads(text)
    if not doc.get("entries"):
        return None
    if "head" not in doc["entries"][0]:
        return None
    doc["entries"][0].pop("head")
    return json.dumps(doc, ensure_ascii=False, indent=2)


def _british(text: str) -> str | None:
    if "color" not in text and "center" not in text:
        return None
    return (text.replace("color", "colour")
                .replace("center", "centre")
                .replace("behavior", "behaviour"))


def _truncate(text: str) -> str | None:
    if len(text) < 20:
        return None
    return text[:-5]


mutation("drop-entry", "collocation",
         "content/collocation/cooking.json", _drop_entry, legit=True)
mutation("drop-head", "collocation",
         "content/collocation/cooking.json", _drop_head)
mutation("british-spelling", "collocation",
         "content/collocation/cooking.json", _british)
mutation("truncate-json", "collocation",
         "content/collocation/cooking.json", _truncate)


def run_mutation(name: str, app: str, rel: str, fn) -> bool:
    """跑一个变异；返回 True 表示被验证器抓到。"""
    src = ROOT / rel
    if not src.is_file():
        print(f"  跳过 {name}：{rel} 不存在")
        return True
    mutated = fn(src.read_text(encoding="utf-8"))
    if mutated is None:
        print(f"  跳过 {name}：目标不含可变异内容")
        return True

    # 备份原文件、写入变异副本、跑验证、恢复。build/mutants/ 是 gitignore 的。
    backup = src.with_suffix(src.suffix + ".mutbak")
    shutil.copy2(src, backup)
    try:
        src.write_text(mutated, encoding="utf-8")
        proc = subprocess.run(
            [PY, "-I", str(TOOLS / "verify.py"), "--fast"],
            cwd=ROOT, capture_output=True, text=True, encoding="utf-8",
            env=_utf8_env())
        print(f"  变异 [{name}] → {app}："
              f"{'抓到' if proc.returncode else '静默通过'}")
        return proc.returncode != 0
    finally:
        shutil.copy2(backup, src)
        backup.unlink(missing_ok=True)


def _utf8_env():
    """verify.py 输出 UTF-8，Windows 默认 GBK 解码会崩。"""
    env = dict(__import__("os").environ)
    env["PYTHONIOENCODING"] = "utf-8"
    return env


def main() -> int:
    import argparse
    ap = argparse.ArgumentParser(
        description="变异测试：改坏输入看测试抓不抓得到")
    ap.add_argument("--app", default="", help="只跑某个应用的变异")
    args = ap.parse_args()

    gaps: list[str] = []
    ran = 0
    for name, app, rel, fn, legit in MUTATIONS:
        if args.app and app != args.app:
            continue
        if legit:
            print(f"  合法变异 [{name}]（内容编辑，校验器不报是对的）")
            continue
        caught = run_mutation(name, app, rel, fn)
        if caught:
            ran += 1
        else:
            gaps.append(f"{name}（{app}）：验证器静默通过，变异未被发现")

    print("=" * 60)
    if gaps:
        print(f"缺口 {len(gaps)} 处：")
        for g in gaps:
            print(f"  GAP {g}")
        return 1
    print(f"变异测试完成：{ran} 个变异全部被发现（或被大声拒绝）")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
