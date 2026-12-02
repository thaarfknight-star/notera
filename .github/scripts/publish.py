import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

def main() -> int:
    version = os.environ.get("RELEASE_VERSION", "").lstrip("v")
    repo = os.environ.get("GITHUB_REPOSITORY", "thaarfknight-star/notera")
    if not version:
        print("RELEASE_VERSION is required", file=sys.stderr)
        return 1

    nsis_dir = Path("src-tauri/target/release/bundle/nsis")
    installers = sorted(nsis_dir.glob("*.exe"))
    if not installers:
        print(f"No NSIS installer found in {nsis_dir}", file=sys.stderr)
        return 1

    installer = installers[0]
    sig_file = Path(f"{installer}.sig")
    signature = sig_file.read_text(encoding="utf-8").strip() if sig_file.exists() else ""

    notes_en = os.environ.get("RELEASE_NOTES_EN", f"Notera v{version} release.")
    notes_fa = os.environ.get("RELEASE_NOTES_FA", f"نسخه v{version} برنامه Notera منتشر شد.")
    combined_notes = f"## EN\n- {notes_en}\n\n## FA\n- {notes_fa}"

    download_url = f"https://github.com/{repo}/releases/download/v{version}/{installer.name}"
    pub_date = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    latest = {
        "version": version,
        "notes": combined_notes,
        "pub_date": pub_date,
        "platforms": {
            "windows-x86_64": {
                "signature": signature,
                "url": download_url,
            }
        },
    }

    out_dir = Path("release-artifacts")
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "latest.json").write_text(json.dumps(latest, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Generated {out_dir / 'latest.json'} for v{version} (signed={bool(signature)})")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
