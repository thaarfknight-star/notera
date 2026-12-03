#!/usr/bin/env python3
"""Verify src-tauri/Cargo.toml, package.json, and src-tauri/tauri.conf.json share the exact same version."""

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

cargo_text = (ROOT / "src-tauri/Cargo.toml").read_text(encoding="utf-8")
m = re.search(r'(?m)^\[package\][\s\S]*?^version\s*=\s*"([^"]+)"', cargo_text)
if not m:
    print("ERROR: could not parse [package] version from src-tauri/Cargo.toml", file=sys.stderr)
    sys.exit(1)
cargo_ver = m.group(1)

pkg_ver = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"]
tauri_ver = json.loads((ROOT / "src-tauri/tauri.conf.json").read_text(encoding="utf-8"))["version"]

if not (cargo_ver == pkg_ver == tauri_ver):
    print(
        f"ERROR: version mismatch!\n"
        f"  src-tauri/Cargo.toml:      {cargo_ver}\n"
        f"  package.json:              {pkg_ver}\n"
        f"  src-tauri/tauri.conf.json: {tauri_ver}",
        file=sys.stderr,
    )
    sys.exit(1)

print(f"OK: all manifests synced at version {cargo_ver}")
