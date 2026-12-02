import { toPersianDigits } from "./jalali.js";

const cache = new Map();
let activeLang = "fa";
let activeDict = {};

export async function loadLanguage(lang) {
  const normalized = lang === "en" ? "en" : "fa";
  if (!cache.has(normalized)) {
    const res = await fetch(`./i18n/${normalized}.json`);
    cache.set(normalized, await res.json());
  }
  activeLang = normalized;
  activeDict = cache.get(normalized);

  document.documentElement.lang = normalized;
  document.documentElement.dir = normalized === "fa" ? "rtl" : "ltr";
  applyTranslations(document);
  return activeDict;
}

export function getLang() {
  return activeLang;
}

export function t(key) {
  const parts = key.split(".");
  let cursor = activeDict;
  for (const part of parts) {
    if (cursor && Object.prototype.hasOwnProperty.call(cursor, part)) {
      cursor = cursor[part];
    } else {
      return key;
    }
  }
  return typeof cursor === "string" ? cursor : key;
}

export function formatNumber(n) {
  return activeLang === "fa" ? toPersianDigits(n) : String(n);
}

export function applyTranslations(root = document) {
  root.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (key) el.textContent = t(key);
  });
}
