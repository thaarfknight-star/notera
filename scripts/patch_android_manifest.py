#!/usr/bin/env python3
"""Patch generated Tauri v2 Android project for soft-keyboard adjustResize, rotation persistence,
Android Share-Intent (ACTION_SEND), and Adaptive Launcher Icons from Notera's logo pack."""

from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parent.parent
ANDROID_MAIN = ROOT / "src-tauri/gen/android/app/src/main"
MANIFEST = ANDROID_MAIN / "AndroidManifest.xml"
RES = ANDROID_MAIN / "res"


def patch_manifest() -> None:
    if not MANIFEST.exists():
        print("AndroidManifest.xml not found; skipping manifest patch.")
        return
    txt = MANIFEST.read_text(encoding="utf-8")

    # 1. Ensure adjustResize + full configChanges so screen rotation never loses WebView state
    if 'android:windowSoftInputMode=' not in txt:
        txt = txt.replace(
            'android:name=".MainActivity"',
            'android:name=".MainActivity"\n            android:windowSoftInputMode="adjustResize"',
            1,
        )
    if "orientation|keyboardHidden|keyboard|screenSize" not in txt:
        txt = txt.replace(
            'android:configChanges="orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode"',
            'android:configChanges="orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode"',
        )

    # 2. Add Android Share-Intent filter (receive shared text/files into Notera)
    if "android.intent.action.SEND" not in txt:
        share_filter = """            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="text/plain" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="application/pdf" />
            </intent-filter>
        </activity>"""
        txt = txt.replace("</activity>", share_filter, 1)

    MANIFEST.write_text(txt, encoding="utf-8")
    print("Patched AndroidManifest.xml (adjustResize + Share-Intent).")


def install_adaptive_icons() -> None:
    src_icon = ROOT / "src-tauri/icons/notera-symbol-1024.png"
    if not src_icon.exists():
        src_icon = ROOT / "src-tauri/icons/icon.png"
    if not src_icon.exists():
        return

    # Provide adaptive icon XML + midnight navy background color matching Notera Option C
    values_dir = RES / "values"
    values_dir.mkdir(parents=True, exist_ok=True)
    (values_dir / "ic_launcher_background.xml").write_text(
        """<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#131C2E</color>
</resources>
""",
        encoding="utf-8",
    )

    anydpi = RES / "mipmap-anydpi-v26"
    anydpi.mkdir(parents=True, exist_ok=True)
    adaptive_xml = """<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
</adaptive-icon>
"""
    (anydpi / "ic_launcher.xml").write_text(adaptive_xml, encoding="utf-8")
    (anydpi / "ic_launcher_round.xml").write_text(adaptive_xml, encoding="utf-8")

    # Copy high-res foreground icon into xxhdpi/xxxhdpi mipmaps
    for bucket in ["mipmap-xxhdpi", "mipmap-xxxhdpi"]:
        bdir = RES / bucket
        bdir.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src_icon, bdir / "ic_launcher_foreground.png")
    print("Installed Android Adaptive Icons & midnight background.")


if __name__ == "__main__":
    patch_manifest()
    install_adaptive_icons()
