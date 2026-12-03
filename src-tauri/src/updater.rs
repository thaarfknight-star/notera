use crate::models::{UpdateCheckResult, UpdateProgressPayload, UpdaterStatus};
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_updater::UpdaterExt;

pub struct UpdaterState {
    pub configured: AtomicBool,
}

impl UpdaterState {
    pub fn new(configured: bool) -> Self {
        Self {
            configured: AtomicBool::new(configured),
        }
    }
}

#[tauri::command]
pub fn get_updater_status(app: AppHandle, state: State<'_, UpdaterState>) -> UpdaterStatus {
    let configured = state.configured.load(Ordering::Relaxed);
    UpdaterStatus {
        configured,
        current_version: app.package_info().version.to_string(),
        reason: if configured {
            None
        } else {
            Some("Updater public key is not configured yet.".to_string())
        },
    }
}

#[tauri::command]
pub async fn check_updates(
    app: AppHandle,
    state: State<'_, UpdaterState>,
) -> Result<UpdateCheckResult, String> {
    let current_version = app.package_info().version.to_string();
    if !state.configured.load(Ordering::Relaxed) {
        return Err("Updater signing key is not configured in tauri.conf.json yet.".to_string());
    }

    let updater = app
        .updater()
        .map_err(|e| format!("Failed to initialize updater: {e}"))?;

    match updater
        .check()
        .await
        .map_err(|e| format!("Update check failed: {e}"))?
    {
        Some(update) => Ok(UpdateCheckResult {
            available: true,
            current_version,
            latest_version: Some(update.version),
            body: update.body,
            date: update.date.map(|d| d.to_string()),
        }),
        None => Ok(UpdateCheckResult {
            available: false,
            current_version,
            latest_version: None,
            body: None,
            date: None,
        }),
    }
}

#[tauri::command]
pub async fn download_and_install_update(
    app: AppHandle,
    state: State<'_, UpdaterState>,
) -> Result<(), String> {
    if !state.configured.load(Ordering::Relaxed) {
        return Err("Updater signing key is not configured.".to_string());
    }

    let updater = app
        .updater()
        .map_err(|e| format!("Failed to initialize updater: {e}"))?;

    let update = updater
        .check()
        .await
        .map_err(|e| format!("Update check failed: {e}"))?
        .ok_or_else(|| "Already up to date.".to_string())?;

    let mut downloaded: u64 = 0;
    let progress_app = app.clone();
    let verify_app = app.clone();

    update
        .download_and_install(
            move |chunk_length, content_length| {
                downloaded += chunk_length as u64;
                let percent = content_length
                    .filter(|t| *t > 0)
                    .map(|t| ((downloaded as f64 / t as f64) * 95.0).min(95.0))
                    .unwrap_or(0.0);
                let _ = progress_app.emit(
                    "notera://updater-progress",
                    UpdateProgressPayload {
                        downloaded,
                        total: content_length,
                        percent,
                        stage: "downloading".to_string(),
                    },
                );
            },
            move || {
                let _ = verify_app.emit(
                    "notera://updater-progress",
                    UpdateProgressPayload {
                        downloaded,
                        total: Some(downloaded),
                        percent: 98.0,
                        stage: "verifying".to_string(),
                    },
                );
            },
        )
        .await
        .map_err(|e| format!("Download and install failed: {e}"))?;

    // Only emit "installed" AFTER signature verification & installation succeeded!
    let _ = app.emit(
        "notera://updater-progress",
        UpdateProgressPayload {
            downloaded: 100,
            total: Some(100),
            percent: 100.0,
            stage: "installed".to_string(),
        },
    );
    Ok(())
}

#[tauri::command]
pub fn restart_app(app: AppHandle) {
    app.restart();
}
