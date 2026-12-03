// Phase 4 & 6: Vector Ink Engine with Surface Pen Pressure Sensitivity, Palm Rejection & Tail Eraser
import { getLang } from "./i18n.js";

export class InkAnnotationLayer {
  constructor(canvasEl, toolbarEl, printoutEl, onSave) {
    this.canvas = canvasEl;
    this.ctx = canvasEl.getContext("2d");
    this.toolbar = toolbarEl;
    this.printoutEl = printoutEl;
    this.onSave = onSave;

    this.active = false;
    this.penOnly = false; // Palm Rejection: ignore touch strokes when enabled
    this.tool = "pen"; // 'pen' | 'highlighter' | 'eraser'
    this.tempEraser = false;
    this.color = "#4169E1";
    this.width = 3;
    this.strokes = [];
    this.printout = null;
    this.drawing = false;
    this.currentStroke = null;

    this.bindToolbar();
    this.bindPointer();
  }

  setActive(on) {
    this.active = Boolean(on);
    this.toolbar.classList.toggle("hidden", !this.active);
    this.updateCanvasTouchPolicy();
    this.resizeAndRedraw();
  }

  updateCanvasTouchPolicy() {
    this.canvas.classList.toggle("ink-drawing", this.active);
    this.canvas.classList.toggle("pen-only", this.active && this.penOnly);
  }

  load(inkJson, printoutJson) {
    try {
      this.strokes = inkJson ? JSON.parse(inkJson) : [];
    } catch {
      this.strokes = [];
    }
    try {
      this.printout = printoutJson ? JSON.parse(printoutJson) : null;
    } catch {
      this.printout = null;
    }
    this.renderPrintout();
    this.resizeAndRedraw();
  }

  setPrintout(payload) {
    this.printout = payload;
    this.renderPrintout();
    this.resizeAndRedraw();
    this.persist();
  }

  clearPrintout() {
    this.printout = null;
    this.renderPrintout();
    this.resizeAndRedraw();
    this.persist();
  }

  renderPrintout() {
    if (!this.printout || !this.printout.pages?.length) {
      this.printoutEl.innerHTML = "";
      this.printoutEl.classList.add("hidden");
      return;
    }
    const lang = getLang();
    this.printoutEl.classList.remove("hidden");
    this.printoutEl.innerHTML = `
      <div class="printout-banner">
        <span>📄 ${escapeHtml(this.printout.filename)} (${this.printout.page_count} ${lang === "fa" ? "صفحه" : "pages"})</span>
        <button class="btn-secondary" id="btnRemovePrintout">${lang === "fa" ? "حذف پس‌زمینه PDF" : "Remove PDF"}</button>
      </div>
      ${this.printout.pages
        .map(
          (p) => `
          <div class="pdf-printout-page">
            <div class="pdf-page-badge">${lang === "fa" ? `صفحه ${p.number}` : `Page ${p.number}`}</div>
            <div class="pdf-page-text">${escapeHtml(p.text || (lang === "fa" ? "(صفحه بدون متن انتخاب‌پذیر — آماده حاشیه‌نویسی با قلم)" : "(No selectable text — ready for ink annotation)"))}</div>
          </div>`
        )
        .join("")}
    `;
    const rmBtn = this.printoutEl.querySelector("#btnRemovePrintout");
    if (rmBtn) rmBtn.addEventListener("click", () => this.clearPrintout());
  }

  resizeAndRedraw() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const w = Math.max(parent.clientWidth, 600);
    const h = Math.max(parent.scrollHeight, 560);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.redraw();
  }

  redraw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (const s of this.strokes) {
      this.drawStroke(ctx, s);
    }
    if (this.currentStroke) {
      this.drawStroke(ctx, this.currentStroke);
    }
  }

  drawStroke(ctx, s) {
    if (!s.points || s.points.length < 2) return;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = s.color;
    ctx.globalAlpha = s.opacity ?? 1;
    if (s.tool === "highlighter") {
      ctx.globalCompositeOperation = "multiply";
    }

    const hasPressure = s.tool === "pen" && s.points.some((pt) => pt.length >= 3 && pt[2] > 0 && pt[2] !== 0.5);
    if (!hasPressure) {
      ctx.lineWidth = s.width;
      ctx.beginPath();
      ctx.moveTo(s.points[0][0], s.points[0][1]);
      for (let i = 1; i < s.points.length - 1; i++) {
        const mx = (s.points[i][0] + s.points[i + 1][0]) / 2;
        const my = (s.points[i][1] + s.points[i + 1][1]) / 2;
        ctx.quadraticCurveTo(s.points[i][0], s.points[i][1], mx, my);
      }
      const last = s.points[s.points.length - 1];
      ctx.lineTo(last[0], last[1]);
      ctx.stroke();
    } else {
      for (let i = 1; i < s.points.length; i++) {
        const p0 = s.points[i - 1];
        const p1 = s.points[i];
        const pr = Math.max(0.2, Math.min(1.0, p1[2] ?? 0.5));
        ctx.lineWidth = Math.max(1.0, s.width * (0.45 + pr * 1.15));
        ctx.beginPath();
        ctx.moveTo(p0[0], p0[1]);
        ctx.lineTo(p1[0], p1[1]);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  eraseNear(x, y) {
    const radius = 16;
    const before = this.strokes.length;
    this.strokes = this.strokes.filter(
      (s) => !s.points.some(([px, py]) => Math.hypot(px - x, py - y) <= radius)
    );
    if (this.strokes.length !== before) {
      this.redraw();
      this.persist();
    }
  }

  persist() {
    this.onSave(
      JSON.stringify(this.strokes),
      this.printout ? JSON.stringify(this.printout) : ""
    );
  }

  bindToolbar() {
    this.toolbar.addEventListener("click", (e) => {
      const palmBtn = e.target.closest("#btnPalmRejection");
      if (palmBtn) {
        this.penOnly = !this.penOnly;
        palmBtn.classList.toggle("active", this.penOnly);
        this.updateCanvasTouchPolicy();
        return;
      }
      const toolBtn = e.target.closest("[data-ink-tool]");
      if (toolBtn) {
        this.tool = toolBtn.dataset.inkTool;
        this.toolbar.querySelectorAll("[data-ink-tool]").forEach((b) => b.classList.toggle("active", b === toolBtn));
        if (this.tool === "highlighter") {
          this.color = "#FACC15";
          this.width = 18;
        } else if (this.tool === "pen" && this.width > 12) {
          this.width = 3;
        }
        return;
      }
      const colorBtn = e.target.closest("[data-ink-color]");
      if (colorBtn) {
        this.color = colorBtn.dataset.inkColor;
        this.toolbar.querySelectorAll("[data-ink-color]").forEach((b) => b.classList.toggle("active", b === colorBtn));
        return;
      }
      const act = e.target.closest("[data-ink-act]")?.dataset.inkAct;
      if (act === "undo") {
        this.strokes.pop();
        this.redraw();
        this.persist();
      } else if (act === "clear") {
        this.strokes = [];
        this.redraw();
        this.persist();
      }
    });

    const widthInput = this.toolbar.querySelector("#inkWidthRange");
    if (widthInput) {
      widthInput.addEventListener("input", () => {
        this.width = Number(widthInput.value) || 3;
      });
    }
  }

  bindPointer() {
    const getPos = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const pressure = e.pointerType === "pen" ? Number((e.pressure || 0.5).toFixed(2)) : 0.5;
      return [
        Math.round(((e.clientX - rect.left) / rect.width) * this.canvas.width),
        Math.round(((e.clientY - rect.top) / rect.height) * this.canvas.height),
        pressure,
      ];
    };

    const isPenEraser = (e) => e.pointerType === "pen" && (e.button === 5 || (e.buttons & 32) !== 0);

    this.canvas.addEventListener("pointerdown", (e) => {
      if (!this.active) return;
      // Palm Rejection: ignore finger/palm touch when Pen-Only mode is active
      if (this.penOnly && e.pointerType === "touch") return;

      this.canvas.setPointerCapture(e.pointerId);
      const [x, y, pressure] = getPos(e);
      this.drawing = true;
      this.tempEraser = isPenEraser(e);

      if (this.tool === "eraser" || this.tempEraser) {
        this.eraseNear(x, y);
        return;
      }
      this.currentStroke = {
        tool: this.tool,
        color: this.color,
        width: this.tool === "highlighter" ? Math.max(this.width, 16) : this.width,
        opacity: this.tool === "highlighter" ? 0.36 : 1,
        points: [[x, y, pressure]],
      };
    });

    this.canvas.addEventListener("pointermove", (e) => {
      if (!this.drawing || !this.active) return;
      if (this.penOnly && e.pointerType === "touch") return;
      const [x, y, pressure] = getPos(e);
      if (this.tool === "eraser" || this.tempEraser || isPenEraser(e)) {
        this.eraseNear(x, y);
        return;
      }
      if (this.currentStroke) {
        this.currentStroke.points.push([x, y, pressure]);
        this.redraw();
      }
    });

    const endStroke = () => {
      if (!this.drawing) return;
      this.drawing = false;
      this.tempEraser = false;
      if (this.currentStroke && this.currentStroke.points.length > 1) {
        this.strokes.push(this.currentStroke);
        this.currentStroke = null;
        this.redraw();
        this.persist();
      }
    };

    this.canvas.addEventListener("pointerup", endStroke);
    this.canvas.addEventListener("pointercancel", endStroke);
  }
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
