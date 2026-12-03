use crate::models::{UpdateCheckResult, UpdateProgressPayload, UpdaterStatus};
use futures_util::StreamExt;
use notera_installer_core::{
    crypto::{sha256_file_hex, verify_minisign_file},
    is_newer_version,
};
use serde::Deserialize;
use std::collections::HashMap;
use std::io::Write;
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{AppHandle, Emitter, State};

pub const UPDATE_FEED_URL: &str =
    "https://github.com/thaarfknight-star/notera/releases/latest/download/latest.json";

/// Embedded Ed25519 minisign public key (matches GitHub Actions TAURI_SIGNING_PRIVATE_KEY).
pub const EMBEDDED_PUBKEY: &str = "dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IDM2QUJEMEFBODBENkYyOTgKVWxjMnE5Q3FnTmJ5bUZPL2JWQmRpdnVESXRkV3F5MWwxNGlZK0MwcUNqTm5DUkNLRVdaeEwzSHAK";

#[derive(Debug, Deserialize)]
struct UpdateFeedPlatform {
    url: String,
    signature: String,
    #[serde(default)]
    sha256: Option<String>,
}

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
    if is_newer_version(&current_version, &remote) {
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
    if !is_newer_version(&current_version, &remote) {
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

    if let Some(expected_sha) = &platform.sha256 {
        let actual_sha = sha256_file_hex(&temp_setup)
            .map_err(|e| format!("SHA-256 verification failed: {e}"))?;
        if !actual_sha.eq_ignore_ascii_case(expected_sha.trim()) {
            let _ = std::fs::remove_file(&temp_setup);
            return Err("Downloaded installer SHA-256 mismatch — aborted.".to_string());
        }
    }

    if let Err(err) = verify_minisign_file(&temp_setup, &platform.signature, EMBEDDED_PUBKEY) {
        let _ = std::fs::remove_file(&temp_setup);
        return Err(format!("Signature verification failed — aborted: {err}"));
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

#[tauri::command]
pub fn restart_app(app: AppHandle) {
    app.restart();
}
