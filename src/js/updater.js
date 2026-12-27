// Lazy-loaded Tauri v2 Update Window (Nexora-style progress bar + strict verifying/installed states)
import { invoke, listen } from "./api.js";
import { getLang, t, formatNumber } from "./i18n.js";

let unlistenProgress = null;

function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export async function openUpdaterFlow(onToast) {
  try {
    const result = await invoke("check_updates");
    if (!result.available) {
      onToast(t("settings.upToDate"));
      return;
    }
    renderUpdateModal(result, onToast);
  } catch (err) {
    onToast(String(err));
  }
}

export function extractLocalizedNotes(body, lang = getLang()) {
  if (!body || !String(body).trim()) return [];
  const raw = String(body).replace(/\r\n/g, "\n");

  // 1. HTML comment language blocks: <!-- lang:fa --> / <!-- lang:en -->
  const commentRe = new RegExp(
    `<!--\\s*lang:${lang}\\s*-->([\\s\\S]*?)(?=<!--\\s*lang:(?:en|fa)\\s*-->|$)`,
    "i"
  );
  const commentMatch = raw.match(commentRe);

  // 2. Markdown heading language blocks: ## FA / ## EN / ### فارسی / ### English
  const headingLabel = lang === "fa" ? "(?:fa|فارسی)" : "(?:en|english)";
  const otherLabel = lang === "fa" ? "(?:en|english)" : "(?:fa|فارسی)";
  const headingRe = new RegExp(
    `^#{2,3}\\s+${headingLabel}\\s*\\n([\\s\\S]*?)(?=^#{2,3}\\s+${otherLabel}\\s*(?:\\n|$)|(?![\\s\\S]))`,
    "im"
  );
  const headingMatch = raw.match(headingRe);

  const section = (commentMatch?.[1] || headingMatch?.[1] || raw).trim();
  const lines = [];
  for (const line of section.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    // Skip raw markdown heading markers (e.g. ### English, ## FA)
    if (/^#{1,6}\s+/.test(trimmed)) continue;
    if (/^<!--.*-->$/.test(trimmed)) continue;
    const cleaned = trimmed.replace(/^[-*•]\s*/, "").trim();
    if (cleaned) lines.push(cleaned);
  }
  return lines;
}

function renderUpdateModal(info, onToast) {
  const modalRoot = document.getElementById("modalRoot");
  const lang = getLang();
  const notes = extractLocalizedNotes(info.body, lang);
  const verLabel = `v${formatNumber(info.latest_version || "")}`;
  const fallbackNote =
    lang === "fa"
      ? `بهبود عملکرد، پایداری و رفع اشکالات در نسخه ${verLabel}.`
      : `Performance improvements, stability polish, and bug fixes in ${verLabel}.`;
  const displayNotes = notes.length ? notes : [fallbackNote];

  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="updaterBackdrop">
      <div class="modal-card" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h3>${t("settings.updateAvailable")} (${verLabel})</h3>
          <button class="icon-btn" id="btnCloseUpdater">&#x2715;</button>
        </div>
        <div class="modal-body">
          <div class="changelog-version-badge">${verLabel}</div>
          <ul class="changelog-list">
            ${displayNotes.map((n) => `<li>${escapeHtml(n)}</li>`).join("")}
          </ul>
          <div id="updaterProgressWrap" class="hidden" style="margin-top:16px;">
            <div class="settings-desc" id="updaterProgressText">${t("settings.downloading")}</div>
            <div class="progress-track">
              <div class="progress-fill" id="updaterProgressFill"></div>
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn-secondary" id="btnCancelUpdater">${t("actions.close")}</button>
          <button class="btn-primary" id="btnStartInstall">${t("actions.installUpdate")}</button>
        </div>
      </div>
    </div>
  `;

  const close = () => {
    if (unlistenProgress) {
      unlistenProgress();
      unlistenProgress = null;
    }
    modalRoot.innerHTML = "";
  };

  document.getElementById("btnCloseUpdater").addEventListener("click", close);
  document.getElementById("btnCancelUpdater").addEventListener("click", close);

  document.getElementById("btnStartInstall").addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    const wrap = document.getElementById("updaterProgressWrap");
    const fill = document.getElementById("updaterProgressFill");
    const text = document.getElementById("updaterProgressText");
    wrap.classList.remove("hidden");

    unlistenProgress = await listen("notera://updater-progress", (event) => {
      const { percent, stage } = event.payload || {};
      fill.style.width = `${Math.round(percent || 0)}%`;
      if (stage === "verifying") {
        text.textContent = lang === "fa" ? "در حال بررسی امضای دیجیتال..." : "Verifying update signature...";
      } else if (stage === "installed") {
        text.textContent = t("settings.installedRestart");
        btn.disabled = false;
        btn.textContent = t("actions.restartNow");
        btn.onclick = () => invoke("restart_app");
      }
    });

    try {
      await invoke("download_and_install_update");
    } catch (err) {
      text.textContent = String(err);
      fill.style.width = "0%";
      onToast(String(err));
      btn.disabled = false;
    }
  });
}
