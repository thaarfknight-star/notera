// Phase 2 Rich Text Editor: headings, lists, checklists, tables, code blocks, links, image paste/drop, undo/redo, live per-paragraph BiDi
import { detectDirection } from "./bidi.js";
import { getLang } from "./i18n.js";

export class RichEditor {
  constructor(surfaceEl, toolbarEl, onChange, onHydrate = null) {
    this.el = surfaceEl;
    this.toolbar = toolbarEl;
    this.onChange = onChange;
    this.onHydrate = onHydrate;
    this.history = [];
    this.historyIdx = -1;
    this.suppressInput = false;
    this.historyTimer = null;

    this.bindToolbar();
    this.bindEvents();
  }

  load(html, plainFallback = "") {
    this.suppressInput = true;
    const fallbackDir = getLang() === "fa" ? "rtl" : "ltr";
    if (html && html.trim()) {
      this.el.innerHTML = html;
    } else if (plainFallback && plainFallback.trim()) {
      this.el.innerHTML = plainFallback
        .split(/\r?\n/)
        .map((line) => {
          const dir = detectDirection(line, fallbackDir);
          return `<p dir="${dir}">${escapeHtml(line) || "<br>"}</p>`;
        })
        .join("");
    } else {
      this.el.innerHTML = `<p dir="${fallbackDir}"><br></p>`;
    }
    this.ensureImportedEditable();
    this.syncCheckboxesFromAttr();
    this.applyAutoBidi();
    this.onHydrate?.();
    this.history = [this.getHtml()];
    this.historyIdx = 0;
    this.updateUndoRedoButtons();
    this.suppressInput = false;
  }

  getHtml() {
    this.syncCheckboxesToAttr();
    const clone = this.el.cloneNode(true);
    clone.querySelectorAll(".notera-code-runner").forEach((box) => {
      box.innerHTML = '<div class="cr-loading-placeholder"></div>';
    });
    return clone.innerHTML;
  }

  getPlainText() {
    return (this.el.innerText || "").replace(/\u00A0/g, " ").trim();
  }

  pushHistorySnapshot() {
    const snap = this.getHtml();
    if (this.history[this.historyIdx] === snap) return;
    this.history = this.history.slice(0, this.historyIdx + 1);
    this.history.push(snap);
    if (this.history.length > 80) this.history.shift();
    this.historyIdx = this.history.length - 1;
    this.updateUndoRedoButtons();
  }

  undo() {
    if (this.historyIdx <= 0) return;
    this.historyIdx -= 1;
    this.restoreSnapshot(this.history[this.historyIdx]);
  }

  redo() {
    if (this.historyIdx >= this.history.length - 1) return;
    this.historyIdx += 1;
    this.restoreSnapshot(this.history[this.historyIdx]);
  }

  restoreSnapshot(html) {
    this.suppressInput = true;
    this.el.innerHTML = html;
    this.syncCheckboxesFromAttr();
    this.onHydrate?.();
    this.updateUndoRedoButtons();
    this.suppressInput = false;
    this.emitChange();
  }

  updateUndoRedoButtons() {
    const u = this.toolbar.querySelector('[data-cmd="undo"]');
    const r = this.toolbar.querySelector('[data-cmd="redo"]');
    if (u) u.disabled = this.historyIdx <= 0;
    if (r) r.disabled = this.historyIdx >= this.history.length - 1;
  }

  ensureImportedEditable() {
    this.el.querySelectorAll('[contenteditable="false"]').forEach((node) => {
      if (
        node.matches(".notera-code-runner, .notera-formula-box, .notera-resize-handle") ||
        node.closest(".notera-code-runner, .notera-formula-box")
      ) {
        return;
      }
      node.removeAttribute("contenteditable");
    });
    this.el.querySelectorAll("[readonly]").forEach((node) => {
      if (!node.closest(".notera-code-runner, .notera-formula-box")) {
        node.removeAttribute("readonly");
      }
    });
  }

  applyAutoBidi() {
    const fallback = getLang() === "fa" ? "rtl" : "ltr";
    this.el.querySelectorAll("p, h1, h2, h3, li, blockquote, div").forEach((node) => {
      if (node.closest("pre, .notera-formula-box, .notera-code-runner, .notera-math-block")) return;
      const text = (node.textContent || "").trim();
      if (text) node.setAttribute("dir", detectDirection(text, fallback));
    });
  }

  syncCheckboxesToAttr() {
    this.el.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
      if (cb.checked) cb.setAttribute("checked", "");
      else cb.removeAttribute("checked");
      const li = cb.closest("li");
      if (li) li.setAttribute("data-checked", cb.checked ? "true" : "false");
    });
  }

  syncCheckboxesFromAttr() {
    this.el.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
      const li = cb.closest("li");
      const checked = cb.hasAttribute("checked") || li?.getAttribute("data-checked") === "true";
      cb.checked = checked;
    });
  }

  emitChange() {
    if (this.suppressInput) return;
    this.onChange({
      html: this.getHtml(),
      text: this.getPlainText(),
    });
  }

  bindToolbar() {
    this.toolbar.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-cmd]");
      if (!btn) return;
      e.preventDefault();
      const cmd = btn.dataset.cmd;
      this.el.focus();

      if (cmd === "undo") return this.undo();
      if (cmd === "redo") return this.redo();
      if (cmd === "bold" || cmd === "italic" || cmd === "underline" || cmd === "strikeThrough") {
        document.execCommand(cmd);
      } else if (cmd === "h1" || cmd === "h2" || cmd === "h3" || cmd === "p") {
        document.execCommand("formatBlock", false, cmd);
      } else if (cmd === "ul") {
        document.execCommand("insertUnorderedList");
      } else if (cmd === "ol") {
        document.execCommand("insertOrderedList");
      } else if (cmd === "checklist") {
        this.insertHtml(
          '<ul class="checklist"><li data-checked="false"><input type="checkbox"> <span>Task item</span></li></ul><p><br></p>'
        );
      } else if (cmd === "table") {
        this.insertHtml(
          "<table><thead><tr><th>Column 1</th><th>Column 2</th><th>Column 3</th></tr></thead><tbody><tr><td>...</td><td>...</td><td>...</td></tr><tr><td>...</td><td>...</td><td>...</td></tr></tbody></table><p><br></p>"
        );
      } else if (cmd === "code") {
        this.insertHtml('<pre dir="ltr"><code>// code block\n</code></pre><p><br></p>');
      } else if (cmd === "link") {
        const url = window.prompt(getLang() === "fa" ? "آدرس لینک (URL):" : "Link URL:", "https://");
        if (url && /^https?:\/\//i.test(url.trim())) {
          document.execCommand("createLink", false, url.trim());
        }
      } else if (cmd === "image") {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = "image/*";
        input.onchange = () => {
          if (input.files?.[0]) this.insertImageFile(input.files[0]);
        };
        input.click();
        return;
      }

      this.applyAutoBidi();
      this.pushHistorySnapshot();
      this.emitChange();
    });
  }

  insertHtml(html) {
    document.execCommand("insertHTML", false, html);
    this.onHydrate?.();
  }

  insertImageFile(file) {
    if (!file || !file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        // Compress large pasted/dropped images to max 1280px width so SQLite stays snappy
        const maxW = 1280;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL("image/webp", 0.84);
        this.el.focus();
        this.insertHtml(`<figure class="note-figure"><img src="${dataUrl}" alt="${escapeHtml(file.name)}" /></figure><p><br></p>`);
        this.pushHistorySnapshot();
        this.emitChange();
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  bindEvents() {
    this.el.addEventListener("input", () => {
      if (this.suppressInput) return;
      this.applyAutoBidi();
      clearTimeout(this.historyTimer);
      this.historyTimer = setTimeout(() => this.pushHistorySnapshot(), 450);
      this.emitChange();
    });

    this.el.addEventListener("change", (e) => {
      if (e.target.matches('input[type="checkbox"]')) {
        this.syncCheckboxesToAttr();
        this.pushHistorySnapshot();
        this.emitChange();
      }
    });

    this.el.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) this.redo();
        else this.undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        this.redo();
      }
    });

    this.el.addEventListener("paste", (e) => {
      const items = e.clipboardData?.items || [];
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          e.preventDefault();
          const file = item.getAsFile();
          if (file) this.insertImageFile(file);
          return;
        }
      }
    });

    this.el.addEventListener("dragover", (e) => {
      if (e.dataTransfer?.types?.includes("Files")) {
        e.preventDefault();
        this.el.classList.add("drop-active");
      }
    });

    this.el.addEventListener("dragleave", () => {
      this.el.classList.remove("drop-active");
    });

    this.el.addEventListener("drop", (e) => {
      this.el.classList.remove("drop-active");
      const file = e.dataTransfer?.files?.[0];
      if (file && file.type.startsWith("image/")) {
        e.preventDefault();
        this.insertImageFile(file);
      }
    });
  }
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
