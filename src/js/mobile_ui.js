// Dedicated Material 3 Mobile & Tablet Controller (Bottom Nav, FAB, Swipe Gestures, Hardware Back, Keyboard Toolbar)
import { getLang } from "./i18n.js";
import { haptic, shareContent, IS_MOBILE_OS } from "./platform.js";

export function initMobileExperience({
  onSelectView,
  onNewNote,
  onOpenSearch,
  onOpenSettings,
  onCloseEditor,
  onSwipeTrash,
  onSwipeFavorite,
  onShareActiveNote,
  onFormatCommand,
  onToggleInk,
}) {
  const isFa = () => getLang() === "fa";

  // 1. Drawer Scrim (closes slide-over sidebar on tap)
  if (!document.getElementById("m3DrawerScrim")) {
    const scrim = document.createElement("div");
    scrim.id = "m3DrawerScrim";
    scrim.className = "m3-drawer-scrim";
    scrim.addEventListener("click", () => {
      document.body.classList.add("sidebar-collapsed");
      haptic("light");
    });
    document.body.appendChild(scrim);
  }

  // 2. Material 3 Bottom Navigation Bar (<600px Phone)
  let bottomNav = document.getElementById("m3BottomNav");
  if (!bottomNav) {
    bottomNav = document.createElement("nav");
    bottomNav.id = "m3BottomNav";
    bottomNav.className = "m3-bottom-nav";
    bottomNav.innerHTML = `
      <button class="m3-bnav-btn active" data-m3-tab="all" type="button">
        <span class="m3-bnav-pill">📁</span>
        <span data-m3-lbl="all">${isFa() ? "یادداشت‌ها" : "Notes"}</span>
      </button>
      <button class="m3-bnav-btn" data-m3-tab="favorites" type="button">
        <span class="m3-bnav-pill">★</span>
        <span data-m3-lbl="favorites">${isFa() ? "برگزیده" : "Starred"}</span>
      </button>
      <button class="m3-bnav-btn" data-m3-tab="search" type="button">
        <span class="m3-bnav-pill">🔍</span>
        <span data-m3-lbl="search">${isFa() ? "جستجو" : "Search"}</span>
      </button>
      <button class="m3-bnav-btn" data-m3-tab="settings" type="button">
        <span class="m3-bnav-pill">⚙</span>
        <span data-m3-lbl="settings">${isFa() ? "تنظیمات" : "Settings"}</span>
      </button>
    `;
    document.body.appendChild(bottomNav);

    bottomNav.querySelectorAll("[data-m3-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        haptic("light");
        const tab = btn.getAttribute("data-m3-tab");
        bottomNav.querySelectorAll(".m3-bnav-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        document.body.classList.remove("mobile-editor-open");
        if (tab === "search") {
          onOpenSearch?.();
        } else if (tab === "settings") {
          onOpenSettings?.();
        } else {
          onSelectView?.(tab);
        }
      });
    });
  }

  // 3. Material 3 Floating Action Button (FAB) for New Note
  if (!document.getElementById("m3FabNewNote")) {
    const fab = document.createElement("button");
    fab.id = "m3FabNewNote";
    fab.className = "m3-fab";
    fab.type = "button";
    fab.setAttribute("aria-label", isFa() ? "یادداشت جدید" : "New Note");
    fab.textContent = "＋";
    fab.addEventListener("click", () => {
      haptic("medium");
      onNewNote?.();
    });
    document.body.appendChild(fab);
  }

  // 4. Compact Keyboard-Docked Formatting Toolbar (sits directly above soft keyboard)
  if (!document.getElementById("m3KbToolbar")) {
    const kbBar = document.createElement("div");
    kbBar.id = "m3KbToolbar";
    kbBar.className = "m3-kb-toolbar";
    kbBar.innerHTML = `
      <button class="m3-kb-btn" data-kb-cmd="bold" type="button">B</button>
      <button class="m3-kb-btn" data-kb-cmd="italic" type="button"><i>I</i></button>
      <button class="m3-kb-btn" data-kb-cmd="underline" type="button"><u>U</u></button>
      <button class="m3-kb-btn" data-kb-cmd="h2" type="button">H2</button>
      <button class="m3-kb-btn" data-kb-cmd="ul" type="button">•</button>
      <button class="m3-kb-btn" data-kb-cmd="checklist" type="button">☑</button>
      <button class="m3-kb-btn" data-kb-cmd="ink" type="button">✏️</button>
      <button class="m3-kb-btn" data-kb-cmd="share" type="button">↗</button>
    `;
    document.body.appendChild(kbBar);

    kbBar.querySelectorAll("[data-kb-cmd]").forEach((btn) => {
      btn.addEventListener("mousedown", (e) => e.preventDefault());
      btn.addEventListener("click", () => {
        haptic("light");
        const cmd = btn.getAttribute("data-kb-cmd");
        if (cmd === "ink") onToggleInk?.();
        else if (cmd === "share") onShareActiveNote?.();
        else onFormatCommand?.(cmd);
      });
    });
  }

  // 5. Mobile Back Button inside Editor Header
  const breadcrumb = document.getElementById("editorBreadcrumb");
  if (breadcrumb && !document.getElementById("m3EditorBackBtn")) {
    const backBtn = document.createElement("button");
    backBtn.id = "m3EditorBackBtn";
    backBtn.className = "m3-mobile-back";
    backBtn.type = "button";
    backBtn.textContent = isFa() ? "→" : "←";
    backBtn.addEventListener("click", () => {
      haptic("light");
      document.body.classList.remove("mobile-editor-open");
      onCloseEditor?.();
    });
    breadcrumb.parentElement?.insertBefore(backBtn, breadcrumb);
  }

  // 6. Android Hardware Back Button & Swipe-Back Gesture inside Full-Screen Editor
  window.addEventListener("popstate", () => {
    if (document.body.classList.contains("mobile-editor-open")) {
      document.body.classList.remove("mobile-editor-open");
      onCloseEditor?.();
    } else if (!document.body.classList.contains("sidebar-collapsed") && window.innerWidth <= 1024) {
      document.body.classList.add("sidebar-collapsed");
    }
  });

  // Edge swipe-back gesture on full-screen mobile editor
  let edStartX = 0;
  let edStartY = 0;
  document.addEventListener(
    "touchstart",
    (e) => {
      if (!document.body.classList.contains("mobile-editor-open")) return;
      const t = e.touches[0];
      edStartX = t.clientX;
      edStartY = t.clientY;
    },
    { passive: true }
  );
  document.addEventListener(
    "touchend",
    (e) => {
      if (!document.body.classList.contains("mobile-editor-open")) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - edStartX;
      const dy = Math.abs(t.clientY - edStartY);
      const fromEdge = isFa() ? edStartX > window.innerWidth - 36 : edStartX < 36;
      const validSwipe = isFa() ? dx < -70 : dx > 70;
      if (fromEdge && validSwipe && dy < 60) {
        haptic("light");
        document.body.classList.remove("mobile-editor-open");
        onCloseEditor?.();
      }
    },
    { passive: true }
  );

  // 7. Swipe-to-Trash / Swipe-to-Favorite on Phone Note Cards (event delegation)
  let cardEl = null;
  let startX = 0;
  let startY = 0;
  let deltaX = 0;

  document.addEventListener(
    "touchstart",
    (e) => {
      if (window.innerWidth > 600) return;
      const target = e.target.closest(".note-card");
      if (!target) return;
      cardEl = target;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      deltaX = 0;
    },
    { passive: true }
  );

  document.addEventListener(
    "touchmove",
    (e) => {
      if (!cardEl) return;
      const dx = e.touches[0].clientX - startX;
      const dy = Math.abs(e.touches[0].clientY - startY);
      if (dy > 30 && Math.abs(dx) < 20) {
        cardEl.classList.remove("swiping");
        cardEl.style.transform = "";
        cardEl = null;
        return;
      }
      deltaX = dx;
      cardEl.classList.add("swiping");
      cardEl.style.transform = `translateX(${Math.max(-120, Math.min(120, dx))}px)`;
    },
    { passive: true }
  );

  document.addEventListener(
    "touchend",
    () => {
      if (!cardEl) return;
      const pageId = cardEl.getAttribute("data-page-id");
      cardEl.classList.remove("swiping");
      cardEl.style.transform = "";
      if (pageId && Math.abs(deltaX) > 90) {
        haptic("medium");
        if (deltaX < -90) onSwipeTrash?.(pageId);
        else if (deltaX > 90) onSwipeFavorite?.(pageId);
      }
      cardEl = null;
      deltaX = 0;
    },
    { passive: true }
  );

  return {
    openMobileEditor() {
      if (window.innerWidth <= 600) {
        document.body.classList.add("mobile-editor-open");
        if (IS_MOBILE_OS) {
          try {
            history.pushState({ noteraEditor: true }, "");
          } catch {
            // ignore
          }
        }
      }
    },
    shareNote(page) {
      if (!page) return;
      return shareContent({
        title: page.title || "Notera",
        text: `${page.title || ""}\n\n${page.content || ""}`.trim(),
      });
    },
  };
}
