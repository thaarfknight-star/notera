// Smart Layout-Preserving Document Importer & OCR Engine (PDF.js + Tesseract.js + Rust OOXML)
// Preserves DOCX tables/headings/styles/images, PDF visual & geometric layout (with proper Persian RTL/LTR glyph joining),
// and runs offline-cached OCR for scanned PDFs & images — always producing 100% directly editable content.
import { invoke, isTauriRuntime } from "./api.js";
import { getLang } from "./i18n.js";
import { detectDirection } from "./bidi.js";

const PDFJS_CDN = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.8.69/build/pdf.min.mjs";
const PDFJS_WORKER_CDN = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.8.69/build/pdf.worker.min.mjs";
const TESSERACT_CDN = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";

const RTL_CHAR_RE = /[\u0591-\u07FF\uFB1D-\uFDFD\uFE70-\uFEFC]/;
const RTL_GLOBAL_RE = /[\u0591-\u07FF\uFB1D-\uFDFD\uFE70-\uFEFC]/g;
const LTR_CHAR_RE = /[A-Za-z\u00C0-\u02B8]/;
const LTR_GLOBAL_RE = /[A-Za-z\u00C0-\u02B8]/g;
const PERSIAN_LETTER_RE = /[\u0621-\u064A\u067E\u0686\u0698\u06A9\u06AF\u06CC]/;
const BIDI_CONTROL_RE = /[\u00AD\uFEFF\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;
const LIST_MARKER_RE = /^(?:[\u2022\u25CF\u25CB\u25AA\u2013\u2014\-*•▪◦]|(?:\d{1,3}|[۰-۹]{1,3})[.\)\-ـ])\s+/;
const CAPTION_START_RE = /^(?:شکل|جدول|نمودار|تصویر|Figure|Fig\.|Table)\s*[\d۰-۹]/i;
const TERMINAL_PUNCT_RE = /[.؟?!:؛]\s*$/;

let pdfjsPromise = null;
let tesseractPromise = null;

async function loadPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import(/* @vite-ignore */ PDFJS_CDN)
      .then((mod) => {
        if (mod?.GlobalWorkerOptions) {
          mod.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_CDN;
        }
        return mod;
      })
      .catch((err) => {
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
 * Normalizes Persian/Arabic Unicode (NFKC presentation forms -> logical letters,
 * Arabic Yeh/Kaf -> Persian ی/ک, strips stray bidi controls while keeping ZWNJ).
 */
export function normalizePersianText(raw, { fixOcrPrefixes = false } = {}) {
  let s = String(raw || "");
  if (!s) return "";
  // Normalize Arabic Presentation Forms (FB50-FDFF, FE70-FEFF) to logical Unicode
  s = s.normalize("NFKC");
  // Unify Arabic Yeh/Alef Maksura/Kaf to standard Persian ی/ک
  s = s.replace(/[\u064A\u0649]/g, "\u06CC").replace(/\u0643/g, "\u06A9");
  // Remove invisible bidi overrides & soft hyphens (preserve ZWNJ \u200C)
  s = s.replace(BIDI_CONTROL_RE, "");
  // Remove spaces immediately adjacent to ZWNJ
  s = s.replace(/\s*\u200C\s*/g, "\u200C");
  // Clean punctuation spacing for Persian/mixed prose
  s = s.replace(/\s+([،؛؟.,;:!)\]»])/g, "$1");
  s = s.replace(/([(\[«])\s+/g, "$1");
  s = s.replace(/([،؛؟])(?=\S)/g, "$1 ");
  // Collapse excessive inline spaces
  s = s.replace(/[ \t]{2,}/g, " ");

  if (fixOcrPrefixes) {
    // Fix common Tesseract Persian prefix splits (می شود -> می‌شود, نمی کند -> نمی‌کند)
    s = s.replace(/(^|[\s(\[«،؛])(ن?می)\s+(?=[\u0621-\u064A\u067E\u0686\u0698\u06A9\u06AF\u06CC]{2,})/g, "$1$2\u200C");
    // Fix common plural suffix ها split when preceded by Persian word (صحنه ها -> صحنه‌ها)
    s = s.replace(/([\u0621-\u064A\u067E\u0686\u0698\u06A9\u06AF\u06CC]{2,})\s+(ها(?:ی|یی|یش|یم|یت|یمان|یتان|یشان)?)(?=$|[\s،؛؟.,;:!)\]»])/g, "$1\u200C$2");
  }
  return s.trim();
}

function normalizePdfItemStr(raw) {
  let s = String(raw || "").normalize("NFKC");
  s = s.replace(/[\u064A\u0649]/g, "\u06CC").replace(/\u0643/g, "\u06A9");
  s = s.replace(BIDI_CONTROL_RE, "");
  return s;
}

function classifyItemScript(str) {
  const rtlCount = (str.match(RTL_GLOBAL_RE) || []).length;
  const ltrCount = (str.match(LTR_GLOBAL_RE) || []).length;
  if (rtlCount > 0 && rtlCount >= ltrCount) return "rtl";
  if (ltrCount > 0) return "ltr";
  if (/[0-9۰-۹]/.test(str)) return "num";
  return "neutral";
}

function detectRowDirection(items) {
  let rtl = 0;
  let ltr = 0;
  for (const it of items) {
    rtl += (it.str.match(RTL_GLOBAL_RE) || []).length;
    ltr += (it.str.match(LTR_GLOBAL_RE) || []).length;
  }
  if (rtl > 0 && rtl >= ltr) return "rtl";
  if (ltr > 0) return "ltr";
  return "rtl";
}

/**
 * Joins a single visual row of PDF.js items into properly ordered, properly spaced text.
 * Fixes disconnected Persian glyphs (gap ~ 0) while preserving LTR runs (e.g. CBR, VBR, 1080p)
 * inside RTL lines.
 */
function assembleRowText(rowItems, dir) {
  if (!rowItems.length) return "";
  // Start with visual left-to-right order
  const visual = [...rowItems].sort((a, b) => a.x - b.x);

  const joinRun = (seq, readingDir) => {
    let out = "";
    for (let i = 0; i < seq.length; i++) {
      const cur = seq[i];
      const curText = cur.str;
      if (i > 0) {
        const prev = seq[i - 1];
        const minH = Math.min(prev.h, cur.h) || 11;
        const gap =
          readingDir === "rtl"
            ? prev.x - (cur.x + cur.w)
            : cur.x - (prev.x + prev.w);

        const prevEndsSpace = /\s$/.test(out);
        const curStartsSpace = /^\s/.test(curText);
        const touchesZwnj = out.endsWith("\u200C") || curText.startsWith("\u200C");
        const scriptSwitch =
          (prev.script === "rtl" && (cur.script === "ltr" || cur.script === "num")) ||
          ((prev.script === "ltr" || prev.script === "num") && cur.script === "rtl");

        if (!prevEndsSpace && !curStartsSpace && !touchesZwnj) {
          // Normal word space in PDF is ~0.22–0.32 * fontSize; intra-word Persian glyph gaps are <= 0.14 * fontSize.
          const spaceThreshold = scriptSwitch
            ? Math.max(0.8, minH * 0.10)
            : Math.max(1.35, minH * 0.21);
          if (gap > minH * 2.4) {
            out += "  ";
          } else if (gap > spaceThreshold || prev.hadTrailingSpace || cur.hadLeadingSpace) {
            out += " ";
          }
        }
      }
      out += curText;
    }
    return out;
  };

  if (dir === "ltr") {
    return normalizePersianText(joinRun(visual, "ltr"));
  }

  // RTL row: group contiguous LTR/number tokens into atomic LTR runs so Latin words/numbers
  // split across multiple PDF items (e.g. "C","B","R" or "Constant","Bitrate") stay left-to-right.
  const runs = [];
  for (const it of visual) {
    const prevRun = runs[runs.length - 1];
    const isLtrLike = it.script === "ltr" || it.script === "num";
    const isBridgeNeutral =
      it.script === "neutral" && /^[-/:.%+()\[\]]+$/.test(it.str.trim());

    if (
      prevRun &&
      prevRun.kind === "ltr" &&
      (isLtrLike || isBridgeNeutral) &&
      it.x - prevRun.maxX <= Math.max(4, it.h * 0.9)
    ) {
      prevRun.items.push(it);
      prevRun.minX = Math.min(prevRun.minX, it.x);
      prevRun.maxX = Math.max(prevRun.maxX, it.x + it.w);
    } else if (isLtrLike) {
      runs.push({
        kind: "ltr",
        items: [it],
        minX: it.x,
        maxX: it.x + it.w,
        h: it.h,
      });
    } else {
      runs.push({
        kind: "rtl",
        items: [it],
        minX: it.x,
        maxX: it.x + it.w,
        h: it.h,
      });
    }
  }

  // Trim trailing standalone punctuation from an LTR run if followed by RTL on the right
  for (let i = 0; i < runs.length; i++) {
    const r = runs[i];
    if (r.kind === "ltr" && r.items.length > 1) {
      const last = r.items[r.items.length - 1];
      if (last.script === "neutral") {
        r.items.pop();
        r.maxX = Math.max(...r.items.map((x) => x.x + x.w));
        runs.splice(i + 1, 0, {
          kind: "rtl",
          items: [last],
          minX: last.x,
          maxX: last.x + last.w,
          h: last.h,
        });
      }
    }
  }

  // Order runs right-to-left for RTL reading order
  runs.sort((a, b) => b.maxX - a.maxX);

  const flatTokens = runs.map((r) => {
    if (r.kind === "ltr" && r.items.length > 1) {
      const text = joinRun(r.items, "ltr");
      return {
        str: text,
        x: r.minX,
        w: Math.max(0, r.maxX - r.minX),
        h: r.h,
        script: "ltr",
        hadLeadingSpace: r.items[0].hadLeadingSpace,
        hadTrailingSpace: r.items[r.items.length - 1].hadTrailingSpace,
      };
    }
    return r.items[0];
  });

  return normalizePersianText(joinRun(flatTokens, "rtl"));
}

/**
 * Reconstructs clean, layout-aware, directly editable HTML from PDF.js text items:
 * - Normalizes Persian/Arabic presentation forms & joins intra-word glyphs geometrically
 * - Preserves mixed RTL/LTR runs (e.g. English acronyms/numbers inside Persian prose)
 * - Merges soft-wrapped visual lines into cohesive paragraphs & headings
 */
export function reconstructPdfPageLayout(textContent) {
  const rawItems = textContent?.items || [];
  const items = [];
  for (const it of rawItems) {
    if (typeof it?.str !== "string") continue;
    const norm = normalizePdfItemStr(it.str);
    const trimmed = norm.trim();
    if (!trimmed) continue;
    const tr = it.transform || [1, 0, 0, 1, 0, 0];
    const fontSize = Math.hypot(tr[0], tr[1]) || Math.abs(tr[3]) || it.height || 11;
    const width = typeof it.width === "number" && it.width > 0 ? it.width : trimmed.length * fontSize * 0.45;
    items.push({
      str: trimmed,
      hadLeadingSpace: /^\s/.test(norm),
      hadTrailingSpace: /\s$/.test(norm),
      x: tr[4] || 0,
      y: tr[5] || 0,
      w: width,
      h: fontSize,
      script: classifyItemScript(trimmed),
    });
  }

  if (items.length === 0) return { html: "", plain: "", charCount: 0 };

  // Compute median font size for heading detection
  const sizes = items.map((i) => i.h).sort((a, b) => a - b);
  const medianSize = sizes[Math.floor(sizes.length / 2)] || 11;

  // Group spans into visual rows by Y coordinate (PDF Y grows upwards)
  items.sort((a, b) => b.y - a.y || a.x - b.x);
  const rows = [];
  for (const it of items) {
    const tol = Math.max(3.5, Math.min(it.h, medianSize) * 0.48);
    let target = rows.find((r) => Math.abs(r.y - it.y) <= tol);
    if (!target) {
      target = { y: it.y, maxH: it.h, minX: it.x, maxX: it.x + it.w, items: [] };
      rows.push(target);
    }
    target.items.push(it);
    if (it.h > target.maxH) target.maxH = it.h;
    if (it.x < target.minX) target.minX = it.x;
    if (it.x + it.w > target.maxX) target.maxX = it.x + it.w;
  }

  rows.sort((a, b) => b.y - a.y);

  // Assemble each visual row into structured line metadata
  const assembledRows = [];
  for (const row of rows) {
    const dir = detectRowDirection(row.items);
    const text = assembleRowText(row.items, dir);
    if (!text) continue;
    const isHeading = row.maxH >= medianSize * 1.24 && text.length <= 160;
    const tag = isHeading ? (row.maxH >= medianSize * 1.5 ? "h2" : "h3") : "p";
    assembledRows.push({
      text,
      dir,
      tag,
      y: row.y,
      maxH: row.maxH,
      width: Math.max(0, row.maxX - row.minX),
      isList: LIST_MARKER_RE.test(text),
      isCaption: CAPTION_START_RE.test(text),
    });
  }

  if (assembledRows.length === 0) return { html: "", plain: "", charCount: 0 };

  // Estimate body line width (80th percentile) to detect soft wraps vs short paragraph endings
  const bodyWidths = assembledRows
    .filter((r) => r.tag === "p")
    .map((r) => r.width)
    .sort((a, b) => a - b);
  const bodyLineWidth = bodyWidths.length
    ? bodyWidths[Math.floor(bodyWidths.length * 0.8)]
    : 0;

  // Merge soft-wrapped lines into logical blocks
  const blocks = [];
  for (const row of assembledRows) {
    const prev = blocks[blocks.length - 1];
    if (prev) {
      const dy = prev.lastY - row.y;
      const lineSpacing = Math.max(prev.maxH, row.maxH);
      const isNormalLeading = dy >= 0 && dy <= lineSpacing * 1.85;
      const sameTag = prev.tag === row.tag;
      const prevEndsSentence = TERMINAL_PUNCT_RE.test(prev.text);
      const prevLooksFullOrMidSentence =
        prev.tag !== "p" ||
        !prevEndsSentence ||
        (bodyLineWidth > 0 && prev.lastWidth >= bodyLineWidth * 0.72);

      const shouldMerge =
        sameTag &&
        isNormalLeading &&
        !row.isList &&
        !row.isCaption &&
        !prev.isCaption &&
        !prevEndsSentence &&
        prevLooksFullOrMidSentence;

      if (shouldMerge) {
        prev.text = normalizePersianText(`${prev.text} ${row.text}`);
        prev.lastY = row.y;
        prev.lastWidth = row.width;
        continue;
      }
    }

    blocks.push({
      tag: row.tag,
      dir: row.dir,
      text: row.text,
      maxH: row.maxH,
      lastY: row.y,
      lastWidth: row.width,
      isList: row.isList,
      isCaption: row.isCaption,
    });
  }

  const htmlParts = [];
  const plainParts = [];
  let inList = false;

  const closeList = () => {
    if (inList) {
      htmlParts.push("</ul>");
      inList = false;
    }
  };

  for (const blk of blocks) {
    if (blk.isList && blk.tag === "p") {
      if (!inList) {
        htmlParts.push(`<ul dir="${blk.dir}">`);
        inList = true;
      }
      const itemText = blk.text.replace(LIST_MARKER_RE, "").trim();
      htmlParts.push(`<li dir="${blk.dir}">${escapeHtml(itemText || blk.text)}</li>`);
      plainParts.push(`- ${itemText || blk.text}`);
    } else {
      closeList();
      htmlParts.push(`<${blk.tag} dir="${blk.dir}">${escapeHtml(blk.text)}</${blk.tag}>`);
      plainParts.push(blk.text);
    }
  }
  closeList();

  const plain = plainParts.join("\n\n").trim();
  return { html: htmlParts.join("\n"), plain, charCount: plain.replace(/\s+/g, "").length };
}

/**
 * Cleans Tesseract OCR output (Persian + English), merges soft-wrapped lines into readable
 * paragraphs, and outputs directly editable HTML.
 */
export function ocrTextToHtml(text) {
  const rawLines = String(text || "")
    .replace(/\r\n/g, "\n")
    .split("\n");

  const blocks = [];
  let currentPara = [];

  const flushPara = () => {
    if (!currentPara.length) return;
    const joined = normalizePersianText(currentPara.join(" "), { fixOcrPrefixes: true });
    if (joined) blocks.push({ type: "p", text: joined });
    currentPara = [];
  };

  for (const raw of rawLines) {
    const cleaned = normalizePersianText(raw, { fixOcrPrefixes: true });
    if (!cleaned) {
      flushPara();
      continue;
    }
    if (LIST_MARKER_RE.test(cleaned)) {
      flushPara();
      blocks.push({ type: "li", text: cleaned.replace(LIST_MARKER_RE, "").trim() || cleaned });
      continue;
    }
    if (CAPTION_START_RE.test(cleaned)) {
      flushPara();
      blocks.push({ type: "p", text: cleaned });
      continue;
    }

    currentPara.push(cleaned);
    // End paragraph naturally when a line ends with terminal punctuation and is short
    if (TERMINAL_PUNCT_RE.test(cleaned) && cleaned.length < 75) {
      flushPara();
    }
  }
  flushPara();

  const html = [];
  const plain = [];
  let inList = false;

  const closeList = () => {
    if (inList) {
      html.push("</ul>");
      inList = false;
    }
  };

  for (const blk of blocks) {
    const dir = detectDirection(blk.text, "rtl");
    if (blk.type === "li") {
      if (!inList) {
        html.push(`<ul dir="${dir}">`);
        inList = true;
      }
      html.push(`<li dir="${dir}">${escapeHtml(blk.text)}</li>`);
      plain.push(`- ${blk.text}`);
    } else {
      closeList();
      html.push(`<p dir="${dir}">${escapeHtml(blk.text)}</p>`);
      plain.push(blk.text);
    }
  }
  closeList();

  return { html: html.join("\n"), plain: plain.join("\n\n").trim() };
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
  const fallbackDir = isFa ? "rtl" : "ltr";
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
      // Exact visual page card + immediately visible & 100% directly editable text block below
      const canvas = await renderPdfPageToCanvas(page, 1.75);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
      pageHtml += `<div class="notera-pdf-page-card">${pageHeader}<img src="${dataUrl}" class="notera-imported-img" style="width:100%;height:auto;border-radius:8px;border:1px solid var(--border);" /></div>`;

      const tc = await page.getTextContent();
      const layout = reconstructPdfPageLayout(tc);
      if (layout.charCount >= 18) {
        pagePlain = layout.plain;
        pageHtml += `<div class="notera-editable-import"><div class="notera-editable-import-label" dir="${fallbackDir}">${isFa ? `متن قابل ویرایش صفحه ${pno}` : `Editable text (Page ${pno})`}</div>${layout.html}</div>`;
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
        const conv = ocrTextToHtml(ocrTxt);
        pagePlain = conv.plain;
        const inner = conv.html || `<p dir="${fallbackDir}"><br></p>`;
        pageHtml += `<div class="notera-editable-import"><div class="notera-editable-import-label" dir="${fallbackDir}">${isFa ? `متن قابل ویرایش OCR (صفحه ${pno})` : `Editable OCR Text (Page ${pno})`}</div>${inner}</div>`;
      }
    } else if (mode === "force_ocr") {
      const canvas = await renderPdfPageToCanvas(page, 2.0);
      if (includePageImage) {
        const dataUrl = canvas.toDataURL("image/jpeg", 0.86);
        pageHtml += `<div class="notera-pdf-page-card">${pageHeader}<img src="${dataUrl}" class="notera-imported-img" style="width:100%;height:auto;border-radius:8px;border:1px solid var(--border);" /></div>`;
      } else if (totalPages > 1) {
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
      pageHtml += conv.html || `<p dir="${fallbackDir}"><br></p>`;
      pagePlain = conv.plain;
    } else {
      // Smart Hybrid layout mode (default): geometric text reconstruction + auto-OCR on scanned pages
      const tc = await page.getTextContent();
      const layout = reconstructPdfPageLayout(tc);
      if (layout.charCount >= 18) {
        if (includePageImage) {
          const canvas = await renderPdfPageToCanvas(page, 1.5);
          const dataUrl = canvas.toDataURL("image/jpeg", 0.84);
          pageHtml += `<div class="notera-pdf-page-card">${pageHeader}<img src="${dataUrl}" class="notera-imported-img" style="width:100%;height:auto;border-radius:8px;border:1px solid var(--border);" /></div>`;
        } else if (totalPages > 1) {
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
        } else if (totalPages > 1) {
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
        pageHtml += conv.html || `<p dir="${fallbackDir}"><br></p>`;
        pagePlain = conv.plain;
      }
    }

    htmlBlocks.push(`<section class="notera-imported-page">${pageHtml}</section>`);
    if (pagePlain) plainBlocks.push(pagePlain);
  }

  // Always include a trailing editable paragraph so the cursor can freely type below imported pages
  htmlBlocks.push(`<p dir="${fallbackDir}"><br></p>`);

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
  const fallbackDir = isFa ? "rtl" : "ltr";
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
  html += conv.html || `<p dir="${fallbackDir}">${isFa ? "(متنی در تصویر شناسایی نشد)" : "(No text detected in image)"}</p>`;
  html += `<p dir="${fallbackDir}"><br></p>`;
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
            <h3 style="margin:0;">📥 ${isFa ? "ورود هوشمند سند و OCR (کاملاً قابل ویرایش)" : "Smart Document Import & OCR (Fully Editable)"}</h3>
            <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px;">
              ${isFa ? "PDF (حفظ چینش + OCR خودکار)، Word (.docx با جدول و تصویر)، تصاویر (OCR فارسی/انگلیسی)، Markdown، HTML — همه فرمت‌ها ۱۰۰٪ قابل ویرایش" : "PDF (Layout + Auto-OCR), Word (.docx with tables & images), Images (Persian/English OCR), Markdown, HTML — 100% editable"}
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
            <label class="formula-field-label">${isFa ? "روش وارد کردن PDF (همه حالت‌ها قابل ویرایش هستند):" : "PDF Import Mode (All modes are editable):"}</label>
            <div class="smart-mode-list">
              <label class="smart-radio-card">
                <input type="radio" name="pdfMode" value="hybrid" checked />
                <div>
                  <strong>${isFa ? "هوشمند: متن قابل ویرایش با حفظ چینش فارسی + OCR خودکار" : "Smart Hybrid: Editable Layout-Aware Text + Auto-OCR"}</strong>
                  <div class="smart-radio-desc">${isFa ? "حروف فارسی به‌درستی به هم وصل می‌شوند، پاراگراف‌ها و تیترها مرتب می‌مانند و صفحات اسکن‌شده خودکار OCR می‌شوند." : "Joins Persian glyphs cleanly, merges paragraphs & headings, and auto-runs OCR on scanned pages."}</div>
                </div>
              </label>
              <label class="smart-radio-card">
                <input type="radio" name="pdfMode" value="visual" />
                <div>
                  <strong>${isFa ? "تصویر دقیق صفحات + متن باز و قابل ویرایش زیر هر صفحه" : "Exact Visual Pages + Directly Editable Text Below"}</strong>
                  <div class="smart-radio-desc">${isFa ? "تصویر اصلی هر صفحه همراه با متن کامل و قابل ویرایش زیر آن قرار می‌گیرد." : "Shows the original page image with full directly editable text right underneath."}</div>
                </div>
              </label>
              <label class="smart-radio-card">
                <input type="radio" name="pdfMode" value="force_ocr" />
                <div>
                  <strong>${isFa ? "OCR کامل همه صفحات (مناسب PDFهای اسکن‌شده یا فونت‌های خراب)" : "Force Full OCR (Best for scanned or broken-encoding PDFs)"}</strong>
                  <div class="smart-radio-desc">${isFa ? "تمام صفحات را با پاک‌سازی فارسی به متن یکپارچه و قابل ویرایش تبدیل می‌کند." : "Converts every page image into clean, editable paragraphs via Tesseract OCR."}</div>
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
                <input type="checkbox" id="smartIncludeImg" />
                <span>${isFa ? "افزودن تصویر مرجع صفحه در کنار متن قابل ویرایش" : "Also include reference page image"}</span>
              </label>
            </div>
          </div>

          <div class="smart-options-box hidden" id="smartDocxHint">
            <div style="font-size:12.5px;color:var(--accent);font-weight:600;">
              ✓ ${isFa ? "تبدیل ساختاری مستقیم DOCX فعال است — تیترها، جدول‌ها، تصاویر، رنگ‌ها و جهت فارسی به‌صورت کاملاً قابل ویرایش وارد می‌شوند." : "Structural OOXML DOCX converter active — headings, tables, images, colors & RTL layout are imported as fully editable content."}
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
  const includeImgCb = document.getElementById("smartIncludeImg");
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
    // Default: keep image for standalone photos, pure editable text for PDFs (user can still check it)
    if (includeImgCb) includeImgCb.checked = isImg;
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
          page = await invoke("create_page", {
            sectionId,
            title: res.title,
            content: res.content || "",
            contentHtml: res.contentHtml || "",
          });
        } else {
          page = { id: "local_" + Date.now(), section_id: sectionId, title: res.title, content: res.content, content_html: res.contentHtml, tags: [] };
        }
      } else if (["png", "jpg", "jpeg", "webp", "bmp"].includes(ext)) {
        const res = await processImageOcr(selectedFile, { ocrLang, includePageImage }, updateProgress);
        if (isTauriRuntime()) {
          page = await invoke("create_page", {
            sectionId,
            title: res.title,
            content: res.content || "",
            contentHtml: res.contentHtml || "",
          });
        } else {
          page = { id: "local_" + Date.now(), section_id: sectionId, title: res.title, content: res.content, content_html: res.contentHtml, tags: ["OCR"] };
        }
      } else {
        // DOCX (structural OOXML), MD, HTML, TXT, RTF -> Rust importer (fully editable HTML)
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
        showToast?.(isFa ? `فایل با موفقیت و قابلیت ویرایش کامل وارد شد: ${page.title}` : `Imported as fully editable note: ${page.title}`);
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
