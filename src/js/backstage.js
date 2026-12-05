// Office-style File / Home Backstage + Complete Print Studio + SVG/PNG/PDF Export for Notera
import { invoke } from "./api.js";
import { getLang, formatNumber } from "./i18n.js";
import { state, getActivePage } from "./state.js";

const PINNED_NOTES_KEY = "notera_pinned_recent_notes_v1";

function escapeHtml(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function loadPinned() {
  try {
    const raw = localStorage.getItem(PINNED_NOTES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePinned(list) {
  try {
    localStorage.setItem(PINNED_NOTES_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

function parseCustomRange(input, total) {
  if (total <= 0) return [];
  const out = new Set();
  for (const part of String(input || "").split(",")) {
    const tok = part.trim();
    if (!tok) continue;
    if (tok.includes("-")) {
      const [aStr, bStr] = tok.split("-");
      const a = Math.max(1, Math.min(total, parseInt(aStr.trim(), 10) || 1));
      const b = Math.max(1, Math.min(total, parseInt(bStr.trim(), 10) || total));
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      for (let p = lo; p <= hi; p += 1) out.add(p - 1);
    } else {
      const n = parseInt(tok, 10);
      if (!Number.isNaN(n) && n >= 1 && n <= total) out.add(n - 1);
    }
  }
  return Array.from(out).sort((x, y) => x - y);
}

/** Build a standalone crisp SVG representation of a Notera page (HTML + Ink overlay). */
export function buildNoteSvg(page, { inkDataUrl = "", includeMarkup = true, isFa = true } = {}) {
  const w = 794;
  const h = 1123;
  const dir = isFa ? "rtl" : "ltr";
  const headerHtml = includeMarkup
    ? `<div style="display:flex;justify-content:space-between;align-items:center;padding-bottom:10px;margin-bottom:14px;border-bottom:1px solid #d5deeb;font-size:12px;color:#5b6b82;">
         <span>Notera v${escapeHtml(state.appVersion)}</span>
         <span>${escapeHtml(page.updated_at || "")}</span>
       </div>`
    : "";
  const bodyHtml = page.content_html || `<pre style="white-space:pre-wrap;font-family:inherit;">${escapeHtml(page.content || "")}</pre>`;
  const inkLayer = inkDataUrl
    ? `<image href="${inkDataUrl}" x="36" y="80" width="${w - 72}" height="${h - 116}" preserveAspectRatio="xMidYMin meet" />`
    : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect x="0" y="0" width="${w}" height="${h}" fill="#ffffff"/>
  <foreignObject x="36" y="32" width="${w - 72}" height="${h - 64}">
    <div xmlns="http://www.w3.org/1999/xhtml" dir="${dir}" style="font-family:Vazirmatn,Segoe UI,sans-serif;color:#17243A;font-size:14px;line-height:1.7;">
      ${headerHtml}
      <h1 style="margin:0 0 12px;font-size:22px;color:#17243A;">${escapeHtml(page.title || (isFa ? "بدون عنوان" : "Untitled"))}</h1>
      <div>${bodyHtml}</div>
    </div>
  </foreignObject>
  ${inkLayer}
</svg>`;
}

/** Export active page as standalone SVG or 2x crisp PNG via native Save dialog. */
export async function exportNoteAsVectorOrRaster(page, format, inkCanvas, showToast) {
  const isFa = getLang() === "fa";
  if (!page) {
    showToast?.(isFa ? "ابتدا یک جزوه انتخاب کنید" : "Select a note first");
    return;
  }
  const inkDataUrl = inkCanvas && inkCanvas.width > 0 ? inkCanvas.toDataURL("image/png") : "";
  const svgStr = buildNoteSvg(page, { inkDataUrl, includeMarkup: true, isFa });
  const safeBase = (page.title || "notera-note").replace(/[\\/:*?"<>|]+/g, "_").slice(0, 60);

  if (format === "svg") {
    const b64 = btoa(unescape(encodeURIComponent(svgStr)));
    const saved = await invoke("save_exported_file_dialog", {
      defaultName: `${safeBase}.svg`,
      ext: "svg",
      dataBase64: b64,
    });
    if (saved) showToast?.(isFa ? `خروجی SVG ذخیره شد: ${saved}` : `Exported SVG: ${saved}`);
    return;
  }

  if (format === "png") {
    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = 794 * scale;
    canvas.height = 1123 * scale;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Render SVG into canvas (falls back cleanly to direct text + ink if foreignObject tainted)
    const blob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    let dataUrl = "";
    try {
      await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve();
        };
        img.onerror = reject;
        img.src = url;
      });
      dataUrl = canvas.toDataURL("image/png");
    } catch {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#17243A";
      ctx.font = `bold ${24 * scale}px Vazirmatn, Segoe UI, sans-serif`;
      ctx.fillText(page.title || "Notera", 40 * scale, 64 * scale);
      ctx.font = `${14 * scale}px Vazirmatn, Segoe UI, sans-serif`;
      const lines = (page.content || "").split(/\r?\n/).slice(0, 55);
      lines.forEach((line, idx) => {
        ctx.fillText(line.slice(0, 95), 40 * scale, (104 + idx * 20) * scale);
      });
      if (inkCanvas && inkCanvas.width > 0) {
        ctx.drawImage(inkCanvas, 36 * scale, 80 * scale, (794 - 72) * scale, (1123 - 116) * scale);
      }
      dataUrl = canvas.toDataURL("image/png");
    } finally {
      URL.revokeObjectURL(url);
    }

    const b64 = dataUrl.split(",")[1] || "";
    const saved = await invoke("save_exported_file_dialog", {
      defaultName: `${safeBase}.png`,
      ext: "png",
      dataBase64: b64,
    });
    if (saved) showToast?.(isFa ? `خروجی PNG ذخیره شد: ${saved}` : `Exported PNG: ${saved}`);
  }
}

let activeBackstageEl = null;

export function isFileBackstageOpen() {
  return Boolean(activeBackstageEl);
}

export function closeFileBackstage() {
  if (activeBackstageEl) {
    activeBackstageEl.remove();
    activeBackstageEl = null;
  }
  const printRoot = document.getElementById("noteraPrintStudioRoot");
  if (printRoot) printRoot.remove();
}

export async function openFileBackstage({
  initialTab = "home",
  inkCanvas,
  onSelectPage,
  onNewNote,
  onNewFromTemplate,
  onImportFile,
  onAttachPdfPrintout,
  onBackupZip,
  onRestoreZip,
  onOpenSettings,
  showToast,
}) {
  closeFileBackstage();
  const isFa = getLang() === "fa";

  const templatesMod = await import("./templates.js").catch(() => ({ PAGE_TEMPLATES: [] }));
  const templates = (templatesMod.PAGE_TEMPLATES || []).filter((t) => t.id !== "blank");

  const bs = {
    tab: initialTab,
    search: "",
    pinned: loadPinned(),
    // Full Print Studio state
    printMarkup: true,
    printers: [{ name: "Microsoft Print to PDF", is_default: true, status: "Ready" }],
    selectedPrinter: "Microsoft Print to PDF",
    refreshingPrinters: false,
    copies: 1,
    twoSided: "default",
    grayscale: false,
    pageScope: "current", // current | section | custom
    customRange: "1",
    pageParity: "all", // all | odd | even
    orientationMode: "auto", // auto | portrait | landscape
    pagesPerSheet: 1,
    scaleToPaper: "none", // none | fit | A4 | Letter | A3 | A5 | Legal
    previewSheetIdx: 0,
  };

  const overlay = document.createElement("div");
  overlay.className = "notera-backstage-overlay";
  overlay.setAttribute("dir", isFa ? "rtl" : "ltr");
  document.body.appendChild(overlay);
  activeBackstageEl = overlay;

  const printRoot = document.createElement("div");
  printRoot.id = "noteraPrintStudioRoot";
  printRoot.className = "notera-print-studio-root";
  document.body.appendChild(printRoot);

  const onKey = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      cleanup();
    }
  };
  const cleanup = () => {
    window.removeEventListener("keydown", onKey);
    closeFileBackstage();
  };
  window.addEventListener("keydown", onKey);

  const inkDataUrl = inkCanvas && inkCanvas.width > 0 ? inkCanvas.toDataURL("image/png") : "";

  async function refreshPrinters() {
    bs.refreshingPrinters = true;
    render();
    try {
      const list = await invoke("list_system_printers");
      if (Array.isArray(list) && list.length > 0) {
        bs.printers = list;
        const def = list.find((p) => p.is_default) || list[0];
        if (!list.some((p) => p.name === bs.selectedPrinter)) {
          bs.selectedPrinter = def.name;
        }
      }
    } catch {
      // keep fallback
    } finally {
      bs.refreshingPrinters = false;
      render();
    }
  }

  function getSectionPages() {
    const active = getActivePage();
    if (!active) return state.pages.filter((p) => !p.is_trashed);
    const sameSec = state.pages.filter((p) => !p.is_trashed && p.section_id === active.section_id);
    return sameSec.length > 0 ? sameSec : [active];
  }

  function getSelectedPrintPages() {
    const pool = getSectionPages();
    const active = getActivePage();
    let indices;
    if (bs.pageScope === "current") {
      const idx = active ? pool.findIndex((p) => p.id === active.id) : 0;
      indices = idx >= 0 ? [idx] : pool.length ? [0] : [];
    } else if (bs.pageScope === "custom") {
      indices = parseCustomRange(bs.customRange, pool.length);
    } else {
      indices = pool.map((_, i) => i);
    }
    if (bs.pageParity === "odd") indices = indices.filter((i) => (i + 1) % 2 === 1);
    if (bs.pageParity === "even") indices = indices.filter((i) => (i + 1) % 2 === 0);
    return { pool, selected: indices.map((i) => ({ page: pool[i], pageNum: i + 1 })) };
  }

  function renderPrintCardHtml(item) {
    const active = getActivePage();
    const isThisActive = active && item.page.id === active.id;
    const body = item.page.content_html || `<pre style="white-space:pre-wrap;font-family:inherit;">${escapeHtml(item.page.content || "")}</pre>`;
    return `
      <div class="nbs-print-cell">
        ${bs.printMarkup ? `<div class="nbs-cell-meta"><span>${escapeHtml(item.page.title || "")}</span><span>${escapeHtml(item.page.updated_at || "")}</span></div>` : ""}
        <div class="nbs-cell-body">${body}</div>
        ${bs.printMarkup && isThisActive && inkDataUrl ? `<img class="nbs-cell-ink" src="${inkDataUrl}" alt="" />` : ""}
      </div>
    `;
  }

  function syncPrintRoot(sheets, nupCols, effectivePaper, effectiveOrientation) {
    const copiesCount = Math.max(1, Math.min(99, bs.copies || 1));
    printRoot.className = `notera-print-studio-root ${bs.grayscale ? "grayscale" : ""} ${bs.scaleToPaper === "none" ? "actual" : "fit"}`;
    let html = "";
    for (let c = 0; c < copiesCount; c += 1) {
      sheets.forEach((sheet, sIdx) => {
        html += `<div class="nbs-print-sheet-out" dir="${isFa ? "rtl" : "ltr"}">`;
        if (bs.printMarkup) {
          html += `<div class="nbs-print-sheet-head"><span>Notera v${escapeHtml(state.appVersion)} — ${escapeHtml(bs.selectedPrinter)}</span><span>${sIdx + 1}/${sheets.length}</span></div>`;
        }
        html += `<div class="nbs-print-sheet-grid" style="grid-template-columns:repeat(${nupCols},minmax(0,1fr));">`;
        sheet.forEach((item) => {
          html += renderPrintCardHtml(item);
        });
        html += `</div></div>`;
      });
    }
    printRoot.innerHTML = html;

    let styleEl = document.getElementById("notera-dynamic-print-page");
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = "notera-dynamic-print-page";
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `@page { size: ${effectivePaper} ${effectiveOrientation}; margin: 10mm; }`;
  }

  function render() {
    const active = getActivePage();
    const recentAll = [...state.pages]
      .filter((p) => !p.is_trashed)
      .sort((a, b) => {
        const pa = bs.pinned.includes(a.id) ? 0 : 1;
        const pb = bs.pinned.includes(b.id) ? 0 : 1;
        if (pa !== pb) return pa - pb;
        return String(b.updated_at || "").localeCompare(String(a.updated_at || ""));
      })
      .filter((p) => !bs.search.trim() || (p.title || "").toLowerCase().includes(bs.search.trim().toLowerCase()));

    const { pool, selected } = getSelectedPrintPages();
    const nup = Number(bs.pagesPerSheet) || 1;
    const sheets = [];
    for (let i = 0; i < selected.length; i += nup) {
      sheets.push(selected.slice(i, i + nup));
    }
    if (bs.previewSheetIdx >= sheets.length) bs.previewSheetIdx = Math.max(0, sheets.length - 1);
    const effectiveOrientation = bs.orientationMode === "auto" ? (nup === 2 || nup === 6 ? "landscape" : "portrait") : bs.orientationMode;
    const effectivePaper = ["A4", "Letter", "A3", "A5", "Legal"].includes(bs.scaleToPaper) ? bs.scaleToPaper : "A4";
    const baseAspect = effectivePaper === "Letter" ? 8.5 / 11 : effectivePaper === "Legal" ? 8.5 / 14 : 210 / 297;
    const sheetAspect = effectiveOrientation === "landscape" ? 1 / baseAspect : baseAspect;
    const nupCols = nup === 1 ? 1 : nup === 2 ? 2 : nup === 4 ? 2 : 3;

    if (bs.tab === "print") {
      syncPrintRoot(sheets, nupCols, effectivePaper, effectiveOrientation);
    }

    let mainHtml = "";

    if (bs.tab === "home") {
      mainHtml = `
        <div class="nbs-pane">
          <div class="nbs-header">
            <h1>${isFa ? "خوش آمدید به Notera" : "Welcome to Notera"}</h1>
            <p>${isFa ? "یک جزوه جدید بسازید، از قالب‌های آماده استفاده کنید یا آخرین یادداشت‌های خود را باز کنید." : "Create a blank note, pick a template, or reopen your recent notes."}</p>
          </div>
          <div class="nbs-sec-head">
            <h2>${isFa ? "شروع سریع" : "New"}</h2>
            <button class="nbs-link" data-bs-tab="new">${isFa ? "همه قالب‌ها ←" : "More templates →"}</button>
          </div>
          <div class="nbs-tpl-grid">
            <button class="nbs-tpl-card blank" id="nbsNewBlank">
              <div class="nbs-tpl-ico">＋</div>
              <div class="nbs-tpl-title">${isFa ? "جزوه خالی" : "Blank Note"}</div>
              <div class="nbs-tpl-desc">${isFa ? "صفحه تمیز برای یادداشت‌برداری" : "Clean page for fresh notes"}</div>
            </button>
            ${templates.slice(0, 3).map((tpl) => `
              <button class="nbs-tpl-card" data-bs-tpl="${escapeHtml(tpl.id)}">
                <div class="nbs-tpl-ico">${tpl.icon || "📝"}</div>
                <div class="nbs-tpl-title">${escapeHtml(tpl.name?.[isFa ? "fa" : "en"] || tpl.id)}</div>
                <div class="nbs-tpl-desc">${escapeHtml(tpl.desc?.[isFa ? "fa" : "en"] || "")}</div>
              </button>
            `).join("")}
          </div>

          <div class="nbs-sec-head" style="margin-top:26px;">
            <h2>${isFa ? "یادداشت‌های اخیر" : "Recent Notes"}</h2>
            <input class="nbs-search" id="nbsSearch" type="text" value="${escapeHtml(bs.search)}" placeholder="${isFa ? "جستجو در یادداشت‌ها..." : "Search recent notes..."}" />
          </div>

          ${recentAll.length === 0 ? `<div class="nbs-empty">${isFa ? "یادداشتی یافت نشد." : "No notes found."}</div>` : `
            <div class="nbs-recent-list">
              ${recentAll.slice(0, 14).map((p) => {
                const pinned = bs.pinned.includes(p.id);
                return `
                  <div class="nbs-recent-row">
                    <button class="nbs-recent-open" data-bs-open-page="${escapeHtml(p.id)}">
                      <span class="nbs-badge">Notera</span>
                      <div class="nbs-recent-meta">
                        <div class="nbs-recent-title">${escapeHtml(p.title || (isFa ? "بدون عنوان" : "Untitled"))}</div>
                        <div class="nbs-recent-sub">${escapeHtml(p.updated_at || "")}</div>
                      </div>
                    </button>
                    <button class="nbs-pin-btn ${pinned ? "pinned" : ""}" data-bs-pin="${escapeHtml(p.id)}" title="${isFa ? "سنجاق" : "Pin"}">★</button>
                  </div>
                `;
              }).join("")}
            </div>
          `}
        </div>
      `;
    } else if (bs.tab === "new") {
      mainHtml = `
        <div class="nbs-pane">
          <div class="nbs-header">
            <h1>${isFa ? "یادداشت جدید و قالب‌ها" : "New Note & Templates"}</h1>
            <p>${isFa ? "قالب مناسب جزوه، جلسه یا برنامه مطالعه را انتخاب کنید." : "Choose a template for lectures, meetings, or study notes."}</p>
          </div>
          <div class="nbs-tpl-grid">
            <button class="nbs-tpl-card blank" id="nbsNewBlank">
              <div class="nbs-tpl-ico">＋</div>
              <div class="nbs-tpl-title">${isFa ? "جزوه خالی" : "Blank Note"}</div>
              <div class="nbs-tpl-desc">${isFa ? "شروع از صفر" : "Start from scratch"}</div>
            </button>
            ${templates.map((tpl) => `
              <button class="nbs-tpl-card" data-bs-tpl="${escapeHtml(tpl.id)}">
                <div class="nbs-tpl-ico">${tpl.icon || "📝"}</div>
                <div class="nbs-tpl-title">${escapeHtml(tpl.name?.[isFa ? "fa" : "en"] || tpl.id)}</div>
                <div class="nbs-tpl-desc">${escapeHtml(tpl.desc?.[isFa ? "fa" : "en"] || "")}</div>
              </button>
            `).join("")}
          </div>
        </div>
      `;
    } else if (bs.tab === "open") {
      mainHtml = `
        <div class="nbs-pane">
          <div class="nbs-header">
            <h1>${isFa ? "باز کردن و ورود فایل" : "Open & Import"}</h1>
            <p>${isFa ? "فایل‌های TXT، Markdown، HTML، RTF، DOCX و PDF را به عنوان جزوه وارد کنید." : "Import TXT, Markdown, HTML, RTF, DOCX, or PDF files into Notera."}</p>
          </div>
          <div class="nbs-action-grid">
            <button class="nbs-action-card primary" id="nbsImportFile">
              <span class="nbs-ac-ico">📂</span>
              <div>
                <div class="nbs-ac-title">${isFa ? "ورود سند (PDF / DOCX / MD / TXT / HTML)" : "Import Document (PDF / DOCX / MD / TXT)"}</div>
                <div class="nbs-ac-desc">${isFa ? "پشتیبانی خودکار فارسی UTF-8 و Windows-1256" : "Automatic UTF-8 & Persian Windows-1256 detection"}</div>
              </div>
            </button>
            <button class="nbs-action-card" id="nbsAttachPdf">
              <span class="nbs-ac-ico">📄</span>
              <div>
                <div class="nbs-ac-title">${isFa ? "افزودن پس‌زمینه PDF (Printout)" : "Attach PDF Printout"}</div>
                <div class="nbs-ac-desc">${isFa ? "قرار دادن صفحات PDF زیر جزوه برای حاشیه‌نویسی با قلم" : "Insert PDF pages as an ink annotation background"}</div>
              </div>
            </button>
          </div>
        </div>
      `;
    } else if (bs.tab === "save") {
      mainHtml = `
        <div class="nbs-pane">
          <div class="nbs-header">
            <h1>${isFa ? "ذخیره و بکاپ" : "Save & Backup"}</h1>
            <p>${isFa ? "تمام یادداشت‌ها به‌صورت خودکار در دیتابیس محلی SQLite ذخیره می‌شوند؛ از اینجا می‌توانید بکاپ کامل ZIP بگیرید." : "Notes auto-save to your local SQLite database. Create or restore full ZIP backups here."}</p>
          </div>
          <div class="nbs-action-grid">
            <button class="nbs-action-card primary" id="nbsBackupZip">
              <span class="nbs-ac-ico">💾</span>
              <div>
                <div class="nbs-ac-title">${isFa ? "ذخیره بکاپ کامل (.zip)..." : "Save Workspace Backup (.zip)..."}</div>
                <div class="nbs-ac-desc">${isFa ? "پشتیبان‌گیری از تمام دفترچه‌ها، بخش‌ها، یادداشت‌ها و تنظیمات" : "Backup all notebooks, sections, notes, and settings"}</div>
              </div>
            </button>
            <button class="nbs-action-card" id="nbsRestoreZip">
              <span class="nbs-ac-ico">♻</span>
              <div>
                <div class="nbs-ac-title">${isFa ? "بازیابی از فایل بکاپ (.zip)..." : "Restore from Backup (.zip)..."}</div>
                <div class="nbs-ac-desc">${isFa ? "بازگردانی کل فضای کاری از فایل پشتیبان" : "Restore your full workspace from a ZIP backup"}</div>
              </div>
            </button>
          </div>
        </div>
      `;
    } else if (bs.tab === "print") {
      const currentSheet = sheets[bs.previewSheetIdx] || [];
      mainHtml = `
        <div class="nbs-pane nbs-print-layout">
          <div class="nbs-print-controls">
            <h1 class="nbs-print-title">${isFa ? "چاپ" : "Print"}</h1>

            <label class="nbs-check-row">
              <input type="checkbox" id="nbsPrintMarkup" ${bs.printMarkup ? "checked" : ""} />
              <span>${isFa ? "چاپ اطلاعات و قلم (Print Markup)" : "Print Markup"}</span>
            </label>

            <button class="nbs-office-print-btn" id="nbsDoPrint" ${selected.length === 0 ? "disabled" : ""}>
              ${isFa ? "چاپ" : "Print"}
            </button>

            <div class="nbs-field">
              <label>${isFa ? "چاپگر (Printer)" : "Printer"}</label>
              <select class="nbs-select" id="nbsPrinterSelect">
                ${bs.printers.map((p) => `<option value="${escapeHtml(p.name)}" ${p.name === bs.selectedPrinter ? "selected" : ""}>${escapeHtml(p.name)}${p.is_default ? (isFa ? " (پیش‌فرض)" : " (Default)") : ""}</option>`).join("")}
              </select>
              <div>
                <button class="nbs-outline-btn" id="nbsRefreshPrinters" ${bs.refreshingPrinters ? "disabled" : ""}>
                  ${bs.refreshingPrinters ? (isFa ? "در حال جستجو..." : "Refreshing...") : (isFa ? "تازه‌سازی چاپگرها" : "Refresh printers")}
                </button>
              </div>
            </div>

            <div class="nbs-inline-field">
              <label for="nbsCopies">${isFa ? "تعداد نسخه‌ها (Copies)" : "Copies"}</label>
              <input id="nbsCopies" class="nbs-copies" type="number" min="1" max="99" value="${bs.copies}" />
            </div>

            <div class="nbs-field">
              <label>${isFa ? "چاپ دورو (Two-sided printing)" : "Two-sided printing"}</label>
              <select class="nbs-select" id="nbsTwoSided">
                <option value="default" ${bs.twoSided === "default" ? "selected" : ""}>${isFa ? "پیش‌فرض چاپگر" : "Printer default"}</option>
                <option value="one-sided" ${bs.twoSided === "one-sided" ? "selected" : ""}>${isFa ? "چاپ یک‌رو" : "Print one-sided"}</option>
                <option value="long-edge" ${bs.twoSided === "long-edge" ? "selected" : ""}>${isFa ? "دورو (چرخش از لبه بلند)" : "Flip pages on long edge"}</option>
                <option value="short-edge" ${bs.twoSided === "short-edge" ? "selected" : ""}>${isFa ? "دورو (چرخش از لبه کوتاه)" : "Flip pages on short edge"}</option>
              </select>
            </div>

            <label class="nbs-check-row">
              <input type="checkbox" id="nbsGrayscale" ${bs.grayscale ? "checked" : ""} />
              <span>${isFa ? "چاپ سیاه و سفید (Grayscale)" : "Grayscale"}</span>
            </label>

            <button class="nbs-pdf-btn" id="nbsSavePdf">
              ${isFa ? "ذخیره این صفحات به عنوان PDF..." : "Save these pages as PDF..."}
            </button>

            <div class="nbs-field">
              <label>${isFa ? "صفحات (Pages)" : "Pages"}</label>
              <select class="nbs-select" id="nbsPageScope">
                <option value="current" ${bs.pageScope === "current" ? "selected" : ""}>${isFa ? "صفحه فعلی" : "Current page"}</option>
                <option value="section" ${bs.pageScope === "section" ? "selected" : ""}>${isFa ? "همه صفحات این بخش" : "All pages"}</option>
                <option value="custom" ${bs.pageScope === "custom" ? "selected" : ""}>${isFa ? "بازه دلخواه (1-3, 5)" : "Custom range"}</option>
              </select>
              ${bs.pageScope === "custom" ? `<input class="nbs-select" id="nbsCustomRange" type="text" dir="ltr" value="${escapeHtml(bs.customRange)}" placeholder="1-3, 5" />` : ""}
              <select class="nbs-select" id="nbsPageParity">
                <option value="all" ${bs.pageParity === "all" ? "selected" : ""}>${isFa ? "همه صفحات در بازه" : "All pages in the range"}</option>
                <option value="odd" ${bs.pageParity === "odd" ? "selected" : ""}>${isFa ? "فقط صفحات فرد" : "Odd pages only"}</option>
                <option value="even" ${bs.pageParity === "even" ? "selected" : ""}>${isFa ? "فقط صفحات زوج" : "Even pages only"}</option>
              </select>
            </div>

            <div class="nbs-field">
              <label>${isFa ? "جهت صفحه (Orientation)" : "Orientation"}</label>
              <select class="nbs-select" id="nbsOrientation">
                <option value="auto" ${bs.orientationMode === "auto" ? "selected" : ""}>${isFa ? "جهت خودکار (Auto)" : "Auto orientation"}</option>
                <option value="portrait" ${bs.orientationMode === "portrait" ? "selected" : ""}>${isFa ? "عمودی (Portrait)" : "Portrait"}</option>
                <option value="landscape" ${bs.orientationMode === "landscape" ? "selected" : ""}>${isFa ? "افقی (Landscape)" : "Landscape"}</option>
              </select>
            </div>

            <div class="nbs-field">
              <label>${isFa ? "صفحه در هر برگ (Pages per sheet)" : "Pages per sheet"}</label>
              <select class="nbs-select" id="nbsPagesPerSheet">
                ${[1, 2, 4, 6, 9].map((n) => `<option value="${n}" ${nup === n ? "selected" : ""}>${n}</option>`).join("")}
              </select>
            </div>

            <div class="nbs-field">
              <label>${isFa ? "مقیاس روی کاغذ (Scale to paper size)" : "Scale to paper size"}</label>
              <select class="nbs-select" id="nbsScalePaper">
                <option value="none" ${bs.scaleToPaper === "none" ? "selected" : ""}>${isFa ? "بدون تغییر مقیاس (No Scaling)" : "No Scaling"}</option>
                <option value="fit" ${bs.scaleToPaper === "fit" ? "selected" : ""}>${isFa ? "تناسب با صفحه (Fit to Page)" : "Fit to Page"}</option>
                <option value="A4" ${bs.scaleToPaper === "A4" ? "selected" : ""}>A4 (210 × 297 mm)</option>
                <option value="Letter" ${bs.scaleToPaper === "Letter" ? "selected" : ""}>Letter (8.5 × 11 in)</option>
                <option value="A3" ${bs.scaleToPaper === "A3" ? "selected" : ""}>A3 (297 × 420 mm)</option>
                <option value="A5" ${bs.scaleToPaper === "A5" ? "selected" : ""}>A5 (148 × 210 mm)</option>
                <option value="Legal" ${bs.scaleToPaper === "Legal" ? "selected" : ""}>Legal (8.5 × 14 in)</option>
              </select>
            </div>

            <div class="nbs-print-summary">
              ${isFa
                ? `${formatNumber(selected.length)} از ${formatNumber(pool.length)} صفحه چاپ می‌شود (${formatNumber(sheets.length)} برگ × ${formatNumber(bs.copies)})`
                : `${selected.length} of ${pool.length} pages will print (${sheets.length} sheet${sheets.length === 1 ? "" : "s"} × ${bs.copies})`}
            </div>
          </div>

          <div class="nbs-print-stage">
            <div class="nbs-print-sheet ${bs.grayscale ? "grayscale" : ""}" style="aspect-ratio:${sheetAspect};">
              ${bs.printMarkup ? `<div class="nbs-sheet-head"><span>${escapeHtml(active?.title || "Notera")}</span><span>Notera v${escapeHtml(state.appVersion)} · ${bs.previewSheetIdx + 1}/${Math.max(1, sheets.length)}</span></div>` : ""}
              <div class="nbs-sheet-grid" style="grid-template-columns:repeat(${nupCols},minmax(0,1fr));">
                ${currentSheet.length === 0 ? `<div class="nbs-empty">${isFa ? "صفحه‌ای در این بازه انتخاب نشده است." : "No pages in selected range."}</div>` : currentSheet.map((item) => renderPrintCardHtml(item)).join("")}
              </div>
            </div>
            <div class="nbs-preview-footer">
              ${sheets.length > 1 ? `
                <div class="nbs-pager">
                  <button class="nbs-outline-btn" id="nbsPrevSheet" ${bs.previewSheetIdx <= 0 ? "disabled" : ""}>${isFa ? "قبلی" : "Prev"}</button>
                  <span>${bs.previewSheetIdx + 1} / ${sheets.length}</span>
                  <button class="nbs-outline-btn" id="nbsNextSheet" ${bs.previewSheetIdx >= sheets.length - 1 ? "disabled" : ""}>${isFa ? "بعدی" : "Next"}</button>
                </div>
              ` : ""}
              <div class="nbs-caption">${escapeHtml(bs.selectedPrinter)} · ${effectivePaper} · ${effectiveOrientation === "landscape" ? (isFa ? "افقی" : "Landscape") : (isFa ? "عمودی" : "Portrait")}${bs.grayscale ? (isFa ? " · سیاه‌وسفید" : " · Grayscale") : ""}</div>
            </div>
          </div>
        </div>
      `;
    } else if (bs.tab === "export") {
      mainHtml = `
        <div class="nbs-pane">
          <div class="nbs-header">
            <h1>${isFa ? "خروجی گرفتن از جزوه" : "Export Note"}</h1>
            <p>${escapeHtml(active?.title || (isFa ? "جزوه‌ای انتخاب نشده است" : "No active note selected"))}</p>
          </div>
          <div class="nbs-action-grid">
            <button class="nbs-action-card primary" data-bs-export="pdf">
              <span class="nbs-ac-ico">📄</span>
              <div><div class="nbs-ac-title">PDF (.pdf)</div><div class="nbs-ac-desc">${isFa ? "سند آماده چاپ و اشتراک‌گذاری" : "Printable portable document"}</div></div>
            </button>
            <button class="nbs-action-card primary" data-bs-export="png">
              <span class="nbs-ac-ico">🖼</span>
              <div><div class="nbs-ac-title">PNG (.png)</div><div class="nbs-ac-desc">${isFa ? "تصویر باکیفیت 2x همراه با حاشیه‌نویسی قلم" : "High-DPI 2x raster image with ink annotations"}</div></div>
            </button>
            <button class="nbs-action-card primary" data-bs-export="svg">
              <span class="nbs-ac-ico">✦</span>
              <div><div class="nbs-ac-title">SVG (.svg)</div><div class="nbs-ac-desc">${isFa ? "فایل برداری مقیاس‌پذیر همراه با لایه قلم" : "Scalable vector graphic with ink layer"}</div></div>
            </button>
            <button class="nbs-action-card" data-bs-export="docx">
              <span class="nbs-ac-ico">📘</span>
              <div><div class="nbs-ac-title">Word (.docx)</div><div class="nbs-ac-desc">${isFa ? "سند Microsoft Word با پشتیبانی RTL" : "Microsoft Word document with RTL support"}</div></div>
            </button>
            <button class="nbs-action-card" data-bs-export="html">
              <span class="nbs-ac-ico">🌐</span>
              <div><div class="nbs-ac-title">HTML (.html)</div><div class="nbs-ac-desc">${isFa ? "صفحه وب مستقل با استایل تمیز" : "Standalone styled web page"}</div></div>
            </button>
            <button class="nbs-action-card" data-bs-export="md">
              <span class="nbs-ac-ico">📝</span>
              <div><div class="nbs-ac-title">Markdown (.md)</div><div class="nbs-ac-desc">${isFa ? "متن استاندارد Markdown" : "Clean Markdown text"}</div></div>
            </button>
            <button class="nbs-action-card" data-bs-export="txt">
              <span class="nbs-ac-ico">📃</span>
              <div><div class="nbs-ac-title">Plain Text (.txt)</div><div class="nbs-ac-desc">${isFa ? "متن ساده UTF-8" : "Simple UTF-8 plain text"}</div></div>
            </button>
          </div>
        </div>
      `;
    } else if (bs.tab === "info") {
      const words = (active?.content || "").trim() ? (active.content.trim().split(/\s+/).length) : 0;
      mainHtml = `
        <div class="nbs-pane">
          <div class="nbs-header">
            <h1>${isFa ? "اطلاعات سند و برنامه" : "Note & App Info"}</h1>
            <p>${escapeHtml(active?.title || "Notera")}</p>
          </div>
          <div class="nbs-info-card">
            <div class="nbs-info-row"><span>${isFa ? "نسخه Notera" : "Notera Version"}</span><strong>v${formatNumber(state.appVersion)}</strong></div>
            <div class="nbs-info-row"><span>${isFa ? "تعداد کل یادداشت‌ها" : "Total Notes"}</span><strong>${formatNumber(state.pages.filter((p) => !p.is_trashed).length)}</strong></div>
            <div class="nbs-info-row"><span>${isFa ? "تعداد دفترچه‌ها" : "Notebooks"}</span><strong>${formatNumber(state.notebooks.length)}</strong></div>
            <div class="nbs-info-row"><span>${isFa ? "تعداد کلمات جزوه فعلی" : "Active Note Words"}</span><strong>${formatNumber(words)}</strong></div>
            <div class="nbs-info-row"><span>${isFa ? "کپی‌رایت" : "Copyright"}</span><strong>Copyright © 2026 Taha Arefi</strong></div>
            <div class="nbs-info-row"><span>${isFa ? "تلگرام" : "Telegram"}</span><a href="https://t.me/tha_arf" target="_blank" rel="noopener noreferrer" style="direction:ltr;color:var(--accent,#2563eb);text-decoration:none;font-weight:600;">@tha_arf</a></div>
            <div class="nbs-info-row"><span>${isFa ? "ایمیل" : "Email"}</span><a href="mailto:thaarfknight@gmail.com" style="direction:ltr;color:var(--accent,#2563eb);text-decoration:none;font-weight:600;">thaarfknight@gmail.com</a></div>
          </div>
        </div>
      `;
    }

    overlay.innerHTML = `
      <aside class="nbs-rail">
        <button class="nbs-back-btn" id="nbsCloseBtn">
          <span>${isFa ? "→" : "←"}</span>
          <span>${isFa ? "بازگشت به جزوه" : "Back"}</span>
        </button>
        <div class="nbs-brand">
          <img src="./assets/icons/notera-icon-256.png" alt="Notera" />
          <div>
            <div class="nbs-brand-name">Notera</div>
            <div class="nbs-brand-ver">v${formatNumber(state.appVersion)}</div>
          </div>
        </div>
        <nav class="nbs-nav">
          <button class="nbs-nav-item ${bs.tab === "home" ? "active" : ""}" data-bs-tab="home"><span>⌂</span><span>${isFa ? "خانه" : "Home"}</span></button>
          <button class="nbs-nav-item ${bs.tab === "new" ? "active" : ""}" data-bs-tab="new"><span>＋</span><span>${isFa ? "جدید" : "New"}</span></button>
          <button class="nbs-nav-item ${bs.tab === "open" ? "active" : ""}" data-bs-tab="open"><span>📂</span><span>${isFa ? "ورود فایل" : "Open / Import"}</span></button>
          <div class="nbs-sep"></div>
          <button class="nbs-nav-item ${bs.tab === "save" ? "active" : ""}" data-bs-tab="save"><span>💾</span><span>${isFa ? "ذخیره و بکاپ" : "Save & Backup"}</span></button>
          <button class="nbs-nav-item ${bs.tab === "print" ? "active" : ""}" data-bs-tab="print"><span>🖨</span><span>${isFa ? "چاپ" : "Print"}</span></button>
          <button class="nbs-nav-item ${bs.tab === "export" ? "active" : ""}" data-bs-tab="export"><span>⇪</span><span>${isFa ? "خروجی" : "Export"}</span></button>
          <div class="nbs-sep"></div>
          <button class="nbs-nav-item ${bs.tab === "info" ? "active" : ""}" data-bs-tab="info"><span>ℹ</span><span>${isFa ? "اطلاعات" : "Info"}</span></button>
          <button class="nbs-nav-item" id="nbsOpenSettings"><span>⚙</span><span>${isFa ? "تنظیمات" : "Settings"}</span></button>
        </nav>
      </aside>
      <main class="nbs-main">${mainHtml}</main>
    `;

    // Bind events
    overlay.querySelector("#nbsCloseBtn")?.addEventListener("click", cleanup);
    overlay.querySelector("#nbsOpenSettings")?.addEventListener("click", () => {
      cleanup();
      onOpenSettings?.();
    });
    overlay.querySelectorAll("[data-bs-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        bs.tab = btn.getAttribute("data-bs-tab");
        if (bs.tab === "print") void refreshPrinters();
        else render();
      });
    });
    overlay.querySelector("#nbsNewBlank")?.addEventListener("click", () => {
      cleanup();
      onNewNote?.();
    });
    overlay.querySelectorAll("[data-bs-tpl]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-bs-tpl");
        cleanup();
        onNewFromTemplate?.(id);
      });
    });
    overlay.querySelector("#nbsSearch")?.addEventListener("input", (e) => {
      bs.search = e.target.value;
      render();
      const inp = overlay.querySelector("#nbsSearch");
      if (inp) {
        inp.focus();
        inp.setSelectionRange(inp.value.length, inp.value.length);
      }
    });
    overlay.querySelectorAll("[data-bs-open-page]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-bs-open-page");
        cleanup();
        onSelectPage?.(id);
      });
    });
    overlay.querySelectorAll("[data-bs-pin]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-bs-pin");
        bs.pinned = bs.pinned.includes(id) ? bs.pinned.filter((x) => x !== id) : [id, ...bs.pinned];
        savePinned(bs.pinned);
        render();
      });
    });
    overlay.querySelector("#nbsImportFile")?.addEventListener("click", () => {
      cleanup();
      onImportFile?.();
    });
    overlay.querySelector("#nbsAttachPdf")?.addEventListener("click", () => {
      cleanup();
      onAttachPdfPrintout?.();
    });
    overlay.querySelector("#nbsBackupZip")?.addEventListener("click", () => onBackupZip?.());
    overlay.querySelector("#nbsRestoreZip")?.addEventListener("click", () => onRestoreZip?.());

    // Print Studio events
    overlay.querySelector("#nbsPrintMarkup")?.addEventListener("change", (e) => { bs.printMarkup = e.target.checked; render(); });
    overlay.querySelector("#nbsDoPrint")?.addEventListener("click", () => window.print());
    overlay.querySelector("#nbsPrinterSelect")?.addEventListener("change", (e) => { bs.selectedPrinter = e.target.value; render(); });
    overlay.querySelector("#nbsRefreshPrinters")?.addEventListener("click", () => void refreshPrinters());
    overlay.querySelector("#nbsCopies")?.addEventListener("change", (e) => { bs.copies = Math.max(1, Math.min(99, parseInt(e.target.value, 10) || 1)); render(); });
    overlay.querySelector("#nbsTwoSided")?.addEventListener("change", (e) => { bs.twoSided = e.target.value; render(); });
    overlay.querySelector("#nbsGrayscale")?.addEventListener("change", (e) => { bs.grayscale = e.target.checked; render(); });
    overlay.querySelector("#nbsSavePdf")?.addEventListener("click", async () => {
      if (!active) return;
      const saved = await invoke("export_page_dialog", { pageId: active.id, format: "pdf" });
      if (saved) showToast?.(isFa ? `خروجی PDF ذخیره شد: ${saved}` : `Saved PDF: ${saved}`);
    });
    overlay.querySelector("#nbsPageScope")?.addEventListener("change", (e) => { bs.pageScope = e.target.value; bs.previewSheetIdx = 0; render(); });
    overlay.querySelector("#nbsCustomRange")?.addEventListener("input", (e) => { bs.customRange = e.target.value; bs.previewSheetIdx = 0; render(); });
    overlay.querySelector("#nbsPageParity")?.addEventListener("change", (e) => { bs.pageParity = e.target.value; bs.previewSheetIdx = 0; render(); });
    overlay.querySelector("#nbsOrientation")?.addEventListener("change", (e) => { bs.orientationMode = e.target.value; render(); });
    overlay.querySelector("#nbsPagesPerSheet")?.addEventListener("change", (e) => { bs.pagesPerSheet = Number(e.target.value) || 1; bs.previewSheetIdx = 0; render(); });
    overlay.querySelector("#nbsScalePaper")?.addEventListener("change", (e) => { bs.scaleToPaper = e.target.value; render(); });
    overlay.querySelector("#nbsPrevSheet")?.addEventListener("click", () => { bs.previewSheetIdx = Math.max(0, bs.previewSheetIdx - 1); render(); });
    overlay.querySelector("#nbsNextSheet")?.addEventListener("click", () => { bs.previewSheetIdx = Math.min(sheets.length - 1, bs.previewSheetIdx + 1); render(); });

    // Export cards
    overlay.querySelectorAll("[data-bs-export]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const fmt = btn.getAttribute("data-bs-export");
        if (!active) {
          showToast?.(isFa ? "ابتدا یک جزوه انتخاب کنید" : "Select a note first");
          return;
        }
        try {
          if (fmt === "svg" || fmt === "png") {
            await exportNoteAsVectorOrRaster(active, fmt, inkCanvas, showToast);
          } else {
            const saved = await invoke("export_page_dialog", { pageId: active.id, format: fmt });
            if (saved) showToast?.(isFa ? `خروجی ${fmt.toUpperCase()} ذخیره شد: ${saved}` : `Exported ${fmt.toUpperCase()}: ${saved}`);
          }
        } catch (err) {
          showToast?.(String(err));
        }
      });
    });
  }

  if (initialTab === "print") {
    void refreshPrinters();
  } else {
    render();
  }
}
