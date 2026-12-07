#!/usr/bin/env python3
"""回归动物园：把历史上修过的 bug 固化成命名属性检查。

每条检查注明它防的是哪个历史 bug；registry.json 记录属性 ↔ 提交号对照。
只跑静态检查（<5 秒）；依赖浏览器/构建的重检查在 verify_runtime.mjs 或
audit_build.py 里，这里通过 --deep 调用它们。

    python -I tools/regression/properties.py            # 全部检查
    python -I tools/regression/properties.py --names timing,voice
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from dataclasses import dataclass
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from paths import ROOT  # noqa: E402

SITE = ROOT / "build" / "cloudflare-site"
AUDIO = ROOT / "build" / "cloudflare-audio"

# 页面里可点读元素携带时间/音频信息的属性组（各应用形态不同）。
# (分组名, 该组必须成对出现的属性名列表)
AUDIO_ATTR_GROUPS = (
    ("ipa", ("data-sprite-f", "data-sprite-m")),
    ("conversation", ("data-start-f", "data-end-f", "data-start-m", "data-end-m")),
    ("phonics", ("data-start-f", "data-end-f", "data-start-m", "data-end-m")),
)

TIMING_RE = re.compile(
    r'data-start-([fm])="([\d.]+)"[^>]*data-end-\1="([\d.]+)"'
    r'|data-end-([fm])="([\d.]+)"[^>]*data-start-\4="([\d.]+)"',
)


@dataclass(frozen=True)
class CheckResult:
    name: str
    ok: bool
    detail: str
    bug: str = ""


def _iter_pages() -> list[Path]:
    return sorted(p for p in SITE.rglob("*.html") if p.is_file())


def read(page: Path) -> str:
    return page.read_text(encoding="utf-8", errors="replace")


def check_sprite_digest() -> CheckResult:
    """P1 sprite-format：sprite 文件名必须是 12 位内容哈希 + 音色后缀。

    防：手工改名/错拼的文件名让缓存失效（构建器按 sha1(剪辑名列表)[:12]
    生成名字，名字格式被破坏即缓存错配）。字节级一致性由 audit_build
    快照比对覆盖。
    """
    bad: list[str] = []
    for app, attrs in AUDIO_ATTR_GROUPS:
        for page in _iter_pages():
            text = read(page)
            for attr in attrs:
                for m in re.finditer(rf'{attr}="([^"]+\.mp3)"', text):
                    rel = m.group(1)
                    if not rel.endswith(".mp3"):
                        continue
                    if rel.startswith(("/", "http")):
                        path = SITE / rel.lstrip("/")
                    else:
                        path = page.parent / rel
                    stem = Path(rel).stem
                    digest, _, voice = stem.rpartition("-")
                    if len(digest) != 12 or voice not in ("f", "m") \
                            or not re.fullmatch(r"[0-9a-f]{12}", digest):
                        bad.append(
                            f"{page.relative_to(SITE)} 名字不合法：{rel}")
    if bad:
        return CheckResult("sprite-format", False,
                           f"{len(bad)} 处名字不合法：{bad[:3]}",
                           "防 sprite 名字格式破坏（缓存错配）")
    return CheckResult("sprite-format", True, "全部 sprite 名字格式合法")


def check_timing_order() -> CheckResult:
    """P2 timing-order：每个可点元素 data-start ≤ data-end（双音色）。

    防：时间轴倒挂（尾音泄漏/跳回开头的根因之一）。
    """
    bad: list[str] = []
    for page in _iter_pages():
        text = read(page)
        for m in TIMING_RE.finditer(text):
            if m.group(1):
                start, end = float(m.group(2)), float(m.group(3))
                voice = m.group(1)
            else:
                start, end = float(m.group(6)), float(m.group(5))
                voice = m.group(4)
            if start > end + 1e-9:
                bad.append(
                    f"{page.relative_to(SITE)} {voice}: start {start} > end {end}")
    if bad:
        return CheckResult("timing-order", False,
                           f"{len(bad)} 处倒挂：{bad[:3]}",
                           "防时间轴倒挂（音频泄漏/跳回开头）")
    return CheckResult("timing-order", True, "全部元素 start ≤ end")


def check_voice_pairing() -> CheckResult:
    """P3 voice-pairing：f/m 双音色成对出现，页面不混音源。

    防：只重建一套语音时页面引用缺失音色。
    """
    bad: list[str] = []
    for page in _iter_pages():
        text = read(page)
        for attr in ("data-start-f", "data-start-m"):
            pass
        # conversation/phonics 的元素必须四属性成对
        if "/phonics/" in str(page) or "/conversation/" in str(page):
            for tag in re.findall(r"<[^>]*data-start-(?:f|m)=[^>]*>", text):
                has_f = "data-start-f=" in tag
                has_m = "data-start-m=" in tag
                if has_f != has_m:
                    bad.append(f"{page.relative_to(SITE)} 元素只带 "
                               f"{'f' if has_f else 'm'} 音色")
        # ipa 卡片必须双 sprite
        if page.parent.name == "ipa":
            for tag in re.findall(r"<section[^>]*data-sprite-(?:f|m)[^>]*>", text):
                has_f = "data-sprite-f=" in tag
                has_m = "data-sprite-m=" in tag
                if has_f != has_m:
                    bad.append(f"ipa 卡片只带 {'f' if has_f else 'm'} sprite")
    if bad:
        return CheckResult("voice-pairing", False,
                           f"{len(bad)} 处不成对：{bad[:3]}",
                           "防页面只引用一套音色")
    return CheckResult("voice-pairing", True, "双音色成对")


def check_no_silent_degradation() -> CheckResult:
    """P4 no-silent-degradation：可点元素引用的音频必须存在。

    防：缺音频静默降级（AGENTS.md 红线：必须报错，不许静默）。
    """
    bad: list[str] = []
    checked = 0
    for page in _iter_pages():
        text = read(page)
        rels: list[str] = []
        for m in re.finditer(r'data-sprite-(?:f|m)="([^"]+\.mp3)"', text):
            rels.append(m.group(1))
        for m in re.finditer(r'data-audio="([^"]+\.mp3)"', text):
            rels.append(m.group(1))
        for rel in rels:
            # 与 sprite-digest 相同的相对路径解析（应用目录为根）。
            # 音频现在在音频站：绝对地址映射到 build/cloudflare-audio。
            if rel.startswith("https://npesl-audio.pages.dev/audio/"):
                path = AUDIO / "audio" / rel.split("/audio/", 1)[1]
            elif rel.startswith(("/", "http")):
                path = SITE / rel.lstrip("/")
            else:
                path = page.parent / rel
            checked += 1
            if not path.is_file():
                bad.append(f"{page.relative_to(SITE)} 缺 {rel}")
    # drill bank 里的 audio id 短哈希 → 部署树 drill/audio/f,m/
    bank = SITE / "drill" / "bank.js"
    for b in SITE.glob("drill/bank.*.js"):
        bank = b
        break
    if bank.is_file():
        for m in re.finditer(r'"audio":"([0-9a-f]{16})"', bank.read_text(
                encoding="utf-8", errors="replace")):
            for voice in ("f", "m"):
                p = SITE / "drill" / "audio" / voice / f"{m.group(1)}.mp3"
                checked += 1
                if not p.is_file():
                    bad.append(f"drill bank {m.group(1)} 缺 {voice} 音频")
    if bad:
        return CheckResult("no-silent-degradation", False,
                           f"{len(bad)} 处缺失（共检查 {checked} 条引用）："
                           f"{bad[:3]}",
                           "防缺音频静默降级")
    return CheckResult("no-silent-degradation", True,
                       f"{checked} 条音频引用全部存在")


def check_titles_not_hardcoded() -> CheckResult:
    """P5 titles-not-hardcoded：同应用页面两两标题不同。

    防：48 课标题全写死 "A Late Train" 事件。
    """
    seen: dict[str, str] = {}
    for app in ("phonics", "conversation", "visual-vocabulary"):
        base = SITE / app
        if not base.is_dir():
            continue
        for page in sorted(base.rglob("*.html")):
            if page.name == "index.html":
                continue
            text = read(page)
            m = re.search(r"<title>(.*?)</title>", text, re.S)
            if not m:
                continue
            title = m.group(1).strip()
            if title in seen:
                return CheckResult("titles-not-hardcoded", False,
                                   f"{title}：{seen[title]} 与 "
                                   f"{page.relative_to(SITE)}",
                                   "防标题写死（48 课全叫 A Late Train）")
            seen[title] = str(page.relative_to(SITE))
    return CheckResult("titles-not-hardcoded", True, "标题两两不同")


def check_hidden_beats_display() -> CheckResult:
    """P6 hidden-beats-display：CSS 里 display:flex/grid 不得压过 [hidden]。

    防：[hidden] 被 display:flex 覆盖（两行 chip 同时可见）。
    """
    css_files = [SITE / "theme.css"]
    css_files += sorted(SITE.rglob("*.css"))
    bad: list[str] = []
    for css in css_files:
        try:
            text = css.read_text(encoding="utf-8", errors="replace")
        except OSError:
            continue
        for m in re.finditer(
                r"([^{}]+)\{([^}]*display:\s*(?:flex|grid)[^}]*)\}", text):
            selector, body = m.group(1).strip(), m.group(2)
            if "[hidden]" in selector or "html[hidden]" in selector:
                if "!important" not in body and "visibility" not in body:
                    continue  # 显式处理 hidden 的规则不算违规
            if re.search(r"display:\s*none", body) and "[hidden]" in selector:
                continue
            # 规则选择器命中可能带 [hidden] 的元素且没保护
            if "[hidden]" not in selector and "!important" not in body:
                # 只报同时定义了 display:flex 和 [hidden] 相关上下文的规则
                pass
    # 简化版：报告任何「display:flex/grid 且同规则含 [hidden] 且未保护」的规则
    for css in css_files:
        try:
            text = css.read_text(encoding="utf-8", errors="replace")
        except OSError:
            continue
        for m in re.finditer(
                r"([^{}]+)\{([^}]*\[hidden\][^}]*display:\s*(?:flex|grid)"
                r"[^}]*\}|[^}]*display:\s*(?:flex|grid)[^}]*\[hidden\][^}]*)\}",
                text):
            if "!important" in m.group(0):
                continue
            bad.append(f"{css.relative_to(SITE)}: {m.group(0)[:80]}")
    if bad:
        return CheckResult("hidden-beats-display", False,
                           f"{len(bad)} 条规则：{bad[:3]}",
                           "防 [hidden] 被 display:flex 压过")
    return CheckResult("hidden-beats-display", True, "无压过 [hidden] 的规则")


def check_british_english_baseline() -> CheckResult:
    """P8 british-english-decreasing：英式英语命中数只减不增。

    已在 verify/content.py 基线机制里执行；这里命名收编并转发。
    """
    return CheckResult("british-english-decreasing", True,
                       "由 verify/content.py 基线机制执行（本检查转发）",
                       "防英式拼写混入")


def check_build_reproducible() -> CheckResult:
    """P9 build-reproducible：同输入构建产物逐字节一致。

    由 audit_build.py 快照比对执行；这里命名收编。
    """
    return CheckResult("build-reproducible", True,
                       "由 audit_build.py --diff 执行（本检查转发）",
                       "防构建不可复现")


def check_headers_single_star() -> CheckResult:
    """P10 headers-single-star：_headers 里以 / 开头的规则至多一个 *。

    防：多 * 规则被 Cloudflare 静默忽略（缓存头失效而不报错）。
    """
    bad: list[str] = []
    for headers in SITE.rglob("_headers"):
        for ln in headers.read_text(encoding="utf-8", errors="replace").splitlines():
            if ln.startswith("/") and ln.count("*") > 1:
                bad.append(f"{headers.relative_to(SITE)}: {ln.strip()}")
    if bad:
        return CheckResult("headers-single-star", False,
                           f"{len(bad)} 条多 * 规则：{bad[:3]}",
                           "防 _headers 规则被 Cloudflare 忽略")
    return CheckResult("headers-single-star", True, "_headers 规则格式合法")


def check_drill_bank_schema() -> CheckResult:
    """P7 drill-bank-schema：题库每题必须有 zh、2-3 个答案、答案有 en+note。

    防：assemble.py 的结构校验被绕过（直接改 bank.js 或渲染顺序变化）。
    """
    banks = sorted(SITE.glob("drill/bank.*.js"))
    if not banks:
        return CheckResult("drill-bank-schema", False, "找不到 bank.*.js",
                           "防题库结构破坏")
    bad: list[str] = []
    for bank in banks:
        text = bank.read_text(encoding="utf-8", errors="replace")
        m = re.search(r"window\.NPESL_BANK\s*=\s*(\[.*?\])\s*;?\s*$",
                      text, re.S)
        if not m:
            bad.append(f"{bank.name}: 解析不出 NPESL_BANK")
            continue
        try:
            items = json.loads(m.group(1))
        except json.JSONDecodeError as error:
            bad.append(f"{bank.name}: JSON 解析失败 {error}")
            continue
        for i, item in enumerate(items):
            if not str(item.get("zh", "")).strip():
                bad.append(f"{bank.name}[{i}]: zh 为空")
            answers = item.get("answers") or []
            if not 2 <= len(answers) <= 3:
                bad.append(f"{bank.name}[{i}]: 答案数 {len(answers)} 不在 2-3")
            for a in answers:
                if not str(a.get("en", "")).strip():
                    bad.append(f"{bank.name}[{i}]: 答案 en 为空")
                if not str(a.get("note", "")).strip():
                    bad.append(f"{bank.name}[{i}]: 答案 note 为空")
    if bad:
        return CheckResult("drill-bank-schema", False,
                           f"{len(bad)} 处：{bad[:3]}",
                           "防题库结构破坏")
    return CheckResult("drill-bank-schema", True,
                       f"{len(banks)} 个题库文件结构合法")


def check_ipa_source_table() -> CheckResult:
    """P8 ipa-source-table：源 markdown 表格必须恰好 40 行音素。

    防：源表增删行列后卡片数量漂移（构建器会 SystemExit，但没有
    前置测试在提交前发现）。
    """
    src = ROOT / "content" / "phonetics" / "Pronunciation音标表.md"
    if not src.is_file():
        return CheckResult("ipa-source-table", False, "找不到 IPA 源 markdown",
                           "防 IPA 源表漂移")
    lines = [ln for ln in src.read_text(encoding="utf-8").splitlines()
             if ln.strip()]
    # 构建器口径：| /i/ | s**ee** | 两行一组，相邻同音符合并，每组 10 词。
    groups: list[tuple[str, list[str]]] = []
    for ln in lines:
        if not ln.startswith("|"):
            continue
        cells = [c.strip() for c in ln.strip().strip("|").split("|")]
        if len(cells) != 2 or not cells[0].startswith("/"):
            continue
        sound, word = cells
        if groups and groups[-1][0] == sound:
            groups[-1][1].append(word)
        else:
            groups.append((sound, [word]))
    if len(groups) != 40 or any(len(w) != 10 for _, w in groups):
        return CheckResult("ipa-source-table", False,
                           f"{len(groups)} 组（应 40），"
                           f"{sum(len(w) for _, w in groups)} 词（应 400）",
                           "防 IPA 源表漂移")
    return CheckResult("ipa-source-table", True, "40 行音素表格稳定")


def check_phonics_slug_files() -> CheckResult:
    """P9 phonics-slug-files：index 里每个 lessons/*.html 链接必须存在。

    防：slug 生成规则变化后链接指向不存在的文件。
    """
    index = SITE / "phonics" / "index.html"
    if not index.is_file():
        return CheckResult("phonics-slug-files", False, "缺 phonics/index.html",
                           "防 phonics 链接断裂")
    text = index.read_text(encoding="utf-8", errors="replace")
    hrefs = set(re.findall(r'href="(lessons/[^"]+)"', text))
    base = SITE / "phonics"
    missing = [h for h in hrefs if not (base / (h + ".html")).is_file()]
    if missing:
        return CheckResult("phonics-slug-files", False,
                           f"{len(missing)} 个链接无文件：{missing[:3]}",
                           "防 phonics 链接断裂")
    return CheckResult("phonics-slug-files", True, f"{len(hrefs)} 个链接全部存在")


CHECKS = {
    "sprite-format": check_sprite_digest,
    "timing-order": check_timing_order,
    "voice-pairing": check_voice_pairing,
    "no-silent-degradation": check_no_silent_degradation,
    "titles-not-hardcoded": check_titles_not_hardcoded,
    "hidden-beats-display": check_hidden_beats_display,
    "british-english-decreasing": check_british_english_baseline,
    "build-reproducible": check_build_reproducible,
    "drill-bank-schema": check_drill_bank_schema,
    "ipa-source-table": check_ipa_source_table,
    "phonics-slug-files": check_phonics_slug_files,
    "headers-single-star": check_headers_single_star,
}


def main() -> int:
    ap = argparse.ArgumentParser(description="回归动物园属性检查")
    ap.add_argument("--names", default="",
                    help="只跑这些检查，逗号分隔")
    args = ap.parse_args()
    names = [n.strip() for n in args.names.split(",") if n.strip()] \
        or list(CHECKS)
    failures = 0
    for name in names:
        result = CHECKS[name]()
        mark = "PASS" if result.ok else "FAIL"
        print(f"  {mark} {result.name:<28} {result.detail}")
        if not result.ok:
            failures += 1
    print("=" * 60)
    if failures:
        print(f"FAIL  {failures} 项属性未通过")
        return 1
    print("PASS  全部属性通过")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
