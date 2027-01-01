use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

pub const DB_FILENAME: &str = "metronomo-practice.db";
pub const SETTINGS_FILENAME: &str = "settings.json";
pub const USER_DATA_FOLDER_NAME: &str = "MetronomoFito";

/// Resolves the default user data directory (`~/Documents/MetronomoFito` on macOS/Linux/Windows).
pub fn default_data_dir() -> Option<PathBuf> {
    #[cfg(target_os = "windows")]
    let base = std::env::var_os("USERPROFILE").map(PathBuf::from);
    #[cfg(not(target_os = "windows"))]
    let base = std::env::var_os("HOME").map(PathBuf::from);
    base.map(|home| home.join("Documents").join(USER_DATA_FOLDER_NAME))
}

pub fn read_settings_file(dir: &Path) -> Result<BTreeMap<String, String>, String> {
    let settings_path = dir.join(SETTINGS_FILENAME);
    match std::fs::read_to_string(&settings_path) {
        Ok(contents) => {
            if contents.trim().is_empty() {
                return Ok(BTreeMap::new());
            }
            serde_json::from_str(&contents).map_err(|e| format!("settings.json inválido: {e}"))
        }
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(BTreeMap::new()),
        Err(err) => Err(err.to_string()),
    }
}

pub fn write_settings_file(dir: &Path, settings: &BTreeMap<String, String>) -> Result<(), String> {
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let settings_path = dir.join(SETTINGS_FILENAME);
    let tmp_path = dir.join(format!("{SETTINGS_FILENAME}.tmp"));
    let serialized = serde_json::to_string_pretty(settings).map_err(|e| e.to_string())?;
    std::fs::write(&tmp_path, format!("{serialized}\n")).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp_path, &settings_path).map_err(|e| e.to_string())?;
    Ok(())
}

pub fn open_data_dir(dir: &Path) -> Result<(), String> {
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;

    #[cfg(target_os = "macos")]
    let status = std::process::Command::new("open").arg(dir).status();

    #[cfg(target_os = "windows")]
    let status = std::process::Command::new("explorer").arg(dir).status();

    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    let status = std::process::Command::new("xdg-open").arg(dir).status();

    let status = status.map_err(|e| e.to_string())?;
    if !status.success() {
        return Err(format!(
            "No se pudo abrir la carpeta de datos (código {:?})",
            status.code()
        ));
    }
    Ok(())
}

pub fn save_json_file(default_filename: &str, json_content: &str) -> Result<bool, String> {
    let selected = rfd::FileDialog::new()
        .add_filter("JSON", &["json"])
        .set_file_name(default_filename)
        .save_file();

    let Some(path) = selected else {
        return Ok(false);
    };
    std::fs::write(path, json_content).map_err(|e| e.to_string())?;
    Ok(true)
}
