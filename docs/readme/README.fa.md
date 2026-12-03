<p align="center">
  <img src="../../src/assets/icons/notera-icon-256.png" alt="Notera" width="96" />
</p>

<div dir="rtl">

<h1 align="center">NOTERA — نوترا</h1>

<p align="center">
  <b>ثبت کن • سازماندهی کن • خلق کن</b><br>
  یک نرم‌افزار سریع، سبک و کاملاً آفلاین برای جزوه‌نویسی و یادداشت‌برداری حرفه‌ای در ویندوز ۱۰ و ۱۱، ساخته‌شده با <b>Rust + Tauri v2 + SQLite (WAL و FTS5)</b> — همراه با پشتیبانی از قلم Microsoft Surface، بخش‌های رمزنگاری‌شده AES-256-GCM، صفحه فایل/خانه و استودیوی کامل چاپ (Print Studio)، تقویم جلالی و نصاب/آپدیتر اختصاصی با امضای دیجیتال Ed25519.
</p>

<p align="center">
  <a href="../../README.md">English</a> ·
  <b>فارسی</b>
</p>

<p align="center">
  <a href="https://github.com/thaarfknight-star/notera/releases/latest"><b>دانلود آخرین نسخه</b></a> ·
  <a href="../../CHANGELOG.md">تاریخچه تغییرات</a> ·
  <a href="https://github.com/thaarfknight-star/notera/actions/workflows/ci.yml">وضعیت بیلد (CI)</a>
</p>

---

## نصب سریع

آخرین فایل نصاب امضاشده (`Notera-<version>-setup.exe`) را از صفحه [**GitHub Releases**](https://github.com/thaarfknight-star/notera/releases/latest) دانلود و اجرا کنید:

- **نصب بدون نیاز به دسترسی ادمین (Per-User):** در مسیر `%LOCALAPPDATA%\Programs\Notera` نصب می‌شود، میانبرهای منوی Start و دسکتاپ را می‌سازد و کش آیکون ویندوز را به‌صورت خودکار تازه می‌کند (`SHChangeNotify`).
- **نصاب و آپدیتر یکپارچه:** همان برنامه `Notera-Setup.exe` برای نصب تازه، تعمیر، حذف و آپدیت استفاده می‌شود. هر آپدیت درون‌برنامه‌ای پیش از اجرا، هم **امضای دیجیتال Ed25519** و هم **هش SHA-256** فایل را تأیید می‌کند.

```powershell
# نصب بی‌صدا (Silent)
.\Notera-0.7.4-setup.exe --silent

# نصب در مسیر دلخواه بدون آیکون دسکتاپ
.\Notera-0.7.4-setup.exe --dir "D:\Apps\Notera" --no-desktop

# حذف بی‌صدا
.\Notera-0.7.4-setup.exe --uninstall --silent
```

---

## امکانات کلیدی

- **ساختار سلسله‌مراتبی و جستجوی آنی:** سازماندهی `دفترچه‌ها > بخش‌ها > صفحات` با جابه‌جایی Drag & Drop، برچسب‌ها، علاقه‌مندی‌ها، سطل زباله، جستجوی فوری **SQLite FTS5** و پالت دستورات (`Ctrl+K`).
- **ویرایشگر غنی و بهینه‌سازی Microsoft Surface:** جدول، چک‌لیست تعاملی، بلوک کد، پیست تصویر (`Ctrl+V`)، تاریخچه Undo/Redo، پس‌زمینه **PDF Printout**، لایه قلم برداری با حساسیت به فشار (**Surface Pen**)، **دفع کف دست (Pen-Only Palm Rejection)**، پاک‌کن پشت قلم و حالت تمرکز با جمع‌کردن سایدبار (`Ctrl+\`).
- **صفحه فایل/خانه آفیس و استودیوی کامل چاپ (Print Studio):** دکمه **فایل** در نوار بالا و کلید میانبر **`Ctrl+P`** (سازگار با هر دو کیبورد **فارسی و انگلیسی**) شامل:
  - تشخیص خودکار چاپگرهای ویندوز + دکمه تازه‌سازی، `Print Markup`، تعداد نسخه‌ها، چاپ دورو، حالت سیاه‌وسفید (`Grayscale`)، انتخاب بازه صفحات و فرد/زوج، جهت خودکار، چیدمان **۱ تا ۹ صفحه در هر برگ** و ذخیره مستقیم به PDF.
- **ورود و خروجی جامع (آفلاین):**
  - **ورود فایل:** `TXT`، `MD`، `HTML`، `RTF`، `DOCX` و `PDF` با تشخیص خودکار انکودینگ فارسی (`UTF-8` و `Windows-1256`).
  - **خروجی:** `PDF`، `PNG` (باکیفیت 2x همراه با قلم)، `SVG`، `DOCX` (با پشتیبانی کامل راست‌به‌چپ)، `HTML`، `Markdown` و `TXT`.
- **امنیت و حریم خصوصی:** صفر تله‌متری، قفل رمز عبور روی بخش‌ها با **AES-256-GCM + PBKDF2-HMAC-SHA256**، بکاپ و بازیابی کامل فضای کاری در قالب ZIP، ضبط صدای آفلاین و درج فرمول‌های ریاضی LaTeX.

---

## کلیدهای میانبر

| کلید میانبر | عملکرد |
| :--- | :--- |
| `Ctrl+K` | باز کردن پالت دستورات |
| `Ctrl+N` | ساخت یادداشت جدید |
| `Ctrl+P` | باز کردن مستقیم استودیوی چاپ (کیبورد فارسی و انگلیسی) |
| `Ctrl+\` | باز و بسته کردن سایدبار (حالت تمرکز) |
| `Ctrl+Z` / `Ctrl+Y` | واگرد / ازنو |
| `Esc` | بستن صفحه فایل یا پنجره‌ها |

---

## توسعه و بیلد

```powershell
npm install
npm run dev

# بررسی کامل کد و تست‌ها
python scripts/check_versions.py
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace

# ساخت فایل نصاب یکپارچه
./scripts/build_release.ps1
```

## مجوز

مجوز MIT — © 2026 **Taha Arefi**.

</div>
