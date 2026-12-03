#!/usr/bin/env python3
"""Publish draft GitHub Release created by tauri-action and upload latest.json + bilingual update-feed.json."""
import json
import os
import re
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

OWNER_REPO = os.environ.get("GITHUB_REPOSITORY", "thaarfknight-star/notera")
TOKEN = os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN", "")
TAG = os.environ.get("TAG", "")
REQUIRE_SIG = os.environ.get("REQUIRE_UPDATER_SIGNATURE", "0") == "1"
UA = "Notera-Release-Publisher"

def gh_api(method, path, payload=None, content_type="application/json", raw_bytes=None):
    url = path if path.startswith("https://") else f"https://api.github.com{path}"
    data = raw_bytes if raw_bytes is not None else (json.dumps(payload).encode("utf-8") if payload is not None else None)
    req = urllib.request.Request(
        url, data=data, method=method,
        headers={
            "Authorization": f"Bearer {TOKEN}",
            "Accept": "application/vnd.github+json",
            "User-Agent": UA,
            "Content-Type": content_type,
        },
    )
    with urllib.request.urlopen(req, timeout=30) as r:
        body = r.read().decode("utf-8")
        return json.loads(body) if body else {}

def extract_changelog_bullets(version: str):
    cl_path = Path("src/js/changelog.js")
    if not cl_path.exists():
        return [f"Notera v{version} release."], [f"نسخه v{version} برنامه Notera منتشر شد."]
    src = cl_path.read_text(encoding="utf-8")
    m = re.search(rf'version:\s*"{re.escape(version)}"[\s\S]*?en:\s*\[([\s\S]*?)\],\s*fa:\s*\[([\s\S]*?)\]', src)
    if not m:
        return [f"Notera v{version} release."], [f"نسخه v{version} برنامه Notera منتشر شد."]
    en_items = re.findall(r'"((?:[^"\\]|\\.)*)"', m.group(1))
    fa_items = re.findall(r'"((?:[^"\\]|\\.)*)"', m.group(2))
    return en_items or [f"Notera v{version} release."], fa_items or [f"نسخه v{version} برنامه Notera منتشر شد."]

def main() -> int:
    if not TAG or not TOKEN:
        print("TAG and GH_TOKEN are required.", file=sys.stderr)
        return 1

    version = TAG.lstrip("v")
    releases = gh_api("GET", f"/repos/{OWNER_REPO}/releases?per_page=20")
    rel = next((r for r in releases if r.get("tag_name") == TAG), None)
    if not rel:
        print(f"Draft release for {TAG} not found.", file=sys.stderr)
        return 1

    rel_id = rel["id"]
    upload_base = rel["upload_url"].split("{")[0]
    assets = rel.get("assets", [])

    exe_asset = next((a for a in assets if a["name"].endswith(".exe")), None)
    sig_asset = next((a for a in assets if a["name"].endswith(".exe.sig")), None)
    if not exe_asset:
        print("No .exe installer asset found on draft release.", file=sys.stderr)
        return 1

    signature = ""
    if sig_asset:
        req = urllib.request.Request(sig_asset["url"], headers={"Authorization": f"Bearer {TOKEN}", "Accept": "application/octet-stream", "User-Agent": UA})
        with urllib.request.urlopen(req, timeout=30) as r:
            signature = r.read().decode("utf-8").strip()

    if REQUIRE_SIG and not signature:
        print("ERROR: REQUIRE_UPDATER_SIGNATURE=1 but signature is empty!", file=sys.stderr)
        return 1

    en_items, fa_items = extract_changelog_bullets(version)
    notes_combined = "## EN\n" + "\n".join(f"- {x}" for x in en_items) + "\n\n## FA\n" + "\n".join(f"- {x}" for x in fa_items)
    pub_date = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    latest = {
        "version": version,
        "notes": notes_combined,
        "pub_date": pub_date,
        "platforms": {
            "windows-x86_64": {
                "signature": signature,
                "url": exe_asset["browser_download_url"],
            }
        },
    }

    feed = {
        "latest": version,
        "published_at": pub_date,
        "download_url": exe_asset["browser_download_url"],
        "signed": bool(signature),
        "notes_i18n": {"en": en_items, "fa": fa_items},
    }

    for fname, obj in [("latest.json", latest), ("update-feed.json", feed)]:
        for existing in assets:
            if existing["name"] == fname:
                gh_api("DELETE", f"/repos/{OWNER_REPO}/releases/assets/{existing['id']}")
        raw = json.dumps(obj, indent=2, ensure_ascii=False).encode("utf-8")
        gh_api("POST", f"{upload_base}?name={fname}", content_type="application/json", raw_bytes=raw)
        print(f"Uploaded {fname}")

    gh_api("PATCH", f"/repos/{OWNER_REPO}/releases/{rel_id}", {
        "draft": False,
        "prerelease": False,
        "name": f"Notera v{version}",
        "body": f"## Notera v{version}\n\n{notes_combined}\n\n---\n- Windows NSIS Installer: `{exe_asset['name']}` ({exe_asset['size']:,} bytes)\n- Signed Updater Artifact: `{bool(signature)}`",
    })
    print(f"Published Notera {TAG} successfully (signed={bool(signature)}).")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
