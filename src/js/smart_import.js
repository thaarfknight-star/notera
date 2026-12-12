// Smart Layout-Preserving Document Importer & OCR Engine (PDF.js + Tesseract.js + Rust OOXML)
// Preserves DOCX tables/headings/styles/images, PDF visual & geometric layout, and runs offline-cached OCR for scanned PDFs & images.
import { invoke, isTauriRuntime } from "./api.js";
import { getLang } from "./i18n.js";
import { detectDirection } from "./bidi.js";

const PDFJS_CDN = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.8.69/build/pdf.min.mjs";
const PDFJS_WORKER_CDN = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.8.69/build/pdf.worker.min.mjs";
const TESSERACT_CDN = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";

let pdfjsPromise = null;
let tesseractPromise = null;

async function loadPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import(/* @vite-ignore */ PDFJS_CDN).then((mod) => {
      if (mod?.GlobalWorkerOptions) {
        mod.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_CDN;
      }
      return mod;
    }).catch((err) => {
      pdfjsPromise = null;
      throw new Error("Could not load PDF.js engine (check internet on first run): " + String(err));
    });
  }
  return pdfjsPromise;
}

async function loadTesseract() {
  if (window.Tesseract) return window.Tesseract;
  if (!tesseractPromise) {
    tesseractPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = TESSERACT_CDN;
      s.async = true;
      s.onload = () => {
        if (window.Tesseract) resolve(window.Tesseract);
        else reject(new Error("Tesseract global missing after script load"));
      };
      s.onerror = () => {
        tesseractPromise = null;
        reject(new Error("Could not load Tesseract.js OCR engine (check internet on first run)"));
      };
      document.head.appendChild(s);
    });
  }
  return tesseractPromise;
}

function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function arrayBufferToBase64(buf) {
  const bytes = new Uint8Array(buf);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error || new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });
}

/**
 * Reconstructs clean, layout-aware HTML from PDF.js text items by grouping spans into
 * geometric Y-rows, detecting headings by font size, and preserving RTL/LTR direction.
 */
function reconstructPdfPageLayout(textContent) {
  const items = (textContent?.items || [])
    .filter((it) => typeof it.str === "string" && it.str.trim().length > 0)
    .map((it) => {
      const tr = it.transform || [1, 0, 0, 1, 0, 0];
      const fontSize = Math.hypot(tr[0], tr[1]) || Math.abs(tr[3]) || it.height || 11;
      return {
        str: it.str,
        x: tr[4] || 0,
        y: tr[5] || 0,
        w: it.width || 0,
        h: fontSize,
      };
    });

  if (items.length === 0) return { html: "", plain: "", charCount: 0 };

  // Compute median font size for heading detection
  const sizes = items.map((i) => i.h).sort((a, b) => a - b);
  const medianSize = sizes[Math.floor(sizes.length / 2)] || 11;

  // Group spans into visual rows by Y coordinate (PDF Y grows upwards)
  items.sort((a, b) => b.y - a.y || a.x - b.x);
  const rows = [];
  for (const it of items) {
    const tol = Math.max(4, it.h * 0.48);
    let target = rows.find((r) => Math.abs(r.y - it.y) <= tol);
    if (!target) {
      target = { y: it.y, maxH: it.h, items: [] };
      rows.push(target);
    }
    target.items.push(it);
    if (it.h > target.maxH) target.maxH = it.h;
  }

  rows.sort((a, b) => b.y - a.y);

  const htmlParts = [];
  const plainParts = [];
  let prevY = null;

  for (const row of rows) {
    const sampleText = row.items.map((i) => i.str).join(" ");
    const dir = detectDirection(sampleText, "ltr");
    // Sort row horizontally in reading order
    row.items.sort((a, b) => (dir === "rtl" ? b.x - a.x : a.x - b.x));

    // Join spans preserving column gaps
    let lineText = "";
    for (let i = 0; i < row.items.length; i++) {
      const cur = row.items[i];
      if (i > 0) {
        const prev = row.items[i - 1];
        const gap = dir === "rtl" ? prev.x - (cur.x + cur.w) : cur.x - (prev.x + prev.w);
        if (gap > cur.h * 1.8) {
          lineText += "   ";
        } else if (!lineText.endsWith(" ") && !cur.str.startsWith(" ")) {
          lineText += " ";
        }
      }
      lineText += cur.str;
    }

    const cleaned = lineText.replace(/\s{4,}/g, "   ").trim();
    if (!cleaned) continue;

    // Insert paragraph break when vertical gap is large
    if (prevY !== null && prevY - row.y > row.maxH * 2.1) {
      htmlParts.push("<p><br></p>");
      plainParts.push("");
    }
    prevY = row.y;

    const isHeading = row.maxH >= medianSize * 1.28 && cleaned.length <= 140;
    const tag = isHeading ? (row.maxH >= medianSize * 1.55 ? "h2" : "h3") : "p";
    htmlParts.push(`<${tag} dir="${dir}">${escapeHtml(cleaned)}</${tag}>`);
    plainParts.push(cleaned);
  }

  const plain = plainParts.join("\n").trim();
  return { html: htmlParts.join("\n"), plain, charCount: plain.replace(/\s+/g, "").length };
}

function ocrTextToHtml(text) {
  const lines = String(text || "")
    .replace(/\r\n/g, "\n")
    .split("\n");
  const html = [];
  const plain = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      html.push("<p><br></p>");
      plain.push("");
    } else {
      const dir = detectDirection(line, "rtl");
      html.push(`<p dir="${dir}">${escapeHtml(line)}</p>`);
      plain.push(line);
    }
  }
  return { html: html.join("\n"), plain: plain.join("\n").trim() };
}

async function renderPdfPageToCanvas(page, scale = 1.85) {
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;
  return canvas;
}

async function runTesseractOcr(imageSource, ocrLang, onProgress) {
  const Tesseract = await loadTesseract();
  const res = await Tesseract.recognize(imageSource, ocrLang, {
    logger: (m) => {
      if (m.status === "recognizing text" && typeof m.progress === "number") {
        onProgress?.(Math.round(m.progress * 100), m.status);
      } else if (m.status) {
        onProgress?.(null, m.status);
      }
    },
  });
  return (res?.data?.text || "").trim();
}

async function processPdfFile(file, { mode, ocrLang, includePageImage }, onStatus) {
  const isFa = getLang() === "fa";
  onStatus(isFa ? "در حال بارگذاری موتور PDF.js..." : "Loading PDF.js engine...", 8);
  const pdfjs = await loadPdfJs();
  const buf = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
  const totalPages = pdf.numPages;

  const htmlBlocks = [];
  const plainBlocks = [];

  for (let pno = 1; pno <= totalPages; pno++) {
    const basePct = Math.round(((pno - 1) / totalPages) * 90) + 8;
    onStatus(
      isFa ? `پردازش صفحه ${pno} از ${totalPages}...` : `Processing page ${pno} of ${totalPages}...`,
      basePct
    );
    const page = await pdf.getPage(pno);
    let pageHtml = "";
    let pagePlain = "";

    const pageHeader = `<div class="notera-import-page-badge">${isFa ? `صفحه ${pno} از ${totalPages}` : `Page ${pno} of ${totalPages}`}</div>`;

    if (mode === "visual") {
      // Exact 100% visual layout + searchable text/OCR underneath
      const canvas = await renderPdfPageToCanvas(page, 1.75);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
      pageHtml += `<div class="notera-pdf-page-card">${pageHeader}<img src="${dataUrl}" class="notera-imported-img" style="width:100%;height:auto;border-radius:8px;border:1px solid var(--border);" /></div>`;

      const tc = await page.getTextContent();
      const layout = reconstructPdfPageLayout(tc);
      if (layout.charCount >= 18) {
        pagePlain = layout.plain;
        pageHtml += `<details class="notera-ocr-collapse"><summary>${isFa ? `متن قابل ویرایش صفحه ${pno}` : `Editable text (Page ${pno})`}</summary>${layout.html}</details>`;
      } else {
        onStatus(
          isFa ? `اجرای OCR روی صفحه اسکن‌شده ${pno} از ${totalPages}...` : `Running OCR on scanned page ${pno}/${totalPages}...`,
          basePct
        );
        const ocrTxt = await runTesseractOcr(canvas, ocrLang, (pct) => {
          if (pct !== null) {
            onStatus(
              isFa ? `OCR صفحه ${pno}/${totalPages}: ${pct}%` : `OCR Page ${pno}/${totalPages}: ${pct}%`,
              Math.min(98, basePct + Math.round((pct / 100) * (90 / totalPages)))
            );
          }
        });
        if (ocrTxt) {
          const conv = ocrTextToHtml(ocrTxt);
          pagePlain = conv.plain;
          pageHtml += `<details class="notera-ocr-collapse" open><summary>${isFa ? `متن استخراج‌شده با OCR (صفحه ${pno})` : `OCR Extracted Text (Page ${pno})`}</summary>${conv.html}</details>`;
        }
      }
    } else if (mode === "force_ocr") {
      const canvas = await renderPdfPageToCanvas(page, 2.0);
      if (includePageImage) {
        const dataUrl = canvas.toDataURL("image/jpeg", 0.86);
        pageHtml += `<div class="notera-pdf-page-card">${pageHeader}<img src="${dataUrl}" class="notera-imported-img" style="width:100%;height:auto;border-radius:8px;border:1px solid var(--border);" /></div>`;
      } else {
        pageHtml += pageHeader;
      }
      const ocrTxt = await runTesseractOcr(canvas, ocrLang, (pct) => {
        if (pct !== null) {
          onStatus(
            isFa ? `OCR صفحه ${pno}/${totalPages}: ${pct}%` : `OCR Page ${pno}/${totalPages}: ${pct}%`,
            Math.min(98, basePct + Math.round((pct / 100) * (90 / totalPages)))
          );
        }
      });
      const conv = ocrTextToHtml(ocrTxt);
      pageHtml += conv.html;
      pagePlain = conv.plain;
    } else {
      // Hybrid layout mode (default): geometric text layout + auto-OCR on scanned pages
      const tc = await page.getTextContent();
      const layout = reconstructPdfPageLayout(tc);
      if (layout.charCount >= 18) {
        if (includePageImage) {
          const canvas = await renderPdfPageToCanvas(page, 1.5);
          const dataUrl = canvas.toDataURL("image/jpeg", 0.84);
          pageHtml += `<div class="notera-pdf-page-card">${pageHeader}<img src="${dataUrl}" class="notera-imported-img" style="width:100%;height:auto;border-radius:8px;border:1px solid var(--border);" /></div>`;
        } else {
          pageHtml += pageHeader;
        }
        pageHtml += layout.html;
        pagePlain = layout.plain;
      } else {
        onStatus(
          isFa ? `صفحه ${pno} اسکن‌شده است — اجرای OCR هوشمند...` : `Page ${pno} is scanned — running smart OCR...`,
          basePct
        );
        const canvas = await renderPdfPageToCanvas(page, 2.0);
        if (includePageImage) {
          const dataUrl = canvas.toDataURL("image/jpeg", 0.86);
          pageHtml += `<div class="notera-pdf-page-card">${pageHeader}<img src="${dataUrl}" class="notera-imported-img" style="width:100%;height:auto;border-radius:8px;border:1px solid var(--border);" /></div>`;
        } else {
          pageHtml += pageHeader;
        }
        const ocrTxt = await runTesseractOcr(canvas, ocrLang, (pct) => {
          if (pct !== null) {
            onStatus(
              isFa ? `OCR صفحه ${pno}/${totalPages}: ${pct}%` : `OCR Page ${pno}/${totalPages}: ${pct}%`,
              Math.min(98, basePct + Math.round((pct / 100) * (90 / totalPages)))
            );
          }
        });
        const conv = ocrTextToHtml(ocrTxt);
        pageHtml += conv.html;
        pagePlain = conv.plain;
      }
    }

    htmlBlocks.push(`<section class="notera-imported-page">${pageHtml}</section>`);
    if (pagePlain) plainBlocks.push(pagePlain);
  }

  onStatus(isFa ? "تکمیل شد!" : "Complete!", 100);
  const title = file.name.replace(/\.[^.]+$/, "") || "Imported PDF";
  return {
    title,
    content: plainBlocks.join("\n\n"),
    contentHtml: htmlBlocks.join("\n"),
  };
}

async function processImageOcr(file, { ocrLang, includePageImage }, onStatus) {
  const isFa = getLang() === "fa";
  onStatus(isFa ? "در حال آماده‌سازی تصویر و موتور OCR..." : "Preparing image & OCR engine...", 12);
  const dataUrl = await fileToDataUrl(file);
  const ocrTxt = await runTesseractOcr(dataUrl, ocrLang, (pct, status) => {
    if (pct !== null) {
      onStatus(isFa ? `استخراج متن از تصویر (OCR): ${pct}%` : `Extracting text (OCR): ${pct}%`, 15 + Math.round(pct * 0.8));
    } else if (status) {
      onStatus(status, 20);
    }
  });
  const conv = ocrTextToHtml(ocrTxt);
  let html = "";
  if (includePageImage) {
    html += `<p><img src="${dataUrl}" class="notera-imported-img" style="max-width:100%;height:auto;border-radius:10px;border:1px solid var(--border);" /></p>`;
  }
  html += conv.html || `<p dir="${isFa ? "rtl" : "ltr"}">${isFa ? "(متنی در تصویر شناسایی نشد)" : "(No text detected in image)"}</p>`;
  onStatus(isFa ? "تکمیل شد!" : "Complete!", 100);
  return {
    title: file.name.replace(/\.[^.]+$/, "") || "OCR Note",
    content: conv.plain,
    contentHtml: html,
  };
}

export function openSmartImportModal({ sectionId, onPageCreated, showToast }) {
  const isFa = getLang() === "fa";
  const modalRoot = document.getElementById("modalRoot");
  let selectedFile = null;

  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="smartImportBackdrop">
      <div class="modal-card modal-smart-import" role="dialog" aria-modal="true">
        <div class="modal-header">
          <div>
            <h3 style="margin:0;">📥 ${isFa ? "ورود هوشمند سند و OCR (حفظ چینش)" : "Smart Document Import & OCR (Layout-Preserving)"}</h3>
            <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px;">
              ${isFa ? "PDF (حفظ چینش + OCR خودکار)، Word (.docx با جدول و تصویر)، تصاویر (OCR فارسی/انگلیسی)، Markdown، HTML" : "PDF (Layout + Auto-OCR), Word (.docx with tables & images), Images (Persian/English OCR), Markdown, HTML"}
            </div>
          </div>
          <button class="icon-btn" id="btnCloseSmartImport">&#x2715;</button>
        </div>

        <div class="modal-body" style="display:flex;flex-direction:column;gap:12px;">
          <label class="smart-dropzone" id="smartDropzone">
            <input type="file" id="smartFileInput" accept=".pdf,.docx,.png,.jpg,.jpeg,.webp,.bmp,.md,.markdown,.html,.htm,.txt,.rtf" hidden />
            <div class="smart-drop-ico">📄</div>
            <div class="smart-drop-title" id="smartDropTitle">
              ${isFa ? "برای انتخاب فایل کلیک کنید یا فایل را اینجا بکشید" : "Click to choose a file or drag & drop here"}
            </div>
            <div class="smart-drop-sub">PDF • DOCX • PNG / JPG / WEBP (OCR) • MD • HTML • TXT • RTF</div>
          </label>

          <div class="smart-options-box hidden" id="smartPdfOptions">
            <label class="formula-field-label">${isFa ? "روش وارد کردن PDF (حفظ چینش):" : "PDF Layout Mode:"}</label>
            <div class="smart-mode-list">
              <label class="smart-radio-card">
                <input type="radio" name="pdfMode" value="hybrid" checked />
                <div>
                  <strong>${isFa ? "هوشمند: حفظ چینش + OCR خودکار صفحات اسکن‌شده" : "Smart Hybrid: Layout-Aware Text + Auto-OCR"}</strong>
                  <div class="smart-radio-desc">${isFa ? "تیترها، پاراگراف‌ها و جهت فارسی حفظ می‌شوند و صفحات اسکن‌شده خودکار OCR می‌شوند." : "Preserves headings, lines & RTL order; auto-runs OCR on scanned pages."}</div>
                </div>
              </label>
              <label class="smart-radio-card">
                <input type="radio" name="pdfMode" value="visual" />
                <div>
                  <strong>${isFa ? "حفظ ۱۰۰٪ چینش بصری (تصویر دقیق صفحات + متن قابل جستجو)" : "Exact Visual Layout (High-DPI Page Cards + Searchable Text)"}</strong>
                  <div class="smart-radio-desc">${isFa ? "صفحات دقیقاً مثل PDF اصلی نمایش داده می‌شوند (عالی برای جزوه‌های جدولی و فرمولی)." : "Renders exact original pages with searchable/editable text below each page."}</div>
                </div>
              </label>
              <label class="smart-radio-card">
                <input type="radio" name="pdfMode" value="force_ocr" />
                <div>
                  <strong>${isFa ? "OCR کامل همه صفحات (مناسب PDFهای فارسیِ بهم‌ریخته یا اسکن‌شده)" : "Force Full OCR (Best for scanned or broken-encoding Persian PDFs)"}</strong>
                  <div class="smart-radio-desc">${isFa ? "تمام صفحات را به متن قابل ویرایش تبدیل می‌کند." : "Converts every page image into editable text via Tesseract OCR."}</div>
                </div>
              </label>
            </div>
          </div>

          <div class="smart-options-box hidden" id="smartOcrOptions">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
              <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;">
                <span>${isFa ? "زبان OCR:" : "OCR Language:"}</span>
                <select id="smartOcrLang" class="formula-cat-icon-select" style="width:auto;padding:4px 8px;">
                  <option value="fas+eng" selected>${isFa ? "فارسی + انگلیسی (پیشنهادی)" : "Persian + English (Recommended)"}</option>
                  <option value="fas">${isFa ? "فقط فارسی" : "Persian only"}</option>
                  <option value="eng">${isFa ? "فقط انگلیسی" : "English only"}</option>
                </select>
              </label>
              <label style="display:flex;align-items:center;gap:6px;font-size:12.5px;cursor:pointer;">
                <input type="checkbox" id="smartIncludeImg" checked />
                <span>${isFa ? "نگه‌داشتن تصویر صفحه/عکس در یادداشت" : "Keep original image inside note"}</span>
              </label>
            </div>
          </div>

          <div class="smart-options-box hidden" id="smartDocxHint">
            <div style="font-size:12.5px;color:var(--accent);font-weight:600;">
              ✓ ${isFa ? "تبدیل ساختاری مستقیم DOCX فعال است — تیترها، جدول‌ها، تصاویر، رنگ‌ها و جهت فارسی بدون بهم‌ریختگی حفظ می‌شوند." : "Structural OOXML DOCX converter active — headings, tables, images, colors & RTL layout are preserved directly."}
            </div>
          </div>

          <div class="smart-progress-wrap hidden" id="smartProgressWrap">
            <div class="smart-progress-text" id="smartProgressText"></div>
            <div class="smart-progress-bar"><div class="smart-progress-fill" id="smartProgressFill" style="width:0%"></div></div>
          </div>
        </div>

        <div class="modal-footer">
          <button type="button" class="btn-secondary" id="btnCancelSmartImport">${isFa ? "انصراف" : "Cancel"}</button>
          <button type="button" class="btn-primary" id="btnRunSmartImport" disabled>
            ${isFa ? "وارد کردن به جزوه" : "Import into Note"}
          </button>
        </div>
      </div>
    </div>
  `;

  const close = () => {
    modalRoot.innerHTML = "";
  };

  const fileInput = document.getElementById("smartFileInput");
  const dropzone = document.getElementById("smartDropzone");
  const dropTitle = document.getElementById("smartDropTitle");
  const pdfOpts = document.getElementById("smartPdfOptions");
  const ocrOpts = document.getElementById("smartOcrOptions");
  const docxHint = document.getElementById("smartDocxHint");
  const progWrap = document.getElementById("smartProgressWrap");
  const progText = document.getElementById("smartProgressText");
  const progFill = document.getElementById("smartProgressFill");
  const btnRun = document.getElementById("btnRunSmartImport");

  const setSelectedFile = (file) => {
    if (!file) return;
    selectedFile = file;
    const ext = (file.name.split(".").pop() || "").toLowerCase();
    const kb = Math.max(1, Math.round(file.size / 1024));
    dropTitle.textContent = `${file.name} (${kb} KB)`;
    btnRun.disabled = false;

    const isPdf = ext === "pdf";
    const isImg = ["png", "jpg", "jpeg", "webp", "bmp"].includes(ext);
    const isDocx = ext === "docx";

    pdfOpts.classList.toggle("hidden", !isPdf);
    ocrOpts.classList.toggle("hidden", !(isPdf || isImg));
    docxHint.classList.toggle("hidden", !isDocx);
  };

  fileInput.addEventListener("change", () => setSelectedFile(fileInput.files?.[0]));
  dropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropzone.classList.add("drag-over");
  });
  dropzone.addEventListener("dragleave", () => dropzone.classList.remove("drag-over"));
  dropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropzone.classList.remove("drag-over");
    setSelectedFile(e.dataTransfer?.files?.[0]);
  });

  const updateProgress = (msg, pct) => {
    progWrap.classList.remove("hidden");
    progText.textContent = msg;
    if (typeof pct === "number") {
      progFill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
    }
  };

  btnRun.addEventListener("click", async () => {
    if (!selectedFile) return;
    btnRun.disabled = true;
    const ext = (selectedFile.name.split(".").pop() || "").toLowerCase();
    const ocrLang = document.getElementById("smartOcrLang")?.value || "fas+eng";
    const includePageImage = Boolean(document.getElementById("smartIncludeImg")?.checked);
    const pdfMode = document.querySelector('input[name="pdfMode"]:checked')?.value || "hybrid";

    try {
      let page = null;
      if (ext === "pdf") {
        const res = await processPdfFile(selectedFile, { mode: pdfMode, ocrLang, includePageImage }, updateProgress);
        if (isTauriRuntime()) {
          page = await invoke("create_page", { sectionId, title: res.title });
          await invoke("update_page", {
            id: page.id,
            title: res.title,
            content: res.content,
            contentHtml: res.contentHtml,
            tags: page.tags || [],
          });
          page.content = res.content;
          page.content_html = res.contentHtml;
        } else {
          page = { id: "local_" + Date.now(), section_id: sectionId, title: res.title, content: res.content, content_html: res.contentHtml, tags: [] };
        }
      } else if (["png", "jpg", "jpeg", "webp", "bmp"].includes(ext)) {
        const res = await processImageOcr(selectedFile, { ocrLang, includePageImage }, updateProgress);
        if (isTauriRuntime()) {
          page = await invoke("create_page", { sectionId, title: res.title });
          await invoke("update_page", {
            id: page.id,
            title: res.title,
            content: res.content,
            contentHtml: res.contentHtml,
            tags: ["OCR"],
          });
          page.content = res.content;
          page.content_html = res.contentHtml;
          page.tags = ["OCR"];
        } else {
          page = { id: "local_" + Date.now(), section_id: sectionId, title: res.title, content: res.content, content_html: res.contentHtml, tags: ["OCR"] };
        }
      } else {
        // DOCX (structural OOXML), MD, HTML, TXT, RTF -> Rust importer
        updateProgress(isFa ? "در حال تبدیل ساختاری سند..." : "Converting document structure...", 45);
        const buf = await selectedFile.arrayBuffer();
        const b64 = arrayBufferToBase64(buf);
        if (isTauriRuntime()) {
          page = await invoke("import_file_bytes", {
            sectionId,
            filename: selectedFile.name,
            dataBase64: b64,
          });
        } else {
          const text = await selectedFile.text();
          page = {
            id: "local_" + Date.now(),
            section_id: sectionId,
            title: selectedFile.name.replace(/\.[^.]+$/, ""),
            content: text,
            content_html: `<p>${escapeHtml(text)}</p>`,
            tags: [],
          };
        }
        updateProgress(isFa ? "تکمیل شد!" : "Complete!", 100);
      }

      close();
      if (page) {
        onPageCreated?.(page);
        showToast?.(isFa ? `فایل با حفظ چینش وارد شد: ${page.title}` : `Imported with layout preserved: ${page.title}`);
      }
    } catch (err) {
      btnRun.disabled = false;
      updateProgress((isFa ? "خطا: " : "Error: ") + String(err), 0);
      showToast?.(String(err));
    }
  });

  document.getElementById("btnCloseSmartImport").addEventListener("click", close);
  document.getElementById("btnCancelSmartImport").addEventListener("click", close);
  document.getElementById("smartImportBackdrop").addEventListener("click", (e) => {
    if (e.target.id === "smartImportBackdrop" && !btnRun.disabled) close();
  });
}
