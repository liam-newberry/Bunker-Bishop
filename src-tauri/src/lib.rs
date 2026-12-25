/// Tells Tauri where this app's own folder is. Otherwise it asks Android before every file command, on the main thread
/// and while holding a lock that the main thread may be waiting for: then the app freezes, now and then, for good.
#[cfg(target_os = "android")]
fn know_folder<R: tauri::Runtime>(context: &mut tauri::Context<R>) {
    // The process is named after the installed app, also in a test build with its own name.
    let name = std::fs::read_to_string("/proc/self/cmdline").unwrap_or_default();
    let name = name.trim_matches('\0');
    // Each user of the phone has their own folder. Android gives every user 100,000 ids.
    let Ok(me) = std::fs::metadata("/proc/self") else { return };
    let user = std::os::unix::fs::MetadataExt::uid(&me) / 100_000;
    let folder = std::path::PathBuf::from(format!("/data/user/{user}/{name}"));
    if !name.is_empty() && folder.is_dir() {
        context.config_mut().app.app_directories_override =
            Some(tauri::utils::config::AppDirectoriesOverride::Root(folder));
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[allow(unused_mut)]
    let mut context = tauri::generate_context!();
    #[cfg(target_os = "android")]
    know_folder(&mut context);
    tauri::Builder::default()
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
