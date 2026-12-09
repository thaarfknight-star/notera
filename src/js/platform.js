// Cross-platform detection, keyboard shortcut adaptation, Android soft-keyboard & hardware back handling

export function detectPlatform() {
  const ua = navigator.userAgent || "";
  if (/Android/i.test(ua)) return "android";
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  if (/Macintosh|Mac OS X/i.test(ua)) return "macos";
  if (/Linux/i.test(ua)) return "linux";
  return "windows";
}

export function detectViewportTier() {
  const w = window.innerWidth;
  if (w >= 2200) return "ultrawide";
  if (w >= 1600) return "qhd";
  if (w >= 1367) return "desktop";
  if (w >= 1025) return "laptop";
  if (w >= 601) return "tablet";
  if (w >= 381) return "phone";
  return "phone-sm";
}

export function detectDeviceClass() {
  const w = window.innerWidth;
  if (w < 600) return "phone";
  if (w <= 1024) return "tablet";
  return "desktop";
}

export const PLATFORM = detectPlatform();
export const IS_ANDROID = PLATFORM === "android";
export const IS_IOS = PLATFORM === "ios";
export const IS_MOBILE_OS = IS_ANDROID || IS_IOS;
export const IS_MACOS = PLATFORM === "macos";
export const IS_LINUX = PLATFORM === "linux";
export const IS_WINDOWS = PLATFORM === "windows";

export function isModKey(e) {
  return IS_MACOS ? e.metaKey && !e.ctrlKey : e.ctrlKey || e.metaKey;
}

export function modKeyLabel() {
  if (IS_MOBILE_OS) return "";
  return IS_MACOS ? "⌘" : "Ctrl";
}

export function formatShortcut(key) {
  if (IS_MOBILE_OS) return "";
  return IS_MACOS ? `⌘${key}` : `Ctrl+${key}`;
}

export function haptic(kind = "light") {
  try {
    if (typeof navigator.vibrate !== "function") return;
    if (kind === "light") navigator.vibrate(10);
    else if (kind === "medium") navigator.vibrate(20);
    else if (kind === "success") navigator.vibrate([12, 24, 14]);
  } catch {
    // ignore unsupported environments
  }
}

export function initPlatformEnvironment() {
  const root = document.documentElement;
  root.dataset.platform = PLATFORM;

  const syncDevice = () => {
    root.dataset.device = detectDeviceClass();
    root.dataset.viewportTier = detectViewportTier();
  };
  syncDevice();
  window.addEventListener("resize", syncDevice, { passive: true });
  window.addEventListener("orientationchange", syncDevice, { passive: true });

  // Soft-keyboard height tracking via visualViewport (prevents editor/toolbar occlusion on Android)
  const syncViewport = () => {
    const vv = window.visualViewport;
    if (!vv) return;
    const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    root.style.setProperty("--kb-inset", `${Math.round(kb)}px`);
    root.classList.toggle("kb-open", kb > 100);
  };
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", syncViewport, { passive: true });
    window.visualViewport.addEventListener("scroll", syncViewport, { passive: true });
    syncViewport();
  }

  // Update desktop shortcut hints automatically (Cmd on macOS, Ctrl on Windows/Linux, hidden on mobile)
  document.querySelectorAll("[data-shortcut-key]").forEach((el) => {
    const key = el.getAttribute("data-shortcut-key");
    el.textContent = formatShortcut(key);
  });
}

/** Native Web Share API / Blob fallback for sharing notes or exported files on Android/mobile. */
export async function shareContent({ title, text, file }) {
  try {
    if (navigator.share) {
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ title, text, files: [file] });
        return true;
      }
      await navigator.share({ title, text });
      return true;
    }
  } catch {
    // user cancelled or unsupported
  }
  return false;
}
