#!/usr/bin/env python3
"""rsync 式目录同步：按 sha256 只拷贝有变化的文件，删除目标里多余的。

    from copy_tree import sync_tree
    sync_tree(src, dst, ignore=shutil.ignore_patterns(...))

与 shutil.copytree 的差异：
- 目标已存在时不再删除重建，而是逐文件比对（大小 + sha256），
  只写有变化的文件，删除目标里源里已不存在的文件。
- 产物字节级一致：没变的文件一个字节都不重写。
- 进度以「写入 N / 跳过 M」返回，便于装配步骤打印。
"""

from __future__ import annotations

import hashlib
import shutil
from collections.abc import Callable
from pathlib import Path


def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def _same_file(src: Path, dst: Path) -> bool:
    """大小一致且 sha256 一致才跳过；单文件比对失败会重写，不影响正确性。"""
    try:
        if src.stat().st_size != dst.stat().st_size:
            return False
        return _sha256(src) == _sha256(dst)
    except OSError:
        return False


def sync_tree(src: Path, dst: Path,
              ignore: Callable | None = None,
              delete: bool = True) -> tuple[int, int, int]:
    """把 src 同步到 dst。返回 (写入数, 跳过数, 删除数)。

    ignore 是 copytree 同款回调 (directory, names) -> 忽略名集合。
    delete=True 时删除目标里源里已不存在的文件（保持产物与源一致）。
    src 不存在时什么都不做，目标原样保留。
    """
    written = skipped = removed = 0
    src_resolved = src.resolve()
    dst_resolved = dst.resolve()

    def wanted(src_dir: Path, names: list[str]) -> set[str]:
        ignored = set()
        if ignore:
            ignored = set(ignore(src_dir, names))
        return {n for n in names if n not in ignored}

    for dirpath, dirnames, filenames in os_walk(src):
        rel_dir = Path(dirpath).relative_to(src_resolved)
        target_dir = dst_resolved / rel_dir if rel_dir != Path(".") else dst_resolved
        keep = wanted(Path(dirpath), dirnames + filenames)
        dirnames[:] = [n for n in dirnames if n in keep]
        target_dir.mkdir(parents=True, exist_ok=True)
        for name in sorted(filenames):
            if name not in keep:
                continue
            s = Path(dirpath) / name
            d = target_dir / name
            if d.exists() and _same_file(s, d):
                skipped += 1
                continue
            shutil.copy2(s, d)
            written += 1
        if delete:
            existing = {p.name for p in target_dir.iterdir()}
            for name in sorted(existing - keep):
                p = target_dir / name
                if p.is_dir():
                    shutil.rmtree(p)
                else:
                    p.unlink()
                removed += 1

    return written, skipped, removed


def os_walk(src: Path):
    """os.walk 包装，避免直接 import os 的样式不一致。"""
    import os
    for dirpath, dirnames, filenames in os.walk(src):
        yield dirpath, dirnames, filenames


def sync_file(src: Path, dst: Path) -> bool:
    """单文件同步：内容一致返回 False（未写），变化写入返回 True。"""
    if dst.exists() and _same_file(src, dst):
        return False
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, dst)
    return True


def main() -> int:
    import argparse
    ap = argparse.ArgumentParser(description="增量同步目录（按 sha256 只拷变化文件）")
    ap.add_argument("src")
    ap.add_argument("dst")
    args = ap.parse_args()
    written, skipped, removed = sync_tree(
        Path(args.src), Path(args.dst), delete=True)
    total = written + skipped
    print(f"写入 {written} / 跳过 {skipped} / 删除 {removed}（共 {total}）")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
