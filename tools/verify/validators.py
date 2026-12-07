"""Run the content validators that already exist in the repo.

build_all.py runs collocation and data-viz during a build; phonics and
phenomena have validators that were never wired into the delivery gate.  The
new verify runs all of them so content structure is checked even when someone
built an app directly.
"""

from __future__ import annotations

import os
import shutil
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PYTHON = sys.executable
NODE = shutil.which("node")


@dataclass
class ValidatorResult:
    name: str
    ok: bool
    summary: str
    output: str = ""


def _run(name: str, argv: list[str], cwd: Path = ROOT) -> ValidatorResult:
    env = dict(os.environ, PYTHONIOENCODING="utf-8", PYTHONUTF8="1")
    try:
        proc = subprocess.run(
            argv, cwd=cwd, env=env, capture_output=True, text=True,
            encoding="utf-8", errors="replace", timeout=300)
    except (OSError, subprocess.TimeoutExpired) as exc:
        return ValidatorResult(name, False, f"无法运行: {exc}")
    output = (proc.stdout + proc.stderr).strip()
    lines = [ln.strip() for ln in output.splitlines() if ln.strip()]
    summary = lines[-1] if lines else ""
    for line in reversed(lines):
        if any(word in line for word in ("problems", "问题", "通过", "lessons:", "content ok:")):
            summary = line
            break
    return ValidatorResult(name, proc.returncode == 0, summary[:200], output)


def run_all(with_data_viz: bool = False) -> list[ValidatorResult]:
    checks = [
        ("collocation", [PYTHON, "-I", "-X", "utf8",
                         "apps/collocation/source/validate.py"]),
        ("phonics", [PYTHON, "-I", "-X", "utf8",
                     "apps/phonics/source/validate.py"]),
        ("phenomena", [PYTHON, "-I", "-X", "utf8",
                       "apps/phenomena/source/validate.py"]),
        ("visual-vocabulary", [PYTHON, "-I", "-X", "utf8",
                               "tools/vv/validate.py"]),
        ("travel", [PYTHON, "-I", "-X", "utf8",
                    "apps/travel/source/validate.py"]),
        # stress_coverage.py has no --check flag; its default mode is a
        # read-only coverage report that exits 1 while any sentence lacks
        # stress annotation.  Stress is optional per sentence (see
        # STRESS_AUTHORING.md), so the report is advisory: failures are
        # recorded but never block the delivery gate.
        ("conversation-stress", [PYTHON, "-I", "-X", "utf8",
                                 "tools/stress_coverage.py"]),
    ]
    results = [_run(name, argv) for name, argv in checks]
    # The stress report is advisory: stress is optional per sentence, so a
    # partial rollout must never block the delivery gate.
    stress = next((r for r in results if r.name == "conversation-stress"), None)
    if stress is not None and not stress.ok:
        results.remove(stress)
        results.append(ValidatorResult(
            stress.name, True,
            stress.summary + "（未全量标注，不阻断）", stress.output))
    if with_data_viz:
        if NODE:
            results.append(_run("data-viz", [
                NODE, "apps/data-viz/web/scripts/build-content.mjs", "--check",
            ]))
        else:
            results.append(ValidatorResult("data-viz", False, "找不到 node，无法校验 data-viz 内容"))
    return results
