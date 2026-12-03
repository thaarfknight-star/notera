#!/usr/bin/env python3
"""Verify all Notera workspace manifests share the exact same version."""

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

def cargo_ver(rel: str) -> str:
    txt = (ROOT / rel).read_text(encoding="utf-8")
    m = re.search(r'(?m)^\[package\][\s\S]*?^version\s*=\s*"([^"]+)"', txt)
    if not m:
        print(f"ERROR: could not parse version from {rel}", file=sys.stderr)
        sys.exit(1)
    return m.group(1)

versions = {
    "package.json": json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"],
    "src-tauri/Cargo.toml": cargo_ver("src-tauri/Cargo.toml"),
    "src-tauri/tauri.conf.json": json.loads((ROOT / "src-tauri/tauri.conf.json").read_text(encoding="utf-8"))["version"],
    "crates/notera-installer-core/Cargo.toml": cargo_ver("crates/notera-installer-core/Cargo.toml"),
    "crates/notera-setup/Cargo.toml": cargo_ver("crates/notera-setup/Cargo.toml"),
    "crates/notera-setup/tauri.conf.json": json.loads((ROOT / "crates/notera-setup/tauri.conf.json").read_text(encoding="utf-8"))["version"],
}

if len(set(versions.values())) != 1:
    print("ERROR: version mismatch!", file=sys.stderr)
    for k, v in versions.items():
        print(f"  {k}: {v}", file=sys.stderr)
    sys.exit(1)

print(f"OK: all manifests synced at version {next(iter(versions.values()))}")
