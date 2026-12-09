import { initPlatformEnvironment, isModKey, IS_ANDROID, IS_MOBILE_OS, formatShortcut, haptic } from "./platform.js";
import { invoke, listen, getAppWindow, isTauriRuntime } from "./api.js";
import { loadLanguage, getLang, t, formatNumber } from "./i18n.js";
import { formatDate } from "./jalali.js";
import { detectDirection } from "./bidi.js";
import { attachDraggable } from "./dnd.js";
import { RichEditor } from "./editor.js";
import { hydrateFormulaBlocks, openMathModal } from "./math.js";
import { hydrateCodeRunnerBlocks, createNewCodeRunnerHtml, getSystemRuntimes } from "./coderunner.js";
import { InkAnnotationLayer } from "./ink.js";
import { AudioNotesController } from "./audio.js";
import { state, loadInitialWorkspace, schedulePageAutosave, persistSettings } from "./state.js";

const PALETTE_COLORS = ["#4169E1", "#24A89A", "#9B7BEA", "#E67E22", "#E04F5F"];

const dom = {
  splash: document.getElementById("splash"),
  splashTagline: document.getElementById("splashTagline"),
  titlebar: document.getElementById("titlebar"),
  brandMark: document.getElementById("brandMark"),
  btnWinMin: document.getElementById("btnWinMin"),
  btnWinMax: document.getElementById("btnWinMax"),
  btnWinClose: document.getElementById("btnWinClose"),
  primaryNav: document.getElementById("primaryNav"),
  notebooksTree: document.getElementById("notebooksTree"),
  sidebarTags: document.getElementById("sidebarTags"),
  btnAddNotebook: document.getElementById("btnAddNotebook"),
  btnOpenWhatsNew: document.getElementById("btnOpenWhatsNew"),
  btnOpenSettings: document.getElementById("btnOpenSettings"),
  btnSettingsWhatsNew: document.getElementById("btnSettingsWhatsNew"),
  countAll: document.getElementById("countAll"),
  countFav: document.getElementById("countFav"),
  countTrash: document.getElementById("countTrash"),
  searchInput: document.getElementById("searchInput"),
  btnImportFile: document.getElementById("btnImportFile"),
  btnToggleSidebar: document.getElementById("btnToggleSidebar"),
  appFrame: document.querySelector(".app-frame"),
  btnTemplates: document.getElementById("btnTemplates"),
  btnExportPage: document.getElementById("btnExportPage"),
  btnNewNote: document.getElementById("btnNewNote"),
  btnToggleCards: document.getElementById("btnToggleCards"),
  workspaceBody: document.getElementById("workspaceBody"),
  settingsPane: document.getElementById("settingsPane"),
  viewTitle: document.getElementById("viewTitle"),
  notesGrid: document.getElementById("notesGrid"),
  editorBreadcrumb: document.getElementById("editorBreadcrumb"),
  saveIndicator: document.getElementById("saveIndicator"),
  titlebarSaveBadge: document.getElementById("titlebarSaveBadge"),
  btnFavPage: document.getElementById("btnFavPage"),
  btnTrashPage: document.getElementById("btnTrashPage"),
  editorTitle: document.getElementById("editorTitle"),
  editorMeta: document.getElementById("editorMeta"),
  editorTagChips: document.getElementById("editorTagChips"),
  editorTagInput: document.getElementById("editorTagInput"),
  richToolbar: document.getElementById("richToolbar"),
  editorSurface: document.getElementById("editorSurface"),
  inkToolbar: document.getElementById("inkToolbar"),
  inkCanvas: document.getElementById("inkCanvas"),
  printoutContainer: document.getElementById("printoutContainer"),
  btnPdfPrintout: document.getElementById("btnPdfPrintout"),
  btnToggleInk: document.getElementById("btnToggleInk"),
  btnPrintPreview: document.getElementById("btnPrintPreview"),
  btnRecordAudio: document.getElementById("btnRecordAudio"),
  audioClipsBar: document.getElementById("audioClipsBar"),
  btnInsertMathEq: document.getElementById("btnInsertMathEq"),
  btnInsertCodeRunner: document.getElementById("btnInsertCodeRunner"),
  btnBackupZip: document.getElementById("btnBackupZip"),
  btnRestoreZip: document.getElementById("btnRestoreZip"),
  themeSwitch: document.getElementById("themeSwitch"),
  langSwitch: document.getElementById("langSwitch"),
  btnRebuildIndex: document.getElementById("btnRebuildIndex"),
  indexProgressTrack: document.getElementById("indexProgressTrack"),
  indexProgressFill: document.getElementById("indexProgressFill"),
  settingsVersionLabel: document.getElementById("settingsVersionLabel"),
  updaterStatusText: document.getElementById("updaterStatusText"),
  btnCheckUpdates: document.getElementById("btnCheckUpdates"),
  toastContainer: document.getElementById("toastContainer"),
};

let richEditor = null;
let inkLayer = null;
let audioCtrl = null;

function showToast(message) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = message;
  dom.toastContainer.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

function applyTheme(theme) {
  const safe = theme === "dark" ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", safe);
  dom.brandMark.src =
    safe === "dark"
      ? "./assets/icons/notera-icon-256.png"
      : "./assets/icons/notera-icon-256.png";
  dom.themeSwitch.querySelectorAll("button").forEach((b) => {
    b.classList.toggle("active", b.dataset.themeVal === safe);
  });
}

function syncLangButtons(lang) {
  dom.langSwitch.querySelectorAll("button").forEach((b) => {
    b.classList.toggle("active", b.dataset.langVal === lang);
  });
  dom.searchInput.placeholder = t("search.placeholder");
  dom.editorTitle.placeholder = t("editor.titlePlaceholder");
  dom.editorTagInput.placeholder = t("editor.addTagPlaceholder");
  dom.splashTagline.textContent = t("tagline");
}

initPlatformEnvironment();
if ((IS_MOBILE_OS || window.innerWidth <= 1024) && !document.body.classList.contains("sidebar-collapsed")) {
  document.body.classList.add("sidebar-collapsed");
}
let mobileCtrl = null;

function pickFileViaWebInput(accept = ".txt,.md,.markdown,.html,.htm,.rtf,.docx,.pdf") {
  return new Promise((resolve) => {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = accept;
    inp.onchange = async () => {
      const file = inp.files?.[0];
      if (!file) return resolve(null);
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let bin = "";
      for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
      resolve({ filename: file.name, dataBase64: btoa(bin) });
    };
    inp.click();
  });
}

function setupTitlebar() {
  const win = getAppWindow();
  dom.btnWinMin.addEventListener("click", () => win?.minimize());
  dom.btnWinMax.addEventListener("click", () => win?.toggleMaximize());
  dom.btnWinClose.addEventListener("click", () => win?.close());
  dom.titlebar.addEventListener("dblclick", (e) => {
    if (!e.target.closest(".titlebar-controls") && !e.target.closest(".file-backstage-btn")) win?.toggleMaximize();
  });
}

function renderCounts() {
  const activePages = state.pages.filter((p) => !p.is_trashed);
  dom.countAll.textContent = formatNumber(activePages.length);
  dom.countFav.textContent = formatNumber(activePages.filter((p) => p.is_favorite).length);
  dom.countTrash.textContent = formatNumber(state.pages.filter((p) => p.is_trashed).length);
}

function renderSidebarTags() {
  dom.sidebarTags.innerHTML = "";
  if (!state.tags.length) return;
  const frag = document.createDocumentFragment();
  for (const tagInfo of state.tags) {
    const btn = document.createElement("button");
    btn.className = `sidebar-tag-pill ${state.activeView === "tag" && state.activeTag === tagInfo.name ? "active" : ""}`;
    btn.textContent = `#${tagInfo.name} (${formatNumber(tagInfo.count)})`;
    btn.addEventListener("click", () => {
      state.activePageId = null;
      setView("tag", { tag: tagInfo.name });
    });
    frag.appendChild(btn);
  }
  dom.sidebarTags.appendChild(frag);
}

function renderTree() {
  dom.notebooksTree.innerHTML = "";
  const frag = document.createDocumentFragment();

  for (const nb of state.notebooks) {
    const nbWrap = document.createElement("div");
    nbWrap.className = "tree-node";
    const isExpanded = state.expandedNotebooks.has(nb.id);

    const row = document.createElement("div");
    row.className = `tree-row ${state.activeView === "notebook" && state.activeNotebookId === nb.id ? "active" : ""}`;
    row.innerHTML = `
      <span class="tree-chevron">${isExpanded ? "▾" : "▸"}</span>
      <span class="color-dot" style="background:${nb.color}"></span>
      <span class="nav-label">${escapeHtml(nb.title)}</span>
      <span class="tree-actions">
        <button class="tree-action-btn" data-act="add-sec" title="${t("actions.newSection")}">+</button>
        <button class="tree-action-btn" data-act="rename-nb" title="${t("actions.rename")}">✎</button>
        <button class="tree-action-btn danger" data-act="del-nb" title="${t("actions.delete")}">×</button>
      </span>
    `;

    attachDraggable(row, { type: "notebook", parentId: "root", id: nb.id }, handleReorder);

    row.addEventListener("click", (e) => {
      const act = e.target.closest("[data-act]")?.dataset.act;
      if (act === "add-sec") return handleCreateSection(nb.id);
      if (act === "rename-nb") return handleRenameNotebook(nb);
      if (act === "del-nb") return handleDeleteNotebook(nb.id);

      if (state.expandedNotebooks.has(nb.id)) state.expandedNotebooks.delete(nb.id);
      else state.expandedNotebooks.add(nb.id);
      setView("notebook", { notebookId: nb.id });
    });

    nbWrap.appendChild(row);

    if (isExpanded) {
      const secWrap = document.createElement("div");
      secWrap.className = "tree-children";
      const nbSections = state.sections.filter((s) => s.notebook_id === nb.id);

      for (const sec of nbSections) {
        const secExpanded = state.expandedSections.has(sec.id);
        const secRow = document.createElement("div");
        secRow.className = `tree-row ${state.activeView === "section" && state.activeSectionId === sec.id ? "active" : ""}`;
        secRow.innerHTML = `
          <span class="tree-chevron">${secExpanded ? "▾" : "▸"}</span>
          <span class="color-dot" style="background:${sec.color}"></span>
          <span class="nav-label">${sec.is_locked ? "🔒 " : ""}${escapeHtml(sec.title)}</span>
          <span class="tree-actions">
            <button class="tree-action-btn" data-act="toggle-lock" title="Lock / Unlock">${sec.is_locked ? "🔓" : "🔒"}</button>
            <button class="tree-action-btn" data-act="add-page" title="${t("actions.newPage")}">+</button>
            <button class="tree-action-btn" data-act="rename-sec" title="${t("actions.rename")}">✎</button>
            <button class="tree-action-btn danger" data-act="del-sec" title="${t("actions.delete")}">×</button>
          </span>
        `;

        attachDraggable(secRow, { type: "section", parentId: nb.id, id: sec.id }, handleReorder);

        secRow.addEventListener("click", (e) => {
          const act = e.target.closest("[data-act]")?.dataset.act;
          if (act === "toggle-lock") return handleToggleSectionLock(sec);
          if (act === "add-page") return handleCreatePage({ sectionId: sec.id });
          if (act === "rename-sec") return handleRenameSection(sec);
          if (act === "del-sec") return handleDeleteSection(sec.id);

          if (state.expandedSections.has(sec.id)) state.expandedSections.delete(sec.id);
          else state.expandedSections.add(sec.id);
          setView("section", { notebookId: nb.id, sectionId: sec.id });
        });

        secWrap.appendChild(secRow);

        if (secExpanded) {
          const pagesWrap = document.createElement("div");
          pagesWrap.className = "tree-children";
          const secPages = state.pages.filter((p) => p.section_id === sec.id && !p.is_trashed);

          for (const page of secPages) {
            const pRow = document.createElement("div");
            pRow.className = `tree-row ${state.activePageId === page.id ? "active" : ""}`;
            pRow.innerHTML = `<span class="nav-label">📄 ${escapeHtml(page.title)}</span>`;
            attachDraggable(pRow, { type: "page", parentId: sec.id, id: page.id }, handleReorder);
            pRow.addEventListener("click", () => openPage(page.id));
            pagesWrap.appendChild(pRow);
          }
          secWrap.appendChild(pagesWrap);
        }
      }
      nbWrap.appendChild(secWrap);
    }

    frag.appendChild(nbWrap);
  }

  dom.notebooksTree.appendChild(frag);
}

function getVisiblePages() {
  if (state.searchHits) {
    const map = new Map(state.searchHits.map((h) => [h.page_id, h.snippet]));
    return state.pages
      .filter((p) => map.has(p.id) && !p.is_trashed)
      .map((p) => ({ ...p, _snippet: map.get(p.id) }));
  }
  if (state.activeView === "trash") return state.pages.filter((p) => p.is_trashed);
  if (state.activeView === "favorites") return state.pages.filter((p) => !p.is_trashed && p.is_favorite);
  if (state.activeView === "tag") {
    return state.pages.filter((p) => !p.is_trashed && (p.tags || []).includes(state.activeTag));
  }
  if (state.activeView === "section") {
    return state.pages.filter((p) => !p.is_trashed && p.section_id === state.activeSectionId);
  }
  if (state.activeView === "notebook") {
    const secIds = new Set(
      state.sections.filter((s) => s.notebook_id === state.activeNotebookId).map((s) => s.id)
    );
    return state.pages.filter((p) => !p.is_trashed && secIds.has(p.section_id));
  }
  return state.pages.filter((p) => !p.is_trashed);
}

function renderCards() {
  const pages = getVisiblePages();
  const lang = getLang();

  if (state.activeView === "all") dom.viewTitle.textContent = t("nav.allNotes");
  else if (state.activeView === "favorites") dom.viewTitle.textContent = t("nav.favorites");
  else if (state.activeView === "trash") dom.viewTitle.textContent = t("nav.trash");
  else if (state.activeView === "tag") dom.viewTitle.textContent = `#${state.activeTag}`;
  else if (state.activeView === "notebook") {
    dom.viewTitle.textContent =
      state.notebooks.find((n) => n.id === state.activeNotebookId)?.title || t("nav.notebooks");
  } else if (state.activeView === "section") {
    dom.viewTitle.textContent =
      state.sections.find((s) => s.id === state.activeSectionId)?.title || t("nav.allNotes");
  }

  if (!pages.length) {
    dom.notesGrid.innerHTML = `<div class="empty-state">${t("search.noResults")}</div>`;
    return;
  }

  dom.notesGrid.innerHTML = "";
  const frag = document.createDocumentFragment();
  for (const page of pages) {
    const sec = state.sections.find((s) => s.id === page.section_id);
    const nb = sec ? state.notebooks.find((n) => n.id === sec.notebook_id) : null;
    const card = document.createElement("article");
    card.className = `note-card ${state.activePageId === page.id ? "active" : ""}`;
    const excerptHtml = page._snippet
      ? sanitizeSnippet(page._snippet)
      : escapeHtml(page.excerpt || "...");
    const tagBadges = (page.tags || [])
      .slice(0, 3)
      .map((tg) => `<span class="note-pill">#${escapeHtml(tg)}</span>`)
      .join(" ");

    card.innerHTML = `
      <div class="note-card-top">
        <h2 class="note-card-title" dir="${detectDirection(page.title, lang === "fa" ? "rtl" : "ltr")}">${escapeHtml(page.title)}</h2>
        <span>${page.is_favorite ? "★" : ""}</span>
      </div>
      <p class="note-card-excerpt" dir="${detectDirection(page.excerpt, lang === "fa" ? "rtl" : "ltr")}">${excerptHtml}</p>
      ${tagBadges ? `<div style="display:flex;flex-wrap:wrap;gap:4px;">${tagBadges}</div>` : ""}
      <div class="note-card-meta">
        <span>🕒 ${formatDate(page.updated_at, lang)}</span>
        ${nb ? `<span class="note-pill"><span class="color-dot" style="background:${nb.color}"></span>${escapeHtml(nb.title)}</span>` : ""}
      </div>
    `;
    card.addEventListener("click", () => openPage(page.id));
    frag.appendChild(card);
  }
  dom.notesGrid.appendChild(frag);
}

function renderEditorTags(page) {
  dom.editorTagChips.innerHTML = "";
  for (const tag of page.tags || []) {
    const chip = document.createElement("span");
    chip.className = "tag-chip";
    chip.innerHTML = `#${escapeHtml(tag)} <button aria-label="Remove">&times;</button>`;
    chip.querySelector("button").addEventListener("click", () => {
      const next = (page.tags || []).filter((tName) => tName !== tag);
      updatePageTags(page, next);
    });
    dom.editorTagChips.appendChild(chip);
  }
}

async function updatePageTags(page, nextTags) {
  page.tags = nextTags;
  renderEditorTags(page);
  if (isTauriRuntime()) {
    state.tags = await invoke("set_page_tags", { pageId: page.id, tags: nextTags });
  } else {
    const counts = new Map();
    for (const p of state.pages.filter((x) => !x.is_trashed)) {
      for (const tg of p.tags || []) counts.set(tg, (counts.get(tg) || 0) + 1);
    }
    state.tags = [...counts.entries()].map(([name, count]) => ({ name, count }));
  }
  renderSidebarTags();
  renderCards();
  showToast(t("toasts.tagUpdated"));
}

let loadedPageId = null;

function renderEditor() {
  const page = state.pages.find((p) => p.id === state.activePageId);
  if (!page) {
    loadedPageId = null;
    dom.workspaceBody.classList.remove("mode-editor");
    dom.workspaceBody.classList.add("mode-cards");
    dom.btnToggleCards.classList.add("hidden");
    return;
  }

  dom.workspaceBody.classList.remove("mode-cards");
  dom.workspaceBody.classList.add("mode-editor");
  dom.btnToggleCards.classList.remove("hidden");

  const sec = state.sections.find((s) => s.id === page.section_id);
  const nb = sec ? state.notebooks.find((n) => n.id === sec.notebook_id) : null;
  dom.editorBreadcrumb.textContent = [nb?.title, sec?.title].filter(Boolean).join(" / ");
  dom.editorMeta.textContent = formatDate(page.updated_at, getLang());
  dom.btnFavPage.textContent = page.is_favorite ? "★" : "☆";
  dom.btnTrashPage.textContent = page.is_trashed ? t("actions.restore") : "🗑";
  renderEditorTags(page);

  if (loadedPageId !== page.id) {
    loadedPageId = page.id;
    dom.editorTitle.value = page.title;
    dom.editorTitle.dir = detectDirection(page.title, getLang() === "fa" ? "rtl" : "ltr");
    richEditor.load(page.content_html, page.content);
    inkLayer?.load(page.ink_json || "", page.printout_json || "");
    audioCtrl?.load(page.audio_json || "");
  }
}

function setView(view, opts = {}) {
  state.activeView = view;
  if (opts.notebookId !== undefined) state.activeNotebookId = opts.notebookId;
  if (opts.sectionId !== undefined) state.activeSectionId = opts.sectionId;
  if (opts.tag !== undefined) state.activeTag = opts.tag;

  const isSettings = view === "settings";
  dom.workspaceBody.classList.toggle("hidden", isSettings);
  dom.settingsPane.classList.toggle("hidden", !isSettings);

  document.querySelectorAll(".sidebar .nav-item[data-view]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.view === view);
  });

  renderAll();
}

function openPage(pageId) {
  mobileCtrl?.openMobileEditor();
  state.activePageId = pageId;
  if (state.activeView === "settings") {
    state.activeView = "all";
    dom.workspaceBody.classList.remove("hidden");
    dom.settingsPane.classList.add("hidden");
  }
  renderAll();
}

function renderAll() {
  renderCounts();
  renderSidebarTags();
  renderTree();
  renderCards();
  renderEditor();
}

async function handleCreateNotebook() {
  const title = window.prompt(t("prompts.notebookName"));
  if (!title || !title.trim()) return;
  const color = PALETTE_COLORS[state.notebooks.length % PALETTE_COLORS.length];
  const nb = isTauriRuntime()
    ? await invoke("create_notebook", { title: title.trim(), color })
    : { id: crypto.randomUUID(), title: title.trim(), color, position: state.notebooks.length, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
  state.notebooks.push(nb);
  state.expandedNotebooks.add(nb.id);
  showToast(t("toasts.notebookCreated"));
  renderAll();
}

async function handleRenameNotebook(nb) {
  const title = window.prompt(t("prompts.renameItem"), nb.title);
  if (!title || !title.trim()) return;
  nb.title = title.trim();
  if (isTauriRuntime()) await invoke("rename_notebook", { id: nb.id, title: nb.title, color: nb.color });
  renderAll();
}

async function handleDeleteNotebook(id) {
  if (!window.confirm(t("prompts.confirmDelete"))) return;
  const removedSecIds = new Set(state.sections.filter((s) => s.notebook_id === id).map((s) => s.id));
  state.notebooks = state.notebooks.filter((n) => n.id !== id);
  state.sections = state.sections.filter((s) => s.notebook_id !== id);
  state.pages = state.pages.filter((p) => !removedSecIds.has(p.section_id));
  if (isTauriRuntime()) await invoke("delete_notebook", { id });
  showToast(t("toasts.deleted"));
  renderAll();
}

async function handleToggleSectionLock(sec) {
  if (!isTauriRuntime()) return;
  const lang = getLang();
  const promptMsg = sec.is_locked
    ? (lang === "fa" ? "رمز عبور را برای باز کردن قفل این بخش وارد کنید:" : "Enter password to unlock this section:")
    : (lang === "fa" ? "یک رمز عبور (حداقل ۴ کاراکتر) برای رمزنگاری AES-256 این بخش وارد کنید:" : "Set a password (min 4 chars) to AES-256 encrypt this section:");
  const password = window.prompt(promptMsg);
  if (!password) return;
  try {
    const cmd = sec.is_locked ? "unlock_section" : "lock_section";
    const snap = await invoke(cmd, { sectionId: sec.id, password });
    state.notebooks = snap.notebooks;
    state.sections = snap.sections;
    state.pages = snap.pages;
    state.tags = snap.tags || [];
    loadedPageId = null;
    showToast(sec.is_locked ? (lang === "fa" ? "قفل بخش باز شد" : "Section unlocked") : (lang === "fa" ? "بخش با AES-256 قفل شد" : "Section encrypted & locked"));
    renderAll();
  } catch (err) {
    showToast(String(err));
  }
}

async function handleCreateSection(notebookId) {
  const title = window.prompt(t("prompts.sectionName"));
  if (!title || !title.trim()) return;
  const color = PALETTE_COLORS[(state.sections.length + 1) % PALETTE_COLORS.length];
  const sec = isTauriRuntime()
    ? await invoke("create_section", { notebookId, title: title.trim(), color })
    : { id: crypto.randomUUID(), notebook_id: notebookId, title: title.trim(), color, position: state.sections.length, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
  state.sections.push(sec);
  state.expandedNotebooks.add(notebookId);
  state.expandedSections.add(sec.id);
  showToast(t("toasts.sectionCreated"));
  renderAll();
}

async function handleRenameSection(sec) {
  const title = window.prompt(t("prompts.renameItem"), sec.title);
  if (!title || !title.trim()) return;
  sec.title = title.trim();
  if (isTauriRuntime()) await invoke("rename_section", { id: sec.id, title: sec.title });
  renderAll();
}

async function handleDeleteSection(id) {
  if (!window.confirm(t("prompts.confirmDelete"))) return;
  state.sections = state.sections.filter((s) => s.id !== id);
  state.pages = state.pages.filter((p) => p.section_id !== id);
  if (isTauriRuntime()) await invoke("delete_section", { id });
  showToast(t("toasts.deleted"));
  renderAll();
}

async function handleCreatePage({ sectionId, title, html, tags } = {}) {
  let targetSecId = sectionId || state.activeSectionId || state.sections[0]?.id;
  if (!targetSecId) {
    if (!state.notebooks[0]) {
      const nb = isTauriRuntime()
        ? await invoke("create_notebook", { title: "General", color: "#4169E1" })
        : { id: crypto.randomUUID(), title: "General", color: "#4169E1", position: 0, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
      state.notebooks.push(nb);
    }
    const sec = isTauriRuntime()
      ? await invoke("create_section", { notebookId: state.notebooks[0].id, title: "Notes", color: "#24A89A" })
      : { id: crypto.randomUUID(), notebook_id: state.notebooks[0].id, title: "Notes", color: "#24A89A", position: 0, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
    state.sections.push(sec);
    targetSecId = sec.id;
  }

  const finalTitle = title || (getLang() === "fa" ? "جزوه جدید" : "Untitled Note");
  const finalHtml = html || `<p dir="${getLang() === "fa" ? "rtl" : "ltr"}"></p>`;
  const plainText = stripHtml(finalHtml);

  const page = isTauriRuntime()
    ? await invoke("create_page", { sectionId: targetSecId, title: finalTitle, content: plainText, contentHtml: finalHtml })
    : {
        id: crypto.randomUUID(),
        section_id: targetSecId,
        title: finalTitle,
        content: plainText,
        content_html: finalHtml,
        excerpt: plainText.slice(0, 140),
        tags: [],
        is_favorite: false,
        is_trashed: false,
        position: state.pages.length,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
  state.pages.push(page);
  state.expandedSections.add(targetSecId);
  if (tags?.length) {
    await updatePageTags(page, tags);
  }
  showToast(t("toasts.pageCreated"));
  openPage(page.id);
  dom.editorTitle.focus();
  dom.editorTitle.select();
}

async function handleReorder(type, parentId, draggedId, targetId) {
  const moveInList = (arr) => {
    const from = arr.findIndex((x) => x.id === draggedId);
    const to = arr.findIndex((x) => x.id === targetId);
    if (from === -1 || to === -1) return arr;
    const [item] = arr.splice(from, 1);
    arr.splice(to, 0, item);
    return arr;
  };

  if (type === "notebook") {
    moveInList(state.notebooks);
    if (isTauriRuntime()) await invoke("reorder_notebooks", { orderedIds: state.notebooks.map((n) => n.id) });
  } else if (type === "section") {
    const subset = state.sections.filter((s) => s.notebook_id === parentId);
    moveInList(subset);
    state.sections = [...state.sections.filter((s) => s.notebook_id !== parentId), ...subset];
    if (isTauriRuntime()) await invoke("reorder_sections", { notebookId: parentId, orderedIds: subset.map((s) => s.id) });
  } else if (type === "page") {
    const subset = state.pages.filter((p) => p.section_id === parentId && !p.is_trashed);
    moveInList(subset);
    state.pages = [...state.pages.filter((p) => p.section_id !== parentId || p.is_trashed), ...subset];
    if (isTauriRuntime()) await invoke("reorder_pages", { sectionId: parentId, orderedIds: subset.map((p) => p.id) });
  }
  showToast(t("toasts.reordered"));
  renderAll();
}

async function openTemplates() {
  const mod = await import("./templates.js");
  mod.openTemplateModal((tpl, lang) => {
    handleCreatePage({
      title: tpl.title[lang],
      html: tpl.html[lang],
      tags: tpl.tags[lang],
    });
  });
}

async function openWhatsNew() {
  const mod = await import("./changelog.js");
  mod.openChangelogModal({ version: state.appVersion });
}

async function openPalette() {
  const mod = await import("./palette.js");
  mod.openCommandPalette({
    pages: state.pages,
    actions: [
      { id: "new-note", label: `+ ${t("actions.newNote")}`, hint: "Ctrl+N" },
      { id: "templates", label: t("actions.templates"), hint: "" },
      { id: "toggle-theme", label: t("settings.theme"), hint: state.settings.theme },
      { id: "open-settings", label: t("nav.settings"), hint: "" },
      { id: "whats-new", label: t("nav.whatsNew"), hint: `v${state.appVersion}` },
    ],
    onSelectPage: (id) => openPage(id),
    onRunAction: (actionId) => {
      if (actionId === "new-note") handleCreatePage();
      else if (actionId === "templates") openTemplates();
      else if (actionId === "toggle-theme") {
        state.settings.theme = state.settings.theme === "dark" ? "light" : "dark";
        applyTheme(state.settings.theme);
        persistSettings();
      } else if (actionId === "open-settings") setView("settings");
      else if (actionId === "whats-new") openWhatsNew();
    },
  });
}

function stripHtml(html) {
  const div = document.createElement("div");
  div.innerHTML = html || "";
  return (div.textContent || "").trim();
}

function sanitizeSnippet(raw) {
  const escaped = escapeHtml(raw);
  return escaped.replaceAll("&lt;mark&gt;", "<mark>").replaceAll("&lt;/mark&gt;", "</mark>");
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function onAutosaveStatus(status) {
  const text = status === "saving" ? t("editor.saving") : t("editor.saved");
  dom.saveIndicator.textContent = text;
  dom.saveIndicator.classList.toggle("saving", status === "saving");
  dom.titlebarSaveBadge.textContent = text;
  dom.titlebarSaveBadge.classList.remove("hidden");
  renderCards();
  renderTree();
}

async function init() {
  setupTitlebar();
  applyTheme(state.settings.theme);
  await loadLanguage(state.settings.language);
  syncLangButtons(state.settings.language);

  audioCtrl = new AudioNotesController(dom.audioClipsBar, dom.btnRecordAudio, async (audioJson) => {
    if (!state.activePageId) return;
    const pg = state.pages.find((p) => p.id === state.activePageId);
    if (pg) pg.audio_json = audioJson;
    if (isTauriRuntime()) {
      await invoke("save_page_audio", { pageId: state.activePageId, audioJson });
    }
    onAutosaveStatus("saved");
  });

  inkLayer = new InkAnnotationLayer(dom.inkCanvas, dom.inkToolbar, dom.printoutContainer, async (inkJson, printoutJson) => {
    if (!state.activePageId) return;
    const pg = state.pages.find((p) => p.id === state.activePageId);
    if (pg) {
      pg.ink_json = inkJson;
      pg.printout_json = printoutJson;
    }
    if (isTauriRuntime()) {
      await invoke("save_page_annotations", { pageId: state.activePageId, inkJson, printoutJson });
    }
    onAutosaveStatus("saved");
  });

  const hydrateInteractiveBlocks = () => {
    const onBlockMutate = () => {
      richEditor?.pushHistorySnapshot();
      richEditor?.emitChange();
    };
    hydrateFormulaBlocks(dom.editorSurface, onBlockMutate);
    hydrateCodeRunnerBlocks(dom.editorSurface, onBlockMutate, showToast);
  };

  richEditor = new RichEditor(
    dom.editorSurface,
    dom.richToolbar,
    ({ html, text }) => {
      if (!state.activePageId) return;
      schedulePageAutosave(state.activePageId, dom.editorTitle.value, text, html, onAutosaveStatus);
    },
    hydrateInteractiveBlocks
  );
  // Pre-warm system language scan silently on startup
  getSystemRuntimes(false).catch(() => {});

  await loadInitialWorkspace();
  applyTheme(state.settings.theme);
  await loadLanguage(state.settings.language);
  syncLangButtons(state.settings.language);

  dom.settingsVersionLabel.textContent = `v${formatNumber(state.appVersion)}`;
  renderAll();
  requestAnimationFrame(() => dom.splash.classList.add("hidden"));

  if (state.settings.last_seen_version !== state.appVersion) {
    state.settings.last_seen_version = state.appVersion;
    persistSettings();
    openWhatsNew();
  }

  if (isTauriRuntime()) {
    try {
      const status = await invoke("get_updater_status");
      dom.updaterStatusText.textContent = status.configured
        ? t("settings.upToDate")
        : t("settings.updaterNotConfigured");
    } catch {
      dom.updaterStatusText.textContent = t("settings.updaterNotConfigured");
    }
  }

  dom.primaryNav.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activePageId = null;
      setView(btn.dataset.view);
    });
  });

  dom.btnOpenSettings.addEventListener("click", () => setView("settings"));
  dom.btnOpenWhatsNew.addEventListener("click", openWhatsNew);
  dom.btnSettingsWhatsNew.addEventListener("click", openWhatsNew);
  dom.btnAddNotebook.addEventListener("click", handleCreateNotebook);
  dom.btnNewNote.addEventListener("click", () => handleCreatePage());
  dom.btnToggleSidebar.addEventListener("click", () => {
    dom.appFrame.classList.toggle("sidebar-collapsed");
    inkLayer?.resizeAndRedraw();
  });
  dom.btnTemplates.addEventListener("click", openTemplates);
  dom.btnImportFile.addEventListener("click", async () => {
    const secId = state.activeSectionId || state.sections[0]?.id;
    if (!secId || !isTauriRuntime()) return;
    try {
      let page = null;
      if (IS_ANDROID) {
        const picked = await pickFileViaWebInput();
        if (picked) {
          page = await invoke("import_file_bytes", {
            sectionId: secId,
            filename: picked.filename,
            dataBase64: picked.dataBase64,
          });
        }
      } else {
        page = await invoke("import_file_dialog", { sectionId: secId });
      }
      if (page) {
        state.pages.push(page);
        state.expandedSections.add(secId);
        showToast(getLang() === "fa" ? "فایل با موفقیت وارد شد" : "Document imported");
        openPage(page.id);
      }
    } catch (err) {
      showToast(String(err));
    }
  });
  dom.btnToggleInk.addEventListener("click", () => {
    inkLayer.setActive(!inkLayer.active);
    dom.btnToggleInk.classList.toggle("active", inkLayer.active);
  });
  dom.btnPdfPrintout.addEventListener("click", async () => {
    if (!state.activePageId || !isTauriRuntime()) return;
    try {
      const payload = await invoke("pick_pdf_printout_dialog");
      if (payload) {
        inkLayer.setPrintout(payload);
        inkLayer.setActive(true);
        showToast(getLang() === "fa" ? `پس‌زمینه PDF اضافه شد (${payload.page_count} صفحه)` : `PDF printout attached (${payload.page_count} pages)`);
      }
    } catch (err) {
      showToast(String(err));
    }
  });
  const openNoteraBackstage = async (initialTab = "home", { toggle = false } = {}) => {
    try {
      const mod = await import("./backstage.js");
      if (toggle && mod.isFileBackstageOpen()) {
        mod.closeFileBackstage();
        return;
      }
      await mod.openFileBackstage({
        initialTab,
        inkCanvas: dom.inkCanvas,
        onSelectPage: (pageId) => {
          openPage(pageId);
        },
        onNewNote: () => {
          void handleCreatePage();
        },
        onNewFromTemplate: async (tplId) => {
          const tmod = await import("./templates.js");
          const tpl = (tmod.PAGE_TEMPLATES || []).find((x) => x.id === tplId);
          if (!tpl) return;
          const l = getLang() === "fa" ? "fa" : "en";
          await handleCreatePage({
            title: tpl.title?.[l] || tpl.name?.[l] || "Untitled",
            html: tpl.html?.[l] || "",
            tags: tpl.tags?.[l] || [],
          });
        },
        onImportFile: () => dom.btnImportFile?.click(),
        onAttachPdfPrintout: () => dom.btnPdfPrintout?.click(),
        onBackupZip: () => dom.btnBackupZip?.click(),
        onRestoreZip: () => dom.btnRestoreZip?.click(),
        onOpenSettings: () => {
          document.getElementById("btnOpenSettings")?.click();
        },
        showToast,
      });
    } catch (err) {
      console.error("Backstage failed:", err);
      showToast(`Backstage error: ${String(err)}`);
    }
  };

  const btnFileBackstage = document.getElementById("btnOpenFileBackstage");
  if (btnFileBackstage) {
    const syncFileBtnLabel = () => {
      btnFileBackstage.textContent = getLang() === "fa" ? "فایل" : "File";
    };
    syncFileBtnLabel();
    btnFileBackstage.addEventListener("click", (e) => {
      e.stopPropagation();
      syncFileBtnLabel();
      void openNoteraBackstage("home", { toggle: true });
    });
  }

  dom.btnPrintPreview.addEventListener("click", () => {
    void openNoteraBackstage("print");
  });

  // Capture-phase Ctrl+P (works in both English and Persian keyboard layouts via e.code === "KeyP")
  window.addEventListener(
    "keydown",
    (e) => {
      if (isModKey(e) && !e.altKey && (e.code === "KeyP" || e.key.toLowerCase() === "p")) {
        e.preventDefault();
        e.stopPropagation();
        void openNoteraBackstage("print");
      }
    },
    { capture: true }
  );
  dom.btnExportPage.addEventListener("click", async () => {
    if (!state.activePageId) return;
    const mod = await import("./io_ui.js");
    mod.openExportModal(state.activePageId, showToast);
  });
  await listen("tauri://drag-drop", async (event) => {
    const paths = event.payload?.paths || [];
    const secId = state.activeSectionId || state.sections[0]?.id;
    if (!secId || !paths.length) return;
    for (const p of paths) {
      if (/\.(txt|md|markdown|html|htm|rtf|docx|pdf)$/i.test(p)) {
        try {
          const page = await invoke("import_file_path", { sectionId: secId, path: p });
          state.pages.push(page);
          showToast(getLang() === "fa" ? `فایل وارد شد: ${page.title}` : `Imported: ${page.title}`);
          openPage(page.id);
        } catch (err) {
          showToast(String(err));
        }
      }
    }
  });
  dom.btnToggleCards.addEventListener("click", () => {
    state.activePageId = null;
    renderAll();
  });

  dom.editorTitle.addEventListener("input", () => {
    if (!state.activePageId) return;
    dom.editorTitle.dir = detectDirection(dom.editorTitle.value, getLang() === "fa" ? "rtl" : "ltr");
    schedulePageAutosave(
      state.activePageId,
      dom.editorTitle.value,
      richEditor.getPlainText(),
      richEditor.getHtml(),
      onAutosaveStatus
    );
  });

  dom.editorTagInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      const raw = dom.editorTagInput.value.replaceAll(",", "").trim().replace(/^#/, "");
      dom.editorTagInput.value = "";
      if (!raw || !state.activePageId) return;
      const page = state.pages.find((p) => p.id === state.activePageId);
      if (!page) return;
      const existing = page.tags || [];
      if (!existing.includes(raw)) {
        updatePageTags(page, [...existing, raw]);
      }
    }
  });

  dom.btnFavPage.addEventListener("click", async () => {
    const page = state.pages.find((p) => p.id === state.activePageId);
    if (!page) return;
    page.is_favorite = !page.is_favorite;
    if (isTauriRuntime()) await invoke("toggle_favorite", { id: page.id, isFavorite: page.is_favorite });
    renderAll();
  });

  dom.btnTrashPage.addEventListener("click", async () => {
    const page = state.pages.find((p) => p.id === state.activePageId);
    if (!page) return;
    page.is_trashed = !page.is_trashed;
    if (isTauriRuntime()) await invoke("set_trashed", { id: page.id, isTrashed: page.is_trashed });
    showToast(page.is_trashed ? t("toasts.movedToTrash") : t("toasts.restored"));
    state.activePageId = null;
    renderAll();
  });

  // Live instant FTS5 search
  let searchDebounce = null;
  dom.searchInput.addEventListener("input", () => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(async () => {
      const q = dom.searchInput.value.trim();
      state.searchQuery = q;
      if (!q) {
        state.searchHits = null;
      } else if (isTauriRuntime()) {
        state.searchHits = await invoke("search_pages", {
          query: q,
          tag: state.activeView === "tag" ? state.activeTag : null,
        });
      } else {
        state.searchHits = state.pages
          .filter((p) => p.title.toLowerCase().includes(q.toLowerCase()) || p.content.toLowerCase().includes(q.toLowerCase()))
          .map((p) => ({ page_id: p.id, snippet: p.excerpt }));
      }
      renderCards();
    }, 120);
  });

  dom.themeSwitch.querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", async () => {
      state.settings.theme = btn.dataset.themeVal;
      applyTheme(state.settings.theme);
      await persistSettings();
    });
  });

  dom.langSwitch.querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", async () => {
      state.settings.language = btn.dataset.langVal;
      await loadLanguage(state.settings.language);
      syncLangButtons(state.settings.language);
      await persistSettings();
      renderAll();
    });
  });

  await listen("notera://index-progress", (event) => {
    const { indexed, total, done } = event.payload || {};
    dom.indexProgressTrack.classList.remove("hidden");
    const pct = total > 0 ? Math.round((indexed / total) * 100) : 100;
    dom.indexProgressFill.style.width = `${pct}%`;
    if (done) {
      setTimeout(() => dom.indexProgressTrack.classList.add("hidden"), 700);
      showToast(t("toasts.indexRebuilt"));
    }
  });

  dom.btnRebuildIndex.addEventListener("click", async () => {
    if (isTauriRuntime()) await invoke("rebuild_search_index");
    else showToast(t("toasts.indexRebuilt"));
  });

  const openFormulaStudio = () => {
    openMathModal((eqHtml) => {
      dom.editorSurface.focus();
      richEditor.insertHtml(eqHtml);
      richEditor.pushHistorySnapshot();
      richEditor.emitChange();
    });
  };

  const insertCodeRunnerBox = async () => {
    const html = await createNewCodeRunnerHtml();
    dom.editorSurface.focus();
    richEditor.insertHtml(html);
    richEditor.pushHistorySnapshot();
    richEditor.emitChange();
  };

  dom.btnInsertMathEq.addEventListener("click", openFormulaStudio);
  dom.btnInsertCodeRunner?.addEventListener("click", insertCodeRunnerBox);

  window.addEventListener("keydown", (e) => {
    if (!(e.ctrlKey || e.metaKey) || !e.shiftKey || !state.activePageId) return;
    if (e.code === "KeyM") {
      e.preventDefault();
      openFormulaStudio();
    } else if (e.code === "KeyK") {
      e.preventDefault();
      insertCodeRunnerBox();
    }
  });

  dom.btnBackupZip.addEventListener("click", async () => {
    if (!isTauriRuntime()) return;
    try {
      const saved = await invoke("backup_workspace_zip");
      if (saved) showToast(getLang() === "fa" ? "فایل بکاپ ZIP ذخیره شد" : "Workspace backup ZIP saved");
    } catch (err) {
      showToast(String(err));
    }
  });

  dom.btnRestoreZip.addEventListener("click", async () => {
    if (!isTauriRuntime()) return;
    if (!window.confirm(getLang() === "fa" ? "دیتابیس فعلی با فایل بکاپ جایگزین شود؟" : "Replace current workspace with backup archive?")) return;
    try {
      const snap = await invoke("restore_workspace_zip");
      if (snap) {
        state.notebooks = snap.notebooks;
        state.sections = snap.sections;
        state.pages = snap.pages;
        state.tags = snap.tags || [];
        state.activePageId = null;
        loadedPageId = null;
        showToast(getLang() === "fa" ? "بکاپ با موفقیت بازیابی شد" : "Backup restored successfully");
        renderAll();
      }
    } catch (err) {
      showToast(String(err));
    }
  });

  dom.btnCheckUpdates.addEventListener("click", async () => {
    const mod = await import("./updater.js");
    await mod.openUpdaterFlow(showToast);
  });

  // Lazy-load Material 3 mobile/tablet experience (bottom nav, FAB, swipe gestures, keyboard toolbar)
  if (IS_MOBILE_OS || window.innerWidth <= 1024) {
    void import("./mobile_ui.js").then(({ initMobileExperience }) => {
      mobileCtrl = initMobileExperience({
        onSelectView: (v) => {
          state.activePageId = null;
          setView(v);
        },
        onNewNote: () => void handleCreatePage(),
        onOpenSearch: () => {
          dom.searchInput?.focus();
          openPalette();
        },
        onOpenSettings: () => document.getElementById("btnOpenSettings")?.click(),
        onCloseEditor: () => {
          state.activePageId = null;
          renderAll();
        },
        onSwipeTrash: async (pageId) => {
          await invoke("set_trashed", { id: pageId, trashed: true });
          await loadInitialWorkspace();
          renderAll();
          showToast(getLang() === "fa" ? "به سطل زباله منتقل شد" : "Moved to Trash");
        },
        onSwipeFavorite: async (pageId) => {
          await invoke("toggle_favorite", { id: pageId });
          await loadInitialWorkspace();
          renderAll();
        },
        onShareActiveNote: () => {
          const pg = state.pages.find((p) => p.id === state.activePageId);
          void mobileCtrl?.shareNote(pg);
        },
        onFormatCommand: (cmd) => {
          if (cmd === "bold") document.execCommand("bold");
          else if (cmd === "italic") document.execCommand("italic");
          else if (cmd === "underline") document.execCommand("underline");
          else if (cmd === "h2") document.execCommand("formatBlock", false, "H2");
          else if (cmd === "ul") document.execCommand("insertUnorderedList");
          else if (cmd === "checklist") document.getElementById("btnInsertChecklist")?.click();
        },
        onToggleInk: () => document.getElementById("btnToggleInk")?.click(),
      });
    });
  }

  window.addEventListener("keydown", (e) => {
    if (isModKey(e) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      openPalette();

    } else if (isModKey(e) && e.key === "\\") {
      e.preventDefault();
      dom.btnToggleSidebar.click();
    } else if (isModKey(e) && e.key.toLowerCase() === "n") {
      e.preventDefault();
      handleCreatePage();
    }
  });
}

init();
