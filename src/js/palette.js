// Lazy-loaded Command Palette (Ctrl+K)
import { t } from "./i18n.js";

export function openCommandPalette({ pages, actions, onSelectPage, onRunAction }) {
  const modalRoot = document.getElementById("modalRoot");
  let query = "";
  let selectedIdx = 0;

  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="paletteBackdrop">
      <div class="modal-card" role="dialog" aria-modal="true">
        <input class="palette-input" id="paletteInput" type="text" placeholder="${t("search.palettePlaceholder")}" />
        <div class="palette-list" id="paletteList"></div>
      </div>
    </div>
  `;

  const input = document.getElementById("paletteInput");
  const list = document.getElementById("paletteList");

  const close = () => {
    modalRoot.innerHTML = "";
  };

  const getItems = () => {
    const q = query.trim().toLowerCase();
    const matchedActions = actions
      .filter((a) => !q || a.label.toLowerCase().includes(q))
      .map((a) => ({ kind: "action", id: a.id, label: a.label, hint: a.hint || "" }));
    const matchedPages = pages
      .filter((p) => !p.is_trashed && (!q || p.title.toLowerCase().includes(q) || p.content.toLowerCase().includes(q)))
      .slice(0, 20)
      .map((p) => ({ kind: "page", id: p.id, label: p.title, hint: "" }));
    return [...matchedActions, ...matchedPages];
  };

  const render = () => {
    const items = getItems();
    if (selectedIdx >= items.length) selectedIdx = 0;
    if (!items.length) {
      list.innerHTML = `<div class="empty-state" style="padding:20px;">${t("search.noResults")}</div>`;
      return;
    }
    list.innerHTML = items
      .map(
        (item, idx) => `
          <button class="palette-item ${idx === selectedIdx ? "selected" : ""}" data-idx="${idx}">
            <span>${item.label}</span>
            <span style="font-size:11px;opacity:0.65;">${item.hint}</span>
          </button>
        `
      )
      .join("");

    list.querySelectorAll(".palette-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        const picked = items[Number(btn.dataset.idx)];
        close();
        if (picked.kind === "page") onSelectPage(picked.id);
        else onRunAction(picked.id);
      });
    });
  };

  input.addEventListener("input", () => {
    query = input.value;
    selectedIdx = 0;
    render();
  });

  input.addEventListener("keydown", (e) => {
    const items = getItems();
    if (e.key === "Escape") {
      close();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      selectedIdx = (selectedIdx + 1) % Math.max(1, items.length);
      render();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      selectedIdx = (selectedIdx - 1 + Math.max(1, items.length)) % Math.max(1, items.length);
      render();
    } else if (e.key === "Enter" && items[selectedIdx]) {
      e.preventDefault();
      const picked = items[selectedIdx];
      close();
      if (picked.kind === "page") onSelectPage(picked.id);
      else onRunAction(picked.id);
    }
  });

  document.getElementById("paletteBackdrop").addEventListener("click", (e) => {
    if (e.target.id === "paletteBackdrop") close();
  });

  render();
  input.focus();
}
