// Optimistic workspace state store + debounced SQLite autosave
import { invoke, isTauriRuntime } from "./api.js";

export const state = {
  notebooks: [],
  sections: [],
  pages: [],
  settings: {
    theme: localStorage.getItem("notera_theme") || "light",
    language: localStorage.getItem("notera_lang") || "fa",
    last_seen_version: localStorage.getItem("notera_last_seen_version") || "",
  },
  appVersion: "0.1.0",
  activeView: "all", // 'all' | 'favorites' | 'trash' | 'notebook' | 'section' | 'settings'
  activeNotebookId: null,
  activeSectionId: null,
  activePageId: null,
  expandedNotebooks: new Set(),
  expandedSections: new Set(),
  searchQuery: "",
  searchHits: null,
};

let saveTimer = null;

export async function loadInitialWorkspace() {
  if (!isTauriRuntime()) {
    seedBrowserPreview();
    return;
  }
  const snap = await invoke("load_workspace");
  state.notebooks = snap.notebooks;
  state.sections = snap.sections;
  state.pages = snap.pages;
  state.settings = snap.settings;
  state.appVersion = snap.app_version;

  if (state.notebooks[0]) {
    state.expandedNotebooks.add(state.notebooks[0].id);
  }
  if (state.sections[0]) {
    state.expandedSections.add(state.sections[0].id);
  }
}

export function schedulePageAutosave(pageId, title, content, onStateChange) {
  const page = state.pages.find((p) => p.id === pageId);
  if (!page) return;

  // Optimistic UI update
  page.title = title;
  page.content = content;
  page.excerpt = content.replace(/\s+/g, " ").trim().slice(0, 140);
  page.updated_at = new Date().toISOString();

  onStateChange("saving");
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      if (isTauriRuntime()) {
        const updatedAt = await invoke("update_page", { id: pageId, title, content });
        page.updated_at = updatedAt;
      }
      onStateChange("saved");
    } catch (err) {
      console.error("Autosave failed:", err);
      onStateChange("error");
    }
  }, 350);
}

export async function persistSettings() {
  localStorage.setItem("notera_theme", state.settings.theme);
  localStorage.setItem("notera_lang", state.settings.language);
  localStorage.setItem("notera_last_seen_version", state.settings.last_seen_version);
  if (isTauriRuntime()) {
    await invoke("save_settings", { settings: state.settings });
  }
}

function seedBrowserPreview() {
  const now = new Date().toISOString();
  state.notebooks = [
    { id: "nb-1", title: "دانشگاه و جزوه‌ها", color: "#4169E1", position: 0, created_at: now, updated_at: now },
    { id: "nb-2", title: "یادداشت‌های شخصی", color: "#24A89A", position: 1, created_at: now, updated_at: now },
  ];
  state.sections = [
    { id: "sec-1", notebook_id: "nb-1", title: "طراحی الگوریتم", color: "#4169E1", position: 0, created_at: now, updated_at: now },
  ];
  state.pages = [
    {
      id: "pg-1",
      section_id: "sec-1",
      title: "جلسه اول — تحلیل پیچیدگی",
      content: "به Notera خوش آمدید!\n\nBig-O notation describes upper bounds.",
      excerpt: "به Notera خوش آمدید! Big-O notation describes upper bounds.",
      is_favorite: true,
      is_trashed: false,
      position: 0,
      created_at: now,
      updated_at: now,
    },
  ];
  state.expandedNotebooks.add("nb-1");
  state.expandedSections.add("sec-1");
}
