// Drag-and-drop reorder helper for Notebooks, Sections, and Pages
let dragPayload = null;

export function attachDraggable(el, payload, onDropReorder) {
  el.setAttribute("draggable", "true");

  el.addEventListener("dragstart", (e) => {
    dragPayload = payload;
    el.classList.add("dragging");
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", JSON.stringify(payload));
  });

  el.addEventListener("dragend", () => {
    el.classList.remove("dragging");
    document.querySelectorAll(".drag-over").forEach((n) => n.classList.remove("drag-over"));
    dragPayload = null;
  });

  el.addEventListener("dragover", (e) => {
    if (!dragPayload || dragPayload.type !== payload.type) return;
    if (dragPayload.parentId !== payload.parentId) return;
    if (dragPayload.id === payload.id) return;
    e.preventDefault();
    el.classList.add("drag-over");
  });

  el.addEventListener("dragleave", () => {
    el.classList.remove("drag-over");
  });

  el.addEventListener("drop", (e) => {
    e.preventDefault();
    el.classList.remove("drag-over");
    if (!dragPayload || dragPayload.type !== payload.type) return;
    if (dragPayload.parentId !== payload.parentId || dragPayload.id === payload.id) return;
    onDropReorder(dragPayload.type, payload.parentId, dragPayload.id, payload.id);
  });
}
