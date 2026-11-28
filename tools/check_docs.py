#!/usr/bin/env python3
"""检查项目文档的链接、导入、路由目标和不可见控制字符。

    .venv\\Scripts\\python.exe -I tools/check_docs.py

只检查文档结构，不判断数量、语音后端等业务事实是否仍然适用。
"""

from __future__ import annotations

import bisect
import os
import re
import sys
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import unquote, urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib.cli import utf8_stdout  # noqa: E402
from paths import ROOT  # noqa: E402

ROOT_FILES = ("AGENTS.md", "CLAUDE.md", "README.md")
MODULE_ROOTS = ("apps", "content", "miniprogram", "tools")
DOCUMENT_NAMES = {"README.md", "AUTHORING.md"}
EXCLUDED_DIRS = {
    ".git", ".ua", ".venv", "venv", "__pycache__", "node_modules",
    "build", "dist", "generated", "coverage", ".cache", ".next",
}
IMPORT_RE = re.compile(r"(?m)^[ \t]*@([^\s#]+\.md)(?:#[^\s]+)?[ \t]*$")
LINK_START_RE = re.compile(r"!?\[[^\]\n]*\]\(")
REFERENCE_RE = re.compile(r"(?m)^[ ]{0,3}\[[^\]\n]+\]:[ \t]*")
INLINE_CODE_RE = re.compile(r"(?<!`)(`+)(?!`)(.*?)(?<!`)\1(?!`)", re.DOTALL)
FENCE_RE = re.compile(r"(`{3,}|~{3,})")
TABLE_CODE_RE = re.compile(r"`([^`\n]+)`")


@dataclass(frozen=True)
class Problem:
    """一项文档问题；行号和列号从 1 开始。"""

    path: Path
    line: int
    column: int
    detail: str

    def location(self) -> str:
        try:
            name = self.path.relative_to(ROOT).as_posix()
        except ValueError:
            name = self.path.as_posix()
        return f"{name}:{self.line}:{self.column}"


def _documents() -> list[Path]:
    """收集根说明、docs 直属文档和各模块的维护说明。"""
    found = {ROOT / name for name in ROOT_FILES if (ROOT / name).is_file()}
    docs = ROOT / "docs"
    if docs.is_dir():
        found.update(path for path in docs.glob("*.md") if path.is_file())

    for module_root in MODULE_ROOTS:
        base = ROOT / module_root
        if not base.is_dir():
            continue
        for current, dirs, files in os.walk(base):
            dirs[:] = sorted(name for name in dirs if name not in EXCLUDED_DIRS)
            for name in files:
                if name in DOCUMENT_NAMES:
                    found.add(Path(current) / name)
    return sorted(found)


def _line_starts(text: str) -> list[int]:
    starts = [0]
    starts.extend(match.end() for match in re.finditer(r"\r\n?|\n", text))
    return starts


def _position(starts: list[int], offset: int) -> tuple[int, int]:
    line_index = bisect.bisect_right(starts, offset) - 1
    return line_index + 1, offset - starts[line_index] + 1


def _blank(chars: list[str], start: int, end: int) -> None:
    for index in range(start, end):
        if chars[index] not in "\r\n":
            chars[index] = " "


def _mask_fenced_code(text: str) -> str:
    """遮住围栏代码块，保留原文长度和行号。"""
    chars = list(text)
    offset = 0
    fence_char = ""
    fence_length = 0

    for line in text.splitlines(keepends=True):
        stripped = line.lstrip(" ")
        indent = len(line) - len(stripped)
        if fence_char:
            _blank(chars, offset, offset + len(line))
            body = stripped.rstrip("\r\n")
            match = re.match(re.escape(fence_char) + r"+", body)
            if (indent <= 3 and match and len(match.group()) >= fence_length
                    and not body[match.end():].strip(" \t")):
                fence_char = ""
                fence_length = 0
        else:
            match = FENCE_RE.match(stripped) if indent <= 3 else None
            if match:
                fence_char = match.group()[0]
                fence_length = len(match.group())
                _blank(chars, offset, offset + len(line))
        offset += len(line)

    return "".join(chars)


def _mask_code(text: str) -> str:
    """遮住代码示例，避免把示例里的链接或导入当成真实内容。"""
    masked = _mask_fenced_code(text)

    def blank_inline(match: re.Match[str]) -> str:
        value = match.group()
        return "".join(char if char in "\r\n" else " " for char in value)

    return INLINE_CODE_RE.sub(blank_inline, masked)


def _read_destination(text: str, start: int) -> tuple[str, int] | None:
    """读取行内链接目标，允许尖括号包裹和成对括号。"""
    while start < len(text) and text[start] in " \t":
        start += 1
    if start >= len(text):
        return None
    if text[start] == "<":
        end = text.find(">", start + 1)
        if end < 0 or "\n" in text[start + 1:end] or "\r" in text[start + 1:end]:
            return None
        return text[start + 1:end], start

    index = start
    depth = 0
    while index < len(text):
        char = text[index]
        if char == "\\" and index + 1 < len(text):
            index += 2
            continue
        if char == "(":
            depth += 1
        elif char == ")":
            if depth == 0:
                break
            depth -= 1
        elif char.isspace() and depth == 0:
            break
        index += 1
    if index == start:
        return None
    return text[start:index], start


def _check_target(source: Path, target: str, offset: int, starts: list[int],
                  kind: str, problems: list[Problem]) -> None:
    target = target.strip()
    if not target or target.startswith("#"):
        return
    try:
        parsed = urlsplit(target)
    except ValueError:
        line, column = _position(starts, offset)
        problems.append(Problem(source, line, column, f"{kind}地址无法识别：{target}"))
        return
    if parsed.scheme or parsed.netloc or target.startswith("//"):
        return
    if target.startswith("/"):
        return

    relative = unquote(parsed.path)
    if not relative:
        return
    candidate = (source.parent / relative).resolve()
    try:
        candidate.relative_to(ROOT)
    except ValueError:
        line, column = _position(starts, offset)
        problems.append(Problem(source, line, column,
                                f"{kind}目标超出本库：{target}"))
        return
    if not candidate.exists():
        line, column = _position(starts, offset)
        problems.append(Problem(source, line, column,
                                f"{kind}目标不存在：{target}"))


def _check_agents_routes(source: Path, text: str, starts: list[int],
                         problems: list[Problem]) -> None:
    """检查 AGENTS.md 任务路由表中写成本库路径的文档引用。"""
    heading = re.search(r"(?m)^##[ \t]+[^\n]*任务路由[^\n]*$", text)
    if not heading:
        return
    next_heading = re.search(r"(?m)^##[ \t]+", text[heading.end():])
    route_end = heading.end() + next_heading.start() if next_heading else len(text)
    route_text = text[heading.end():route_end]
    route_offset = heading.end()

    for match in re.finditer(r"(?m)^[ \t]*[^\n]*\|[^\n]*$", route_text):
        line_text = match.group()
        for code in TABLE_CODE_RE.finditer(line_text):
            target = code.group(1).strip().strip("<>").split("#", 1)[0]
            if not target.lower().endswith(".md") or " " in target:
                continue
            if re.search(r"<[^>]+>", target):
                continue
            offset = route_offset + match.start() + code.start(1)
            if any(char in target for char in "*?["):
                pattern = (source.parent / target).resolve()
                try:
                    local_pattern = pattern.relative_to(ROOT).as_posix()
                except ValueError:
                    line, column = _position(starts, offset)
                    problems.append(Problem(source, line, column,
                                            f"路由文档目标超出本库：{target}"))
                    continue
                if not list(ROOT.glob(local_pattern)):
                    line, column = _position(starts, offset)
                    problems.append(Problem(source, line, column,
                                            f"路由文档没有匹配文件：{target}"))
            else:
                _check_target(source, target, offset, starts, "路由文档", problems)


def _check_document(path: Path) -> list[Problem]:
    try:
        text = path.read_text(encoding="utf-8-sig")
    except UnicodeDecodeError:
        return [Problem(path, 1, 1, "文档不是有效的 UTF-8 编码")]
    except OSError:
        return [Problem(path, 1, 1, "无法读取文档，请确认文件存在且可读")]

    problems: list[Problem] = []
    starts = _line_starts(text)
    for match in re.finditer(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f﻿​]", text):
        line, column = _position(starts, match.start())
        codepoint = f"U+{ord(match.group()):04X}"
        problems.append(Problem(path, line, column, f"不可见控制字符 {codepoint}"))

    visible = _mask_code(text)
    visible_starts = _line_starts(visible)
    for match in LINK_START_RE.finditer(visible):
        destination = _read_destination(visible, match.end())
        if destination:
            target, offset = destination
            _check_target(path, target, offset, visible_starts, "链接", problems)

    for match in REFERENCE_RE.finditer(visible):
        destination = _read_destination(visible, match.end())
        if destination:
            target, offset = destination
            _check_target(path, target, offset, visible_starts, "链接", problems)

    for match in IMPORT_RE.finditer(visible):
        _check_target(path, match.group(1), match.start(1), visible_starts, "导入", problems)

    if path == ROOT / "AGENTS.md":
        route_text = _mask_fenced_code(text)
        _check_agents_routes(path, route_text, starts, problems)
    return problems


def check_docs() -> list[Problem]:
    """返回全部文档问题，供总自检复用。"""
    problems: list[Problem] = []
    for path in _documents():
        problems.extend(_check_document(path))
    return problems


def main() -> int:
    utf8_stdout()
    problems = check_docs()
    if problems:
        print(f"FAIL  文档检查发现 {len(problems)} 项问题")
        for problem in problems:
            print(f"  FAIL {problem.location()} · {problem.detail}")
        return 1
    print("PASS  文档链接、导入、路由目标和不可见控制字符检查通过")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
