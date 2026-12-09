// Offline-capable Python 3.12 (Pyodide WebAssembly) runner in an isolated Web Worker.
// Downloads Pyodide (~12 MB) once on first run, then executes offline from WebView cache.

const PYODIDE_CDN_BASE = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/";
const EXEC_TIMEOUT_MS = 15000;

const WORKER_SOURCE = `
let pyodideReady = null;
let pyodideInstance = null;

async function ensurePyodide(indexURL) {
  if (pyodideInstance) return pyodideInstance;
  if (!pyodideReady) {
    pyodideReady = (async () => {
      self.postMessage({ type: "status", message: "loading" });
      importScripts(indexURL + "pyodide.js");
      pyodideInstance = await loadPyodide({ indexURL });
      return pyodideInstance;
    })();
  }
  return pyodideReady;
}

self.onmessage = async (ev) => {
  const { id, code, stdin, indexURL } = ev.data || {};
  const start = performance.now();
  try {
    const py = await ensurePyodide(indexURL);
    self.postMessage({ type: "status", message: "running" });

    py.globals.set("__notera_code", String(code || ""));
    py.globals.set("__notera_stdin", String(stdin || ""));

    const rawJson = await py.runPythonAsync(\`
import io, sys, json, traceback

_out = io.StringIO()
_err = io.StringIO()
_old_out, _old_err, _old_in = sys.stdout, sys.stderr, sys.stdin
sys.stdout = _out
sys.stderr = _err
sys.stdin = io.StringIO(__notera_stdin)

_exit_code = 0
try:
    _ns = {"__name__": "__main__"}
    exec(compile(__notera_code, "main.py", "exec"), _ns)
except SystemExit as _se:
    _code = _se.code
    if _code is None:
        _exit_code = 0
    elif isinstance(_code, int):
        _exit_code = _code
    else:
        print(_code, file=sys.stderr)
        _exit_code = 1
except Exception:
    traceback.print_exc(file=_err)
    _exit_code = 1
finally:
    sys.stdout, sys.stderr, sys.stdin = _old_out, _old_err, _old_in

json.dumps({
    "stdout": _out.getvalue(),
    "stderr": _err.getvalue(),
    "exit_code": _exit_code,
})
\`);
    const parsed = JSON.parse(rawJson);
    const duration = Math.round(performance.now() - start);
    self.postMessage({
      type: "result",
      id,
      result: {
        ok: parsed.exit_code === 0,
        stdout: parsed.stdout || "",
        stderr: parsed.stderr || "",
        exit_code: parsed.exit_code,
        duration_ms: duration,
        timed_out: false,
        stage: "run",
        command_line: "python3 main.py (Offline WASM)",
      },
    });
  } catch (err) {
    const duration = Math.round(performance.now() - start);
    const msg = String(err && err.message ? err.message : err);
    self.postMessage({
      type: "result",
      id,
      result: {
        ok: false,
        stdout: "",
        stderr: msg,
        exit_code: 1,
        duration_ms: duration,
        timed_out: false,
        stage: "runtime_error",
        command_line: "python3 main.py (Offline WASM)",
      },
    });
  }
};
`;

let activeWorker = null;
let workerReady = false;
let reqSeq = 0;

function getWorker() {
  if (activeWorker) return activeWorker;
  const blob = new Blob([WORKER_SOURCE], { type: "application/javascript" });
  const url = URL.createObjectURL(blob);
  activeWorker = new Worker(url);
  URL.revokeObjectURL(url);
  return activeWorker;
}

function resetWorker() {
  if (activeWorker) {
    try {
      activeWorker.terminate();
    } catch {
      // ignore
    }
    activeWorker = null;
    workerReady = false;
  }
}

export function runPythonInPyodide(code, stdin = "", onStatus = null, isFa = true) {
  return new Promise((resolve) => {
    const id = ++reqSeq;
    let settled = false;
    let timer = null;

    const finish = (res) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve(res);
    };

    let worker;
    try {
      worker = getWorker();
    } catch (err) {
      finish({
        ok: false,
        stdout: "",
        stderr: isFa
          ? `خطا در راه‌اندازی موتور پایتون: ${err?.message || err}`
          : `Failed to start Python worker: ${err?.message || err}`,
        exit_code: 1,
        duration_ms: 0,
        timed_out: false,
        stage: "runtime_error",
        command_line: "python3 main.py (Offline WASM)",
      });
      return;
    }

    const startTimeout = (ms) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        resetWorker();
        finish({
          ok: false,
          stdout: "",
          stderr: isFa
            ? "[اجرای برنامه پس از ۱۵ ثانیه به دلیل اتمام زمان متوقف شد]"
            : "[Process timed out after 15s and was terminated]",
          exit_code: null,
          duration_ms: ms,
          timed_out: true,
          stage: "run",
          command_line: "python3 main.py (Offline WASM)",
        });
      }, ms);
    };

    // Allow extra time on very first cold download of Pyodide WASM (~12 MB)
    startTimeout(workerReady ? EXEC_TIMEOUT_MS : 60000);

    const onMessage = (ev) => {
      const msg = ev.data || {};
      if (msg.type === "status") {
        if (msg.message === "loading") {
          onStatus?.(
            isFa
              ? "در حال آماده‌سازی موتور آفلاین Python (فقط بار اول)..."
              : "Loading offline Python engine (first run only)..."
          );
        } else if (msg.message === "running") {
          workerReady = true;
          startTimeout(EXEC_TIMEOUT_MS);
          onStatus?.(isFa ? "در حال اجرای پایتون..." : "Running Python...");
        }
        return;
      }
      if (msg.type === "result" && msg.id === id) {
        worker.removeEventListener("message", onMessage);
        worker.removeEventListener("error", onError);
        const res = msg.result;
        if (!res.ok && res.stage === "runtime_error" && /Failed to fetch|NetworkError|importScripts/i.test(res.stderr)) {
          resetWorker();
          res.stderr = isFa
            ? "برای بار اول، جهت دانلود موتور آفلاین پایتون (~۱۲ مگابایت) اتصال اینترنت لازم است. پس از یک‌بار بارگذاری، کاملاً آفلاین اجرا می‌شود."
            : "Internet connection is required once to download the offline Python engine (~12 MB). After that, it runs 100% offline.";
        }
        finish(res);
      }
    };

    const onError = (err) => {
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("error", onError);
      resetWorker();
      finish({
        ok: false,
        stdout: "",
        stderr: isFa
          ? `خطای موتور پایتون: ${err?.message || "بررسی اتصال اینترنت برای بار اول"}`
          : `Python worker error: ${err?.message || "check internet connection on first load"}`,
        exit_code: 1,
        duration_ms: 0,
        timed_out: false,
        stage: "runtime_error",
        command_line: "python3 main.py (Offline WASM)",
      });
    };

    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", onError);
    worker.postMessage({
      id,
      code,
      stdin: stdin || "",
      indexURL: PYODIDE_CDN_BASE,
    });
  });
}
