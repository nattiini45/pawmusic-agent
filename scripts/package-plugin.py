from __future__ import annotations

import argparse
import hashlib
import json
import re
from pathlib import Path, PurePosixPath
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path("plugins/pawmusic-agent").resolve(strict=True)
MANIFEST = json.loads((ROOT / "step.plugin.json").read_text(encoding="utf-8"))
VERSION = MANIFEST.get("version")
if not isinstance(VERSION, str) or not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?", VERSION):
    raise ValueError("Plugin manifest version must be a valid semantic version")
OUTPUT = Path(f"dist/pawmusic-agent-{VERSION}.zip").resolve(strict=False)
FILES = [
    "step.plugin.json",
    "README.md",
    "skills/pawmusic-agent/SKILL.md",
    "server/mcp-server.mjs",
    "server/state.mjs",
    "server/live-server.mjs",
    "server/window.mjs",
    "server/process.mjs",
    "server/position-window.ps1",
    "ui/index.html",
    "ui/styles.css",
    "ui/app.js",
    "ui/pipeline.js",
]

RESERVED = {
    "CON", "PRN", "AUX", "NUL",
    *(f"COM{index}" for index in range(1, 10)),
    *(f"LPT{index}" for index in range(1, 10)),
}

parser = argparse.ArgumentParser(description="Build or verify the portable Pawmusic Agent plugin ZIP.")
parser.add_argument("--replace", action="store_true", help="Replace an existing archive after validation.")
parser.add_argument("--check", action="store_true", help="Validate an existing archive without writing it.")
args = parser.parse_args()


def validate_name(name: str) -> None:
    candidate = PurePosixPath(name)
    if not name or "\\" in name or candidate.is_absolute():
        raise ValueError(f"Non-portable ZIP entry: {name}")
    if any(part in {"", ".", ".."} for part in candidate.parts):
        raise ValueError(f"Non-portable ZIP entry: {name}")
    for part in candidate.parts:
        if part.upper() in RESERVED or part.endswith((" ", ".")):
            raise ValueError(f"Reserved ZIP entry: {name}")


entries = []
for relative in FILES:
    source = ROOT / relative
    if not source.is_file():
        raise ValueError(f"Missing plugin file: {relative}")
    validate_name(relative)
    entries.append((source, relative))

if len({name.casefold() for _, name in entries}) != len(entries):
    raise ValueError("Duplicate ZIP entries after case folding")

OUTPUT.parent.mkdir(parents=True, exist_ok=True)
if OUTPUT.exists():
    if args.check:
        pass
    elif args.replace:
        OUTPUT.unlink()
    else:
        raise FileExistsError(f"Archive already exists: {OUTPUT}. Use --replace to rebuild it.")
elif args.check:
    raise FileNotFoundError(f"Archive does not exist: {OUTPUT}")

if not args.check:
    with ZipFile(OUTPUT, "x", compression=ZIP_DEFLATED, allowZip64=False) as archive:
        for source, name in entries:
            archive.write(source, arcname=name)

with ZipFile(OUTPUT) as archive:
    stored = [entry.filename for entry in archive.infolist()]
    if stored != [name for _, name in entries]:
        raise ValueError("ZIP entries do not match the reviewed plugin file list")
    if archive.testzip() is not None:
        raise ValueError("ZIP CRC validation failed")
    if "step.plugin.json" not in stored:
        raise ValueError("ZIP is missing the root plugin manifest")
    for source, name in entries:
        if archive.read(name) != source.read_bytes():
            raise ValueError(f"Archived bytes do not match current source: {name}")

sha256 = hashlib.sha256(OUTPUT.read_bytes()).hexdigest()
print(OUTPUT)
print(f"sha256={sha256}")
for entry in stored:
    print(entry)
