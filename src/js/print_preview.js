// Phase 4: Print Dialog with Live A4/Letter Paper Preview + Ink Overlay Snapshot
import { getLang } from "./i18n.js";
import { formatDate } from "./jalali.js";

export function openPrintPreviewModal({ page, inkCanvas }) {
  const lang = getLang();
  const modalRoot = document.getElementById("modalRoot");
  const inkDataUrl = inkCanvas && inkCanvas.width > 0 ? inkCanvas.toDataURL("image/png") : "";

  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="printBackdrop">
      <div class="modal-card" style="max-width:780px;" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h3>${lang === "fa" ? "پیش‌نمایش چاپ جزوه" : "Print Preview"}</h3>
          <button class="icon-btn" id="btnClosePrint">&#x2715;</button>
        </div>
        <div class="modal-body" style="background:var(--bg-input);">
          <div style="display:flex;flex-wrap:wrap;gap:12px;margin-bottom:14px;align-items:center;">
            <label style="font-size:12.5px;display:flex;align-items:center;gap:6px;">
              <input type="checkbox" id="chkPrintHeader" checked />
              ${lang === "fa" ? "نمایش عنوان و تاریخ" : "Include header & date"}
            </label>
            <label style="font-size:12.5px;display:flex;align-items:center;gap:6px;">
              <input type="checkbox" id="chkPrintInk" checked />
              ${lang === "fa" ? "شامل حاشیه‌نویسی قلم (Ink)" : "Include ink annotations"}
            </label>
          </div>
          <div class="print-paper-preview" id="printPaperPreview">
            <div id="printPreviewHeader">
              <h1 style="margin:0 0 6px;font-size:22px;">${escapeHtml(page.title)}</h1>
              <div style="font-size:12px;color:#5B6B82;margin-bottom:14px;border-bottom:1px solid #D0DAE8;padding-bottom:8px;">
                ${formatDate(page.updated_at, lang)} ${(page.tags || []).map((t) => `#${escapeHtml(t)}`).join(" ")}
              </div>
            </div>
            <div style="position:relative;">
              <div class="print-preview-content">${page.content_html || escapeHtml(page.content)}</div>
              ${inkDataUrl ? `<img id="printInkImg" src="${inkDataUrl}" style="position:absolute;inset:0;width:100%;pointer-events:none;" />` : ""}
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn-secondary" id="btnCancelPrint">${lang === "fa" ? "انصراف" : "Cancel"}</button>
          <button class="btn-primary" id="btnDoPrint">🖨️ ${lang === "fa" ? "چاپ (Print)" : "Print Now"}</button>
        </div>
      </div>
    </div>
  `;

  const close = () => {
    modalRoot.innerHTML = "";
  };
  document.getElementById("btnClosePrint").addEventListener("click", close);
  document.getElementById("btnCancelPrint").addEventListener("click", close);
  document.getElementById("chkPrintHeader").addEventListener("change", (e) => {
    document.getElementById("printPreviewHeader").style.display = e.target.checked ? "block" : "none";
  });
  document.getElementById("chkPrintInk").addEventListener("change", (e) => {
    const img = document.getElementById("printInkImg");
    if (img) img.style.display = e.target.checked ? "block" : "none";
  });
  document.getElementById("btnDoPrint").addEventListener("click", () => {
    window.print();
  });
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
