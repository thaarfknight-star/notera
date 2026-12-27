// Bilingual "What's New" / Update Changes screen (displays strictly in active app language)
import { getLang, t, formatNumber } from "./i18n.js";

export const RELEASES = [
  {
    version: "0.12.1",
    dateEn: "December 2026",
    dateFa: "آذر ۱۴۰۵",
    en: [
      "Fixed Persian PDF & OCR Text Layout: Rewrote geometric PDF text reconstruction to join intra-word Persian glyphs without stray letter spaces, normalize Arabic Presentation Forms, preserve mixed RTL/LTR runs (like CBR/VBR and numbers), and merge soft-wrapped lines into clean paragraphs.",
      "100% Directly Editable Imports Across All Modes & Formats: Every imported PDF (Smart Hybrid, Exact Visual, and Full OCR), DOCX, MD, HTML, TXT, RTF, and OCR image is now immediately editable in the editor — Visual mode displays open editable text right below each page card, and stray read-only locks are stripped on load.",
      "Pre-Update Bilingual Changelog: The update modal now displays the complete localized list of new features and fixes before you click Download & Install."
    ],
    fa: [
      "رفع کامل بهم‌ریختگی و فاصله‌افتادن بین حروف فارسی در ورود هوشمند PDF و OCR: بازنویسی الگوریتم چیدمان هندسی برای اتصال صحیح حروف فارسی، نرمال‌سازی کاراکترها، حفظ ترتیب صحیح کلمات انگلیسی/اعداد در متن فارسی و ادغام خودکار خطوط شکسته به پاراگراف‌های مرتب.",
      "قابل ویرایش بودن ۱۰۰٪ همه فایل‌های واردشده در تمام حالت‌ها: تمام فایل‌های PDF (در حالت‌های هوشمند، تصویری و OCR کامل)، DOCX، MD، HTML، TXT، RTF و تصاویر از لحظه ورود مستقیماً در ویرایشگر قابل ادیت هستند و متن قابل ویرایش زیر کارت صفحات بصری به‌صورت باز نمایش داده می‌شود.",
      "نمایش کامل تغییرات نسخه قبل از آپدیت: از این پس فهرست کامل ویژگی‌ها و رفع باگ‌های نسخه جدید پیش از زدن دکمه دانلود و نصب در پنجره به‌روزرسانی نمایش داده می‌شود."
    ]
  },
  {
    version: "0.12.0",
    dateEn: "December 2026",
    dateFa: "آذر ۱۴۰۵",
    en: [
      "UI/UX Craft Polish: Refined typography, tabular numerals for counters/timestamps, crisp selection styling, and visual polish across light and dark themes.",
      "Unified Release & Updater Pipeline: Signed Windows setup builds with verified SHA-256 checksums and automated update feed publishing."
    ],
    fa: [
      "بهبود ظرافت رابط کاربری (UI/UX): ارتقای تایپوگرافی، اعداد هم‌عرض برای شمارنده‌ها و تاریخ‌ها و صیقل بصری در تم روشن و تاریک.",
      "یکپارچه‌سازی پایپ‌لاین انتشار و آپدیتر: ساخت نصاب امضاشده ویندوز با بررسی SHA-256 و انتشار خودکار فید به‌روزرسانی."
    ]
  },
  {
    version: "0.11.1",
    dateEn: "December 2026",
    dateFa: "آذر ۱۴۰۵",
    en: [
      "Fixed Smart Import create_page payload compatibility so PDF, OCR, and DOCX imports create notes reliably without missing-field errors."
    ],
    fa: [
      "رفع خطای create_page هنگام ورود هوشمند فایل‌های PDF، OCR و DOCX."
    ]
  },
  {
    version: "0.11.0",
    dateEn: "December 2026",
    dateFa: "آذر ۱۴۰۵",
    en: [
      "Custom Formula Library & Categories: Save any LaTeX/mhchem formula with a custom name into any discipline category, remove saved formulas, and create/delete your own custom categories with custom icons.",
      "Layout-Preserving Structural DOCX Importer: Upgraded Rust OOXML parser preserves headings, tables, text alignment, Persian RTL, bold/italic/underline/colors, lists, and embedded images.",
      "Smart Document Import & OCR (PDF & Images): Unified importer powered by PDF.js (geometric layout reconstruction + Exact Visual Page Cards) and Tesseract.js OCR (Persian + English) for scanned PDFs and photos."
    ],
    fa: [
      "ذخیره فرمول سفارشی و ساخت دسته‌بندی دلخواه: هر فرمول LaTeX/mhchem را با نام دلخواه در هر دسته‌بندی ذخیره کنید، دسته‌بندی جدید با آیکون اختصاصی بسازید و فرمول‌های سفارشی را مدیریت کنید.",
      "ورود ساختاری مستقیم DOCX با حفظ کامل چینش: ارتقای مبدل OOXML برای حفظ تیترها، جدول‌ها، تراز متن، راست‌به‌چپ فارسی، رنگ‌ها و تصاویر داخل فایل Word.",
      "ورود هوشمند PDF و تصاویر با موتور OCR (فارسی + انگلیسی): پشتیبانی از حفظ چینش هندسی با PDF.js، حالت تصویر دقیق صفحات و OCR خودکار برای صفحات اسکن‌شده و عکس‌ها."
    ]
  },

  {
    version: "0.10.2",
    dateEn: "December 2026",
    dateFa: "آذر ۱۴۰۵",
    en: [
      "Offline Python 3.12 Execution on Android (Pyodide WebAssembly): Run Python code directly inside Notera Android with stdin support, terminal output, and offline caching after first load.",
      "7-Tier Responsive UI for Windows & Android: Precision layouts tuned individually for 4K/Ultrawide, 2K/QHD, Full HD, 1366x768 Laptops, Tablets/Split-Screen, Android Phones, and Compact Phones."
    ],
    fa: [
      "اجرای آفلاین پایتون روی نسخه اندروید (موتور Pyodide WASM): اجرای مستقیم کد Python داخل Notera اندروید با ورودی stdin، ترمینال داخلی و کارکرد کاملاً آفلاین پس از اولین بارگذاری.",
      "طراحی ریسپانسیو ۷-سطحی دقیق برای ویندوز و اندروید: تنظیم اختصاصی چیدمان، فونت و نوار ابزار برای مانیتورهای 4K/Ultrawide، 2K/QHD، Full HD، لپ‌تاپ‌های 1366×768، تبلت/نصف‌صفحه و گوشی‌های اندروید."
    ]
  },
  {
    version: "0.10.1",
    dateEn: "December 2026",
    dateFa: "آذر ۱۴۰۵",
    en: [
      "Reliable Rust & Toolchain Auto-Detection: Parallel scanning with fallback checks in ~/.cargo/bin, rustup toolchains, and standard Windows/macOS/Linux install paths so Rust (rustc) and other compilers are always found.",
      "Resizable Formula & Code Runner Boxes: Drag the corner resize handle to adjust width and height of any Formula Box or Code Box (double-click handle to reset)."
    ],
    fa: [
      "تشخیص دقیق Rust و زبان‌های نصب‌شده: اسکن موازی و بررسی مسیرهای استاندارد نصب (.cargo/bin و rustup/toolchains) برای شناسایی مطمئن Rust و سایر کامپایلرها روی ویندوز.",
      "قابلیت تنظیم اندازه کل کادر فرمول و کادر برنامه‌نویسی با کشیدن دستگیره گوشه کادر (ذخیره خودکار اندازه و دبل‌کلیک برای بازگشت به حالت پیش‌فرض)."
    ]
  },
  {
    version: "0.10.0",
    dateEn: "December 2026",
    dateFa: "آذر ۱۴۰۵",
    en: [
      "Multi-Discipline Formula Studio (Offline KaTeX + mhchem): Insert editable Formula Boxes anywhere in a note (Ctrl+Shift+M) with templates and symbol palettes for Math, Physics, Chemistry (\\ce{...}), Architecture/Engineering, and Accounting/Finance.",
      "Inline Code Runner & VSCode-Style Terminal (Ctrl+Shift+K): Auto-detects installed languages on your system (Python, JS/TS, C/C++, Java, Rust, Go, C#, PHP, Ruby, Shell), runs code with stdin & timeout protection, guides installation of missing runtimes, and exports standalone source files."
    ],
    fa: [
      "استودیو فرمول‌نویسی کامل چندرشته‌ای (آفلاین با KaTeX + mhchem): درج کادر فرمول قابل ویرایش در هر جای صفحه (Ctrl+Shift+M) با قالب‌ها و نمادهای آماده ریاضی، فیزیک، شیمی، معماری و حسابداری.",
      "کادر برنامه‌نویسی و ترمینال سبک VSCode درون فایل (Ctrl+Shift+K): تشخیص خودکار زبان‌های نصب‌شده سیستم، اجرای کد با ورودی stdin و ترمینال داخلی، راهنمای نصب زبان‌های جدید و ذخیره کد به صورت فایل جداگانه."
    ]
  },
  {
    version: "0.9.0",
    dateEn: "December 2026",
    dateFa: "آذر ۱۴۰۵",
    en: [
      "Full 4-Platform Cross-Platform Release: Windows (Setup), macOS (Universal DMG + native menu bar & Cmd shortcuts), Linux (AppImage/.deb/.rpm), and Android (signed APK + AAB).",
      "Dedicated Material 3 Android Phone & Tablet UI: Bottom Navigation Bar, FAB, slide-over drawer, swipe-to-trash/favorite, edge swipe-back, hardware back button, visualViewport soft-keyboard formatting bar, haptics, Adaptive Icons, and Android Share-Intent."
    ],
    fa: [
      "انتشار ۴-پلتفرمی کامل: ویندوز (نصاب یکپارچه)، مک (Universal DMG + منوی نیتیو و میانبرهای Cmd)، لینوکس (AppImage/deb/rpm) و اندروید (APK و AAB امضاشده).",
      "رابط کاربری اختصاصی Material 3 برای گوشی و تبلت اندروید: نوار ناوبری پایین، دکمه شناور FAB، منوی کشویی، ژست سوایپ حذف/برگزیده، دکمه برگشت سخت‌افزاری، نوار فرمت بالای کیبورد نرم، لرزش لمسی، آیکون Adaptive و Share-Intent."
    ]
  },
  {
    version: "0.8.0",
    dateEn: "December 2026",
    dateFa: "آذر ۱۴۰۵",
    en: [
      "Android Phase 1: Native Tauri v2 Android APK (arm64-v8a) with bundled SQLite WAL/FTS5, AES-256-GCM encrypted sections, Ink/Touch support, and automated APK builds.",
      "Responsive Mobile & Tablet Touch UI: Slide-over drawer sidebar, safe-area insets, horizontal Backstage rail, and native Android document import (TXT/MD/HTML/RTF/DOCX/PDF)."
    ],
    fa: [
      "فاز ۱ اندروید: ساخت نسخه نیتیو اندروید (APK arm64-v8a) با دیتابیس آفلاین SQLite WAL/FTS5، بخش‌های رمزنگاری‌شده AES-256-GCM، قلم/لمس و بیلد خودکار APK.",
      "رابط کاربری واکنش‌گرا برای موبایل و تبلت اندرویدی: سایدبار کشویی، سازگاری با نوار وضعیت اندروید، منوی فایل موبایلی و ورود مستقیم فایل‌های TXT/MD/HTML/RTF/DOCX/PDF."
    ]
  },
  {
    version: "0.7.4",
    dateEn: "December 2026",
    dateFa: "آذر ۱۴۰۵",
    en: [
      "Fixed embedded minisign Ed25519 public key header so in-app signature verification and automatic updates work seamlessly."
    ],
    fa: [
      "اصلاح هدر کلید عمومی minisign Ed25519 داخل آپدیتر تا تأیید امضای دیجیتال و آپدیت خودکار درون‌برنامه‌ای بدون خطا انجام شود."
    ]
  },
  {
    version: "0.7.3",
    dateEn: "December 2026",
    dateFa: "آذر ۱۴۰۵",
    en: [
      "Fixed Office-style File/Home Backstage & Print Studio launch (missing getActivePage export in state.js, template list binding, and File button toggle)."
    ],
    fa: [
      "رفع خطای باز نشدن صفحه فایل/خانه (Backstage) و استودیوی چاپ در نسخه قبلی و اتصال کامل قالب‌ها، یادداشت‌های اخیر، ورود/خروجی و دکمه فایل."
    ]
  },
  {
    version: "0.7.2",
    dateEn: "December 2026",
    dateFa: "آذر ۱۴۰۵",
    en: [
      "Fixed sealed payload embedding in Notera Setup (build_release.ps1) and updated all setup branding labels to NOTERA."
    ],
    fa: [
      "رفع خطای Payload is truncated or empty در نصاب Notera و اصلاح کامل عنوان و توضیحات برند Notera در پنجره نصاب."
    ]
  },
  {
    version: "0.7.1",
    dateEn: "December 2026",
    dateFa: "آذر ۱۴۰۵",
    en: [
      "New minimalist Notera brand icon (folded paper + fountain pen nib N monogram) across desktop, taskbar, titlebar, splash screen, and unified Setup."
    ],
    fa: [
      "لوگوی جدید، مینیمال و مدرن Notera (ترکیب کاغذ تاخورده و نوک قلم به شکل حرف N) در آیکون دسکتاپ، تسک‌بار، نوار بالا، اسپلش‌اسکرین و نصاب اختصاصی."
    ]
  },
  {
    version: "0.7.0",
    dateEn: "December 2026",
    dateFa: "آذر ۱۴۰۵",
    en: [
      "Unified custom Notera Setup & Updater with Concept 01 Midnight Ink branding, EN/FA RTL support, and sealed zstd payloads.",
      "Built-in Ed25519 + SHA-256 verified custom updater replacing stock NSIS and tauri-plugin-updater.",
      "Automatic Windows Explorer shell icon cache refresh (SHChangeNotify) so the new Concept 01 desktop icon updates cleanly.",
      "Office-style File/Home Backstage (Home, Templates, Recent Notes with Pin/Search, Backup ZIP, SVG/PNG/PDF/DOCX Exports) & Complete Print Studio (Ctrl+P in EN/FA keyboards, real Windows printers, Copies, Two-sided, Grayscale, N-Up sheets)."
    ],
    fa: [
      "نصاب و آپدیتر اختصاصی و یکپارچه Notera با طراحی Concept 01، پشتیبانی کامل فارسی/RTL و بسته‌بندی امن zstd.",
      "آپدیتر اختصاصی با تأیید دوگانه امضای دیجیتال Ed25519 و SHA-256 (جایگزین NSIS و پلاگین پیش‌فرض).",
      "به‌روزرسانی خودکار کش آیکون دسکتاپ ویندوز (SHChangeNotify) برای نمایش فوری لوگوی جدید Notera.",
      "صفحه کامل فایل و خانه (Backstage) به سبک آفیس، استودیوی کامل چاپ (Ctrl+P در کیبورد فارسی و انگلیسی، چاپگرهای ویندوز، چاپ دورو، سیاه‌وسفید و چند صفحه در برگ) و خروجی‌های SVG، PNG و PDF."
    ]
  },
  {
    version: "0.6.0",
    dateEn: "December 2026",
    dateFa: "آذر ۱۴۰۵",
    en: [
      "Microsoft Surface & Pen optimization: Pressure Sensitivity for natural variable-width strokes.",
      "Palm Rejection (Pen-Only toggle): rest your palm comfortably while writing with Surface Pen and scroll with fingers.",
      "Surface Pen Tail Eraser support: flip the pen upside down to erase strokes automatically.",
      "Collapsible Sidebar Focus Mode (☰ or Ctrl+\\) and touch-friendly hit targets for Windows tablets."
    ],
    fa: [
      "بهینه‌سازی کامل برای تبلت‌های Microsoft Surface و قلم Surface Pen با پشتیبانی از حساسیت به فشار (Pressure Sensitivity).",
      "دفع کف دست (حالت Pen Only): هنگام نوشتن با قلم، کف دست هیچ خطی نمی‌اندازد و با انگشت می‌توانید صفحه را اسکرول کنید.",
      "پشتیبانی خودکار از پاک‌کن پشت قلم Surface Pen (با برگرداندن قلم).",
      "قابلیت جمع‌کردن سایدبار (دکمه ☰ یا Ctrl+\\) و بهینه‌سازی لمسی دکمه‌ها برای فضای بیشتر هنگام جزوه‌نویسی."
    ]
  },
  {
    version: "0.5.2",
    dateEn: "December 2026",
    dateFa: "آذر ۱۴۰۵",
    en: [
      "Encrypted Sections: lock/unlock any section with a password using AES-256-GCM + PBKDF2-HMAC-SHA256 in Rust.",
      "One-click Workspace Backup & Restore ZIP in Settings (flushes SQLite WAL cleanly).",
      "Offline Lecture Audio Recording (🎙️) saved per page with inline playback.",
      "Offline LaTeX Math Equations (∑ Math) with live preview and crisp typographic rendering.",
      "First cryptographically signed Notera release with full Tauri v2 auto-updater verification."
    ],
    fa: [
      "بخش‌های رمزنگاری‌شده (قفل رمز عبور): قفل و رمزگشایی هر بخش با الگوریتم AES-256-GCM و PBKDF2 در Rust.",
      "پشتیبان‌گیری و بازیابی کامل کل جزوه‌ها با یک کلیک در قالب فایل ZIP از بخش تنظیمات.",
      "ضبط صدای کلاس (🎙️) به‌صورت آفلاین داخل هر صفحه با پخش‌کننده داخلی.",
      "درج فرمول‌های ریاضی (∑ Math با سینتکس LaTeX) با پیش‌نمایش زنده و ۱۰۰٪ آفلاین.",
      "اولین نسخه با امضای دیجیتال کامل آپدیتر Tauri v2 برای به‌روزرسانی خودکار بی‌خطا."
    ]
  },
  {
    version: "0.4.0",
    dateEn: "December 2026",
    dateFa: "آذر ۱۴۰۵",
    en: [
      "PDF Printout mode: attach multi-page PDF documents as clean annotation backgrounds inside any note.",
      "Vector Ink Annotation engine: smooth Pen, translucent Highlighter, Eraser, color swatches, stroke width, and Undo/Clear persisted in SQLite v3.",
      "Print Dialog with live paper preview (Ctrl+P), header/date & ink toggles, and clean print layout.",
      "Configured real Tauri v2 Ed25519 minisign public key and fixed updater verifying/installed progress state."
    ],
    fa: [
      "حالت PDF Printout: افزودن صفحات فایل PDF به عنوان پس‌زمینه برای حاشیه‌نویسی مستقیم روی جزوه‌ها.",
      "ابزارهای حاشیه‌نویسی قلم (Ink): قلم روان، هایلایتر شفاف، پاک‌کن، انتخاب رنگ و ضخامت با ذخیره برداری در SQLite نسخه ۳.",
      "پنجره چاپ با پیش‌نمایش زنده (Ctrl+P)، امکان فعال/غیرفعال کردن سربرگ و لایه قلم و استایل استاندارد چاپ.",
      "تنظیم کلید عمومی واقعی امضای دیجیتال آپدیتر Tauri v2 و رفع نمایش اشتباه وضعیت نصب قبل از تأیید امضا."
    ]
  },
  {
    version: "0.3.0",
    dateEn: "December 2026",
    dateFa: "آذر ۱۴۰۵",
    en: [
      "Extensible Rust Importer/Exporter trait architecture for 100% offline document conversion.",
      "Import TXT, Markdown, HTML, RTF, DOCX, and PDF text with automatic UTF-8 / Windows-1256 Persian encoding detection and drag-and-drop support.",
      "Export notes to PDF, Word (.docx with Persian RTL), HTML, Markdown (.md), and Plain Text (.txt) without blocking the UI.",
      "Upgraded CI & Release build workflow to match Nodera's 4-job pipeline (ci, prepare-tag, build-windows, publish)."
    ],
    fa: [
      "معماری قابل توسعه Importer/Exporter در Rust برای تبدیل ۱۰۰٪ آفلاین اسناد.",
      "ورود فایل‌های TXT، Markdown، HTML، RTF، DOCX و متن PDF با تشخیص خودکار انکودینگ UTF-8 / Windows-1256 فارسی و پشتیبانی Drag & Drop.",
      "خروجی گرفتن به فرمت‌های PDF، Word (.docx با راست‌به‌چپ فارسی)، HTML، Markdown و TXT بدون قفل شدن رابط کاربری.",
      "ارتقای فایل Build و انتشار گیت‌هاب دقیقاً مطابق ساختار ۴ مرحله‌ای Nodera."
    ]
  },
  {
    version: "0.2.0",
    dateEn: "December 2026",
    dateFa: "آذر ۱۴۰۵",
    en: [
      "Full Phase 2 Rich Text Editor: headings (H1–H3), bold/italic/underline/strike, lists, interactive checklists, editable tables, code blocks, and links.",
      "Image paste (Ctrl+V), drag-and-drop image upload, and built-in Undo/Redo history stack (Ctrl+Z / Ctrl+Y).",
      "Tags system with SQLite v2 migration, per-page tag chips, sidebar tag filtering, and instant FTS5 search snippets.",
      "Built-in bilingual Lecture Page Templates (Cornell Notes, Lab Report, Weekly Study Checklist, Blank).",
      "Replaced all app icons with Notera Concept 01 brand pack and added crisp 2x HD NSIS installer sidebar & header banners."
    ],
    fa: [
      "ویرایشگر کامل Rich Text فاز ۲: تیترها (H1 تا H3)، بولد/ایتالیک/زیرخط، لیست‌ها، چک‌لیست تعاملی، جدول قابل ویرایش، بلوک کد و لینک.",
      "پشتیبانی از پیست تصویر (Ctrl+V)، کشیدن و رها کردن تصویر و تاریخچه کامل Undo/Redo (Ctrl+Z / Ctrl+Y).",
      "سیستم تگ‌ها با مایگریشن SQLite نسخه ۲، فیلتر سریع از سایدبار و جستجوی لحظه‌ای FTS5 با هایلایت نتایج.",
      "قالب‌های آماده دوزبانه جزوه‌نویسی (جزوه کرنل، گزارش آزمایشگاه، چک‌لیست مطالعه هفتگی و صفحه خالی).",
      "جایگزینی کامل لوگوی برنامه با پک رسمی Concept 01 و افزودن بنرهای HD به نصب‌کننده ویندوز (NSIS)."
    ]
  },
  {
    version: "0.1.0",
    dateEn: "December 2026",
    dateFa: "آذر ۱۴۰۵",
    en: [
      "Initial Notera Phase 1 foundation with Rust, Tauri v2, and offline SQLite (WAL + FTS5).",
      "Faithful Notera Brand System UI with Light & Dark themes and custom frameless window.",
      "Hierarchical Notebooks > Sections > Pages sidebar with drag-and-drop reordering."
    ],
    fa: [
      "نسخه پایه فاز ۱ Notera با Rust، Tauri v2 و دیتابیس آفلاین SQLite (حالت WAL + جستجوی FTS5).",
      "رابط کاربری مطابق برندپک Notera با تم روشن/تاریک و نوار عنوان اختصاصی.",
      "ساختار درختی دفترچه‌ها ← بخش‌ها ← صفحات با قابلیت جابه‌جایی (Drag & Drop)."
    ]
  }
];

export function openChangelogModal({ version, customItems } = {}) {
  const modalRoot = document.getElementById("modalRoot");
  const lang = getLang();
  const release = RELEASES.find((r) => r.version === version) || RELEASES[0];
  const items = customItems || (lang === "fa" ? release.fa : release.en);
  const dateLabel = lang === "fa" ? release.dateFa : release.dateEn;
  const displayVer = `v${formatNumber(version || release.version)}`;

  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="changelogBackdrop">
      <div class="modal-card" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h3>${t("changelog.title")}</h3>
          <button class="icon-btn" id="btnCloseChangelog">&#x2715;</button>
        </div>
        <div class="modal-body">
          <div class="changelog-version-badge">${displayVer} • ${dateLabel}</div>
          <p class="settings-desc" style="margin:0 0 12px;">${t("changelog.subtitle")}</p>
          <ul class="changelog-list">
            ${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}
          </ul>
        </div>
        <div class="modal-footer">
          <button class="btn-primary" id="btnOkChangelog">${t("actions.close")}</button>
        </div>
      </div>
    </div>
  `;

  const close = () => {
    modalRoot.innerHTML = "";
  };
  document.getElementById("btnCloseChangelog").addEventListener("click", close);
  document.getElementById("btnOkChangelog").addEventListener("click", close);
  document.getElementById("changelogBackdrop").addEventListener("click", (e) => {
    if (e.target.id === "changelogBackdrop") close();
  });
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
