// Multi-Discipline Offline Formula Engine & Studio (LaTeX + KaTeX + mhchem)
// Supports Math, Physics, Chemistry (\ce{}), Architecture/Engineering, and Accounting/Finance
import { getLang } from "./i18n.js";
import { attachBoxResizer } from "./resize_box.js";

const boundFormulaBoxes = new WeakSet();

export const FORMULA_DISCIPLINES = [
  {
    id: "math",
    icon: "∑",
    labelFa: "ریاضی",
    labelEn: "Math",
    templates: [
      { labelFa: "معادله درجه ۲", labelEn: "Quadratic", tex: "x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}" },
      { labelFa: "انتگرال معین", labelEn: "Integral", tex: "\\int_{a}^{b} f(x)\\,dx = F(b) - F(a)" },
      { labelFa: "مجموع سیگما", labelEn: "Summation", tex: "\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}" },
      { labelFa: "حد تابع", labelEn: "Limit", tex: "\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1" },
      { labelFa: "ماتریس ۲×۲", labelEn: "Matrix", tex: "A = \\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix}, \\quad \\det(A) = ad - bc" },
      { labelFa: "تابع چندضابطه‌ای", labelEn: "Piecewise", tex: "f(x) = \\begin{cases} x^2 & x \\ge 0 \\\\ -x & x < 0 \\end{cases}" },
      { labelFa: "مشتق جزئی", labelEn: "Partial Deriv.", tex: "\\frac{\\partial f}{\\partial x} = \\lim_{h \\to 0} \\frac{f(x+h, y) - f(x, y)}{h}" },
      { labelFa: "سری تیلور", labelEn: "Taylor Series", tex: "e^x = \\sum_{n=0}^{\\infty} \\frac{x^n}{n!}" },
      { labelFa: "قضیه فیثاغورس", labelEn: "Pythagoras", tex: "a^2 + b^2 = c^2" },
    ],
  },
  {
    id: "physics",
    icon: "⚛",
    labelFa: "فیزیک",
    labelEn: "Physics",
    templates: [
      { labelFa: "قانون دوم نیوتن", labelEn: "Newton 2nd Law", tex: "\\vec{F} = m\\vec{a} = \\frac{d\\vec{p}}{dt}" },
      { labelFa: "حرکت با شتاب ثابت", labelEn: "Kinematics", tex: "\\Delta x = v_0 t + \\frac{1}{2} a t^2" },
      { labelFa: "گرانش عمومی", labelEn: "Gravitation", tex: "F = G\\frac{m_1 m_2}{r^2}" },
      { labelFa: "انرژی جنبشی", labelEn: "Kinetic Energy", tex: "K = \\frac{1}{2} m v^2" },
      { labelFa: "قانون کولن", labelEn: "Coulomb Law", tex: "F = k_e \\frac{|q_1 q_2|}{r^2}" },
      { labelFa: "قانون اهم و توان", labelEn: "Ohm & Power", tex: "V = I R, \\quad P = V I = I^2 R" },
      { labelFa: "معادله شرودینگر", labelEn: "Schrödinger", tex: "i\\hbar \\frac{\\partial}{\\partial t} \\Psi(r,t) = \\hat{H}\\Psi(r,t)" },
      { labelFa: "نسبیت اینشتین", labelEn: "Relativity", tex: "E = \\gamma m c^2, \\quad \\gamma = \\frac{1}{\\sqrt{1 - \\frac{v^2}{c^2}}}" },
      { labelFa: "ترمودینامیک", labelEn: "Thermodynamics", tex: "\\Delta U = Q - W" },
    ],
  },
  {
    id: "chemistry",
    icon: "⚗",
    labelFa: "شیمی",
    labelEn: "Chemistry",
    templates: [
      { labelFa: "واکنش سوختن", labelEn: "Combustion", tex: "\\ce{CH4(g) + 2O2(g) -> CO2(g) + 2H2O(l)}" },
      { labelFa: "تعادل شیمیایی", labelEn: "Equilibrium", tex: "\\ce{N2(g) + 3H2(g) <=> 2NH3(g)}" },
      { labelFa: "واکنش با کاتالیزور", labelEn: "Catalyst Arrow", tex: "\\ce{2H2O2(aq) ->[\\ce{MnO2}] 2H2O(l) + O2(g) ^}" },
      { labelFa: "یون و بار", labelEn: "Ions & Charges", tex: "\\ce{H2SO4(aq) -> 2H+(aq) + SO4^{2-}(aq)}" },
      { labelFa: "ایزوتوپ اتمی", labelEn: "Isotope", tex: "\\ce{^{14}_{6}C -> ^{14}_{7}N + ^{0}_{-1}e}" },
      { labelFa: "محاسبه pH", labelEn: "pH Formula", tex: "\\mathrm{pH} = -\\log_{10}[\\ce{H+}]" },
      { labelFa: "گاز ایده‌آل", labelEn: "Ideal Gas Law", tex: "P V = n R T" },
      { labelFa: "انرژی آزاد گیبس", labelEn: "Gibbs Energy", tex: "\\Delta G = \\Delta H - T\\Delta S" },
      { labelFa: "ثابت تعادل Kc", labelEn: "Equilibrium Kc", tex: "K_c = \\frac{[\\ce{C}]^c[\\ce{D}]^d}{[\\ce{A}]^a[\\ce{B}]^b}" },
    ],
  },
  {
    id: "architecture",
    icon: "📐",
    labelFa: "معماری و مهندسی",
    labelEn: "Architecture",
    templates: [
      { labelFa: "قانون پله بلوندل", labelEn: "Stair Blondel", tex: "2R + T = 63\\,\\mathrm{cm} \\quad (60 \\le 2R + T \\le 64)" },
      { labelFa: "شیب رمپ (%)", labelEn: "Ramp Slope", tex: "S = \\frac{H}{L} \\times 100\\%" },
      { labelFa: "مقیاس نقشه", labelEn: "Map Scale", tex: "D_{\\text{real}} = D_{\\text{plan}} \\times M" },
      { labelFa: "لنگر خمشی تیر", labelEn: "Bending Moment", tex: "M_{\\max} = \\frac{w L^2}{8}" },
      { labelFa: "تنش محوری", labelEn: "Axial Stress", tex: "\\sigma = \\frac{F}{A}, \\quad \\varepsilon = \\frac{\\Delta L}{L_0}" },
      { labelFa: "ممان اینرسی مستطیل", labelEn: "Moment of Inertia", tex: "I_x = \\frac{b h^3}{12}" },
      { labelFa: "ضریب انتقال حرارت U", labelEn: "Thermal U-Value", tex: "U = \\frac{1}{R_T} = \\frac{1}{R_{si} + \\sum \\frac{d_i}{\\lambda_i} + R_{se}}" },
      { labelFa: "تراکم ساختمانی FAR", labelEn: "Floor Area Ratio", tex: "\\mathrm{FAR} = \\frac{A_{\\text{gross}}}{A_{\\text{plot}}}" },
      { labelFa: "نسبت طلایی", labelEn: "Golden Ratio", tex: "\\varphi = \\frac{1 + \\sqrt{5}}{2} \\approx 1.618" },
    ],
  },
  {
    id: "accounting",
    icon: "📊",
    labelFa: "حسابداری و مالی",
    labelEn: "Accounting",
    templates: [
      { labelFa: "معادله حسابداری", labelEn: "Accounting Eq.", tex: "\\text{Assets} = \\text{Liabilities} + \\text{Equity}" },
      { labelFa: "بهای تمام‌شده (COGS)", labelEn: "COGS", tex: "\\mathrm{COGS} = \\mathrm{Inv}_{\\text{begin}} + \\mathrm{Purchases} - \\mathrm{Inv}_{\\text{end}}" },
      { labelFa: "استهلاک خط مستقیم", labelEn: "Depreciation", tex: "D = \\frac{\\text{Cost} - \\text{Salvage}}{\\text{Useful Life}}" },
      { labelFa: "نقطه سر‌به‌سر", labelEn: "Break-Even", tex: "Q_{\\mathrm{BEP}} = \\frac{FC}{P - VC}" },
      { labelFa: "ارزش فعلی خالص NPV", labelEn: "NPV", tex: "\\mathrm{NPV} = \\sum_{t=1}^{n} \\frac{CF_t}{(1 + r)^t} - C_0" },
      { labelFa: "بهره مرکب", labelEn: "Compound Interest", tex: "A = P\\left(1 + \\frac{r}{n}\\right)^{n t}" },
      { labelFa: "بازده حقوق صاحبان سهام", labelEn: "ROE", tex: "\\mathrm{ROE} = \\frac{\\text{Net Income}}{\\text{Shareholders' Equity}} \\times 100\\%" },
      { labelFa: "نسبت جاری", labelEn: "Current Ratio", tex: "\\mathrm{CR} = \\frac{\\text{Current Assets}}{\\text{Current Liabilities}}" },
      { labelFa: "میانگین موزون هزینه سرمایه", labelEn: "WACC", tex: "\\mathrm{WACC} = \\frac{E}{V}R_e + \\frac{D}{V}R_d(1 - T_c)" },
    ],
  },
];

const QUICK_SYMBOLS = [
  { label: "a/b", snippet: "\\frac{}{}", cursorOffset: 6 },
  { label: "√x", snippet: "\\sqrt{}", cursorOffset: 6 },
  { label: "xⁿ", snippet: "^{}", cursorOffset: 2 },
  { label: "xᵢ", snippet: "_{}", cursorOffset: 2 },
  { label: "∫", snippet: "\\int_{a}^{b} ", cursorOffset: 13 },
  { label: "∑", snippet: "\\sum_{i=1}^{n} ", cursorOffset: 15 },
  { label: "lim", snippet: "\\lim_{x \\to 0} ", cursorOffset: 15 },
  { label: "\\ce{}", snippet: "\\ce{}", cursorOffset: 4 },
  { label: "→", snippet: "\\rightarrow ", cursorOffset: 12 },
  { label: "⇌", snippet: "\\rightleftharpoons ", cursorOffset: 19 },
  { label: "±", snippet: "\\pm ", cursorOffset: 4 },
  { label: "×", snippet: "\\times ", cursorOffset: 7 },
  { label: "≤", snippet: "\\le ", cursorOffset: 4 },
  { label: "≥", snippet: "\\ge ", cursorOffset: 4 },
  { label: "≠", snippet: "\\neq ", cursorOffset: 5 },
  { label: "≈", snippet: "\\approx ", cursorOffset: 8 },
  { label: "∞", snippet: "\\infty ", cursorOffset: 7 },
  { label: "π", snippet: "\\pi ", cursorOffset: 4 },
  { label: "Δ", snippet: "\\Delta ", cursorOffset: 7 },
  { label: "θ", snippet: "\\theta ", cursorOffset: 7 },
  { label: "λ", snippet: "\\lambda ", cursorOffset: 8 },
  { label: "σ", snippet: "\\sigma ", cursorOffset: 7 },
  { label: "vec", snippet: "\\vec{}", cursorOffset: 5 },
  { label: "∂", snippet: "\\partial ", cursorOffset: 9 },
];

const FALLBACK_SYMBOLS = {
  "\\alpha": "α", "\\beta": "β", "\\gamma": "γ", "\\delta": "δ", "\\theta": "θ",
  "\\lambda": "λ", "\\mu": "μ", "\\pi": "π", "\\sigma": "σ", "\\omega": "ω",
  "\\varphi": "φ", "\\varepsilon": "ε", "\\Delta": "Δ", "\\Sigma": "Σ", "\\Omega": "Ω",
  "\\sum": "∑", "\\int": "∫", "\\prod": "∏", "\\infty": "∞", "\\pm": "±",
  "\\times": "×", "\\cdot": "·", "\\div": "÷", "\\le": "≤", "\\ge": "≥",
  "\\neq": "≠", "\\approx": "≈", "\\to": "→", "\\rightarrow": "→", "\\Rightarrow": "⇒",
  "\\rightleftharpoons": "⇌", "\\in": "∈", "\\forall": "∀", "\\partial": "∂",
};

function escapeAttr(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function renderFallbackLatex(tex) {
  let s = escapeHtml(tex);
  for (let i = 0; i < 4; i++) {
    s = s.replace(
      /\\frac\{([^{}]+)\}\{([^{}]+)\}/g,
      '<span class="m-frac"><span class="m-num">$1</span><span class="m-den">$2</span></span>'
    );
  }
  s = s.replace(/\\sqrt\{([^{}]+)\}/g, '<span class="m-sqrt">√<span class="m-rad">$1</span></span>');
  s = s.replace(/\^\{([^{}]+)\}/g, "<sup>$1</sup>").replace(/\^([A-Za-z0-9])/g, "<sup>$1</sup>");
  s = s.replace(/_\{([^{}]+)\}/g, "<sub>$1</sub>").replace(/_([A-Za-z0-9])/g, "<sub>$1</sub>");
  for (const [cmd, glyph] of Object.entries(FALLBACK_SYMBOLS)) {
    s = s.replaceAll(cmd, glyph);
  }
  return s;
}

export function renderLatexToHtml(tex, displayMode = true) {
  const raw = String(tex || "").trim();
  if (!raw) return '<span class="formula-empty-hint">...</span>';
  if (window.katex && typeof window.katex.renderToString === "function") {
    try {
      return window.katex.renderToString(raw, {
        displayMode,
        throwOnError: false,
        strict: "ignore",
        trust: false,
      });
    } catch {
      return renderFallbackLatex(raw);
    }
  }
  return renderFallbackLatex(raw);
}

export function validateLatex(tex) {
  const raw = String(tex || "").trim();
  if (!raw) return { valid: true, error: "" };
  if (window.katex && typeof window.katex.renderToString === "function") {
    try {
      window.katex.renderToString(raw, {
        displayMode: true,
        throwOnError: true,
        strict: "ignore",
        trust: false,
      });
      return { valid: true, error: "" };
    } catch (err) {
      return { valid: false, error: err?.message || String(err) };
    }
  }
  return { valid: true, error: "" };
}

const CUSTOM_CATS_KEY = "notera.customFormulaCategories.v1";
const CUSTOM_FORMULAS_KEY = "notera.customFormulas.v1";

function loadCustomCategories() {
  try {
    const raw = localStorage.getItem(CUSTOM_CATS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCustomCategories(cats) {
  try {
    localStorage.setItem(CUSTOM_CATS_KEY, JSON.stringify(cats));
  } catch {
    // ignore storage quota errors
  }
}

function loadCustomFormulasMap() {
  try {
    const raw = localStorage.getItem(CUSTOM_FORMULAS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveCustomFormulasMap(map) {
  try {
    localStorage.setItem(CUSTOM_FORMULAS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function getAllFormulaDisciplines() {
  const customCats = loadCustomCategories().map((c) => ({
    id: c.id,
    icon: c.icon || "⭐",
    labelFa: c.label,
    labelEn: c.label,
    isCustom: true,
    templates: [],
  }));
  const customMap = loadCustomFormulasMap();
  return [...FORMULA_DISCIPLINES, ...customCats].map((disc) => {
    const extras = Array.isArray(customMap[disc.id])
      ? customMap[disc.id].map((f) => ({ ...f, isCustom: true }))
      : [];
    return {
      ...disc,
      templates: [...disc.templates, ...extras],
    };
  });
}

function getDisciplineMeta(disciplineId) {
  const all = getAllFormulaDisciplines();
  return all.find((d) => d.id === disciplineId) || all[0];
}

export function buildFormulaBlockHtml({ tex, discipline = "math", caption = "", displayMode = true }) {
  const lang = getLang();
  const disc = getDisciplineMeta(discipline);
  const discLabel = lang === "fa" ? disc.labelFa : disc.labelEn;
  const rendered = renderLatexToHtml(tex, displayMode);
  const captionHtml = caption
    ? `<span class="formula-box-caption">${escapeHtml(caption)}</span>`
    : "";

  return (
    `<div class="notera-formula-box" contenteditable="false" data-formula-box="1" ` +
    `data-tex="${escapeAttr(tex)}" data-discipline="${escapeAttr(disc.id)}" ` +
    `data-caption="${escapeAttr(caption)}" data-display="${displayMode ? "block" : "inline"}">` +
    `<div class="formula-box-bar">` +
    `<div class="formula-box-meta">` +
    `<span class="formula-disc-badge">${disc.icon} ${escapeHtml(discLabel)}</span>` +
    captionHtml +
    `</div>` +
    `<div class="formula-box-actions">` +
    `<button type="button" class="formula-mini-btn" data-formula-act="edit" title="${lang === "fa" ? "ویرایش فرمول" : "Edit Formula"}">✏️ ${lang === "fa" ? "ویرایش" : "Edit"}</button>` +
    `<button type="button" class="formula-mini-btn" data-formula-act="copy" title="${lang === "fa" ? "کپی کد LaTeX" : "Copy LaTeX"}">📋</button>` +
    `<button type="button" class="formula-mini-btn danger" data-formula-act="delete" title="${lang === "fa" ? "حذف کادر" : "Delete"}">✕</button>` +
    `</div>` +
    `</div>` +
    `<div class="formula-box-render" dir="ltr">${rendered}</div>` +
    `</div>`
  );
}

export function hydrateFormulaBlocks(surfaceEl, onMutate) {
  if (!surfaceEl) return;

  // Upgrade legacy .notera-math-block elements so they also render with KaTeX and become editable
  surfaceEl.querySelectorAll(".notera-math-block").forEach((legacy) => {
    const tex = legacy.getAttribute("data-tex") || legacy.textContent || "";
    const wrapper = document.createElement("div");
    wrapper.innerHTML = buildFormulaBlockHtml({ tex, discipline: "math", caption: "", displayMode: true });
    if (wrapper.firstElementChild) {
      legacy.replaceWith(wrapper.firstElementChild);
    }
  });

  surfaceEl.querySelectorAll(".notera-formula-box").forEach((box) => {
    box.setAttribute("contenteditable", "false");
    const tex = box.getAttribute("data-tex") || "";
    const displayMode = box.getAttribute("data-display") !== "inline";
    const renderHost = box.querySelector(".formula-box-render");
    if (renderHost) {
      renderHost.setAttribute("dir", "ltr");
      renderHost.innerHTML = renderLatexToHtml(tex, displayMode);
    }

    attachBoxResizer(box, { minWidth: 260, minHeight: 96, onResizeEnd: onMutate });
    if (boundFormulaBoxes.has(box)) return;
    boundFormulaBoxes.add(box);

    const triggerEdit = () => {
      openMathModal(
        (updated) => {
          const temp = document.createElement("div");
          temp.innerHTML = buildFormulaBlockHtml(updated);
          if (temp.firstElementChild) {
            const nextBox = temp.firstElementChild;
            if (box.hasAttribute("data-box-w")) nextBox.setAttribute("data-box-w", box.getAttribute("data-box-w"));
            if (box.hasAttribute("data-box-h")) nextBox.setAttribute("data-box-h", box.getAttribute("data-box-h"));
            box.replaceWith(nextBox);
            hydrateFormulaBlocks(surfaceEl, onMutate);
            onMutate?.();
          }
        },
        {
          tex: box.getAttribute("data-tex") || "",
          discipline: box.getAttribute("data-discipline") || "math",
          caption: box.getAttribute("data-caption") || "",
          displayMode: box.getAttribute("data-display") !== "inline",
          isEdit: true,
        }
      );
    };

    box.addEventListener("dblclick", (e) => {
      if (e.target.closest("button")) return;
      e.preventDefault();
      e.stopPropagation();
      triggerEdit();
    });

    box.addEventListener("click", async (e) => {
      const btn = e.target.closest("[data-formula-act]");
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      const act = btn.dataset.formulaAct;
      if (act === "edit") {
        triggerEdit();
      } else if (act === "copy") {
        const curTex = box.getAttribute("data-tex") || "";
        try {
          await navigator.clipboard.writeText(curTex);
          const orig = btn.textContent;
          btn.textContent = "✓";
          setTimeout(() => {
            btn.textContent = orig;
          }, 1000);
        } catch {
          // ignore clipboard errors
        }
      } else if (act === "delete") {
        box.remove();
        onMutate?.();
      }
    });
  });
}

export function openMathModal(onSubmit, initial = {}) {
  const lang = getLang();
  const isFa = lang === "fa";
  const modalRoot = document.getElementById("modalRoot");
  let activeDiscipline = initial.discipline || "math";
  let displayMode = initial.displayMode !== false;
  const initialTex = initial.tex || "x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}";
  const initialCaption = initial.caption || "";
  const isEdit = Boolean(initial.isEdit);

  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="mathBackdrop">
      <div class="modal-card modal-formula-studio" role="dialog" aria-modal="true">
        <div class="modal-header">
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="formula-studio-logo">∑</span>
            <div>
              <h3 style="margin:0;">${
                isEdit
                  ? isFa ? "ویرایش کادر فرمول" : "Edit Formula Box"
                  : isFa ? "استودیو فرمول‌نویسی چندرشته‌ای (LaTeX + KaTeX + mhchem)" : "Multi-Discipline Formula Studio (LaTeX + KaTeX + mhchem)"
              }</h3>
              <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px;">
                ${isFa ? "ریاضی، فیزیک، شیمی (\\ce{...})، معماری، حسابداری و دسته‌بندی‌های دلخواه شما" : "Math, Physics, Chemistry (\\ce{...}), Architecture, Accounting & your custom categories"}
              </div>
            </div>
          </div>
          <button class="icon-btn" id="btnCloseMath">&#x2715;</button>
        </div>

        <div class="modal-body formula-studio-body">
          <div class="formula-disc-tabs" id="formulaDiscTabs"></div>

          <div class="formula-newcat-bar hidden" id="formulaNewCatBar">
            <select id="formulaNewCatIcon" class="formula-cat-icon-select" title="${isFa ? "آیکون دسته" : "Icon"}">
              <option value="⭐">⭐</option>
              <option value="💻">💻</option>
              <option value="⚡">⚡</option>
              <option value="🧬">🧬</option>
              <option value="📈">📈</option>
              <option value="🛰️">🛰️</option>
              <option value="🏗️">🏗️</option>
              <option value="📚">📚</option>
            </select>
            <input id="formulaNewCatName" class="formula-caption-input" type="text" placeholder="${isFa ? "نام دسته‌بندی جدید (مثلاً: الکترونیک یا آمار)..." : "New category name (e.g. Statistics)..."}" />
            <button type="button" class="btn-primary" id="btnSaveNewCat">${isFa ? "ساخت دسته" : "Add"}</button>
            <button type="button" class="btn-secondary" id="btnCancelNewCat">✕</button>
          </div>

          <div class="formula-templates-row" id="formulaTemplatesRow"></div>

          <div class="formula-symbols-bar" id="formulaSymbolsBar">
            ${QUICK_SYMBOLS.map(
              (s, idx) =>
                `<button type="button" class="formula-sym-btn" data-sym-idx="${idx}" title="${escapeAttr(s.snippet)}">${escapeHtml(s.label)}</button>`
            ).join("")}
          </div>

          <div class="formula-input-grid">
            <div>
              <label class="formula-field-label">${isFa ? "عنوان فرمول / کادر (برای ذخیره در دسته هم استفاده می‌شود)" : "Formula Name / Caption (also used when saving to category)"}</label>
              <input class="formula-caption-input" id="formulaCaptionInput" type="text" value="${escapeAttr(initialCaption)}" placeholder="${isFa ? "مثلاً: قانون دوم نیوتن یا فرمول NPV" : "e.g., Newton's 2nd Law or NPV"}" />
            </div>
            <div style="display:flex;align-items:flex-end;gap:8px;">
              <div class="segmented" id="formulaDisplaySwitch">
                <button type="button" class="${displayMode ? "active" : ""}" data-disp="block">${isFa ? "نمایش بزرگ" : "Display"}</button>
                <button type="button" class="${!displayMode ? "active" : ""}" data-disp="inline">${isFa ? "فشرده" : "Compact"}</button>
              </div>
            </div>
          </div>

          <label class="formula-field-label" style="margin-top:10px;">${isFa ? "کد فرمول (LaTeX / mhchem)" : "Formula Source (LaTeX / mhchem)"}</label>
          <textarea class="formula-tex-input" id="mathInput" dir="ltr" rows="3" spellcheck="false">${escapeHtml(initialTex)}</textarea>
          <div class="formula-status-line" id="formulaStatusLine"></div>

          <div class="formula-preview-label">${isFa ? "پیش‌نمایش زنده" : "Live Preview"}</div>
          <div class="math-preview-box" id="mathPreview" dir="ltr"></div>
        </div>

        <div class="modal-footer" style="justify-content:space-between;flex-wrap:wrap;gap:8px;">
          <button type="button" class="btn-secondary" id="btnSaveFormulaToCat">
            ★ ${isFa ? "ذخیره فرمول در این دسته" : "Save Formula to Category"}
          </button>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn-secondary" id="btnCancelMath">${isFa ? "انصراف" : "Cancel"}</button>
            <button type="button" class="btn-primary" id="btnInsertMath">${
              isEdit
                ? isFa ? "ذخیره تغییرات" : "Save Formula"
                : isFa ? "درج کادر فرمول در صفحه" : "Insert Formula Box"
            }</button>
          </div>
        </div>
      </div>
    </div>
  `;

  const input = document.getElementById("mathInput");
  const captionInput = document.getElementById("formulaCaptionInput");
  const preview = document.getElementById("mathPreview");
  const statusLine = document.getElementById("formulaStatusLine");
  const templatesRow = document.getElementById("formulaTemplatesRow");
  const tabsHost = document.getElementById("formulaDiscTabs");
  const newCatBar = document.getElementById("formulaNewCatBar");
  const newCatName = document.getElementById("formulaNewCatName");
  const newCatIcon = document.getElementById("formulaNewCatIcon");
  let lastValidHtml = "";

  const renderTabs = () => {
    const allDiscs = getAllFormulaDisciplines();
    if (!allDiscs.some((d) => d.id === activeDiscipline)) {
      activeDiscipline = allDiscs[0]?.id || "math";
    }
    tabsHost.innerHTML =
      allDiscs
        .map(
          (d) =>
            `<button type="button" class="formula-disc-tab ${d.id === activeDiscipline ? "active" : ""}" data-disc="${escapeAttr(d.id)}">` +
            `<span>${d.icon}</span><span>${escapeHtml(isFa ? d.labelFa : d.labelEn)}</span>` +
            (d.isCustom
              ? `<span class="formula-tab-del" data-del-cat="${escapeAttr(d.id)}" title="${isFa ? "حذف دسته‌بندی" : "Delete category"}">×</span>`
              : "") +
            `</button>`
        )
        .join("") +
      `<button type="button" class="formula-disc-tab formula-add-cat-btn" id="btnToggleNewCat">+ ${isFa ? "دسته جدید" : "New Category"}</button>`;
  };

  const renderTemplates = () => {
    const disc = getDisciplineMeta(activeDiscipline);
    if (!disc.templates.length) {
      templatesRow.innerHTML = `<span class="formula-empty-cat-hint">${
        isFa
          ? "هنوز فرمولی در این دسته ذخیره نشده است — فرمول خود را پایین بنویسید و روی «★ ذخیره فرمول در این دسته» کلیک کنید."
          : "No formulas saved in this category yet — write one below and click '★ Save Formula to Category'."
      }</span>`;
      return;
    }
    templatesRow.innerHTML = disc.templates
      .map(
        (tpl, i) =>
          `<span class="formula-tpl-wrap ${tpl.isCustom ? "custom" : ""}">` +
          `<button type="button" class="formula-tpl-pill" data-tpl-idx="${i}" title="${escapeAttr(tpl.tex)}">` +
          `${tpl.isCustom ? "★ " : ""}${escapeHtml(isFa ? tpl.labelFa : tpl.labelEn)}</button>` +
          (tpl.isCustom
            ? `<button type="button" class="formula-tpl-del" data-del-tpl="${escapeAttr(tpl.id)}" title="${isFa ? "حذف فرمول سفارشی" : "Remove custom formula"}">×</button>`
            : "") +
          `</span>`
      )
      .join("");

    templatesRow.querySelectorAll("[data-tpl-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tpl = disc.templates[Number(btn.dataset.tplIdx)];
        if (!tpl) return;
        input.value = tpl.tex;
        captionInput.value = isFa ? tpl.labelFa : tpl.labelEn;
        updatePreview();
        input.focus();
      });
    });

    templatesRow.querySelectorAll("[data-del-tpl]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const delId = btn.dataset.delTpl;
        const map = loadCustomFormulasMap();
        if (Array.isArray(map[activeDiscipline])) {
          map[activeDiscipline] = map[activeDiscipline].filter((f) => f.id !== delId);
          saveCustomFormulasMap(map);
          renderTemplates();
        }
      });
    });
  };

  const updatePreview = () => {
    const tex = input.value;
    const check = validateLatex(tex);
    if (check.valid) {
      lastValidHtml = renderLatexToHtml(tex, displayMode);
      preview.innerHTML = lastValidHtml;
      preview.classList.remove("has-error");
      statusLine.textContent = isFa ? "✓ سینتکس فرمول معتبر است" : "✓ Valid LaTeX syntax";
      statusLine.className = "formula-status-line ok";
    } else {
      if (lastValidHtml) preview.innerHTML = lastValidHtml;
      else preview.innerHTML = renderLatexToHtml(tex, displayMode);
      preview.classList.add("has-error");
      statusLine.textContent = (isFa ? "خطای سینتکس: " : "Syntax warning: ") + check.error;
      statusLine.className = "formula-status-line err";
    }
  };

  const close = () => {
    modalRoot.innerHTML = "";
  };

  const submit = () => {
    const tex = input.value.trim();
    const caption = captionInput.value.trim();
    close();
    if (!tex) return;
    const payload = { tex, discipline: activeDiscipline, caption, displayMode };
    if (isEdit) {
      onSubmit(payload);
    } else {
      onSubmit(buildFormulaBlockHtml(payload) + "<p><br></p>");
    }
  };

  tabsHost.addEventListener("click", (e) => {
    const delBtn = e.target.closest("[data-del-cat]");
    if (delBtn) {
      e.stopPropagation();
      const catId = delBtn.dataset.delCat;
      const cats = loadCustomCategories().filter((c) => c.id !== catId);
      saveCustomCategories(cats);
      const map = loadCustomFormulasMap();
      delete map[catId];
      saveCustomFormulasMap(map);
      if (activeDiscipline === catId) activeDiscipline = "math";
      renderTabs();
      renderTemplates();
      return;
    }
    if (e.target.closest("#btnToggleNewCat")) {
      newCatBar.classList.toggle("hidden");
      if (!newCatBar.classList.contains("hidden")) newCatName.focus();
      return;
    }
    const tab = e.target.closest("[data-disc]");
    if (!tab) return;
    activeDiscipline = tab.dataset.disc;
    renderTabs();
    renderTemplates();
  });

  const createCategory = () => {
    const name = newCatName.value.trim();
    if (!name) return;
    const id = "custom_" + Date.now().toString(36);
    const cats = loadCustomCategories();
    cats.push({ id, icon: newCatIcon.value || "⭐", label: name });
    saveCustomCategories(cats);
    activeDiscipline = id;
    newCatName.value = "";
    newCatBar.classList.add("hidden");
    renderTabs();
    renderTemplates();
  };

  document.getElementById("btnSaveNewCat").addEventListener("click", createCategory);
  document.getElementById("btnCancelNewCat").addEventListener("click", () => newCatBar.classList.add("hidden"));
  newCatName.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      createCategory();
    }
  });

  document.getElementById("btnSaveFormulaToCat").addEventListener("click", () => {
    const tex = input.value.trim();
    if (!tex) return;
    let label = captionInput.value.trim();
    if (!label) {
      label = window.prompt(
        isFa ? "یک نام کوتاه برای ذخیره این فرمول در دسته‌بندی وارد کنید:" : "Enter a short name to save this formula:",
        ""
      )?.trim() || "";
      if (!label) return;
      captionInput.value = label;
    }
    const map = loadCustomFormulasMap();
    if (!Array.isArray(map[activeDiscipline])) map[activeDiscipline] = [];
    map[activeDiscipline].push({
      id: "cf_" + Date.now().toString(36),
      labelFa: label,
      labelEn: label,
      tex,
    });
    saveCustomFormulasMap(map);
    renderTemplates();
    statusLine.textContent = isFa
      ? `★ فرمول «${label}» با موفقیت در این دسته‌بندی ذخیره شد!`
      : `★ Saved "${label}" to this category!`;
    statusLine.className = "formula-status-line ok";
  });

  document.getElementById("formulaSymbolsBar").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-sym-idx]");
    if (!btn) return;
    const sym = QUICK_SYMBOLS[Number(btn.dataset.symIdx)];
    if (!sym) return;
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? input.value.length;
    input.value = input.value.slice(0, start) + sym.snippet + input.value.slice(end);
    const nextPos = start + sym.cursorOffset;
    input.focus();
    input.setSelectionRange(nextPos, nextPos);
    updatePreview();
  });

  document.getElementById("formulaDisplaySwitch").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-disp]");
    if (!btn) return;
    displayMode = btn.dataset.disp === "block";
    document.querySelectorAll("#formulaDisplaySwitch button").forEach((b) => b.classList.toggle("active", b === btn));
    updatePreview();
  });

  input.addEventListener("input", updatePreview);
  input.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      submit();
    } else if (e.key === "Escape") {
      e.preventDefault();
      close();
    }
  });

  document.getElementById("btnCloseMath").addEventListener("click", close);
  document.getElementById("btnCancelMath").addEventListener("click", close);
  document.getElementById("btnInsertMath").addEventListener("click", submit);
  document.getElementById("mathBackdrop").addEventListener("click", (e) => {
    if (e.target.id === "mathBackdrop") close();
  });

  renderTabs();
  renderTemplates();
  updatePreview();
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
}
