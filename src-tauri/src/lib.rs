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
        rfd::FileDialog::new()
            .add_filter(
                "Documents",
                &["txt", "md", "markdown", "html", "htm", "rtf", "docx", "pdf"],
            )
            .pick_file()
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
        rfd::FileDialog::new()
            .set_file_name(&default_name)
            .add_filter(ext_clone.to_uppercase(), &[&ext_clone])
            .save_file()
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
    let picked = tauri::async_runtime::spawn_blocking(|| {
        rfd::FileDialog::new()
            .add_filter("PDF", &["pdf"])
            .pick_file()
    })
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

            let updater_ok = app
                .handle()
                .plugin(tauri_plugin_updater::Builder::new().build())
                .is_ok();
            app.manage(UpdaterState::new(updater_ok));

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
            export_page_dialog,
            save_page_annotations,
            pick_pdf_printout_dialog,
            rebuild_search_index,
            save_settings,
            get_updater_status,
            check_updates,
            download_and_install_update,
            restart_app,
        ]);

    if let Err(err) = builder.run(tauri::generate_context!()) {
        eprintln!("Notera failed to start: {err}");
    }
}
