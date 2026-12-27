# Changelog

## [0.12.1] - 2026-12-27
### Fixed
- **Persian PDF & OCR Text Layout**: Rewrote geometric PDF text reconstruction in `smart_import.js` to join intra-word Persian glyphs without stray letter spaces, normalize Arabic Presentation Forms (`NFKC`, `ي`→`ی`, `ك`→`ک`), preserve mixed RTL/LTR runs (`CBR`, `VBR`, numbers), and merge soft-wrapped lines into clean paragraphs.
- **100% Editable Imports Across All Modes & Formats**: Every imported PDF (Smart Hybrid, Exact Visual, Full OCR), DOCX, MD, HTML, TXT, RTF, and image is now immediately editable in the editor; Visual mode renders open editable text below each page card and `RichEditor.load()` strips stray `contenteditable="false"` / `readonly` locks from imported HTML.
- **Pre-Update Bilingual Changelog**: Aligned `publish.py` (`## EN` / `## FA`) and `updater.js` parsing and backfilled `changelog.js` so full localized release notes display cleanly before installing an update.

## [0.12.0] - 2026-12-16

### Improved
- **English Default on First Install**: First-time installs now launch in English (`en`, LTR) by default across both the frontend shell and Rust backend settings, while preserving existing user preferences and one-click Persian (`fa`, RTL) switching.
- **UI/UX Craft & WCAG AA Contrast Polish**: Upgraded light and dark muted text contrast tokens (`--text-muted`) to WCAG AA legibility, added explicit `color-scheme` declarations, palette-matched `::selection` highlights, and fixed undefined CSS variable references on imported tables and badges.
- **Typography, Micro-Interactions & Accessibility**: Applied `tabular-nums` to note counts, dates, and badges; refined heading tracking (`-0.015em`); added subtle tactile press feedback (`scale(0.985)`), unified `:focus-visible` keyboard focus rings, and full `prefers-reduced-motion` support.

## [0.11.1] — Fix Smart PDF & Image OCR Page Creation
- Fixed `create_page` IPC arguments (`content`, `contentHtml`) in `src/js/smart_import.js` so PDF and Image OCR imports save cleanly into Notera without errors.

## [0.11.0] — Custom Formula Categories, Structural DOCX Importer & Smart PDF/Image OCR
- **Custom Formulas & Categories in Formula Studio**: Save any LaTeX/mhchem formula with a custom title directly into any category, remove saved formulas, and create/delete your own custom categories with custom icons (persisted locally).
- **Layout-Preserving Structural DOCX Importer (Rust OOXML)**: Upgraded `DocxImporter` to preserve headings (`H1–H3`), text alignment, RTL/Persian direction, bold/italic/underline/strike/colors, lists, full HTML tables, and embedded images (`word/media/*`).
- **Smart Document Import & OCR Engine (Windows & Android)**: Added a unified Smart Import modal powered by **PDF.js** (geometric Y/X layout reconstruction + Exact Visual Page Cards mode) and **Tesseract.js OCR** (`fas+eng` Persian + English) for scanned PDFs and images (`.png`, `.jpg`, `.webp`, `.bmp`).

## [0.10.2] — Offline Android Python (Pyodide WASM) & 7-Tier Multi-Monitor / Mobile Responsive UI
### English
- **Offline Python Execution on Android**: Integrated an isolated Web Worker running real Python 3.12 via Pyodide WebAssembly (`src/js/pyodide_runner.js`) with `stdin`, stdout/stderr capture, 15-second timeout protection, and automatic offline caching after first load.
- **7-Tier Responsive UI for Windows & Android (`src/css/responsive.css`)**: Tailored layouts for Ultrawide/4K (`>=2200px`), QHD/2K (`1600–2199px`), Full HD (`1367–1599px`), Compact/768p Laptops (`1025–1366px` + short-height tuning), Split-Screen/Tablets (`601–1024px`), Android Phones (`381–600px`), and Compact Phones (`<=380px`). Fixed mobile drawer sync and editor/cards overlap.

### فارسی
- **اجرای آفلاین پایتون روی نسخه اندروید (Pyodide WebAssembly):** افزودن موتور Python 3.12 در Web Worker ایزوله (`src/js/pyodide_runner.js`) با پشتیبانی از ورودی `stdin`، نمایش خروجی/خطا در ترمینال داخلی، تایم‌اوت ۱۵ ثانیه‌ای و کش خودکار آفلاین پس از اولین بارگذاری.
- **طراحی ریسپانسیو ۷-سطحی دقیق برای ویندوز و اندروید (`src/css/responsive.css`):** بهینه‌سازی اختصاصی برای هر اندازه صفحه: مانیتورهای Ultrawide و 4K (`>=2200px`)، مانیتورهای 2K/QHD (`1600–2199px`)، فول‌اچ‌دی (`1367–1599px`)، لپ‌تاپ‌های فشرده و 768p (`1025–1366px`)، پنجره نصف‌صفحه و تبلت (`601–1024px`)، گوشی‌های اندروید (`381–600px`) و گوشی‌های کوچک (`<=380px`)، به همراه رفع هم‌پوشانی کارت‌ها و ویرایشگر در موبایل.

## [0.10.1] — Reliable Rust/Toolchain Detection & Resizable Formula/Code Boxes
### English
- **Improved System Language Detection**: Parallel toolchain probing with automatic fallback search across `%USERPROFILE%\.cargo\bin`, `%CARGO_HOME%\bin`, `%RUSTUP_HOME%\toolchains`, Python, Node.js, Go, JDK, MinGW/MSYS2, .NET, Bun, and Deno directories so Rust (`rustc`) and other installed compilers are reliably detected even when GUI `PATH` is stale.
- **Resizable Formula & Code Boxes**: Added a persistent corner resize handle (`width` & `height`, with double-click to reset) to both Formula Boxes and Code Runner Boxes.

### فارسی
- **بهبود تشخیص خودکار Rust و زبان‌های نصب‌شده:** اسکن موازی و جستجوی مستقیم در مسیرهای استاندارد نصب (`%USERPROFILE%\.cargo\bin`، `rustup/toolchains`، Python، Node.js، Go، JDK، MinGW/MSYS2 و .NET) تا زبان Rust (`rustc`) و سایر کامپایلرها حتی در صورت به‌روز نبودن `PATH` پنجره برنامه به‌درستی شناسایی و اجرا شوند.
- **تنظیم اندازه کادر فرمول و کادر برنامه‌نویسی:** افزودن دستگیره تغییر اندازه در گوشه کادرهای فرمول و کدنویسی برای تنظیم دلخواه عرض و ارتفاع (با ذخیره خودکار و دبل‌کلیک برای بازگشت به اندازه پیش‌فرض).

## [0.10.0] — Multi-Discipline Formula Studio (KaTeX + mhchem) & Inline Code Runner Terminal
### English
- **Complete Multi-Discipline Formula Writing**: Bundled offline KaTeX + `mhchem` chemistry extension with interactive Formula Boxes insertable anywhere in a note (`Ctrl+Shift+M`). Includes categorized templates & symbol picker for **Math, Physics, Chemistry (`\ce{...}`), Architecture/Engineering, and Accounting/Finance**, live preview, captions, double-click editing, and full persistence.
- **Inline Code Runner & VSCode-Style Terminal**: Insert executable Code Boxes anywhere in a note (`Ctrl+Shift+K`) with automatic system scanning (`detect_installed_languages`) across 12 languages (Python, JavaScript, TypeScript, C, C++, Java, Rust, Go, C#, PHP, Ruby, PowerShell/Bash). Features a VSCode-style dark editor with line numbers, `stdin` support, timeout-guarded execution (`run_code_snippet`), embedded terminal output, missing-language install guidance (`winget` + official download), and one-click standalone source file export (`save_code_file_dialog`).

### فارسی
- **فرمول‌نویسی کامل چندرشته‌ای (آفلاین با KaTeX + mhchem)**: امکان درج کادر فرمول در هر جای جزوه (`Ctrl+Shift+M`) با استودیوی فرمول‌نویسی شامل قالب‌ها و نمادهای آماده برای **ریاضی، فیزیک، شیمی (`\ce{...}`)، معماری و مهندسی، و حسابداری و مالی**، پیش‌نمایش زنده، عنوان کادر و ویرایش با دبل‌کلیک.
- **کادر برنامه‌نویسی و ترمینال سبک VSCode درون فایل**: ویژه دانشجویان کامپیوتر — درج کادر کدنویسی در هر جای جزوه (`Ctrl+Shift+K`)، اسکن خودکار سیستم برای تشخیص زبان‌های نصب‌شده (Python، Node.js، TypeScript، C، C++، Java، Rust، Go، C#، PHP، Ruby، PowerShell/Bash)، اجرا با ترمینال داخلی (خروجی، خطا، کد خروج، زمان اجرا و ورودی `stdin`)، راهنمای نصب زبان‌های نصب‌نشده و ذخیره کد به صورت فایل مستقل.

## [0.7.1] — New Minimalist Paper + Pen Brand Icon
### English
- Replaced Notera icon pack (`.ico`, `32/128/256/512/1024` PNG, titlebar, splash screen, and Notera Setup UI) with the new minimalist folded-paper + fountain-pen-nib `N` brand icon.

### فارسی
- جایگزینی کامل پک لوگوی Notera (آیکون دسکتاپ، تسک‌بار، نوار بالا، اسپلش‌اسکرین و نصاب اختصاصی) با لوگوی جدید و مینیمال ترکیبی از کاغذ و نوک قلم.

## [0.7.0] — Unified Custom Setup & Verified Ed25519/SHA-256 Updater
### English
- Replaced stock NSIS installer and `tauri-plugin-updater` with ONE unified `Notera-Setup.exe` (`crates/notera-installer-core` + `crates/notera-setup`) matching Notera Concept 01 styling with EN/FA RTL support.
- Sealed zstd payload with per-file + master SHA-256 verification, atomic swap/rollback, legacy NSIS migration, and silent CLI (`/S`, `--update`, `--uninstall`).
- Added automatic `SHChangeNotify` shell icon cache refresh so the desktop shortcut always displays the Concept 01 icon.

### فارسی
- جایگزینی نصاب پیش‌فرض NSIS و `tauri-plugin-updater` با نصاب و آپدیتر اختصاصی یکپارچه Notera با طراحی Concept 01 و پشتیبانی کامل فارسی/RTL.
- بسته‌بندی امن zstd با بررسی دوگانه SHA-256 و امضای Ed25519، جایگزینی اتمیک با Rollback و پشتیبانی از سوییچ‌های CLI.
- تازه‌سازی خودکار کش آیکون ویندوز (`SHChangeNotify`) برای نمایش دقیق لوگوی جدید روی دسکتاپ.

## [0.6.0] — Surface Pen, Palm Rejection & Tablet Touch Optimization
### English
- Pressure-sensitive Ink strokes (`pointerType === "pen"`), Pen-Only Palm Rejection toggle, and Surface Pen tail-eraser auto-detection.
- Collapsible Sidebar Focus Mode (`Ctrl+\`) and coarse-pointer touch ergonomics for Microsoft Surface devices.

### فارسی
- حساسیت به فشار قلم Surface Pen، حالت دفع کف دست (Pen Only) و تشخیص خودکار پاک‌کن پشت قلم.
- حالت تمرکز با جمع‌کردن سایدبار (`Ctrl+\`) و بهبود ابعاد لمسی رابط کاربری برای تبلت‌های ویندوزی.

## [0.5.0] — Phase 5: Encrypted Sections, Backup/Restore ZIP, Audio, Math Equations & Signed Auto-Updater
### English
- AES-256-GCM + PBKDF2-HMAC-SHA256 password-locked Encrypted Sections (`src-tauri/src/crypto.rs`, SQLite migration v4).
- One-click Workspace Backup & Restore ZIP (`backup_workspace_zip`, `restore_workspace_zip`).
- Offline Lecture Audio Recording (`src/js/audio.js`) and Offline LaTeX Math Equations (`src/js/math.js`).
- First cryptographically signed Tauri v2 release with bilingual `latest.json` & `update-feed.json`.

### فارسی
- بخش‌های رمزنگاری‌شده با قفل رمز عبور AES-256-GCM در Rust و مایگریشن SQLite نسخه ۴.
- بکاپ و بازیابی کامل دیتابیس در قالب فایل ZIP از بخش تنظیمات.
- ضبط صدای آفلاین داخل هر جزوه و درج فرمول‌های ریاضی LaTeX.
- اولین ریلیز با امضای دیجیتال کامل آپدیتر Tauri v2.

## [0.4.0] — Phase 4: PDF Printout, Ink Annotation, Print Preview & Updater Signing Fix
### English
- PDF Printout mode (`pick_pdf_printout_dialog`) + Vector Ink Annotation overlay (`Pen`, `Highlighter`, `Eraser`, color swatches, stroke width) saved in SQLite migration v3 (`ink_json`, `printout_json`).
- Print Dialog with live preview (`Ctrl+P`) and clean `@media print` stylesheet.
- Configured real Tauri v2 Ed25519 minisign `pubkey` and fixed updater `verifying` vs `installed` progress reporting.

### فارسی
- حالت PDF Printout و لایه حاشیه‌نویسی برداری (قلم، هایلایتر، پاک‌کن) با ذخیره در SQLite نسخه ۳.
- پنجره چاپ با پیش‌نمایش زنده (`Ctrl+P`).
- تنظیم کلید عمومی امضای آپدیتر Tauri v2 و رفع خطای نمایش وضعیت نصب پیش از تأیید امضا.

## [0.3.0] — Phase 3: Document Import/Export & Nodera-Style Build Pipeline
### English
- Extensible `DocumentImporter` & `DocumentExporter` Rust traits (`src-tauri/src/io.rs`).
- Import TXT, MD, HTML, RTF, DOCX, and PDF text with automatic UTF-8 / Windows-1256 Persian encoding detection + drag-and-drop file import.
- Export notes to PDF, DOCX (with RTL `<w:bidi/>`), HTML, MD, and TXT via async background threads.
- Upgraded `.github/workflows/ci.yml` + `scripts/check_versions.py` + `.github/scripts/publish.py` to match Nodera's 4-job CI & Release pipeline.

### فارسی
- معماری قابل توسعه Importer/Exporter در Rust با پشتیبانی کامل فارسی (UTF-8 / Windows-1256).
- ورود فایل‌های TXT، MD، HTML، RTF، DOCX و PDF (از دکمه ورود یا Drag & Drop) و خروجی PDF، DOCX، HTML، MD و TXT.
- ارتقای فایل Build و ریلیز خودکار دقیقاً مطابق الگوی Nodera.

## [0.2.0] — Phase 2: Rich Text Editor, Tags, Templates & Concept 01 Brand Installer
### English
- Full Rich Text Editor: headings (H1–H3), bold/italic/underline/strikethrough, bulleted/numbered lists, interactive checklists, editable tables, code blocks, links, image paste (`Ctrl+V`) & drag-and-drop with automatic WebP compression, and Undo/Redo history (`Ctrl+Z` / `Ctrl+Y`).
- Tags system with SQLite v2 migration (`page_tags` + `content_html`), per-page tag chips, sidebar tag filtering, and instant FTS5 search with highlighted `<mark>` snippets.
- Bilingual Lecture Page Templates (Blank, Cornell Lecture Notes, Lab/Code Experiment, Weekly Study Checklist).
- Complete Notera Concept 01 logo & UI icon replacement across the app and crisp 2x HD NSIS installer sidebar (`328x628`) & header (`300x114`) banners.

### فارسی
- ویرایشگر کامل Rich Text فاز ۲: تیترها (H1 تا H3)، بولد/ایتالیک/زیرخط/خط‌خورده، لیست‌ها، چک‌لیست تعاملی، جدول قابل ویرایش، بلوک کد، لینک، پیست و درگ تصویر با فشرده‌سازی خودکار و تاریخچه کامل Undo/Redo.
- سیستم تگ‌ها با مایگریشن SQLite نسخه ۲، فیلتر سریع از سایدبار و جستجوی لحظه‌ای FTS5 با هایلایت نتایج.
- قالب‌های آماده دوزبانه جزوه‌نویسی (صفحه خالی، جزوه کرنل، گزارش آزمایشگاه و چک‌لیست مطالعه هفتگی).
- جایگزینی کامل لوگوی برنامه با پک رسمی Concept 01 و افزودن بنرهای HD به نصب‌کننده ویندوز (NSIS).

## [0.1.0] — Phase 1: Foundation & Brand UI
### English
- Initial Notera Phase 1 foundation with Rust, Tauri v2, and offline SQLite (`rusqlite` bundled, WAL + FTS5).
