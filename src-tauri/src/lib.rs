mod coderunner;
mod crypto;
mod db;
mod io;
mod models;
mod updater;

use db::Database;
use io::{export_document_to_path, extract_pdf_printout, import_document_from_path};
use models::{
    AppSettings, IndexProgressPayload, Notebook, Page, PdfPrintoutPayload, SearchHit, Section,
    TagInfo, WorkspaceSnapshot,
};
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, State};
use updater::{
    check_updates, download_and_install_update, get_updater_status, restart_app, UpdaterState,
};

#[cfg(not(any(target_os = "android", target_os = "ios")))]
fn pick_file_native(filter_name: &str, exts: &[&str]) -> Option<PathBuf> {
    rfd::FileDialog::new()
        .add_filter(filter_name, exts)
        .pick_file()
}

#[cfg(any(target_os = "android", target_os = "ios"))]
fn pick_file_native(_filter_name: &str, _exts: &[&str]) -> Option<PathBuf> {
    None
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
fn save_file_native(default_name: &str, filter_name: &str, exts: &[&str]) -> Option<PathBuf> {
    rfd::FileDialog::new()
        .set_file_name(default_name)
        .add_filter(filter_name, exts)
        .save_file()
}

#[cfg(any(target_os = "android", target_os = "ios"))]
fn save_file_native(default_name: &str, _filter_name: &str, _exts: &[&str]) -> Option<PathBuf> {
    let dir = std::env::temp_dir().join("notera-exports");
    let _ = std::fs::create_dir_all(&dir);
    Some(dir.join(default_name))
}

#[tauri::command]
async fn import_file_bytes(
    section_id: String,
    filename: String,
    data_base64: String,
    state: State<'_, DbState>,
) -> Result<Page, String> {
    let imported =
        tauri::async_runtime::spawn_blocking(move || -> Result<io::ImportedDocument, String> {
            use base64::Engine;
            let bytes = base64::engine::general_purpose::STANDARD
                .decode(data_base64.trim())
                .map_err(|e| format!("Invalid file base64: {e}"))?;
            let safe_name: String = filename
                .chars()
                .map(|c| {
                    if c.is_alphanumeric() || c == '.' || c == '-' || c == '_' {
                        c
                    } else {
                        '_'
                    }
                })
                .collect();
            let tmp = std::env::temp_dir()
                .join(format!("notera-import-{}-{safe_name}", std::process::id()));
            std::fs::write(&tmp, bytes).map_err(|e| format!("Write temp import failed: {e}"))?;
            let res = import_document_from_path(&tmp);
            let _ = std::fs::remove_file(&tmp);
            res
        })
        .await
        .map_err(|e| format!("import thread failed: {e}"))??;

    let mut db = state
        .conn
        .lock()
        .map_err(|_| "DB lock poisoned".to_string())?;
    let page = db.create_page(
        &section_id,
        &imported.title,
        &imported.content,
        &imported.content_html,
    )?;
    Ok(page)
}

#[derive(Debug, Clone, serde::Serialize)]
struct PlatformInfo {
    os: String,
    arch: String,
    version: String,
}

#[tauri::command]
fn get_platform_info(app: AppHandle) -> PlatformInfo {
    PlatformInfo {
        os: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        version: app.package_info().version.to_string(),
    }
}

#[tauri::command]
fn import_shared_text(
    section_id: String,
    title: String,
    text: String,
    state: State<'_, DbState>,
) -> Result<Page, String> {
    let mut db = state
        .conn
        .lock()
        .map_err(|_| "DB lock poisoned".to_string())?;
    let clean_title = if title.trim().is_empty() {
        "Shared Note".to_string()
    } else {
        title
    };
    let escaped = text
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('\n', "<br/>");
    let html = format!("<p>{escaped}</p>");
    db.create_page(&section_id, &clean_title, &text, &html)
}

struct DbState {
    conn: Mutex<Database>,
    db_path: PathBuf,
}

#[tauri::command]
fn load_workspace(app: AppHandle, state: State<'_, DbState>) -> Result<WorkspaceSnapshot, String> {
    let db = state
        .conn
        .lock()
        .map_err(|_| "DB lock poisoned".to_string())?;
    db.load_workspace(&app.package_info().version.to_string())
}

#[tauri::command]
fn create_notebook(
    title: String,
    color: String,
    state: State<'_, DbState>,
) -> Result<Notebook, String> {
    let mut db = state
        .conn
        .lock()
        .map_err(|_| "DB lock poisoned".to_string())?;
    db.create_notebook(&title, &color)
}

#[tauri::command]
fn rename_notebook(
    id: String,
    title: String,
    color: Option<String>,
    state: State<'_, DbState>,
) -> Result<(), String> {
    let mut db = state
        .conn
        .lock()
        .map_err(|_| "DB lock poisoned".to_string())?;
    db.rename_notebook(&id, &title, color.as_deref())
}

#[tauri::command]
fn delete_notebook(id: String, state: State<'_, DbState>) -> Result<(), String> {
    let mut db = state
        .conn
        .lock()
        .map_err(|_| "DB lock poisoned".to_string())?;
    db.delete_notebook(&id)
}

#[tauri::command]
fn reorder_notebooks(ordered_ids: Vec<String>, state: State<'_, DbState>) -> Result<(), String> {
    let mut db = state
        .conn
        .lock()
        .map_err(|_| "DB lock poisoned".to_string())?;
    db.reorder_notebooks(&ordered_ids)
}

#[tauri::command]
fn create_section(
    notebook_id: String,
    title: String,
    color: String,
    state: State<'_, DbState>,
) -> Result<Section, String> {
    let mut db = state
        .conn
        .lock()
        .map_err(|_| "DB lock poisoned".to_string())?;
    db.create_section(&notebook_id, &title, &color)
}

#[tauri::command]
fn rename_section(id: String, title: String, state: State<'_, DbState>) -> Result<(), String> {
    let mut db = state
        .conn
        .lock()
        .map_err(|_| "DB lock poisoned".to_string())?;
    db.rename_section(&id, &title)
}

#[tauri::command]
fn delete_section(id: String, state: State<'_, DbState>) -> Result<(), String> {
    let mut db = state
        .conn
        .lock()
        .map_err(|_| "DB lock poisoned".to_string())?;
    db.delete_section(&id)
}

#[tauri::command]
fn reorder_sections(
    notebook_id: String,
    ordered_ids: Vec<String>,
    state: State<'_, DbState>,
) -> Result<(), String> {
    let mut db = state
        .conn
        .lock()
        .map_err(|_| "DB lock poisoned".to_string())?;
    db.reorder_sections(&notebook_id, &ordered_ids)
}

#[tauri::command]
fn create_page(
    section_id: String,
    title: String,
    content: String,
    content_html: Option<String>,
    state: State<'_, DbState>,
) -> Result<Page, String> {
    let mut db = state
        .conn
        .lock()
        .map_err(|_| "DB lock poisoned".to_string())?;
    db.create_page(
        &section_id,
        &title,
        &content,
        content_html.as_deref().unwrap_or(""),
    )
}

#[tauri::command]
fn update_page(
    id: String,
    title: String,
    content: String,
    content_html: Option<String>,
    state: State<'_, DbState>,
) -> Result<String, String> {
    let mut db = state
        .conn
        .lock()
        .map_err(|_| "DB lock poisoned".to_string())?;
    db.update_page(&id, &title, &content, content_html.as_deref().unwrap_or(""))
}

#[tauri::command]
fn set_page_tags(
    page_id: String,
    tags: Vec<String>,
    state: State<'_, DbState>,
) -> Result<Vec<TagInfo>, String> {
    let mut db = state
        .conn
        .lock()
        .map_err(|_| "DB lock poisoned".to_string())?;
    db.set_page_tags(&page_id, &tags)?;
    db.list_tags()
}

#[tauri::command]
fn toggle_favorite(id: String, is_favorite: bool, state: State<'_, DbState>) -> Result<(), String> {
    let mut db = state
        .conn
        .lock()
        .map_err(|_| "DB lock poisoned".to_string())?;
    db.toggle_favorite(&id, is_favorite)
}

#[tauri::command]
fn set_trashed(id: String, is_trashed: bool, state: State<'_, DbState>) -> Result<(), String> {
    let mut db = state
        .conn
        .lock()
        .map_err(|_| "DB lock poisoned".to_string())?;
    db.set_trashed(&id, is_trashed)
}

#[tauri::command]
fn delete_page_permanently(id: String, state: State<'_, DbState>) -> Result<(), String> {
    let mut db = state
        .conn
        .lock()
        .map_err(|_| "DB lock poisoned".to_string())?;
    db.delete_page_permanently(&id)
}

#[tauri::command]
fn reorder_pages(
    section_id: String,
    ordered_ids: Vec<String>,
    state: State<'_, DbState>,
) -> Result<(), String> {
    let mut db = state
        .conn
        .lock()
        .map_err(|_| "DB lock poisoned".to_string())?;
    db.reorder_pages(&section_id, &ordered_ids)
}

#[tauri::command]
fn search_pages(
    query: String,
    tag: Option<String>,
    state: State<'_, DbState>,
) -> Result<Vec<SearchHit>, String> {
    let db = state
        .conn
        .lock()
        .map_err(|_| "DB lock poisoned".to_string())?;
    db.search_pages(&query, tag.as_deref())
}

#[tauri::command]
async fn import_file_dialog(
    section_id: String,
    state: State<'_, DbState>,
) -> Result<Option<Page>, String> {
    let picked = tauri::async_runtime::spawn_blocking(|| {
        pick_file_native(
            "Documents",
            &["txt", "md", "markdown", "html", "htm", "rtf", "docx", "pdf"],
        )
    })
    .await
    .map_err(|e| format!("dialog join failed: {e}"))?;

    let Some(path) = picked else {
        return Ok(None);
    };

    let imported = tauri::async_runtime::spawn_blocking(move || import_document_from_path(&path))
        .await
        .map_err(|e| format!("import thread failed: {e}"))??;

    let mut db = state
        .conn
        .lock()
        .map_err(|_| "DB lock poisoned".to_string())?;
    let page = db.create_page(
        &section_id,
        &imported.title,
        &imported.content,
        &imported.content_html,
    )?;
    Ok(Some(page))
}

#[tauri::command]
async fn import_file_path(
    section_id: String,
    path: String,
    state: State<'_, DbState>,
) -> Result<Page, String> {
    let pb = PathBuf::from(path);
    let imported = tauri::async_runtime::spawn_blocking(move || import_document_from_path(&pb))
        .await
        .map_err(|e| format!("import thread failed: {e}"))??;

    let mut db = state
        .conn
        .lock()
        .map_err(|_| "DB lock poisoned".to_string())?;
    db.create_page(
        &section_id,
        &imported.title,
        &imported.content,
        &imported.content_html,
    )
}

#[tauri::command]
async fn export_page_dialog(
    page_id: String,
    format: String,
    state: State<'_, DbState>,
) -> Result<Option<String>, String> {
    let page = {
        let db = state
            .conn
            .lock()
            .map_err(|_| "DB lock poisoned".to_string())?;
        db.get_page_by_id(&page_id)?
    };

    let ext = format.trim().to_ascii_lowercase();
    let default_name = format!(
        "{}.{}",
        page.title
            .chars()
            .map(
                |c| if c.is_alphanumeric() || c == ' ' || c == '-' || c == '_' {
                    c
                } else {
                    '_'
                }
            )
            .collect::<String>()
            .trim(),
        ext
    );

    let ext_clone = ext.clone();
    let target = tauri::async_runtime::spawn_blocking(move || {
        save_file_native(&default_name, &ext_clone.to_uppercase(), &[&ext_clone])
    })
    .await
    .map_err(|e| format!("save dialog failed: {e}"))?;

    let Some(out_path) = target else {
        return Ok(None);
    };

    let out_str = out_path.display().to_string();
    tauri::async_runtime::spawn_blocking(move || export_document_to_path(&page, &ext, &out_path))
        .await
        .map_err(|e| format!("export thread failed: {e}"))??;

    Ok(Some(out_str))
}

#[tauri::command]
fn save_page_audio(
    page_id: String,
    audio_json: String,
    state: State<'_, DbState>,
) -> Result<String, String> {
    let mut db = state
        .conn
        .lock()
        .map_err(|_| "DB lock poisoned".to_string())?;
    db.save_page_audio(&page_id, &audio_json)
}

#[tauri::command]
fn lock_section(
    app: AppHandle,
    section_id: String,
    password: String,
    state: State<'_, DbState>,
) -> Result<WorkspaceSnapshot, String> {
    let mut db = state
        .conn
        .lock()
        .map_err(|_| "DB lock poisoned".to_string())?;
    db.lock_section(&section_id, &password)?;
    db.load_workspace(&app.package_info().version.to_string())
}

#[tauri::command]
fn unlock_section(
    app: AppHandle,
    section_id: String,
    password: String,
    state: State<'_, DbState>,
) -> Result<WorkspaceSnapshot, String> {
    let mut db = state
        .conn
        .lock()
        .map_err(|_| "DB lock poisoned".to_string())?;
    db.unlock_section(&section_id, &password)?;
    db.load_workspace(&app.package_info().version.to_string())
}

#[tauri::command]
async fn backup_workspace_zip(
    app: AppHandle,
    state: State<'_, DbState>,
) -> Result<Option<String>, String> {
    {
        let db = state
            .conn
            .lock()
            .map_err(|_| "DB lock poisoned".to_string())?;
        db.checkpoint_wal()?;
    }
    let db_path = state.db_path.clone();
    let version = app.package_info().version.to_string();

    let target = tauri::async_runtime::spawn_blocking(|| {
        save_file_native("notera-backup.zip", "ZIP Archive", &["zip"])
    })
    .await
    .map_err(|e| format!("backup dialog failed: {e}"))?;

    let Some(out_path) = target else {
        return Ok(None);
    };
    let out_str = out_path.display().to_string();

    tauri::async_runtime::spawn_blocking(move || -> Result<(), String> {
        use std::io::Write;
        let db_bytes = std::fs::read(&db_path).map_err(|e| format!("read db failed: {e}"))?;
        let file =
            std::fs::File::create(&out_path).map_err(|e| format!("create zip failed: {e}"))?;
        let mut z = zip::ZipWriter::new(file);
        let opts = zip::write::SimpleFileOptions::default()
            .compression_method(zip::CompressionMethod::Deflated);
        z.start_file("notera.db", opts).map_err(|e| e.to_string())?;
        z.write_all(&db_bytes).map_err(|e| e.to_string())?;
        let meta = serde_json::json!({
            "app": "Notera",
            "version": version,
            "created_at": chrono::Utc::now().to_rfc3339(),
        });
        z.start_file("backup-meta.json", opts)
            .map_err(|e| e.to_string())?;
        z.write_all(meta.to_string().as_bytes())
            .map_err(|e| e.to_string())?;
        z.finish().map_err(|e| e.to_string())?;
        Ok(())
    })
    .await
    .map_err(|e| format!("backup thread failed: {e}"))??;

    Ok(Some(out_str))
}

#[tauri::command]
async fn restore_workspace_zip(
    app: AppHandle,
    state: State<'_, DbState>,
) -> Result<Option<WorkspaceSnapshot>, String> {
    let picked = tauri::async_runtime::spawn_blocking(|| pick_file_native("ZIP Archive", &["zip"]))
        .await
        .map_err(|e| format!("restore dialog failed: {e}"))?;

    let Some(zip_path) = picked else {
        return Ok(None);
    };

    let db_bytes = tauri::async_runtime::spawn_blocking(move || -> Result<Vec<u8>, String> {
        use std::io::Read;
        let f =
            std::fs::File::open(&zip_path).map_err(|e| format!("open backup zip failed: {e}"))?;
        let mut archive = zip::ZipArchive::new(f).map_err(|e| format!("invalid zip: {e}"))?;
        let mut entry = archive
            .by_name("notera.db")
            .map_err(|_| "Invalid Notera backup: missing notera.db".to_string())?;
        let mut buf = Vec::new();
        entry
            .read_to_end(&mut buf)
            .map_err(|e| format!("read notera.db failed: {e}"))?;
        if !buf.starts_with(b"SQLite format 3") {
            return Err("Invalid SQLite database inside backup archive.".to_string());
        }
        Ok(buf)
    })
    .await
    .map_err(|e| format!("restore thread failed: {e}"))??;

    let db_path = state.db_path.clone();
    let mut guard = state
        .conn
        .lock()
        .map_err(|_| "DB lock poisoned".to_string())?;
    let _ = guard.checkpoint_wal();
    std::fs::write(&db_path, &db_bytes).map_err(|e| format!("write restored db failed: {e}"))?;
    *guard = Database::open(&db_path)?;
    let snap = guard.load_workspace(&app.package_info().version.to_string())?;
    Ok(Some(snap))
}

#[tauri::command]
fn save_page_annotations(
    page_id: String,
    ink_json: String,
    printout_json: String,
    state: State<'_, DbState>,
) -> Result<String, String> {
    let mut db = state
        .conn
        .lock()
        .map_err(|_| "DB lock poisoned".to_string())?;
    db.save_page_annotations(&page_id, &ink_json, &printout_json)
}

#[tauri::command]
async fn pick_pdf_printout_dialog() -> Result<Option<PdfPrintoutPayload>, String> {
    let picked = tauri::async_runtime::spawn_blocking(|| pick_file_native("PDF", &["pdf"]))
        .await
        .map_err(|e| format!("pdf dialog failed: {e}"))?;

    let Some(path) = picked else {
        return Ok(None);
    };
    let payload = tauri::async_runtime::spawn_blocking(move || extract_pdf_printout(&path))
        .await
        .map_err(|e| format!("pdf thread failed: {e}"))??;
    Ok(Some(payload))
}

#[tauri::command]
fn rebuild_search_index(app: AppHandle, state: State<'_, DbState>) -> Result<(), String> {
    let db_path = state.db_path.clone();
    std::thread::spawn(move || {
        if let Ok(mut bg_db) = Database::open(&db_path) {
            let total_result = bg_db.rebuild_fts_index(|indexed, total| {
                let _ = app.emit(
                    "notera://index-progress",
                    IndexProgressPayload {
                        indexed,
                        total,
                        done: false,
                    },
                );
            });
            let total = total_result.unwrap_or(0);
            let _ = app.emit(
                "notera://index-progress",
                IndexProgressPayload {
                    indexed: total,
                    total,
                    done: true,
                },
            );
        }
    });
    Ok(())
}

#[tauri::command]
fn save_settings(settings: AppSettings, state: State<'_, DbState>) -> Result<(), String> {
    let mut db = state
        .conn
        .lock()
        .map_err(|_| "DB lock poisoned".to_string())?;
    db.save_settings(&settings)
}

#[derive(Debug, Clone, serde::Serialize)]
struct PrinterInfo {
    name: String,
    is_default: bool,
    status: String,
}

#[tauri::command]
async fn list_system_printers() -> Result<Vec<PrinterInfo>, String> {
    tauri::async_runtime::spawn_blocking(|| {
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            let script = "Get-CimInstance -ClassName Win32_Printer | Select-Object Name, Default, PrinterStatus | ConvertTo-Json -Compress";
            if let Ok(output) = std::process::Command::new("powershell")
                .args(["-NoProfile", "-NonInteractive", "-Command", script])
                .creation_flags(CREATE_NO_WINDOW)
                .output()
            {
                if output.status.success() {
                    let text = String::from_utf8_lossy(&output.stdout).trim().to_string();
                    if !text.is_empty() {
                        if let Ok(val) = serde_json::from_str::<serde_json::Value>(&text) {
                            let arr: Vec<&serde_json::Value> = match &val {
                                serde_json::Value::Array(items) => items.iter().collect(),
                                obj @ serde_json::Value::Object(_) => vec![obj],
                                _ => Vec::new(),
                            };
                            let mut printers: Vec<PrinterInfo> = arr
                                .into_iter()
                                .filter_map(|item| {
                                    let name = item.get("Name")?.as_str()?.trim().to_string();
                                    if name.is_empty() {
                                        return None;
                                    }
                                    let is_default = item
                                        .get("Default")
                                        .and_then(|v| v.as_bool())
                                        .unwrap_or(false);
                                    Some(PrinterInfo {
                                        name,
                                        is_default,
                                        status: "Ready".to_string(),
                                    })
                                })
                                .collect();
                            if !printers.is_empty() {
                                printers.sort_by(|a, b| {
                                    b.is_default.cmp(&a.is_default).then(a.name.cmp(&b.name))
                                });
                                return Ok(printers);
                            }
                        }
                    }
                }
            }
        }
        #[cfg(target_os = "android")]
        return Ok(vec![PrinterInfo {
            name: "Android Print Service".to_string(),
            is_default: true,
            status: "Ready".to_string(),
        }]);
        #[cfg(not(target_os = "android"))]
        Ok(vec![PrinterInfo {
            name: "Microsoft Print to PDF".to_string(),
            is_default: true,
            status: "Ready".to_string(),
        }])
    })
    .await
    .map_err(|e| format!("task join error: {e}"))?
}

#[tauri::command]
async fn save_exported_file_dialog(
    default_name: String,
    ext: String,
    data_base64: String,
) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        use base64::Engine;
        let bytes = base64::engine::general_purpose::STANDARD
            .decode(data_base64.trim())
            .map_err(|e| format!("Invalid export data: {e}"))?;
        let Some(path) = save_file_native(&default_name, &ext.to_uppercase(), &[ext.as_str()])
        else {
            return Ok(None);
        };
        std::fs::write(&path, bytes).map_err(|e| format!("Failed saving file: {e}"))?;
        Ok(Some(path.display().to_string()))
    })
    .await
    .map_err(|e| format!("task join error: {e}"))?
}

#[tauri::command]
async fn detect_installed_languages() -> Result<Vec<coderunner::LanguageRuntimeInfo>, String> {
    tauri::async_runtime::spawn_blocking(coderunner::detect_installed_languages)
        .await
        .map_err(|e| format!("language scan failed: {e}"))
}

#[tauri::command]
async fn run_code_snippet(
    language: String,
    code: String,
    stdin: Option<String>,
) -> Result<coderunner::CodeRunResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        coderunner::run_code_snippet(&language, &code, stdin.as_deref())
    })
    .await
    .map_err(|e| format!("code runner task failed: {e}"))
}

#[tauri::command]
async fn save_code_file_dialog(
    default_name: String,
    language: String,
    extension: String,
    code: String,
) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let ext = coderunner::resolve_extension(&language, &extension);
        let stem = coderunner::sanitize_file_stem(&default_name);
        let file_name = format!("{stem}.{ext}");
        let filter_label = format!("{} Source (*.{ext})", language.to_uppercase());
        let Some(path) = save_file_native(&file_name, &filter_label, &[ext.as_str(), "txt"]) else {
            return Ok(None);
        };
        std::fs::write(&path, code.as_bytes())
            .map_err(|e| format!("Failed saving code file: {e}"))?;
        Ok(Some(path.display().to_string()))
    })
    .await
    .map_err(|e| format!("save code task failed: {e}"))?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .map_err(|e| format!("resolve app_data_dir failed: {e}"))?;
            let db_path = data_dir.join("notera.db");
            let database = Database::open(&db_path)?;

            app.manage(DbState {
                conn: Mutex::new(database),
                db_path,
            });

            app.manage(UpdaterState::new(!updater::EMBEDDED_PUBKEY.is_empty()));
            #[cfg(target_os = "macos")]
            {
                if let Ok(menu) = tauri::menu::Menu::default(app.handle()) {
                    let _ = app.set_menu(menu);
                }
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            load_workspace,
            create_notebook,
            rename_notebook,
            delete_notebook,
            reorder_notebooks,
            create_section,
            rename_section,
            delete_section,
            reorder_sections,
            create_page,
            update_page,
            set_page_tags,
            toggle_favorite,
            set_trashed,
            delete_page_permanently,
            reorder_pages,
            search_pages,
            import_file_dialog,
            import_file_path,
            import_file_bytes,
            import_shared_text,
            get_platform_info,
            export_page_dialog,
            save_page_annotations,
            pick_pdf_printout_dialog,
            save_page_audio,
            lock_section,
            unlock_section,
            backup_workspace_zip,
            restore_workspace_zip,
            rebuild_search_index,
            save_settings,
            get_updater_status,
            check_updates,
            download_and_install_update,
            restart_app,
            list_system_printers,
            save_exported_file_dialog,
            detect_installed_languages,
            run_code_snippet,
            save_code_file_dialog,
        ]);

    if let Err(err) = builder.run(tauri::generate_context!()) {
        eprintln!("Notera failed to start: {err}");
    }
}
