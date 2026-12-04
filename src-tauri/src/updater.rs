#[cfg(not(any(target_os = "android", target_os = "ios")))]
use crate::models::UpdateProgressPayload;
use crate::models::{UpdateCheckResult, UpdaterStatus};
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use futures_util::StreamExt;
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use notera_installer_core::{compare_semver, crypto::verify_downloaded_artifact};
use serde::Deserialize;
use std::cmp::Ordering as CmpOrdering;
use std::collections::HashMap;
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use std::io::Write;
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use tauri::Emitter;
use tauri::{AppHandle, State};

pub const UPDATE_FEED_URL: &str =
    "https://github.com/thaarfknight-star/notera/releases/latest/download/latest.json";

/// Embedded Ed25519 minisign public key (matches GitHub Actions TAURI_SIGNING_PRIVATE_KEY).
pub const EMBEDDED_PUBKEY: &str = "dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IDM2QUJEMEFBODBENkYyOTgKUldRMnE5Q3FnTmJ5bUZPL2JWQmRpdnVESXRkV3F5MWwxNGlZK0MwcUNqTm5DUkNLRVdaeEwzSHAK";

#[cfg(any(target_os = "android", target_os = "ios"))]
fn compare_semver(a: &str, b: &str) -> CmpOrdering {
    let parse = |s: &str| -> (u64, u64, u64) {
        let mut it = s.trim().trim_start_matches('v').split('.');
        let maj = it.next().and_then(|v| v.parse().ok()).unwrap_or(0);
        let min = it.next().and_then(|v| v.parse().ok()).unwrap_or(0);
        let pat = it.next().and_then(|v| v.parse().ok()).unwrap_or(0);
        (maj, min, pat)
    };
    parse(a).cmp(&parse(b))
}

#[allow(dead_code)]
#[derive(Debug, Deserialize)]
struct UpdateFeedPlatform {
    url: String,
    signature: String,
    #[serde(default)]
    sha256: String,
}

#[allow(dead_code)]
#[derive(Debug, Deserialize)]
struct UpdateFeed {
    version: String,
    #[serde(default)]
    notes: Option<String>,
    #[serde(default)]
    pub_date: Option<String>,
    platforms: HashMap<String, UpdateFeedPlatform>,
}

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

async fn fetch_feed() -> Result<UpdateFeed, String> {
    let client = reqwest::Client::builder()
        .user_agent("Notera-Updater/1.0")
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))?;
    let resp = client
        .get(UPDATE_FEED_URL)
        .send()
        .await
        .map_err(|e| format!("Failed to reach update feed: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("Update feed returned HTTP {}", resp.status()));
    }
    resp.json::<UpdateFeed>()
        .await
        .map_err(|e| format!("Invalid update feed JSON: {e}"))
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
        return Err("Updater signing key is not configured.".to_string());
    }

    let feed = fetch_feed().await?;
    let remote = feed.version.trim_start_matches('v').to_string();
    if compare_semver(&current_version, &remote) == CmpOrdering::Less {
        Ok(UpdateCheckResult {
            available: true,
            current_version,
            latest_version: Some(remote),
            body: feed.notes,
            date: feed.pub_date,
        })
    } else {
        Ok(UpdateCheckResult {
            available: false,
            current_version,
            latest_version: None,
            body: None,
            date: None,
        })
    }
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
#[tauri::command]
pub async fn download_and_install_update(
    app: AppHandle,
    state: State<'_, UpdaterState>,
) -> Result<(), String> {
    if !state.configured.load(Ordering::Relaxed) {
        return Err("Updater signing key is not configured.".to_string());
    }

    let current_version = app.package_info().version.to_string();
    let feed = fetch_feed().await?;
    let remote = feed.version.trim_start_matches('v').to_string();
    if compare_semver(&current_version, &remote) != CmpOrdering::Less {
        return Err("Already up to date.".to_string());
    }

    let platform = feed
        .platforms
        .get("windows-x86_64")
        .or_else(|| feed.platforms.get("windows-x86_64-nsis"))
        .ok_or_else(|| "No Windows x86_64 installer found in update feed.".to_string())?;

    if platform.signature.trim().is_empty() {
        return Err("Refusing to install unsigned update package.".to_string());
    }

    let client = reqwest::Client::builder()
        .user_agent("Notera-Updater/1.0")
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))?;

    let resp = client
        .get(&platform.url)
        .send()
        .await
        .map_err(|e| format!("Download failed: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!(
            "Installer download returned HTTP {}",
            resp.status()
        ));
    }

    let total = resp.content_length();
    let temp_setup = std::env::temp_dir().join(format!("Notera-{remote}-setup.exe"));
    let mut file = std::fs::File::create(&temp_setup)
        .map_err(|e| format!("Failed to create temp installer: {e}"))?;

    let mut downloaded: u64 = 0;
    let mut stream = resp.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let bytes = chunk.map_err(|e| format!("Download stream error: {e}"))?;
        file.write_all(&bytes)
            .map_err(|e| format!("Failed writing installer: {e}"))?;
        downloaded += bytes.len() as u64;
        let percent = total
            .filter(|t| *t > 0)
            .map(|t| ((downloaded as f64 / t as f64) * 90.0).min(90.0))
            .unwrap_or(0.0);
        let _ = app.emit(
            "notera://updater-progress",
            UpdateProgressPayload {
                stage: "downloading".to_string(),
                downloaded,
                total,
                percent,
            },
        );
    }
    drop(file);

    let _ = app.emit(
        "notera://updater-progress",
        UpdateProgressPayload {
            stage: "verifying".to_string(),
            downloaded,
            total: Some(downloaded),
            percent: 95.0,
        },
    );

    if let Err(err) = verify_downloaded_artifact(
        &temp_setup,
        &platform.sha256,
        &platform.signature,
        EMBEDDED_PUBKEY,
    ) {
        let _ = std::fs::remove_file(&temp_setup);
        return Err(format!("Update verification failed — aborted: {err}"));
    }

    let _ = app.emit(
        "notera://updater-progress",
        UpdateProgressPayload {
            stage: "installed".to_string(),
            downloaded,
            total: Some(downloaded),
            percent: 100.0,
        },
    );

    Command::new(&temp_setup)
        .arg("--update")
        .spawn()
        .map_err(|e| format!("Failed to launch Notera Setup: {e}"))?;

    app.exit(0);
    Ok(())
}

#[cfg(any(target_os = "android", target_os = "ios"))]
#[tauri::command]
pub async fn download_and_install_update(
    _app: AppHandle,
    _state: State<'_, UpdaterState>,
) -> Result<(), String> {
    Err("On Android, please download the latest Notera APK from GitHub Releases.".to_string())
}

#[tauri::command]
pub fn restart_app(app: AppHandle) {
    app.restart();
}

#[cfg(all(test, not(any(target_os = "android", target_os = "ios"))))]
mod tests {
    use super::*;

    #[test]
    fn embedded_pubkey_decodes_cleanly() {
        notera_installer_core::crypto::decode_pubkey(EMBEDDED_PUBKEY)
            .expect("EMBEDDED_PUBKEY must be a valid Ed25519 minisign public key");
    }
}
