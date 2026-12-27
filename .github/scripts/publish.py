#!/usr/bin/env python3
"""Create/publish GitHub Release for Notera from dist-release/ and upload signed latest.json + bilingual update-feed.json."""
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
        url,
        data=data,
        method=method,
        headers={
            "Authorization": f"Bearer {TOKEN}",
            "Accept": "application/vnd.github+json",
            "User-Agent": UA,
            "Content-Type": content_type,
        },
    )
    with urllib.request.urlopen(req, timeout=60) as r:
        body = r.read().decode("utf-8")
        return json.loads(body) if body else {}


def _unescape_js_string(s: str) -> str:
    return (
        s.replace('\\"', '"')
        .replace("\\'", "'")
        .replace("\\n", " ")
        .replace("\\\\", "\\")
        .strip()
    )


def _extract_js_string_array(array_body: str) -> list[str]:
    items = []
    for m in re.finditer(r'"((?:[^"\\]|\\.)*)"|\'((?:[^\'\\]|\\.)*)\'', array_body):
        val = m.group(1) if m.group(1) is not None else m.group(2)
        cleaned = _unescape_js_string(val)
        if cleaned:
            items.append(cleaned)
    return items


def _extract_from_changelog_md(version: str) -> list[str]:
    md_path = Path("CHANGELOG.md")
    if not md_path.exists():
        return []
    src = md_path.read_text(encoding="utf-8")
    m = re.search(
        rf"^##\s+\[?v?{re.escape(version)}\]?.*$([\s\S]*?)(?=^##\s+|\Z)",
        src,
        re.MULTILINE,
    )
    if not m:
        return []
    bullets = []
    for line in m.group(1).splitlines():
        t = line.strip()
        if t.startswith(("- ", "* ")):
            item = t[2:].strip()
            if item:
                bullets.append(item)
    return bullets


def extract_changelog_bullets(version: str):
    cl_path = Path("src/js/changelog.js")
    if cl_path.exists():
        src = cl_path.read_text(encoding="utf-8")
        # Locate the specific release block for `version`
        block_re = re.compile(
            rf'version:\s*["\']{re.escape(version)}["\'][\s\S]*?en:\s*\[([\s\S]*?)\]\s*,\s*fa:\s*\[([\s\S]*?)\]',
            re.MULTILINE,
        )
        m = block_re.search(src)
        if m:
            en_items = _extract_js_string_array(m.group(1))
            fa_items = _extract_js_string_array(m.group(2))
            if en_items or fa_items:
                return (
                    en_items or [f"Notera v{version} release."],
                    fa_items or en_items or [f"نسخه v{version} برنامه Notera منتشر شد."],
                )

    md_bullets = _extract_from_changelog_md(version)
    if md_bullets:
        return md_bullets, md_bullets

    return [f"Notera v{version} release."], [f"نسخه v{version} برنامه Notera منتشر شد."]


def build_bilingual_notes_md(en_bullets: list[str], fa_bullets: list[str]) -> str:
    # Use `## EN` and `## FA` markers so BOTH legacy (<= v0.12.0) and new (>= v0.12.1)
    # Notera pre-update modals parse localized bullets cleanly before downloading.
    en_block = "## EN\n" + "\n".join(f"- {b}" for b in en_bullets)
    fa_block = "## FA\n" + "\n".join(f"- {b}" for b in fa_bullets)
    return f"{en_block}\n\n{fa_block}"


def upload_asset(rel_id: int, upload_base: str, existing_assets: list, name: str, data: bytes, content_type: str):
    for a in existing_assets:
        if a["name"] == name:
            gh_api("DELETE", f"/repos/{OWNER_REPO}/releases/assets/{a['id']}")
    return gh_api("POST", f"{upload_base}?name={name}", content_type=content_type, raw_bytes=data)


def main() -> int:
    if not TAG or not TOKEN:
        print("TAG and GH_TOKEN are required.", file=sys.stderr)
        return 1

    version = TAG.lstrip("v")
    dist = Path("dist-release")
    exe_files = sorted(dist.glob("Notera-*-setup.exe"))
    if not exe_files:
        print("No Notera-*-setup.exe found in dist-release/.", file=sys.stderr)
        return 1
    exe_path = exe_files[0]
    sig_path = Path(f"{exe_path}.sig")
    sha_path = Path(f"{exe_path}.sha256")

    signature = sig_path.read_text(encoding="utf-8").strip() if sig_path.exists() else ""
    sha256 = sha_path.read_text(encoding="utf-8").strip() if sha_path.exists() else ""

    if REQUIRE_SIG and not signature:
        print("ERROR: REQUIRE_UPDATER_SIGNATURE=1 but .sig file is missing!", file=sys.stderr)
        return 1

    en_bullets, fa_bullets = extract_changelog_bullets(version)
    notes_md = build_bilingual_notes_md(en_bullets, fa_bullets)

    releases = gh_api("GET", f"/repos/{OWNER_REPO}/releases?per_page=20")
    rel = next((r for r in releases if r.get("tag_name") == TAG), None)
    if not rel:
        rel = gh_api("POST", f"/repos/{OWNER_REPO}/releases", {
            "tag_name": TAG,
            "name": f"Notera {TAG}",
            "body": notes_md,
            "draft": False,
            "prerelease": False,
        })
    else:
        rel = gh_api("PATCH", f"/repos/{OWNER_REPO}/releases/{rel['id']}", {
            "name": f"Notera {TAG}",
            "body": notes_md,
            "draft": False,
            "prerelease": False,
        })

    rel_id = rel["id"]
    upload_base = rel["upload_url"].split("{")[0]
    assets = rel.get("assets", [])

    exe_up = upload_asset(rel_id, upload_base, assets, exe_path.name, exe_path.read_bytes(), "application/octet-stream")
    if sig_path.exists():
        upload_asset(rel_id, upload_base, assets, sig_path.name, sig_path.read_bytes(), "text/plain")
    if sha_path.exists():
        upload_asset(rel_id, upload_base, assets, sha_path.name, sha_path.read_bytes(), "text/plain")

    extra_patterns = [
        ("*.apk", "application/vnd.android.package-archive"),
        ("*.aab", "application/octet-stream"),
        ("*.dmg", "application/x-apple-diskimage"),
        ("*.AppImage", "application/octet-stream"),
        ("*.deb", "application/vnd.debian.binary-package"),
        ("*.rpm", "application/x-rpm"),
    ]
    for pat, mime in extra_patterns:
        for fp in sorted(dist.glob(pat)):
            upload_asset(rel_id, upload_base, assets, fp.name, fp.read_bytes(), mime)
            sha_fp = Path(f"{fp}.sha256")
            if sha_fp.exists():
                upload_asset(rel_id, upload_base, assets, sha_fp.name, sha_fp.read_bytes(), "text/plain")

    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    download_url = exe_up["browser_download_url"]
    latest_json = {
        "version": version,
        "notes": notes_md,
        "pub_date": now_iso,
        "platforms": {
            "windows-x86_64": {
                "signature": signature,
                "sha256": sha256,
                "url": download_url,
            }
        },
    }
    upload_asset(rel_id, upload_base, assets, "latest.json", json.dumps(latest_json, indent=2, ensure_ascii=False).encode("utf-8"), "application/json")

    feed_json = {
        "version": version,
        "pub_date": now_iso,
        "url": download_url,
        "sha256": sha256,
        "notes_en": en_bullets,
        "notes_fa": fa_bullets,
    }
    upload_asset(rel_id, upload_base, assets, "update-feed.json", json.dumps(feed_json, indent=2, ensure_ascii=False).encode("utf-8"), "application/json")

    print(f"Published Notera {TAG} | asset={exe_path.name} ({exe_path.stat().st_size} bytes) | sig_len={len(signature)} | sha256={sha256} | notes_en={len(en_bullets)} | notes_fa={len(fa_bullets)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
