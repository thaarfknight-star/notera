// Offline LaTeX-style Math Equation renderer & insertion modal
import { getLang } from "./i18n.js";

const SYMBOLS = {
  "\\alpha": "α", "\\beta": "β", "\\gamma": "γ", "\\delta": "δ", "\\theta": "θ",
  "\\lambda": "λ", "\\mu": "μ", "\\pi": "π", "\\sigma": "σ", "\\omega": "ω",
  "\\Delta": "Δ", "\\Sigma": "Σ", "\\Omega": "Ω", "\\sum": "∑", "\\int": "∫",
  "\\prod": "∏", "\\infty": "∞", "\\pm": "±", "\\times": "×", "\\cdot": "·",
  "\\div": "÷", "\\le": "≤", "\\ge": "≥", "\\neq": "≠", "\\approx": "≈",
  "\\to": "→", "\\rightarrow": "→", "\\Rightarrow": "⇒", "\\in": "∈", "\\forall": "∀",
};

export function renderLatexToHtml(tex) {
  let s = String(tex || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

  // Fractions: \frac{a}{b}
  for (let i = 0; i < 4; i++) {
    s = s.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '<span class="m-frac"><span class="m-num">$1</span><span class="m-den">$2</span></span>');
  }
  // Square roots: \sqrt{x}
  s = s.replace(/\\sqrt\{([^{}]+)\}/g, '<span class="m-sqrt">√<span class="m-rad">$1</span></span>');
  // Superscript & Subscript
  s = s.replace(/\^\{([^{}]+)\}/g, "<sup>$1</sup>").replace(/\^([A-Za-z0-9])/g, "<sup>$1</sup>");
  s = s.replace(/_\{([^{}]+)\}/g, "<sub>$1</sub>").replace(/_([A-Za-z0-9])/g, "<sub>$1</sub>");

  for (const [cmd, glyph] of Object.entries(SYMBOLS)) {
    s = s.replaceAll(cmd, glyph);
  }
  return s;
}

export function openMathModal(onInsert) {
  const lang = getLang();
  const modalRoot = document.getElementById("modalRoot");
  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="mathBackdrop">
      <div class="modal-card" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h3>∑ ${lang === "fa" ? "درج فرمول ریاضی (LaTeX)" : "Insert Math Equation (LaTeX)"}</h3>
          <button class="icon-btn" id="btnCloseMath">&#x2715;</button>
        </div>
        <div class="modal-body">
          <input class="palette-input" id="mathInput" dir="ltr" value="\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}" style="border:1px solid var(--border-strong);border-radius:8px;margin-bottom:12px;" />
          <div class="math-preview-box" id="mathPreview" dir="ltr"></div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;">
            ${[
              "\\frac{a}{b}",
              "\\sqrt{x^2 + y^2}",
              "\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}",
              "\\int_{0}^{\\infty} e^{-x} dx",
              "O(n \\log n)",
            ]
              .map((ex) => `<button class="sidebar-tag-pill" data-eq="${ex.replaceAll('"', "&quot;")}">${ex}</button>`)
              .join("")}
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn-secondary" id="btnCancelMath">${lang === "fa" ? "انصراف" : "Cancel"}</button>
          <button class="btn-primary" id="btnInsertMath">${lang === "fa" ? "درج فرمول" : "Insert Equation"}</button>
        </div>
      </div>
    </div>
  `;

  const input = document.getElementById("mathInput");
  const preview = document.getElementById("mathPreview");
  const update = () => {
    preview.innerHTML = renderLatexToHtml(input.value);
  };
  const close = () => {
    modalRoot.innerHTML = "";
  };

  input.addEventListener("input", update);
  modalRoot.querySelectorAll("[data-eq]").forEach((b) => {
    b.addEventListener("click", () => {
      input.value = b.dataset.eq;
      update();
    });
  });
  document.getElementById("btnCloseMath").addEventListener("click", close);
  document.getElementById("btnCancelMath").addEventListener("click", close);
  document.getElementById("btnInsertMath").addEventListener("click", () => {
    const tex = input.value.trim();
    close();
    if (tex) {
      onInsert(`<div class="notera-math-block" contenteditable="false" dir="ltr" data-tex="${tex.replaceAll('"', "&quot;")}">${renderLatexToHtml(tex)}</div><p><br></p>`);
    }
  });
  update();
  input.focus();
}
