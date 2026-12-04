// Optimistic workspace state store + debounced SQLite autosave (Phase 2: rich HTML + tags)
import { invoke, isTauriRuntime } from "./api.js";

export const state = {
  notebooks: [],
  sections: [],
  pages: [],
  tags: [],
  settings: {
    theme: localStorage.getItem("notera_theme") || "light",
    language: localStorage.getItem("notera_lang") || "fa",
    last_seen_version: localStorage.getItem("notera_last_seen_version") || "",
  },
  appVersion: "0.8.0",
  activeView: "all", // 'all' | 'favorites' | 'trash' | 'notebook' | 'section' | 'tag' | 'settings'
  activeNotebookId: null,
  activeSectionId: null,
  activeTag: null,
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
  state.tags = snap.tags || [];
  state.settings = snap.settings;
  state.appVersion = snap.app_version;

  if (state.notebooks[0]) state.expandedNotebooks.add(state.notebooks[0].id);
  if (state.sections[0]) state.expandedSections.add(state.sections[0].id);
}

export function schedulePageAutosave(pageId, title, content, contentHtml, onStateChange) {
  const page = state.pages.find((p) => p.id === pageId);
  if (!page) return;

  page.title = title;
  page.content = content;
  page.content_html = contentHtml;
  page.excerpt = content.replace(/\s+/g, " ").trim().slice(0, 140);
  page.updated_at = new Date().toISOString();

  onStateChange("saving");
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      if (isTauriRuntime()) {
        const updatedAt = await invoke("update_page", {
          id: pageId,
          title,
          content,
          contentHtml,
        });
        page.updated_at = updatedAt;
      }
      onStateChange("saved");
    } catch (err) {
      console.error("Autosave failed:", err);
      onStateChange("error");
    }
  }, 320);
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
  ];
  state.sections = [
    { id: "sec-1", notebook_id: "nb-1", title: "طراحی الگوریتم", color: "#4169E1", position: 0, created_at: now, updated_at: now },
  ];
  state.pages = [
    {
      id: "pg-1",
      section_id: "sec-1",
      title: "جلسه اول — تحلیل پیچیدگی",
      content: "به Notera خوش آمدید! Big-O notation describes upper bounds.",
      content_html: "<h2 dir=\"rtl\">تحلیل پیچیدگی</h2><p dir=\"rtl\">به <strong>Notera</strong> خوش آمدید!</p><p dir=\"ltr\">Big-O notation describes upper bounds.</p>",
      excerpt: "به Notera خوش آمدید! Big-O notation describes upper bounds.",
      tags: ["الگوریتم"],
      is_favorite: true,
      is_trashed: false,
      position: 0,
      created_at: now,
      updated_at: now,
    },
  ];
  state.tags = [{ name: "الگوریتم", count: 1 }];
  state.expandedNotebooks.add("nb-1");
  state.expandedSections.add("sec-1");
}

export function getActivePage() {
  return state.pages.find((p) => p.id === state.activePageId) || null;
}
