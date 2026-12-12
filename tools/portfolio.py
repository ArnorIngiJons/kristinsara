#!/usr/bin/env python3
"""
Portfolio content tool (standard library only).

Commands
--------
  python tools/portfolio.py build
      Validate every project folder in docs/content/projects/ and rebuild
      docs/content/projects/index.json, which the site uses to list projects.
      Run it after adding, removing or editing a project.

  python tools/portfolio.py new <slug>
      Create docs/content/projects/<slug>/ from tools/project-template/,
      with empty teikningar/, renders/, myndir/ and skjol/ folders.
      <slug> is the folder name and URL id: lowercase a-z, 0-9 and hyphens.

Projects with "published": false are skipped. Folders whose name starts
with "_" or "." are ignored.
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PROJECTS_DIR = ROOT / "docs" / "content" / "projects"
INDEX_FILE = PROJECTS_DIR / "index.json"
TEMPLATE_DIR = Path(__file__).resolve().parent / "project-template"

SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
URL_RE = re.compile(r"^https?://", re.IGNORECASE)

REQUIRED_FIELDS = ("title", "year", "summary")
# Fields copied into index.json (what the cards and filters need).
INDEX_FIELDS = ("title", "year", "location", "category", "status", "summary", "cover", "featured", "software")
MEDIA_FIELDS = ("drawings", "renders", "photos", "documents")
MEDIA_FOLDERS = ("teikningar", "renders", "myndir", "skjol")

LARGE_IMAGE_BYTES = 3 * 1024 * 1024
DEFAULT_ORDER = 1000


def year_key(value) -> int:
    """Latest 4-digit year in a value such as 2024 or "2022–2024"."""
    years = [int(y) for y in re.findall(r"\d{4}", str(value or ""))]
    return max(years) if years else 0


def referenced_files(data: dict, where: str, errors: list[str]):
    """Yield (field, path) for every file a project references."""
    if data.get("cover"):
        yield "cover", data["cover"]
    for field in MEDIA_FIELDS:
        items = data.get(field) or []
        if not isinstance(items, list):
            errors.append(f"{where}: '{field}' must be a list")
            continue
        for item in items:
            file = item if isinstance(item, str) else (item or {}).get("file")
            if file:
                yield field, file
            else:
                errors.append(f"{where}: an entry in '{field}' has no 'file'")


def check_project(folder: Path, errors: list[str], warnings: list[str]) -> dict | None:
    """Validate one project folder; return its index entry or None."""
    slug = folder.name
    where = f"{slug}/project.json"

    if not SLUG_RE.match(slug):
        errors.append(f"{slug}: folder name must use only a-z, 0-9 and hyphens "
                      "(no capitals, spaces or Icelandic letters)")
        return None

    project_file = folder / "project.json"
    if not project_file.is_file():
        errors.append(f"{slug}: project.json is missing")
        return None

    try:
        data = json.loads(project_file.read_text(encoding="utf-8-sig"))
    except json.JSONDecodeError as exc:
        errors.append(f"{where}: invalid JSON at line {exc.lineno}, column {exc.colno}: {exc.msg}")
        return None
    if not isinstance(data, dict):
        errors.append(f"{where}: top level must be an object {{ ... }}")
        return None

    if data.get("published", True) is False:
        print(f"  skipped (published: false): {slug}")
        return None

    for field in REQUIRED_FIELDS:
        if data.get(field) in (None, "", []):
            errors.append(f"{where}: required field '{field}' is empty")

    base = folder.resolve()
    for field, file in referenced_files(data, where, errors):
        if URL_RE.match(str(file)):
            continue
        target = (folder / str(file)).resolve()
        if base not in target.parents:
            errors.append(f"{where}: {field} path must stay inside the project folder: {file}")
        elif not target.is_file():
            errors.append(f"{where}: {field} file not found: {file}")
        elif target.suffix.lower() != ".pdf" and target.stat().st_size > LARGE_IMAGE_BYTES:
            size_mb = target.stat().st_size / 1024 / 1024
            warnings.append(f"{where}: {file} is {size_mb:.1f} MB; consider resizing to ~2400 px wide")

    order = data.get("order")
    if not isinstance(order, (int, float)):
        order = DEFAULT_ORDER

    entry = {"slug": slug}
    entry.update({key: data[key] for key in INDEX_FIELDS if key in data})
    entry["_sort"] = (order, -year_key(data.get("year")), str(data.get("title", "")).lower())
    return entry


def build() -> int:
    if not PROJECTS_DIR.is_dir():
        print(f"error: {PROJECTS_DIR} does not exist")
        return 1

    errors: list[str] = []
    warnings: list[str] = []
    entries = []
    for folder in sorted(p for p in PROJECTS_DIR.iterdir() if p.is_dir()):
        if folder.name.startswith(("_", ".")):
            continue
        entry = check_project(folder, errors, warnings)
        if entry:
            entries.append(entry)

    for message in warnings:
        print(f"  warning: {message}")
    if errors:
        for message in errors:
            print(f"  ERROR: {message}")
        print(f"\n{len(errors)} error(s). index.json was NOT updated.")
        return 1

    entries.sort(key=lambda e: e["_sort"])
    for entry in entries:
        del entry["_sort"]

    index = {"generated": date.today().isoformat(), "projects": entries}
    INDEX_FILE.write_text(json.dumps(index, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"OK: {len(entries)} project(s) written to {INDEX_FILE.relative_to(ROOT)}")
    return 0


def new(slug: str) -> int:
    if not SLUG_RE.match(slug):
        print("error: slug must use only a-z, 0-9 and hyphens, e.g. einbylishus-gardabae")
        return 1
    dest = PROJECTS_DIR / slug
    if dest.exists():
        print(f"error: {dest.relative_to(ROOT)} already exists")
        return 1

    shutil.copytree(TEMPLATE_DIR, dest)
    for name in MEDIA_FOLDERS:
        (dest / name).mkdir(exist_ok=True)

    print(f"Created {dest.relative_to(ROOT)}")
    print("Next: fill in project.json, add files to the subfolders, set \"published\": true,")
    print("      then run: python tools/portfolio.py build")
    return 0


def main(argv: list[str] | None = None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")

    parser = argparse.ArgumentParser(description="Portfolio content tool")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("build", help="validate projects and rebuild index.json")
    new_parser = sub.add_parser("new", help="create a new project folder from the template")
    new_parser.add_argument("slug", help="folder name / URL id, e.g. einbylishus-gardabae")

    args = parser.parse_args(argv)
    if args.command == "build":
        return build()
    return new(args.slug)


if __name__ == "__main__":
    sys.exit(main())
