// Lazy-loaded Tauri v2 Update Window (Nexora-style progress bar + strict verifying/installed states)
import { invoke, listen } from "./api.js";
import { getLang, t, formatNumber } from "./i18n.js";

let unlistenProgress = null;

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

function extractLocalizedNotes(body) {
  if (!body) return [];
  const lang = getLang();
  const marker = lang === "fa" ? "## FA" : "## EN";
  if (body.includes("## FA") || body.includes("## EN")) {
    const idx = body.indexOf(marker);
    if (idx !== -1) {
      const rest = body.slice(idx + marker.length);
      const nextHeader = rest.indexOf("\n## ");
      const slice = nextHeader === -1 ? rest : rest.slice(0, nextHeader);
      return slice
        .split(/\r?\n/)
        .map((l) => l.replace(/^[-*•]\s*/, "").trim())
        .filter(Boolean);
    }
  }
  return body
    .split(/\r?\n/)
    .map((l) => l.replace(/^[-*•]\s*/, "").trim())
    .filter(Boolean);
}

function renderUpdateModal(info, onToast) {
  const modalRoot = document.getElementById("modalRoot");
  const lang = getLang();
  const notes = extractLocalizedNotes(info.body);
  const verLabel = `v${formatNumber(info.latest_version || "")}`;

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
            ${notes.map((n) => `<li>${n}</li>`).join("")}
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
