mod audio;
mod clock;
mod db;
mod midi;

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use tauri::Manager;

struct DataDirState(PathBuf);

const DB_FILENAME: &str = "metronomo-practice.db";
const SETTINGS_FILENAME: &str = "settings.json";
const USER_DATA_FOLDER_NAME: &str = "MetronomoFito";

fn resolve_data_dir(app: &tauri::App) -> Result<PathBuf, String> {
    if let Ok(docs_dir) = app.path().document_dir() {
        return Ok(docs_dir.join(USER_DATA_FOLDER_NAME));
    }
    app.path().app_data_dir().map_err(|e| e.to_string())
}

fn migrate_legacy_db_if_needed(app: &tauri::App, target_db_path: &Path) {
    if target_db_path.exists() {
        return;
    }
    let Ok(legacy_dir) = app.path().app_data_dir() else {
        return;
    };
    let legacy_db_path = legacy_dir.join(DB_FILENAME);
    if legacy_db_path == target_db_path || !legacy_db_path.exists() {
        return;
    }
    if let Some(parent) = target_db_path.parent() {
        if std::fs::create_dir_all(parent).is_err() {
            return;
        }
    }
    let _ = std::fs::copy(&legacy_db_path, target_db_path);
}

#[tauri::command]
fn read_settings_file(
    state: tauri::State<'_, DataDirState>,
) -> Result<BTreeMap<String, String>, String> {
    let settings_path = state.0.join(SETTINGS_FILENAME);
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

#[tauri::command]
fn write_settings_file(
    state: tauri::State<'_, DataDirState>,
    settings: BTreeMap<String, String>,
) -> Result<(), String> {
    let dir = &state.0;
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let settings_path = dir.join(SETTINGS_FILENAME);
    let tmp_path = dir.join(format!("{SETTINGS_FILENAME}.tmp"));
    let serialized = serde_json::to_string_pretty(&settings).map_err(|e| e.to_string())?;
    std::fs::write(&tmp_path, format!("{serialized}\n")).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp_path, &settings_path).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn get_data_dir(state: tauri::State<'_, DataDirState>) -> String {
    state.0.to_string_lossy().into_owned()
}

#[tauri::command]
fn open_data_dir(state: tauri::State<'_, DataDirState>) -> Result<(), String> {
    let dir = &state.0;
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

#[tauri::command]
fn save_json_file(default_filename: String, json_content: String) -> Result<bool, String> {
    let selected = rfd::FileDialog::new()
        .add_filter("JSON", &["json"])
        .set_file_name(&default_filename)
        .save_file();

    let Some(path) = selected else {
        return Ok(false);
    };
    std::fs::write(path, json_content).map_err(|e| e.to_string())?;
    Ok(true)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    clock::init_clock();

    tauri::Builder::default()
        .manage(midi::MidiState::default())
        .manage(audio::AudioState::default())
        .setup(|app| {
            let data_dir = resolve_data_dir(app)?;
            let db_path = data_dir.join(DB_FILENAME);
            migrate_legacy_db_if_needed(app, &db_path);
            let db_state = db::DbState::open(&db_path)?;
            app.manage(DataDirState(data_dir));
            app.manage(db_state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            clock::clock_now_ms,
            get_data_dir,
            open_data_dir,
            read_settings_file,
            write_settings_file,
            save_json_file,
            db::db_save_practice_session,
            db::db_get_practice_summary,
            db::db_list_practice_sessions,
            db::db_save_midi_session,
            db::db_list_midi_sessions,
            db::db_list_practice_users,
            db::db_get_user_settings,
            db::db_set_user_setting,
            db::db_set_user_settings,
            db::db_list_all_practice_sessions_for_export,
            db::db_import_practice_sessions_batch,
            midi::midi_list_ports,
            midi::midi_connect,
            midi::midi_disconnect,
            midi::midi_select_input,
            midi::midi_select_output,
            midi::midi_send_frames,
            midi::midi_send_note_ping,
            midi::midi_play_sequence,
            midi::midi_stop_sequence,
            audio::audio_prepare,
            audio::audio_start,
            audio::audio_stop,
            audio::audio_set_bpm,
            audio::audio_set_time_signature,
            audio::audio_update_sound_config,
            audio::audio_clear_scheduled,
            audio::audio_play_chime,
            audio::audio_schedule_calibration_ping,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Metrónomo Fito");
}
