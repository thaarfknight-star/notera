// Reusable pointer-drag box resizer for Formula Boxes and Code Runner Boxes
// Persists custom width/height in data-box-w / data-box-h attributes and supports RTL & LTR.
import { getLang } from "./i18n.js";

const boundResizeHandles = new WeakSet();

export function applySavedBoxSize(box, opts = {}) {
  const w = Number(box.getAttribute("data-box-w"));
  const h = Number(box.getAttribute("data-box-h"));
  if (Number.isFinite(w) && w >= (opts.minWidth || 260)) {
    box.style.width = `${Math.round(w)}px`;
    box.style.maxWidth = "100%";
  } else {
    box.style.width = "";
  }
  if (Number.isFinite(h) && h >= (opts.minHeight || 96)) {
    box.style.height = `${Math.round(h)}px`;
    box.classList.add("has-custom-height");
  } else {
    box.style.height = "";
    box.classList.remove("has-custom-height");
  }
}

export function attachBoxResizer(box, { minWidth = 280, minHeight = 100, onResizeEnd = null } = {}) {
  if (!box) return;
  applySavedBoxSize(box, { minWidth, minHeight });

  let handle = box.querySelector(":scope > .notera-resize-handle");
  if (!handle) {
    handle = document.createElement("div");
    handle.className = "notera-resize-handle";
    handle.setAttribute("contenteditable", "false");
    handle.title =
      getLang() === "fa"
        ? "برای تغییر اندازه کادر بکشید (دبل‌کلیک برای بازگشت به اندازه پیش‌فرض)"
        : "Drag to resize box (double-click to reset size)";
    box.appendChild(handle);
  }

  if (boundResizeHandles.has(handle)) return;
  boundResizeHandles.add(handle);

  handle.addEventListener("dblclick", (e) => {
    e.preventDefault();
    e.stopPropagation();
    box.removeAttribute("data-box-w");
    box.removeAttribute("data-box-h");
    box.style.width = "";
    box.style.height = "";
    box.classList.remove("has-custom-height");
    onResizeEnd?.();
  });

  handle.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    handle.setPointerCapture(e.pointerId);

    const startX = e.clientX;
    const startY = e.clientY;
    const rect = box.getBoundingClientRect();
    const parentRect = box.parentElement?.getBoundingClientRect();
    const maxWidth = parentRect ? Math.max(minWidth, Math.floor(parentRect.width)) : 1200;
    const isRtl = window.getComputedStyle(box).direction === "rtl";

    const startW = rect.width;
    const startH = rect.height;
    box.classList.add("is-resizing");

    const onMove = (ev) => {
      const dx = isRtl ? startX - ev.clientX : ev.clientX - startX;
      const dy = ev.clientY - startY;
      const nextW = Math.round(Math.max(minWidth, Math.min(maxWidth, startW + dx)));
      const nextH = Math.round(Math.max(minHeight, Math.min(960, startH + dy)));
      box.style.width = `${nextW}px`;
      box.style.maxWidth = "100%";
      box.style.height = `${nextH}px`;
      box.classList.add("has-custom-height");
    };

    const onUp = (ev) => {
      handle.releasePointerCapture(ev.pointerId);
      handle.removeEventListener("pointermove", onMove);
      handle.removeEventListener("pointerup", onUp);
      handle.removeEventListener("pointercancel", onUp);
      box.classList.remove("is-resizing");

      const finalRect = box.getBoundingClientRect();
      box.setAttribute("data-box-w", String(Math.round(finalRect.width)));
      box.setAttribute("data-box-h", String(Math.round(finalRect.height)));
      onResizeEnd?.();
    };

    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", onUp);
    handle.addEventListener("pointercancel", onUp);
  });
}
