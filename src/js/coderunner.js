// Inline Code Runner & VSCode-Style Terminal with System Language Auto-Detection
import { invoke, isTauriRuntime } from "./api.js";
import { getLang } from "./i18n.js";
import { attachBoxResizer } from "./resize_box.js";
import { IS_MOBILE_OS } from "./platform.js";
import { runPythonInPyodide } from "./pyodide_runner.js";

const FALLBACK_CATALOG = [
  {
    id: "python",
    name: "Python",
    extension: "py",
    installed: IS_MOBILE_OS,
    version: null,
    executable: null,
    compiled: false,
    install_hint_fa: "برای اجرای کد پایتون، Python 3 را نصب کنید و گزینه Add to PATH را فعال نمایید.",
    install_hint_en: "Install Python 3 and enable 'Add Python to PATH'.",
    install_cmd: "winget install Python.Python.3.12",
    download_url: "https://www.python.org/downloads/",
    default_code: 'print("Hello from Notera!")\n',
  },
  {
    id: "javascript",
    name: "JavaScript (Node.js)",
    extension: "js",
    installed: false,
    version: null,
    executable: null,
    compiled: false,
    install_hint_fa: "برای اجرای کد جاوااسکریپت، Node.js (نسخه LTS) را نصب کنید.",
    install_hint_en: "Install Node.js (LTS) to run JavaScript.",
    install_cmd: "winget install OpenJS.NodeJS.LTS",
    download_url: "https://nodejs.org/",
    default_code: 'console.log("Hello from Notera!");\n',
  },
  {
    id: "cpp",
    name: "C++ (G++ / Clang++)",
    extension: "cpp",
    installed: false,
    version: null,
    executable: null,
    compiled: true,
    install_hint_fa: "برای کامپایل و اجرای C++، کامپایلر g++ (MinGW-w64 / WinLibs) را نصب کنید.",
    install_hint_en: "Install g++ (MinGW-w64 / WinLibs) to compile and run C++.",
    install_cmd: "winget install BrechtSanders.WinLibs.POSIX.UCRT",
    download_url: "https://winlibs.com/",
    default_code: '#include <iostream>\nint main() {\n    std::cout << "Hello from C++!" << std::endl;\n    return 0;\n}\n',
  },
  {
    id: "c",
    name: "C (GCC / Clang)",
    extension: "c",
    installed: false,
    version: null,
    executable: null,
    compiled: true,
    install_hint_fa: "برای کامپایل و اجرای C، کامپایلر gcc (MinGW-w64 / WinLibs) را نصب کنید.",
    install_hint_en: "Install gcc (MinGW-w64 / WinLibs) to compile and run C.",
    install_cmd: "winget install BrechtSanders.WinLibs.POSIX.UCRT",
    download_url: "https://winlibs.com/",
    default_code: '#include <stdio.h>\nint main(void) {\n    printf("Hello from C!\\n");\n    return 0;\n}\n',
  },
  {
    id: "java",
    name: "Java (JDK)",
    extension: "java",
    installed: false,
    version: null,
    executable: null,
    compiled: true,
    install_hint_fa: "برای کامپایل و اجرای جاوا، JDK 21 را نصب کنید.",
    install_hint_en: "Install JDK 21 with javac and java on PATH.",
    install_cmd: "winget install EclipseAdoptium.Temurin.21.JDK",
    download_url: "https://adoptium.net/",
    default_code: 'public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello from Java!");\n    }\n}\n',
  },
];

let cachedRuntimes = null;
const mountedCodeBoxes = new WeakSet();
let scanPromise = null;

function encodeB64(str) {
  try {
    const bytes = new TextEncoder().encode(String(str || ""));
    let bin = "";
    for (let i = 0; i < bytes.length; i += 1) {
      bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin);
  } catch {
    return "";
  }
}

function decodeB64(b64) {
  if (!b64) return "";
  try {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return "";
  }
}

function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function escapeAttr(str) {
  return escapeHtml(str).replaceAll('"', "&quot;");
}

export async function getSystemRuntimes(forceRefresh = false) {
  if (cachedRuntimes && !forceRefresh) return cachedRuntimes;
  if (scanPromise && !forceRefresh) return scanPromise;

  scanPromise = (async () => {
    if (!isTauriRuntime()) {
      cachedRuntimes = FALLBACK_CATALOG;
      return cachedRuntimes;
    }
    try {
      const list = await invoke("detect_installed_languages");
      if (Array.isArray(list) && list.length > 0) {
        cachedRuntimes = list;
        return cachedRuntimes;
      }
    } catch (err) {
      console.warn("detect_installed_languages failed:", err);
    }
    cachedRuntimes = FALLBACK_CATALOG;
    return cachedRuntimes;
  })();

  try {
    return await scanPromise;
  } finally {
    scanPromise = null;
  }
}

export function pickDefaultLanguage(runtimes) {
  const list = Array.isArray(runtimes) && runtimes.length ? runtimes : FALLBACK_CATALOG;
  const preferred = ["python", "javascript", "cpp", "c", "java", "rust", "go", "csharp", "php", "ruby", "typescript", "shell"];
  for (const id of preferred) {
    const found = list.find((r) => r.id === id && r.installed);
    if (found) return found;
  }
  return list[0];
}

export function buildCodeRunnerBlockHtml({ language = "python", code = "", filename = "main", stdin = "" } = {}) {
  const safeLang = escapeAttr(language);
  const safeFile = escapeAttr(filename || "main");
  const codeB64 = encodeB64(code);
  const stdinB64 = encodeB64(stdin);

  return (
    `<div class="notera-code-runner" contenteditable="false" dir="ltr" data-code-runner="1" ` +
    `data-lang="${safeLang}" data-filename="${safeFile}" data-code-b64="${codeB64}" data-stdin-b64="${stdinB64}">` +
    `<div class="cr-loading-placeholder">Loading Notera Code Runner...</div>` +
    `</div>`
  );
}

function updateLineNumbers(textarea, gutter) {
  const lines = (textarea.value || "").split("\n").length;
  let out = "";
  for (let i = 1; i <= lines; i += 1) {
    out += i + "\n";
  }
  gutter.textContent = out;
  const outer = textarea.closest(".notera-code-runner");
  if (outer && outer.classList.contains("has-custom-height")) {
    textarea.style.height = "100%";
    gutter.style.height = "100%";
    return;
  }
  textarea.style.height = "auto";
  const targetH = Math.max(110, Math.min(420, textarea.scrollHeight + 4));
  textarea.style.height = `${targetH}px`;
  gutter.style.height = `${targetH}px`;
}

function renderLanguageSelectOptions(selectEl, runtimes, selectedId) {
  const isFa = getLang() === "fa";
  const installed = runtimes.filter((r) => r.installed);
  const missing = runtimes.filter((r) => !r.installed);

  let html = "";
  if (installed.length > 0) {
    html += `<optgroup label="${isFa ? "✅ نصب‌شده روی سیستم (آماده اجرا)" : "✅ Installed on this system"}">`;
    for (const r of installed) {
      const shortVer = r.version ? ` — ${r.version.slice(0, 28)}` : "";
      html += `<option value="${escapeAttr(r.id)}" ${r.id === selectedId ? "selected" : ""}>● ${escapeHtml(r.name)}${escapeHtml(shortVer)}</option>`;
    }
    html += "</optgroup>";
  }
  if (missing.length > 0) {
    html += `<optgroup label="${isFa ? "⬇ نصب‌نشده (نیاز به نصب)" : "⬇ Not installed (install required)"}">`;
    for (const r of missing) {
      html += `<option value="${escapeAttr(r.id)}" ${r.id === selectedId ? "selected" : ""}>○ ${escapeHtml(r.name)} (${isFa ? "نیاز به نصب" : "not installed"})</option>`;
    }
    html += "</optgroup>";
  }
  selectEl.innerHTML = html;
  if (selectedId) selectEl.value = selectedId;
}

function renderMissingBanner(bannerEl, runtime) {
  const isFa = getLang() === "fa";
  if (!runtime || runtime.installed) {
    bannerEl.classList.add("hidden");
    bannerEl.innerHTML = "";
    return;
  }
  bannerEl.classList.remove("hidden");
  bannerEl.dir = isFa ? "rtl" : "ltr";
  const hint = isFa ? runtime.install_hint_fa : runtime.install_hint_en;
  bannerEl.innerHTML = `
    <div class="cr-missing-top">
      <span class="cr-missing-title">⚠ ${
        isFa
          ? `زبان <strong>${escapeHtml(runtime.name)}</strong> روی سیستم شما نصب نیست`
          : `<strong>${escapeHtml(runtime.name)}</strong> is not installed on your system`
      }</span>
      <button type="button" class="cr-mini-btn" data-cr-act="rescan">↻ ${isFa ? "بررسی مجدد سیستم" : "Re-scan System"}</button>
    </div>
    <div class="cr-missing-desc">${escapeHtml(hint)}</div>
    <div class="cr-missing-actions" dir="ltr">
      <code class="cr-install-cmd">${escapeHtml(runtime.install_cmd)}</code>
      <button type="button" class="cr-mini-btn" data-cr-act="copy-install">${isFa ? "کپی دستور" : "Copy Cmd"}</button>
      <a class="cr-download-link" href="${escapeAttr(runtime.download_url)}" target="_blank" rel="noopener noreferrer">${
        isFa ? "صفحه دانلود رسمی ↗" : "Official Download ↗"
      }</a>
    </div>
  `;
}

function triggerBrowserDownload(filename, content) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function mountCodeRunnerBox(box, runtimes, onMutate, showToast) {
  const isFa = getLang() === "fa";
  box.setAttribute("contenteditable", "false");
  box.setAttribute("dir", "ltr");

  let langId = box.getAttribute("data-lang") || pickDefaultLanguage(runtimes).id;
  let currentRuntime = runtimes.find((r) => r.id === langId) || runtimes[0];
  if (currentRuntime) langId = currentRuntime.id;

  const initialCode = decodeB64(box.getAttribute("data-code-b64")) || (currentRuntime?.default_code ?? "");
  const initialStdin = decodeB64(box.getAttribute("data-stdin-b64")) || "";
  const initialFilename = box.getAttribute("data-filename") || "main";
  const installedCount = runtimes.filter((r) => r.installed).length;

  box.innerHTML = `
    <div class="cr-header">
      <div class="cr-header-left">
        <span class="cr-dots" aria-hidden="true">
          <i class="cr-dot red"></i><i class="cr-dot yellow"></i><i class="cr-dot green"></i>
        </span>
        <select class="cr-lang-select" title="${isFa ? "انتخاب زبان برنامه‌نویسی" : "Select programming language"}"></select>
        <input class="cr-filename-input" type="text" value="${escapeAttr(initialFilename)}" spellcheck="false" title="${isFa ? "نام فایل برای ذخیره جداگانه" : "Filename for standalone export"}" />
        <span class="cr-ext-badge">.${escapeHtml(currentRuntime?.extension || "txt")}</span>
        <span class="cr-scan-pill" title="${isFa ? "تعداد زبان‌های نصب‌شده شناسایی‌شده روی سیستم" : "Detected installed languages on this system"}">${
          isFa ? `${installedCount} زبان نصب‌شده` : `${installedCount} installed`
        }</span>
      </div>
      <div class="cr-header-right">
        <button type="button" class="cr-btn cr-btn-run" data-cr-act="run" title="${isFa ? "اجرا (Ctrl+Enter)" : "Run (Ctrl+Enter)"}">▶ ${isFa ? "اجرا" : "Run"}</button>
        <button type="button" class="cr-btn" data-cr-act="stdin-toggle" title="${isFa ? "ورودی استاندارد (stdin)" : "Standard Input (stdin)"}">⌨ ${isFa ? "ورودی" : "Stdin"}</button>
        <button type="button" class="cr-btn" data-cr-act="save-file" title="${isFa ? "ذخیره کد به صورت فایل جداگانه" : "Save as Standalone File"}">💾 ${isFa ? "ذخیره فایل" : "Save File"}</button>
        <button type="button" class="cr-btn" data-cr-act="rescan" title="${isFa ? "اسکن مجدد زبان‌های نصب‌شده سیستم" : "Re-scan Installed Languages"}">↻</button>
        <button type="button" class="cr-btn" data-cr-act="copy" title="${isFa ? "کپی کد" : "Copy Code"}">📋</button>
        <button type="button" class="cr-btn danger" data-cr-act="delete" title="${isFa ? "حذف کادر کد" : "Delete Code Box"}">✕</button>
      </div>
    </div>

    <div class="cr-missing-banner hidden"></div>

    <div class="cr-editor-wrap">
      <pre class="cr-gutter" aria-hidden="true">1</pre>
      <textarea class="cr-code-area" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off" placeholder="// Write your code here... (Ctrl+Enter to run)"></textarea>
    </div>

    <div class="cr-stdin-wrap ${initialStdin ? "" : "hidden"}">
      <div class="cr-stdin-label">${isFa ? "ورودی برنامه (stdin — هر خط یک ورودی):" : "Program Input (stdin):"}</div>
      <textarea class="cr-stdin-area" rows="2" spellcheck="false" placeholder="${isFa ? "مثلاً مقادیر input() یا cin را اینجا بنویسید..." : "Enter test inputs for input() / cin / Scanner..."}"></textarea>
    </div>

    <div class="cr-terminal">
      <div class="cr-term-bar">
        <div class="cr-term-tabs">
          <span class="cr-term-tab active">TERMINAL</span>
          <span class="cr-term-cmd"></span>
        </div>
        <div class="cr-term-meta">
          <span class="cr-term-status"></span>
          <button type="button" class="cr-mini-btn" data-cr-act="clear-term">${isFa ? "پاک کردن" : "Clear"}</button>
        </div>
      </div>
      <div class="cr-term-body">
        <div class="cr-term-placeholder">${
          isFa
            ? "برای دیدن خروجی برنامه، دکمه «▶ اجرا» یا Ctrl+Enter را بزنید..."
            : "Press '▶ Run' or Ctrl+Enter to execute and inspect terminal output..."
        }</div>
      </div>
    </div>
  `;

  const selectEl = box.querySelector(".cr-lang-select");
  const filenameEl = box.querySelector(".cr-filename-input");
  const extBadge = box.querySelector(".cr-ext-badge");
  const scanPill = box.querySelector(".cr-scan-pill");
  const missingBanner = box.querySelector(".cr-missing-banner");
  const gutterEl = box.querySelector(".cr-gutter");
  const codeArea = box.querySelector(".cr-code-area");
  const stdinWrap = box.querySelector(".cr-stdin-wrap");
  const stdinArea = box.querySelector(".cr-stdin-area");
  const termCmdEl = box.querySelector(".cr-term-cmd");
  const termStatusEl = box.querySelector(".cr-term-status");
  const termBodyEl = box.querySelector(".cr-term-body");
  const runBtn = box.querySelector('[data-cr-act="run"]');

  codeArea.value = initialCode;
  stdinArea.value = initialStdin;
  renderLanguageSelectOptions(selectEl, runtimes, langId);
  renderMissingBanner(missingBanner, currentRuntime);
  updateLineNumbers(codeArea, gutterEl);

  const persistToAttrs = () => {
    box.setAttribute("data-lang", langId);
    box.setAttribute("data-filename", filenameEl.value.trim() || "main");
    box.setAttribute("data-code-b64", encodeB64(codeArea.value));
    box.setAttribute("data-stdin-b64", encodeB64(stdinArea.value));
    onMutate?.();
  };

  let saveTimer = null;
  const schedulePersist = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persistToAttrs, 220);
  };

  const executeCode = async () => {
    const rt = runtimes.find((r) => r.id === langId);
    if (rt && !rt.installed) {
      renderMissingBanner(missingBanner, rt);
      termStatusEl.className = "cr-term-status err";
      termStatusEl.textContent = isFa ? "نصب نشده" : "Not installed";
      termBodyEl.innerHTML = `<div class="cr-term-stderr">${escapeHtml(
        isFa
          ? `خطا: ${rt.name} روی سیستم شما نصب نیست. لطفاً ابتدا با دستور زیر یا لینک بالا نصب کنید:\n${rt.install_cmd}`
          : `Error: ${rt.name} is not installed on this system.\nInstall: ${rt.install_cmd}`
      )}</div>`;
      return;
    }

    runBtn.disabled = true;
    runBtn.textContent = isFa ? "⏳ در حال اجرا..." : "⏳ Running...";
    termStatusEl.className = "cr-term-status running";
    termStatusEl.textContent = isFa ? "در حال اجرا..." : "Running...";
    termBodyEl.innerHTML = `<div class="cr-term-placeholder">${isFa ? "در حال کامپایل و اجرای برنامه..." : "Compiling & running..."}</div>`;

    try {
      const stdinVal = stdinArea.value.length > 0 ? stdinArea.value : "";
      let res;
      if (langId === "python" && (IS_MOBILE_OS || !isTauriRuntime())) {
        res = await runPythonInPyodide(
          codeArea.value,
          stdinVal,
          (statusMsg) => {
            termStatusEl.className = "cr-term-status running";
            termStatusEl.textContent = statusMsg;
            termBodyEl.innerHTML = `<div class="cr-term-placeholder">${escapeHtml(statusMsg)}</div>`;
          },
          isFa
        );
      } else {
        if (!isTauriRuntime()) {
          termStatusEl.className = "cr-term-status err";
          termStatusEl.textContent = "Desktop Required";
          termBodyEl.innerHTML = `<div class="cr-term-stderr">${escapeHtml(
            isFa
              ? "اجرای این زبان نیازمند نسخه دسکتاپ Notera است. برای اجرای آفلاین، Python را انتخاب کنید."
              : "This language requires Notera Desktop. Select Python for offline WebAssembly execution."
          )}</div>`;
          return;
        }
        res = await invoke("run_code_snippet", {
          language: langId,
          code: codeArea.value,
          stdin: stdinVal.length > 0 ? stdinVal : null,
        });
      }

      termCmdEl.textContent = res.command_line ? `$ ${res.command_line}` : "";
      if (res.ok) {
        termStatusEl.className = "cr-term-status ok";
        termStatusEl.textContent = `exit 0 • ${res.duration_ms} ms`;
      } else if (res.timed_out) {
        termStatusEl.className = "cr-term-status warn";
        termStatusEl.textContent = `timeout • ${res.duration_ms} ms`;
      } else {
        termStatusEl.className = "cr-term-status err";
        const codeLabel = res.exit_code !== null && res.exit_code !== undefined ? `exit ${res.exit_code}` : res.stage;
        termStatusEl.textContent = `${codeLabel} • ${res.duration_ms} ms`;
      }

      let outHtml = "";
      if (res.stdout) {
        outHtml += `<pre class="cr-term-stdout">${escapeHtml(res.stdout)}</pre>`;
      }
      if (res.stderr) {
        outHtml += `<pre class="cr-term-stderr">${escapeHtml(res.stderr)}</pre>`;
      }
      if (!outHtml) {
        outHtml = `<div class="cr-term-placeholder">${
          isFa ? "(برنامه بدون خروجی متنی با موفقیت پایان یافت)" : "(Process finished with no output)"
        }</div>`;
      }
      termBodyEl.innerHTML = outHtml;
    } catch (err) {
      termStatusEl.className = "cr-term-status err";
      termStatusEl.textContent = "Error";
      termBodyEl.innerHTML = `<pre class="cr-term-stderr">${escapeHtml(String(err))}</pre>`;
    } finally {
      runBtn.disabled = false;
      runBtn.textContent = isFa ? "▶ اجرا" : "▶ Run";
    }
  };

  codeArea.addEventListener("input", () => {
    updateLineNumbers(codeArea, gutterEl);
    schedulePersist();
  });

  codeArea.addEventListener("scroll", () => {
    gutterEl.scrollTop = codeArea.scrollTop;
  });

  codeArea.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Tab") {
      e.preventDefault();
      const indent = langId === "javascript" || langId === "typescript" ? "  " : "    ";
      const s = codeArea.selectionStart;
      const end = codeArea.selectionEnd;
      codeArea.value = codeArea.value.slice(0, s) + indent + codeArea.value.slice(end);
      codeArea.selectionStart = codeArea.selectionEnd = s + indent.length;
      updateLineNumbers(codeArea, gutterEl);
      schedulePersist();
    } else if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      executeCode();
    }
  });

  stdinArea.addEventListener("input", schedulePersist);
  stdinArea.addEventListener("keydown", (e) => e.stopPropagation());
  filenameEl.addEventListener("input", schedulePersist);
  filenameEl.addEventListener("keydown", (e) => e.stopPropagation());

  selectEl.addEventListener("change", () => {
    const prevRuntime = currentRuntime;
    langId = selectEl.value;
    currentRuntime = runtimes.find((r) => r.id === langId) || runtimes[0];
    extBadge.textContent = `.${currentRuntime?.extension || "txt"}`;

    // If editor still holds the untouched default snippet of the previous language (or is empty), swap to new language's starter code
    const curVal = codeArea.value.trim();
    if (!curVal || (prevRuntime && curVal === prevRuntime.default_code.trim())) {
      codeArea.value = currentRuntime?.default_code || "";
      updateLineNumbers(codeArea, gutterEl);
    }
    renderMissingBanner(missingBanner, currentRuntime);
    persistToAttrs();
  });

  box.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-cr-act]");
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    const act = btn.dataset.crAct;

    if (act === "run") {
      await executeCode();
    } else if (act === "stdin-toggle") {
      stdinWrap.classList.toggle("hidden");
      if (!stdinWrap.classList.contains("hidden")) stdinArea.focus();
    } else if (act === "clear-term") {
      termCmdEl.textContent = "";
      termStatusEl.textContent = "";
      termStatusEl.className = "cr-term-status";
      termBodyEl.innerHTML = `<div class="cr-term-placeholder">${
        isFa ? "ترمینال پاک شد." : "Terminal cleared."
      }</div>`;
    } else if (act === "copy") {
      try {
        await navigator.clipboard.writeText(codeArea.value);
        showToast?.(isFa ? "کد کپی شد" : "Code copied");
      } catch {
        // ignore
      }
    } else if (act === "copy-install") {
      if (currentRuntime?.install_cmd) {
        try {
          await navigator.clipboard.writeText(currentRuntime.install_cmd);
          showToast?.(isFa ? "دستور نصب کپی شد" : "Install command copied");
        } catch {
          // ignore
        }
      }
    } else if (act === "rescan") {
      scanPill.textContent = isFa ? "در حال اسکن..." : "Scanning...";
      runtimes = await getSystemRuntimes(true);
      currentRuntime = runtimes.find((r) => r.id === langId) || runtimes[0];
      const count = runtimes.filter((r) => r.installed).length;
      scanPill.textContent = isFa ? `${count} زبان نصب‌شده` : `${count} installed`;
      renderLanguageSelectOptions(selectEl, runtimes, langId);
      renderMissingBanner(missingBanner, currentRuntime);
      showToast?.(
        isFa
          ? `اسکن سیستم انجام شد: ${count} زبان نصب‌شده شناسایی شد`
          : `System scan complete: ${count} installed languages detected`
      );
    } else if (act === "save-file") {
      const ext = currentRuntime?.extension || "txt";
      const stem = (filenameEl.value || "main").trim() || "main";
      if (isTauriRuntime()) {
        try {
          const savedPath = await invoke("save_code_file_dialog", {
            defaultName: stem,
            language: langId,
            extension: ext,
            code: codeArea.value,
          });
          if (savedPath) {
            showToast?.(isFa ? `فایل کد ذخیره شد: ${savedPath}` : `Saved code file: ${savedPath}`);
          }
        } catch (err) {
          showToast?.(String(err));
        }
      } else {
        triggerBrowserDownload(`${stem}.${ext}`, codeArea.value);
        showToast?.(isFa ? `فایل ${stem}.${ext} دانلود شد` : `Downloaded ${stem}.${ext}`);
      }
    } else if (act === "delete") {
      box.remove();
      onMutate?.();
    }
  });

  attachBoxResizer(box, {
    minWidth: 360,
    minHeight: 240,
    onResizeEnd: () => {
      updateLineNumbers(codeArea, gutterEl);
      onMutate?.();
    },
  });
  updateLineNumbers(codeArea, gutterEl);
  mountedCodeBoxes.add(box);
}

export async function hydrateCodeRunnerBlocks(surfaceEl, onMutate, showToast) {
  if (!surfaceEl) return;
  const boxes = Array.from(surfaceEl.querySelectorAll(".notera-code-runner"));
  if (boxes.length === 0) return;

  const runtimes = await getSystemRuntimes(false);
  for (const box of boxes) {
    if (mountedCodeBoxes.has(box)) continue;
    mountCodeRunnerBox(box, runtimes, onMutate, showToast);
  }
}

export async function createNewCodeRunnerHtml() {
  const runtimes = await getSystemRuntimes(false);
  const chosen = pickDefaultLanguage(runtimes);
  return (
    buildCodeRunnerBlockHtml({
      language: chosen.id,
      code: chosen.default_code,
      filename: chosen.id === "java" ? "Main" : "main",
      stdin: "",
    }) + "<p><br></p>"
  );
}
