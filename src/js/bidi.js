// Per-paragraph RTL/LTR direction detector for mixed Persian + English lecture notes
const RTL_CHAR_RE = /[\u0591-\u07FF\u200F\u202B\u202E\uFB1D-\uFDFD\uFE70-\uFEFC]/;
const LTR_CHAR_RE = /[A-Za-z\u00C0-\u02B8\u0300-\u0590]/;

export function detectDirection(text, fallback = "rtl") {
  if (!text) return fallback;
  for (const ch of text) {
    if (RTL_CHAR_RE.test(ch)) return "rtl";
    if (LTR_CHAR_RE.test(ch)) return "ltr";
  }
  return fallback;
}

export function renderBidiPreview(container, text, fallback = "rtl") {
  container.innerHTML = "";
  const lines = (text || "").split(/\r?\n/);
  const fragment = document.createDocumentFragment();
  for (const line of lines) {
    const p = document.createElement("p");
    const trimmed = line.trim();
    p.dir = detectDirection(trimmed, fallback);
    p.textContent = trimmed.length ? line : "\u00A0";
    fragment.appendChild(p);
  }
  container.appendChild(fragment);
}
