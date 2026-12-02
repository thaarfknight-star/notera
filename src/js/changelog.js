// Bilingual "What's New" / Update Changes screen (displays strictly in active app language)
import { getLang, t, formatNumber } from "./i18n.js";

export const RELEASES = [
  {
    version: "0.1.0",
    dateEn: "December 2026",
    dateFa: "آذر ۱۴۰۵",
    en: [
      "Initial Notera Phase 1 foundation with Rust, Tauri v2, and offline SQLite (WAL + FTS5).",
      "Faithful Notera Brand System UI with Light & Dark themes and custom frameless window.",
      "Hierarchical Notebooks > Sections > Pages sidebar with drag-and-drop reordering.",
      "Full Persian & English i18n, bundled Vazirmatn font, Jalali dates, and per-paragraph RTL/LTR detection.",
      "Optimistic UI autosave with Saved status badge, Ctrl+K Command Palette, and Tauri v2 updater foundation."
    ],
    fa: [
      "نسخه پایه فاز ۱ Notera با Rust، Tauri v2 و دیتابیس آفلاین SQLite (حالت WAL + جستجوی FTS5).",
      "رابط کاربری مطابق با برندپک رسمی Notera با تم روشن/تاریک و نوار عنوان اختصاصی.",
      "ساختار سلسله‌مراتبی دفترچه‌ها ← بخش‌ها ← صفحات با قابلیت جابه‌جایی (Drag & Drop).",
      "پشتیبانی کامل فارسی و انگلیسی، فونت آفلاین Vazirmatn، تقویم شمسی و تشخیص خودکار RTL/LTR برای هر پاراگراف.",
      "ذخیره خودکار آنی با نشانگر وضعیت، پالت دستورات (Ctrl+K) و موتور به‌روزرسانی Tauri v2."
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
