#!/usr/bin/env python3
"""Assemble the NPESL public site from the source pages.

Cloudflare Pages caps a deployment at 20,000 files, and two voices of
Conversation Starters audio push the site past that.  The build therefore
splits into two deploy roots:

    build/cloudflare-site/          主站 → 项目 npesl
        index.html                  NPESL 入口页（apps/site/index.html）
        npesl-icon.png              分享卡片 / favicon
        phonics/                    自然拼读 48 课（index + lessons）
        ipa/                        美式英语音标表（index + audio）
        drill/                      Question Drill（index + audio/f,m）
        phenomena/                  常见发音现象 30 章
        collocation/                短语搭配 41 个主题
        conversation/               Conversation Starters 页面（Beginner / Intermediate / ESLSE）
        charts/                     数据图表英语（/charts/ 直达，首页不列入入口）

    build/cloudflare-audio/         音频站 → 项目 npesl-audio
        audio/ava/sprites/…         全部级别女声（每页一条 sprite）
        audio/andrew/sprites/…      全部级别男声
        _headers                    长缓存

页面里的音频地址由 apps/conversation/source/build_site.py 写入：
所有级别（含 ESLSE）都用 https://npesl-audio.pages.dev/audio/。

The directories are gitignored: they are deploy staging areas, not sources.
Run from anywhere:  python -I tools/build_cloudflare_site.py
"""

from __future__ import annotations

import html
import re
import shutil
import sys
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from copy_tree import sync_file, sync_tree  # noqa: E402
from paths import (AUDIO_OUT, AUDIO_URL, CONVERSATION_APP, DRILL_APP,
                   IPA_APP, PHENOMENA_APP, PHONICS_APP, COLLOCATION_APP,
                   DATA_VIZ_APP, SITE_APP, SITE_OUT, SITE_URL, TRAVEL_APP,
                   VISUAL_VOCAB_APP)
from themes import theme_boot

ROOT = Path(__file__).resolve().parent.parent
SITE_SRC = SITE_APP
PHONICS = PHONICS_APP
IPA = IPA_APP
PHENOMENA = PHENOMENA_APP
COLLOCATION = COLLOCATION_APP
DRILL = DRILL_APP
CONVERSATION = CONVERSATION_APP
TRAVEL = TRAVEL_APP
VISUAL_VOCAB = VISUAL_VOCAB_APP
DATA_VIZ = DATA_VIZ_APP
OUT = SITE_OUT

ICON = f"{SITE_URL}/npesl-icon.png"

HEADERS = """/fonts/*
  Cache-Control: public, max-age=31536000, immutable

/phonics/audio/*
  Cache-Control: public, max-age=31536000, immutable

/drill/bank.*.js
  Cache-Control: public, max-age=31536000, immutable

/collocation/data.*.js
  Cache-Control: public, max-age=31536000, immutable

/charts/assets/*
  Cache-Control: public, max-age=31536000, immutable

/charts/data/*.json
  Cache-Control: public, max-age=0, must-revalidate

/charts/data/charts/*.json
  Cache-Control: public, max-age=0, must-revalidate

/charts/data/expressions/*.json
  Cache-Control: public, max-age=0, must-revalidate

/charts/data/contexts/*.json
  Cache-Control: public, max-age=0, must-revalidate

/charts/data/previews/*.svg
  Cache-Control: public, max-age=0, must-revalidate

/visual-vocabulary/*.webp
  Cache-Control: public, max-age=2592000

/visual-vocabulary/*.jpg
  Cache-Control: public, max-age=2592000

/visual-vocabulary/*.css
  Cache-Control: public, max-age=0, must-revalidate

/visual-vocabulary/*.js
  Cache-Control: public, max-age=0, must-revalidate

/theme.css
  Cache-Control: public, max-age=0, must-revalidate

/theme.js
  Cache-Control: public, max-age=0, must-revalidate

/travel/index.html
  Cache-Control: public, max-age=0, must-revalidate

/travel/data.*.js
  Cache-Control: public, max-age=0, must-revalidate

/conversation/eslse/audio/*
  Cache-Control: public, max-age=31536000, immutable

/npesl-icon.png
  Cache-Control: public, max-age=604800
"""

AUDIO_HEADERS = """/*
  Cache-Control: public, max-age=31536000, immutable
  Access-Control-Allow-Origin: *
"""

# 旧页面缓存里还是主站下的 /conversation/audio/Ava/… 或 ESLSE 的相对
# audio/…，转给音频站。旧的 /phrasal/ 路径转给 /collocation/。
REDIRECTS = """/charts  /charts/  301
/data-viz/*  /charts/:splat  301
/data-viz  /charts/  301
/phrasal/*  /collocation/:splat  301
/phrasal  /collocation/  301
/conversation/audio/Ava/*  https://npesl-audio.pages.dev/audio/ava/:splat  301
/conversation/audio/ava/*  https://npesl-audio.pages.dev/audio/ava/:splat  301
/conversation/eslse/audio/*  https://npesl-audio.pages.dev/audio/:splat  301
/travel/audio/*  https://npesl-audio.pages.dev/audio/travel/:splat  301
/ipa/audio/*  https://npesl-audio.pages.dev/audio/ipa/:splat  301
/phonics/audio/*  https://npesl-audio.pages.dev/audio/phonics/:splat  301
/drill/audio/*  https://npesl-audio.pages.dev/audio/drill/:splat  301
/phenomena/audio/*  https://npesl-audio.pages.dev/audio/phenomena/:splat  301
/collocation/audio/*  https://npesl-audio.pages.dev/audio/collocation/:splat  301
/visual-vocabulary/home/audio/*  https://npesl-audio.pages.dev/audio/visual-vocabulary/home/:splat  301
/visual-vocabulary/clothing/audio/*  https://npesl-audio.pages.dev/audio/visual-vocabulary/clothing/:splat  301
/visual-vocabulary/packing/audio/*  https://npesl-audio.pages.dev/audio/visual-vocabulary/packing/:splat  301
/visual-vocabulary/body-parts/audio/*  https://npesl-audio.pages.dev/audio/visual-vocabulary/body-parts/:splat  301
/visual-vocabulary/cosmetics/audio/*  https://npesl-audio.pages.dev/audio/visual-vocabulary/cosmetics/:splat  301
/visual-vocabulary/cosmetics-qwen21/audio/*  https://npesl-audio.pages.dev/audio/visual-vocabulary/cosmetics-qwen21/:splat  301
/visual-vocabulary/my-home/audio/*  https://npesl-audio.pages.dev/audio/visual-vocabulary/my-home/:splat  301
/visual-vocabulary/supermarket/audio/*  https://npesl-audio.pages.dev/audio/visual-vocabulary/supermarket/:splat  301
/visual-vocabulary/fit/*  /visual-vocabulary/clothing/  301
/visual-vocabulary/fit  /visual-vocabulary/clothing/  301
"""

THEME_TAIL = '<script src="/theme.js" defer></script>'


@dataclass(frozen=True)
class BackLink:
    href: str
    label: str
    replace: bool = False


@dataclass(frozen=True)
class PageGroup:
    """One set of copied pages that get the same head, theme and back link."""

    base: Path
    pattern: str
    url: Callable[[str], str]
    back: BackLink
    skip: frozenset[str] = frozenset()
    # 自带样式与主题的应用（目前的 React 试点）不进 Solid Glass 主题层，
    # 否则 html[data-theme] 的材质规则会盖掉它自己的 coss 样式。
    theme: bool = True
    # 正文不显示 Inter 的应用可以关掉预载，避免多下一份用不到的字体。
    font_preload: bool = True


def write_page(path: Path, text: str) -> None:
    """Write without newline translation (Path.write_text gained newline= in 3.10)."""
    with path.open("w", encoding="utf-8", newline="") as fh:
        fh.write(text)


def inject_back(path: Path, href: str, label: str) -> None:
    text = path.read_text(encoding="utf-8")
    if 'class="npesl-back"' in text:
        return
    arrow = (
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" '
        'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" '
        'aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>'
    )
    link = f'<a class="npesl-back" href="{href}">{arrow}{label}</a>'
    for marker in ('<div class="page">', '<main class="page">'):
        if marker in text:
            text = text.replace(marker, marker + link, 1)
            write_page(path, text)
            return


def inject_theme(path: Path, font_preload: bool = True) -> None:
    text = path.read_text(encoding="utf-8")
    if "theme.css" in text or "npesl-theme-inline" in text:
        return
    head = theme_boot("/theme.css", font_preload=font_preload)
    match = re.search(r"</title>", text)
    if match:
        text = text[: match.end()] + "\n" + head + text[match.end():]
    elif "</head>" in text:
        text = text.replace("</head>", head + "\n</head>", 1)
    else:
        text = head + "\n" + text
    if "</body>" in text:
        text = text.replace("</body>", THEME_TAIL + "\n</body>", 1)
    else:
        text = text + "\n" + THEME_TAIL
    write_page(path, text)


def replace_back(path: Path, href: str, label: str) -> None:
    """Swap a product's own back link for the shared NPESL one."""
    text = path.read_text(encoding="utf-8")
    text = re.sub(r'\s*<a class="back" href="[^"]*">.*?</a>\n?', "\n",
                  text, count=1, flags=re.S)
    write_page(path, text)
    inject_back(path, href, label)


def inject_head(path: Path, url: str) -> None:
    text = path.read_text(encoding="utf-8")
    if "og:image" in text:
        return
    if "charset" not in text[:600].lower():
        text = '<meta charset="utf-8">\n' + text
    match = re.search(r"<title>(.*?)</title>", text, re.S)
    title = html.unescape(match.group(1)) if match else "NPESL"
    block = f"""
<link rel="icon" type="image/png" sizes="512x512" href="/npesl-icon.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta property="og:site_name" content="NPESL">
<meta property="og:title" content="{html.escape(title, quote=True)}">
<meta property="og:image" content="{ICON}">
<meta property="og:image:width" content="512">
<meta property="og:image:height" content="512">
<meta property="og:url" content="{SITE_URL}/{url}">
<meta property="og:type" content="website">"""
    if match:
        text = text[: match.end()] + block + text[match.end():]
    elif "<head>" in text:
        text = text.replace("<head>", "<head>" + block, 1)
    else:
        text = block + text
    write_page(path, text)



def finish_group(group: PageGroup) -> None:
    """Apply head → theme → back, in that order, to every page in a group.

    The order is load-bearing: inject_head and inject_theme both anchor on
    </title>, so swapping them changes the bytes of every page.  Every group
    gets the Solid Glass theme boot / theme.css / theme.js unless it sets
    `theme=False` and brings its own.
    """
    for page in sorted(group.base.glob(group.pattern)):
        if page.name in group.skip:
            continue
        inject_head(page, group.url(page.name))
        if group.theme:
            inject_theme(page, group.font_preload)
        if group.back.replace:
            replace_back(page, group.back.href, group.back.label)
        else:
            inject_back(page, group.back.href, group.back.label)


def drill_ignore(directory, names):
    """网页只要拼好的 sprite；逐条录音留在 apps/drill/audio/ 作母版。"""
    if Path(directory) == DRILL / "audio":
        return {"f", "m"}
    return set()


def phenomena_ignore(directory, names):
    """只要拼好的 sprite；逐条录音（audio/f、audio/m）不进部署包。"""
    skip = set(shutil.ignore_patterns("source", "__pycache__", "*.py", "*.md", "*.pdf")(
        directory, names))
    if Path(directory) == PHENOMENA / "audio":
        skip |= {"f", "m"}
    return skip


def collocation_ignore(directory, names):
    """主站只装页面；sprite 进音频站 /audio/collocation/。"""
    skip = set(shutil.ignore_patterns("source", "__pycache__", "*.py", "*.md", "*.pdf")(
        directory, names))
    if Path(directory) == COLLOCATION:
        skip |= {"audio"}
    return skip


def collocation_audio_ignore(directory, names):
    """逐条录音（audio/f、audio/m）留在应用目录，只发拼好的 sprite。"""
    if Path(directory) == COLLOCATION / "audio":
        return {"f", "m"}
    return set()


def send_audio(src: Path, dest: Path, label: str, ignore=None) -> None:
    """把一个应用的音频目录同步进音频站；主站只留页面。"""
    if not src.exists():
        print(f"警告：{label} 音频目录不存在，音频站未包含：{src}", file=sys.stderr)
        return
    AUDIO_OUT.mkdir(parents=True, exist_ok=True)
    sync_tree(src, dest, ignore=ignore)
    (AUDIO_OUT / "_headers").write_text(AUDIO_HEADERS, encoding="utf-8")


def travel_ignore(directory, names):
    """主站只装页面、静态数据与前端资源；逐句音频进音频站。"""
    skip = set(shutil.ignore_patterns("source", "__pycache__", "*.py", "*.md")(
        directory, names))
    if Path(directory) == TRAVEL:
        skip |= {"audio"}
    return skip


def ipa_ignore(directory, names):
    """主站只要页面与必要资源；音频进音频站 /audio/ipa/。"""
    skip = set(shutil.ignore_patterns("*.md")(directory, names))
    if Path(directory).name == "audio":
        skip |= set(names)
    return skip

def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    import argparse
    parser = argparse.ArgumentParser(description="装配 Cloudflare Pages 部署树")
    parser.add_argument("--no-image-opt", action="store_true",
                        help="Visual Vocabulary 保持 640px 原图（回滚用）")
    parser.add_argument("--with-data-viz", action="store_true",
                        help="兼容旧命令；数据图表英语现在默认装配到 /charts/（首页不列入）")
    args = parser.parse_args()

    vv_images = None
    if not args.no_image_opt:
        from build_vv_images import (ensure_derivatives, inject_lazy_attrs,
                                     overlay_derivatives)
        vv_images = (ensure_derivatives, inject_lazy_attrs, overlay_derivatives)
        built, skipped = vv_images[0]()
        print(f"  Visual Vocabulary 480px：生成 {built}，复用 {skipped}")

    # 增量装配：不删目标树，按 sha256 只写有变化的文件，删除源里已不存在的。
    # 首次装配（目标不存在）时 sync_tree 全部视为写入。
    OUT.mkdir(parents=True, exist_ok=True)

    # 入口页与图标
    for name in ("index.html", "theme.css", "theme.js", "npesl-icon.png",
                 "apple-touch-icon.png", "favicon-32.png", "favicon-16.png",
                 "favicon.ico"):
        sync_file(SITE_SRC / name, OUT / name)

    # 自托管字体：Inter latin / latin-ext（可变字体）
    fonts_src = SITE_SRC / "fonts"
    if not (fonts_src / "inter-latin-wght-normal.woff2").exists():
        print(f"错误：缺少 {fonts_src / 'inter-latin-wght-normal.woff2'}；"
              "先放回自托管字体再装配", file=sys.stderr)
        return 2
    sync_tree(fonts_src, OUT / "fonts")

    site_back = BackLink("/", "NPESL")

    # 自然拼读：目录页 + 48 课
    phonics_out = OUT / "phonics"
    phonics_out.mkdir(exist_ok=True)
    sync_file(PHONICS / "index.html", phonics_out / "index.html")
    sync_tree(PHONICS / "lessons", phonics_out / "lessons")
    send_audio(PHONICS / "audio", AUDIO_OUT / "audio" / "phonics", "自然拼读")
    finish_group(PageGroup(
        phonics_out, "index.html", lambda _: "phonics/", site_back))
    finish_group(PageGroup(
        phonics_out / "lessons", "*.html",
        lambda name: f"phonics/lessons/{name}",
        BackLink("/phonics/", "自然拼读")))

    # 美式英语音标表：单页 + 单词音频
    ipa_out = OUT / "ipa"
    sync_tree(IPA, ipa_out, ignore=ipa_ignore)
    # 页面只引用 sprite；逐词原始录音留在应用目录作母版。
    send_audio(IPA / "audio" / "sprites", AUDIO_OUT / "audio" / "ipa" / "sprites",
               "美式英语音标表")
    finish_group(PageGroup(
        ipa_out, "index.html", lambda _: "ipa/", site_back))

    # 常见发音现象：30 章 + 音频。页面由 React 应用（web/ → dist/）产出，
    # 自带 coss 样式与两套主题，所以不再注入 Solid Glass 主题层。
    phenomena_dist = PHENOMENA / "dist"
    phenomena_audio = PHENOMENA / "audio"
    if (phenomena_dist / "index.html").exists():
        phenomena_out = OUT / "phenomena"
        sync_tree(phenomena_dist, phenomena_out)
        if phenomena_audio.exists():
            send_audio(phenomena_audio, AUDIO_OUT / "audio" / "phenomena",
                       "发音现象", ignore=phenomena_ignore)
        finish_group(PageGroup(
            phenomena_out, "index.html", lambda _: "phenomena/", site_back,
            theme=False))
        finish_group(PageGroup(
            phenomena_out, "*.html", lambda name: f"phenomena/{name}",
            BackLink("/phenomena/", "常见发音现象", replace=True),
            frozenset({"index.html"}), theme=False))
        print("  常见发音现象：已包含")
    else:
        print("警告：apps/phenomena/dist 不存在；先跑 phenomena 构建")

    # 短语搭配：主题页 + 每页一条 sprite
    if COLLOCATION.exists():
        collocation_out = OUT / "collocation"
        sync_tree(COLLOCATION, collocation_out, ignore=collocation_ignore)
        send_audio(COLLOCATION / "audio", AUDIO_OUT / "audio" / "collocation",
                   "短语搭配", ignore=collocation_audio_ignore)
        finish_group(PageGroup(
            collocation_out, "index.html", lambda _: "collocation/", site_back,
            font_preload=False))
        finish_group(PageGroup(
            collocation_out, "*.html", lambda name: f"collocation/{name}",
            BackLink("/collocation/", "短语搭配", replace=True),
            frozenset({"index.html"}), font_preload=False))
        print("  短语搭配：已包含")
    else:
        print("警告：短语搭配目录不存在，未包含")

    # Question Drill：目录页 + 男女音频
    drill_out = OUT / "drill"
    drill_out.mkdir(exist_ok=True)
    sync_file(DRILL / "index.html", drill_out / "index.html")
    for bank in DRILL.glob("bank.*.js"):
        sync_file(bank, drill_out / bank.name)
    send_audio(DRILL / "audio", AUDIO_OUT / "audio" / "drill", "Question Drill",
               ignore=drill_ignore)
    finish_group(PageGroup(
        drill_out, "index.html", lambda _: "drill/", site_back))

    # 数据图表英语：部署在 /charts/，首页不列入入口。
    charts_dist = DATA_VIZ / "dist"
    if (charts_dist / "index.html").exists():
        charts_out = OUT / "charts"
        sync_tree(charts_dist, charts_out)
        finish_group(PageGroup(
            charts_out, "index.html", lambda _: "charts/", site_back))
        print("  数据图表英语：已包含 /charts/（首页不列入）")
    else:
        print("警告：数据图表英语 dist 不存在，先跑 build_all.py --only data-viz")

    # Conversation Starters：页面进主站，全部级别的两套语音进音频站。
    # 应用目录里的 source/ 是构建器，不属于部署内容。
    def conversation_ignore(directory, names):
        skip = set(shutil.ignore_patterns("source", "__pycache__", "*.py", "*.md")(
            directory, names))
        if Path(directory) == CONVERSATION:
            skip |= {"audio"}
        return skip

    if CONVERSATION.exists():
        sync_tree(CONVERSATION, OUT / "conversation",
                  ignore=conversation_ignore)
        audio_src = CONVERSATION / "audio"
        if audio_src.exists():
            # 音频站根目录由多个应用共用：只同步本应用自己的子目录，
            # 不能对整个 audio/ 做全覆盖同步，否则会把别家的目录删掉。
            AUDIO_OUT.mkdir(parents=True, exist_ok=True)
            for child in sorted(p for p in audio_src.iterdir() if p.is_dir()):
                sync_tree(child, AUDIO_OUT / "audio" / child.name)
            (AUDIO_OUT / "_headers").write_text(AUDIO_HEADERS, encoding="utf-8")
        else:
            print("警告：conversation/audio 不存在，"
                  "音频站未生成；先运行 build_site.py")
    else:
        print(f"警告：{CONVERSATION.relative_to(ROOT)} 不存在，"
              "Conversation Starters 未包含；先运行 build_site.py")

    # ESLSE 第七级与其余级别同源生成，页面同样进主站。
    eslse_dest = OUT / "conversation" / "eslse"
    if eslse_dest.exists():
        print("  Conversation Starters ESLSE：已包含")
    else:
        print("警告：conversation/eslse 不存在，"
              "ESLSE 未包含；先运行 build_site.py")

    # Visual Vocabulary：Home / Clothing / Packing List / Body Parts / Cosmetics
    # 五个卡片页；旧版 Cosmetics 与黑白 My Home 仍复制上线，只是不列入口。
    if VISUAL_VOCAB.exists():
        def vv_ignore(directory, names):
            skip = set(shutil.ignore_patterns(
                "source", "__pycache__", "*.py", "*.md", "*.pdf")(directory, names))
            # 各主题下的 audio/ 进音频站，主站只留图片与页面。
            if (Path(directory) / "audio").is_dir() and names and "audio" in names:
                skip |= {"audio"}
            return skip

        vv_out = OUT / "visual-vocabulary"
        sync_tree(VISUAL_VOCAB, vv_out, ignore=vv_ignore)
        for theme_dir in sorted(VISUAL_VOCAB.iterdir()):
            if theme_dir.is_dir() and (theme_dir / "audio").is_dir():
                send_audio(theme_dir / "audio",
                           AUDIO_OUT / "audio" / "visual-vocabulary" / theme_dir.name,
                           f"图解词汇 {theme_dir.name}")
        if vv_images:
            _, inject_lazy, overlay = vv_images
            copied = overlay(vv_out)
            print(f"  480px 图片已替换：{copied} 个")
        finish_group(PageGroup(
            vv_out, "index.html", lambda _: "visual-vocabulary/", site_back))
        for sub in ("home", "clothing", "packing", "body-parts",
                    "cosmetics", "cosmetics-qwen21", "my-home",
                    "supermarket"):
            finish_group(PageGroup(
                vv_out / sub, "*.html",
                lambda name, sub=sub: f"visual-vocabulary/{sub}/{name}",
                BackLink("/visual-vocabulary/", "Visual Vocabulary"),
                frozenset({"index.html"})))
            finish_group(PageGroup(
                vv_out / sub, "index.html",
                lambda _, sub=sub: f"visual-vocabulary/{sub}/",
                BackLink("/visual-vocabulary/", "Visual Vocabulary")))
        if vv_images:
            lazy = vv_images[1](vv_out)
            print(f"  lazy/async 图片：{lazy} 个")
        print("  Visual Vocabulary：已包含")
    else:
        print("警告：Visual Vocabulary 目录不存在，未包含")

    # 旅行英语：页面与静态数据进主站，逐句音频进音频站（与 Conversation 同构）
    if TRAVEL.exists():
        travel_out = OUT / "travel"
        sync_tree(TRAVEL, travel_out, ignore=travel_ignore)
        # 页面自带深色/浅色两套主题与返回入口（.npesl-back），
        # 再套 Solid Glass 主题层会盖掉它自己的配色，所以 theme=False。
        finish_group(PageGroup(
            travel_out, "index.html", lambda _: "travel/", site_back, theme=False))
        travel_audio = TRAVEL / "audio"
        if travel_audio.exists():
            AUDIO_OUT.mkdir(parents=True, exist_ok=True)
            sync_tree(travel_audio, AUDIO_OUT / "audio" / "travel")
            (AUDIO_OUT / "_headers").write_text(AUDIO_HEADERS, encoding="utf-8")
            print("  旅行英语：页面进主站，音频进音频站 /audio/travel/")
        else:
            print("警告：apps/travel/audio 不存在；先运行 build.py --audio",
                  file=sys.stderr)
    else:
        print("警告：旅行英语目录不存在，未包含")

    # 音频已迁往音频站：主站里旧的音频目录显式清掉，
    # 因为装配是增量同步，不再访问的目录不会自动消失。
    for stale in (OUT / "phonics" / "audio", OUT / "drill" / "audio",
                  OUT / "ipa" / "audio", OUT / "phenomena" / "audio",
                  OUT / "collocation" / "audio"):
        if stale.exists():
            shutil.rmtree(stale)
            print(f"  清理主站残留音频：{stale.relative_to(OUT)}")

    # Cloudflare Pages 的 _headers 每条规则只允许一个 *；两个 * 的规则会被忽略。
    bad_rules = [
        line for line in HEADERS.splitlines()
        if line.startswith("/") and line.count("*") > 1
    ]
    if bad_rules:
        print("错误：_headers 规则含有多个 *，Cloudflare 会忽略：", file=sys.stderr)
        for line in bad_rules:
            print(f"  {line}", file=sys.stderr)
        return 2

    (OUT / "_headers").write_text(HEADERS, encoding="utf-8")
    (OUT / "_redirects").write_text(REDIRECTS, encoding="utf-8")

    # 字体已自托管：任何页面还残留 Google Fonts 都说明有生成物没重建。
    stale = [
        p for p in OUT.rglob("*.html")
        if "fonts.googleapis.com" in p.read_text(encoding="utf-8")
        or "fonts.gstatic.com" in p.read_text(encoding="utf-8")
    ]
    if stale:
        print("错误：以下页面仍引用 Google Fonts，先重建对应应用：",
              file=sys.stderr)
        for path in stale[:10]:
            print(f"  {path.relative_to(OUT)}", file=sys.stderr)
        return 2

    def stats(path: Path) -> tuple:
        files = [p for p in path.rglob("*") if p.is_file()]
        return len(files), sum(p.stat().st_size for p in files) / 1024 / 1024

    files, size = stats(OUT)
    print(f"主站：{OUT.relative_to(ROOT)}")
    print(f"  文件 {files} 个，共 {size:.1f} MB")
    print(f"  入口：{SITE_URL}/")
    print(f"  自然拼读：{SITE_URL}/phonics/")
    print(f"  美式英语音标表：{SITE_URL}/ipa/")
    print(f"  Question Drill：{SITE_URL}/drill/")
    print(f"  常见发音现象：{SITE_URL}/phenomena/")
    print(f"  短语搭配：{SITE_URL}/collocation/")
    if args.with_data_viz:
        print(f"  数据图表英语：{SITE_URL}/data-viz/")
    if AUDIO_OUT.exists():
        afiles, asize = stats(AUDIO_OUT)
        print(f"音频站：{AUDIO_OUT.relative_to(ROOT)}")
        print(f"  文件 {afiles} 个，共 {asize:.1f} MB")
        print(f"  地址：{AUDIO_URL}/audio/")
    print(f"合计 {files + (stats(AUDIO_OUT)[0] if AUDIO_OUT.exists() else 0)} 个文件")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
