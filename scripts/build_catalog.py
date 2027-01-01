#!/usr/bin/env python3
"""Build the Pages site into an output folder.

Copies site/ and writes catalog.json, a snapshot of apps/*.json and of the
installer files in the platform folders. The site reads the repository live
from GitHub and only falls back to this snapshot when GitHub's API is busy.

Usage: python3 scripts/build_catalog.py [output_dir]   (default: _site)
"""
import json
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PLATFORMS = ("windows", "mac", "linux", "android")
IGNORED = {"readme", "readme.md", ".gitkeep", ".ds_store", "thumbs.db"}
SLUG = re.compile(r"^[a-z0-9][a-z0-9._-]*$", re.I)


def real_size(f: Path) -> int:
    """Size of the file, or of the real file when this is a Git LFS pointer."""
    size = f.stat().st_size
    if size < 300:
        text = f.read_text(encoding="utf-8", errors="ignore")
        m = re.search(r"^size (\d+)$", text, re.M)
        if text.startswith("version https://git-lfs") and m:
            return int(m.group(1))
    return size


def main() -> int:
    out = Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / "_site").resolve()
    if out.exists():
        shutil.rmtree(out)
    shutil.copytree(ROOT / "site", out)

    metas, problems = [], []
    for path in sorted((ROOT / "apps").glob("*.json")):
        slug = path.stem
        if slug.startswith("_") or not SLUG.match(slug):
            continue
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as err:
            problems.append(f"{path.relative_to(ROOT)}: {err}")
            continue
        if not isinstance(data, dict) or not data.get("name"):
            problems.append(f"{path.relative_to(ROOT)}: needs at least a \"name\"")
            continue
        metas.append([slug, data])

    files = []
    for platform in PLATFORMS:
        base = ROOT / platform
        if not base.is_dir():
            continue
        for f in sorted(base.rglob("*")):
            rel = f.relative_to(ROOT)
            if not f.is_file() or f.name.lower() in IGNORED:
                continue
            files.append({
                "platform": platform,
                # windows/<app>/<file> names the app; windows/<file> is matched by name.
                "slug": rel.parts[1] if len(rel.parts) >= 3 else None,
                "name": f.name,
                "path": rel.as_posix(),
                "size": real_size(f),
            })

    (out / "catalog.json").write_text(json.dumps({"metas": metas, "files": files}, indent=1), encoding="utf-8")
    (out / ".nojekyll").write_text("", encoding="utf-8")
    print(f"Built {out}: {len(metas)} app entries, {len(files)} installer files.")
    for p in problems:
        print(f"::error::{p}")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
