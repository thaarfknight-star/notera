<p align="center">
  <img src="docs/media/social-preview.png" alt="Notera Preview" width="100%" />
</p>

<p align="center">
  <img src="src/assets/icons/notera-icon-256.png" alt="Notera" width="96" />
</p>

<h1 align="center">NOTERA</h1>

<p align="center">
  <b>Capture • Organize • Create</b><br>
  A fast, lightweight, 100% offline-first <b>Rust + Tauri v2 + SQLite (WAL &amp; FTS5)</b> lecture notes and study studio for Windows 10/11 — featuring Surface Pen pressure &amp; palm rejection, AES-256-GCM encrypted sections, an Office-style File/Home Backstage &amp; Print Studio, full Persian RTL + Jalali calendar, and a unified Ed25519-verified installer &amp; updater.
</p>

<p align="center">
  <a href="https://github.com/thaarfknight-star/notera/releases/latest"><b>Download</b></a> ·
  <a href="#install">Install</a> ·
  <a href="#features">Features</a> ·
  <a href="#print-studio--exports">Print Studio</a> ·
  <a href="#security--privacy">Security</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#development">Development</a> ·
  <a href="CHANGELOG.md">Changelog</a>
</p>

<p align="center">
  <a href="https://github.com/thaarfknight-star/notera/actions/workflows/ci.yml"><img src="https://github.com/thaarfknight-star/notera/actions/workflows/ci.yml/badge.svg" alt="CI & Release"></a>
  <a href="https://github.com/thaarfknight-star/notera/releases/latest"><img src="https://img.shields.io/github/v/release/thaarfknight-star/notera?color=4169E1&label=release" alt="Latest release"></a>
  <a href="https://github.com/thaarfknight-star/notera/releases"><img src="https://img.shields.io/github/downloads/thaarfknight-star/notera/total?color=24A89A" alt="Downloads"></a>
  <img src="https://img.shields.io/badge/Windows-10%20%7C%2011-17243A" alt="Windows 10 | 11">
  <img src="https://img.shields.io/badge/Tauri%20v2-Rust%20%2B%20SQLite%20FTS5-4169E1" alt="Tauri v2 + Rust + SQLite FTS5">
  <a href="Cargo.toml"><img src="https://img.shields.io/badge/license-MIT-24A89A" alt="MIT License"></a>
</p>

<p align="center">
  <b>English</b> ·
  <a href="docs/readme/README.fa.md">فارسی</a>
</p>

<table>
  <tr>
    <td width="33%" valign="top">
      <b>100% Offline &amp; Instant Startup</b><br>
      No Electron, no cloud lock-in, zero telemetry. Powered by a bundled <b>SQLite WAL + FTS5</b> engine and a compact <b>~6.7 MB</b> unified Windows Setup with zero-flash dark/light startup.
    </td>
    <td width="33%" valign="top">
      <b>Built for Students &amp; Surface Pen</b><br>
      Organize <code>Notebooks &gt; Sections &gt; Pages</code> with rich text, LaTeX math, offline lecture audio, PDF Printout backgrounds, and pressure-sensitive Ink with Pen-Only Palm Rejection &amp; tail eraser.
    </td>
    <td width="33%" valign="top">
      <b>Office Backstage, Print Studio &amp; Persian RTL</b><br>
      Full Office-style File/Home Backstage, multi-sheet Print Studio (real Windows printers, N-up, grayscale, <code>Ctrl+P</code> in EN/FA), 7 export formats, Jalali dates, and Vazirmatn typography.
    </td>
  </tr>
</table>

---

## Install

Download the latest signed Windows installer from [**GitHub Releases**](https://github.com/thaarfknight-star/notera/releases/latest) (`Notera-<version>-setup.exe`):

- **Per-user install (no admin / no UAC):** Installs cleanly to `%LOCALAPPDATA%\Programs\Notera` with automatic Start Menu & optional Desktop shortcuts and automatic Windows Explorer icon cache refresh (`SHChangeNotify`).
- **Unified Setup + Verified Auto-Updater:** The same `Notera-Setup.exe` handles fresh installs, repairs, uninstalls, and in-app updates. Every in-app update verifies **both** its **Ed25519 minisign signature** and **SHA-256 digest** before launching `--update`.
- **Silent & CLI switches:**
  ```powershell
  # Silent install to default per-user directory
  .\Notera-0.7.4-setup.exe --silent

  # Custom folder without desktop shortcut
  .\Notera-0.7.4-setup.exe --dir "D:\Apps\Notera" --no-desktop

  # In-place update or silent uninstall
  .\Notera-0.7.4-setup.exe --update
  .\Notera-0.7.4-setup.exe --uninstall --silent
  ```

---

## Features

### Organization & Search
- **3-Level Hierarchy:** `Notebooks > Sections > Pages` with drag-and-drop reordering, Favorites, Trash recovery, and color-coded tags.
- **Instant Offline Search (FTS5):** Background SQLite full-text indexing with instant filtering and a keyboard-first **Command Palette (`Ctrl+K`)**.
- **Bilingual EN / FA & BiDi:** Full Persian RTL & English LTR UI, Jalali calendar dates, automatic per-paragraph BiDi detection, and bundled `Vazirmatn` fonts.

### Rich Editor, Ink & Surface Tablet Support
- **Rich Text + Templates:** Headings, tables, interactive checklists, code blocks, image paste (`Ctrl+V`), Undo/Redo stack (`Ctrl+Z` / `Ctrl+Y`), and built-in templates (*Cornell Lecture Notes*, *Lab Report*, *Weekly Study Plan*).
- **PDF Printout & Vector Ink:** Attach multi-page PDF documents as note backgrounds and annotate directly with Pen, Highlighter, and Eraser.
- **Microsoft Surface Optimization:** Real `pointerType === "pen"` pressure sensitivity, **Pen-Only Palm Rejection** toggle, Surface Pen **tail-eraser** auto-detection, and **Collapsible Sidebar Focus Mode (`Ctrl+\`)**.
- **Offline Audio & LaTeX Math:** Record lecture audio clips directly inside any note and insert offline LaTeX equations.

---

## Print Studio & Exports

Click **File (فایل)** in the titlebar or press **`Ctrl+P`** (works in both **English** and **Persian** keyboard layouts) to open the Office-style Backstage:

- **Home / New / Open:** Quick Blank Note, built-in templates, searchable & pinnable **Recent Notes**, and one-click document import (**TXT, MD, HTML, RTF, DOCX, PDF** with automatic UTF-8 & Persian Windows-1256 detection).
- **Complete Print Studio:**
  - Real Windows printer enumeration (`Win32_Printer`) + **Refresh printers** button
  - **Print Markup** (header, date & ink annotations), **Copies** (`1–99`), **Two-sided printing**, and live **Grayscale** preview
  - **Pages** (`Current page`, `All pages in section`, `Custom range` e.g. `1-3, 5`) + **Odd / Even** filter
  - **Orientation** (`Auto`, `Portrait`, `Landscape`), **Pages per sheet** (`1, 2, 4, 6, 9` N-up preview), **Scale to paper size** (`No Scaling`, `Fit to Page`, `A4`, `Letter`, `A3`, `A5`, `Legal`), and **Save these pages as PDF...**
- **7 Export Formats:** **PDF**, **PNG** (2x high-DPI with ink), **SVG** (standalone vector with ink), **DOCX** (Word with RTL `<w:bidi/>`), **HTML**, **Markdown (`.md`)**, and **Plain Text (`.txt`)**.

---

## Security & Privacy

- **Zero Telemetry:** No analytics, no tracking, no background network calls except explicit update checks against GitHub Releases.
- **AES-256-GCM Encrypted Sections:** Password-lock sensitive sections with PBKDF2-HMAC-SHA256 key derivation (`src-tauri/src/crypto.rs`).
- **Workspace Backup & Restore (ZIP):** One-click encrypted-ready full database & settings backup/restore from the File Backstage or Settings.
- **Cryptographically Verified Updates:** Sealed zstd payloads with per-file + master SHA-256 verification and atomic temp-dir replacement with rollback.

---

## Architecture

```text
notera/
├── Cargo.toml                     # Rust workspace (size-optimized release profile)
├── src/                           # Plain HTML + CSS + ES Modules frontend (zero bundler bloat)
│   ├── index.html
│   ├── css/                       # Design tokens, layout & Office Backstage / Print Studio styles
│   └── js/                        # app, state, backstage, editor, ink, audio, math, templates, updater
├── src-tauri/                     # Main Notera desktop app (Tauri v2 + SQLite WAL/FTS5 + custom updater)
├── crates/
│   ├── notera-installer-core/     # Pure-Rust sealed zstd payload, Ed25519+SHA-256, shortcuts, registry, CLI
│   └── notera-setup/              # Unified frameless 990x770 Tauri v2 Setup & Updater UI (EN/FA RTL)
├── scripts/
│   ├── build_release.ps1          # Builds app -> packs sealed payload -> builds setup -> signs -> SHA-256
│   └── check_versions.py          # Enforces version sync across all 6 manifests
└── .github/
    ├── workflows/ci.yml           # 4-job Windows CI + automated tagged signed Release
    └── scripts/publish.py         # Publishes GitHub Release + signed latest.json & update-feed.json
```

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Ctrl+K` | Open Command Palette |
| `Ctrl+N` | Create New Note |
| `Ctrl+P` | Open Print Studio (English & Persian keyboards) |
| `Ctrl+\` | Toggle Sidebar Focus Mode |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo |
| `Esc` | Close File Backstage / Modals |

---

## Development

### Prerequisites (Windows 10/11)
- [Rustup](https://rustup.rs/) (stable MSVC toolchain) + Visual Studio Build Tools
- [Node.js 20+](https://nodejs.org/) (for `@tauri-apps/cli`)
- Microsoft Edge WebView2 Runtime (pre-installed on Windows 11; bootstrapped automatically on Windows 10)

### Commands
```powershell
# Install Tauri CLI
npm install

# Run in development mode
npm run dev

# Run full workspace checks (matches CI)
python scripts/check_versions.py
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace

# Build unified Notera-<version>-setup.exe (with custom-protocol + sealed payload)
./scripts/build_release.ps1
```

---

## License

MIT License — Copyright © 2026 **Taha Arefi**.

---

## More Open-Source Apps by Me

| App | Description |
| --- | --- |
| **[Nodera](https://github.com/thaarfknight-star/nodera)** | Open-source 2D/3D network topology, CAD drafting & CCTV FOV planner (Visio alternative in Rust + WebGL2) |
| **[Nexora](https://github.com/thaarfknight-star/nexora)** | Open-source floating Dynamic Island & adaptive desktop HUD for Windows 10/11 (Rust + Tauri v2) |
