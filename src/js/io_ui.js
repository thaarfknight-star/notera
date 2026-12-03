// Lazy-loaded Phase 3 Export modal (PDF, DOCX, HTML, Markdown, TXT)
import { invoke, isTauriRuntime } from "./api.js";
import { getLang } from "./i18n.js";

const FORMATS = [
  { id: "pdf", label: "PDF (.pdf)", descEn: "Portable printable document", descFa: "سند آماده چاپ و اشتراک‌گذاری" },
  { id: "docx", label: "Word (.docx)", descEn: "Microsoft Word with Persian RTL", descFa: "فایل Word با پشتیبانی راست‌به‌چپ فارسی" },
  { id: "html", label: "HTML (.html)", descEn: "Styled self-contained web page", descFa: "صفحه وب مستقل با استایل Notera" },
  { id: "md", label: "Markdown (.md)", descEn: "Clean portable Markdown", descFa: "فایل مارک‌داون تمیز و قابل ویرایش" },
  { id: "txt", label: "Plain Text (.txt)", descEn: "UTF-8 plain text", descFa: "متن ساده UTF-8" },
];

export function openExportModal(pageId, onToast) {
  const lang = getLang();
  const modalRoot = document.getElementById("modalRoot");
  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="exportBackdrop">
      <div class="modal-card" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h3>${lang === "fa" ? "خروجی گرفتن از جزوه" : "Export Note"}</h3>
          <button class="icon-btn" id="btnCloseExport">&#x2715;</button>
        </div>
        <div class="modal-body">
          <div class="template-grid">
            ${FORMATS.map(
              (f) => `
              <button class="template-card" data-fmt="${f.id}">
                <div class="template-name">${f.label}</div>
                <div class="template-desc">${lang === "fa" ? f.descFa : f.descEn}</div>
              </button>`
            ).join("")}
          </div>
        </div>
      </div>
    </div>
  `;

  const close = () => {
    modalRoot.innerHTML = "";
  };
  document.getElementById("btnCloseExport").addEventListener("click", close);
  document.getElementById("exportBackdrop").addEventListener("click", (e) => {
    if (e.target.id === "exportBackdrop") close();
  });
  modalRoot.querySelectorAll("[data-fmt]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const fmt = btn.dataset.fmt;
      close();
      if (!isTauriRuntime()) {
        onToast(lang === "fa" ? "خروجی در نسخه دسکتاپ فعال است." : "Export requires the desktop app.");
        return;
      }
      try {
        const saved = await invoke("export_page_dialog", { pageId, format: fmt });
        if (saved) {
          onToast(lang === "fa" ? `خروجی ${fmt.toUpperCase()} ذخیره شد.` : `Exported ${fmt.toUpperCase()} successfully.`);
        }
      } catch (err) {
        onToast(String(err));
      }
    });
  });
}
