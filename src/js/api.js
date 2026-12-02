// Tauri v2 global IPC bridge (works with withGlobalTauri: true, zero bundler needed)
const tauri = () => window.__TAURI__ || null;

export function isTauriRuntime() {
  return Boolean(tauri()?.core?.invoke);
}

export async function invoke(cmd, args = {}) {
  const api = tauri();
  if (api?.core?.invoke) {
    return api.core.invoke(cmd, args);
  }
  throw new Error(`Tauri runtime unavailable for command: ${cmd}`);
}

export async function listen(eventName, handler) {
  const api = tauri();
  if (api?.event?.listen) {
    return api.event.listen(eventName, handler);
  }
  return () => {};
}

export function getAppWindow() {
  const api = tauri();
  return api?.window?.getCurrentWindow ? api.window.getCurrentWindow() : null;
}
