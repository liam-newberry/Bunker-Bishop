/// Tells Tauri where this app's own folders are; MainActivity has put the main one in APP_FOLDER. Otherwise Tauri asks
/// Android before every file command, on the main thread and while holding a lock that the main thread may be waiting
/// for: then the app freezes, now and then, for good.
#[cfg(target_os = "android")]
fn know_folders<R: tauri::Runtime>(context: &mut tauri::Context<R>) {
    use tauri::utils::config::{AppDirectoriesOverride, AppDirectoryOverrides};
    let folder = std::path::PathBuf::from(std::env::var_os("APP_FOLDER").expect("MainActivity sets APP_FOLDER"));
    context.config_mut().app.app_directories_override = Some(AppDirectoriesOverride::Directories(AppDirectoryOverrides {
        cache: Some(folder.join("cache")),
        log: Some(folder.join("logs")),
        config: Some(folder.clone()),
        data: Some(folder.clone()),
        local_data: Some(folder),
    }));
}

/// The text of a file chosen in Android's file picker. It stops reading at the limit, so a huge file can't fill the memory.
#[cfg(target_os = "android")]
#[tauri::command]
async fn read_picked(app: tauri::AppHandle, uri: tauri::Url) -> Result<String, String> {
    use std::io::Read;
    use tauri_plugin_fs::FsExt;
    const MOST: u64 = 20 * 1024 * 1024;
    if uri.scheme() != "content" {
        return Err("not a chosen file".into());
    }
    let mut options = tauri_plugin_fs::OpenOptions::new();
    options.read(true);
    let file = app.fs().open(uri, options).map_err(|e| e.to_string())?;
    let mut bytes = Vec::new();
    file.take(MOST + 1).read_to_end(&mut bytes).map_err(|e| e.to_string())?;
    if bytes.len() as u64 > MOST {
        return Err("PGN file is over 20 MB".into());
    }
    let text = String::from_utf8_lossy(&bytes);
    Ok(text.strip_prefix('\u{feff}').unwrap_or(&text).into())
}

/// Opens the app again after an update.
#[cfg(desktop)]
#[tauri::command]
fn restart(app: tauri::AppHandle) {
    app.restart();
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[allow(unused_mut)]
    let mut context = tauri::generate_context!();
    #[cfg(target_os = "android")]
    know_folders(&mut context);
    let builder = tauri::Builder::default();
    #[cfg(target_os = "android")]
    let builder = builder.invoke_handler(tauri::generate_handler![read_picked]);
    #[cfg(desktop)]
    let builder = builder
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![restart]);
    builder
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .run(context)
        .expect("error while building tauri application");
}
