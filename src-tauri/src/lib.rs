use metronomo_core::audio::{
    AudioEngine, AudioSoundConfig, CalibrationPingOptions, NativeAudioLatencies, NativeAudioTick,
};
use metronomo_core::clock;
use metronomo_core::db::{
    MidiSessionRow, PracticeBackupSessionRow, PracticeDb, PracticeSessionRow, PracticeSummary,
    SaveMidiSessionInput, SavePracticeSessionInput,
};
use metronomo_core::midi::{
    MidiEngine, MidiNotePingOptions, MidiPortsSnapshot, NativeMidiMessage, ScheduledMidiEvent,
};
use metronomo_core::storage::{self, DB_FILENAME, USER_DATA_FOLDER_NAME};
use serde_json::Value;
use std::collections::{BTreeMap, HashMap};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use tauri::ipc::Channel;
use tauri::{Manager, State};

struct DataDirState(PathBuf);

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
fn clock_now_ms() -> f64 {
    clock::now_ms()
}

#[tauri::command]
fn read_settings_file(state: State<'_, DataDirState>) -> Result<BTreeMap<String, String>, String> {
    storage::read_settings_file(&state.0)
}

#[tauri::command]
fn write_settings_file(
    state: State<'_, DataDirState>,
    settings: BTreeMap<String, String>,
) -> Result<(), String> {
    storage::write_settings_file(&state.0, &settings)
}

#[tauri::command]
fn get_data_dir(state: State<'_, DataDirState>) -> String {
    state.0.to_string_lossy().into_owned()
}

#[tauri::command]
fn open_data_dir(state: State<'_, DataDirState>) -> Result<(), String> {
    storage::open_data_dir(&state.0)
}

#[tauri::command]
fn save_json_file(default_filename: String, json_content: String) -> Result<bool, String> {
    storage::save_json_file(&default_filename, &json_content)
}

// --- SQLite commands ---

#[tauri::command]
fn db_save_practice_session(
    state: State<'_, PracticeDb>,
    user_name: String,
    input: SavePracticeSessionInput,
) -> Result<i64, String> {
    state.save_practice_session(&user_name, input)
}

#[tauri::command]
fn db_get_practice_summary(
    state: State<'_, PracticeDb>,
    user_name: String,
) -> Result<PracticeSummary, String> {
    state.get_practice_summary(&user_name)
}

#[tauri::command]
fn db_list_practice_sessions(
    state: State<'_, PracticeDb>,
    user_name: String,
    limit: i64,
) -> Result<Vec<PracticeSessionRow>, String> {
    state.list_practice_sessions(&user_name, limit)
}

#[tauri::command]
fn db_save_midi_session(
    state: State<'_, PracticeDb>,
    user_name: String,
    input: SaveMidiSessionInput,
) -> Result<i64, String> {
    state.save_midi_session(&user_name, input)
}

#[tauri::command]
fn db_list_midi_sessions(
    state: State<'_, PracticeDb>,
    user_name: String,
    limit: i64,
) -> Result<Vec<MidiSessionRow>, String> {
    state.list_midi_sessions(&user_name, limit)
}

#[tauri::command]
fn db_list_practice_users(state: State<'_, PracticeDb>) -> Result<Vec<String>, String> {
    state.list_practice_users()
}

#[tauri::command]
fn db_get_user_settings(
    state: State<'_, PracticeDb>,
    user_name: String,
) -> Result<HashMap<String, Value>, String> {
    state.get_user_settings(&user_name)
}

#[tauri::command]
fn db_set_user_setting(
    state: State<'_, PracticeDb>,
    user_name: String,
    key: String,
    value: Value,
) -> Result<(), String> {
    state.set_user_setting(&user_name, &key, value)
}

#[tauri::command]
fn db_set_user_settings(
    state: State<'_, PracticeDb>,
    user_name: String,
    settings: HashMap<String, Value>,
) -> Result<(), String> {
    state.set_user_settings(&user_name, settings)
}

#[tauri::command]
fn db_list_all_practice_sessions_for_export(
    state: State<'_, PracticeDb>,
    user_name: String,
) -> Result<Vec<PracticeBackupSessionRow>, String> {
    state.list_all_practice_sessions_for_export(&user_name)
}

#[tauri::command]
fn db_import_practice_sessions_batch(
    state: State<'_, PracticeDb>,
    user_name: String,
    sessions: Vec<PracticeBackupSessionRow>,
) -> Result<i64, String> {
    state.import_practice_sessions_batch(&user_name, sessions)
}

// --- MIDI commands ---

#[tauri::command]
fn midi_list_ports() -> Result<MidiPortsSnapshot, String> {
    MidiEngine::list_ports()
}

#[tauri::command]
fn midi_connect(
    state: State<'_, MidiEngine>,
    on_message: Channel<NativeMidiMessage>,
) -> Result<MidiPortsSnapshot, String> {
    state.connect(Arc::new(move |msg| {
        let _ = on_message.send(msg);
    }))
}

#[tauri::command]
fn midi_disconnect(state: State<'_, MidiEngine>) -> Result<(), String> {
    state.disconnect()
}

#[tauri::command]
fn midi_select_input(state: State<'_, MidiEngine>, id: Option<String>) -> Result<(), String> {
    state.select_input(id)
}

#[tauri::command]
fn midi_select_output(state: State<'_, MidiEngine>, id: Option<String>) -> Result<(), String> {
    state.select_output(id)
}

#[tauri::command]
fn midi_send_frames(state: State<'_, MidiEngine>, frames: Vec<Vec<u8>>) -> bool {
    state.send_frames(frames)
}

#[tauri::command]
fn midi_send_note_ping(state: State<'_, MidiEngine>, options: MidiNotePingOptions) -> bool {
    state.send_note_ping(options)
}

#[tauri::command]
fn midi_stop_sequence(state: State<'_, MidiEngine>) -> bool {
    state.stop_sequence()
}

#[tauri::command]
fn midi_play_sequence(state: State<'_, MidiEngine>, events: Vec<ScheduledMidiEvent>) -> bool {
    state.play_sequence(events)
}

// --- Audio commands ---

#[tauri::command]
fn audio_prepare(state: State<'_, AudioEngine>) -> Result<NativeAudioLatencies, String> {
    state.prepare()
}

#[tauri::command]
fn audio_start(
    state: State<'_, AudioEngine>,
    bpm: f32,
    beats_per_bar: u32,
    subdivisions: u32,
    on_tick: Channel<NativeAudioTick>,
) -> Result<(), String> {
    state.start(
        bpm,
        beats_per_bar,
        subdivisions,
        Arc::new(move |tick| {
            let _ = on_tick.send(tick);
        }),
    )
}

#[tauri::command]
fn audio_stop(state: State<'_, AudioEngine>) -> Result<(), String> {
    state.stop()
}

#[tauri::command]
fn audio_set_bpm(state: State<'_, AudioEngine>, bpm: f32) -> Result<(), String> {
    state.set_bpm(bpm)
}

#[tauri::command]
fn audio_set_time_signature(
    state: State<'_, AudioEngine>,
    beats_per_bar: u32,
    subdivisions: u32,
) -> Result<(), String> {
    state.set_time_signature(beats_per_bar, subdivisions)
}

#[tauri::command]
fn audio_update_sound_config(
    state: State<'_, AudioEngine>,
    config: AudioSoundConfig,
) -> Result<(), String> {
    state.update_sound_config(config)
}

#[tauri::command]
fn audio_clear_scheduled(state: State<'_, AudioEngine>) -> Result<(), String> {
    state.clear_scheduled()
}

#[tauri::command]
fn audio_play_chime(state: State<'_, AudioEngine>) -> Result<(), String> {
    state.play_chime()
}

#[tauri::command]
fn audio_schedule_calibration_ping(
    state: State<'_, AudioEngine>,
    options: CalibrationPingOptions,
) -> Result<(), String> {
    state.schedule_calibration_ping(options)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    clock::init_clock();

    tauri::Builder::default()
        .manage(MidiEngine::default())
        .manage(AudioEngine::default())
        .setup(|app| {
            let data_dir = resolve_data_dir(app)?;
            let db_path = data_dir.join(DB_FILENAME);
            migrate_legacy_db_if_needed(app, &db_path);
            let db = PracticeDb::open(&db_path)?;
            app.manage(DataDirState(data_dir));
            app.manage(db);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            clock_now_ms,
            get_data_dir,
            open_data_dir,
            read_settings_file,
            write_settings_file,
            save_json_file,
            db_save_practice_session,
            db_get_practice_summary,
            db_list_practice_sessions,
            db_save_midi_session,
            db_list_midi_sessions,
            db_list_practice_users,
            db_get_user_settings,
            db_set_user_setting,
            db_set_user_settings,
            db_list_all_practice_sessions_for_export,
            db_import_practice_sessions_batch,
            midi_list_ports,
            midi_connect,
            midi_disconnect,
            midi_select_input,
            midi_select_output,
            midi_send_frames,
            midi_send_note_ping,
            midi_play_sequence,
            midi_stop_sequence,
            audio_prepare,
            audio_start,
            audio_stop,
            audio_set_bpm,
            audio_set_time_signature,
            audio_update_sound_config,
            audio_clear_scheduled,
            audio_play_chime,
            audio_schedule_calibration_ping,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Metrónomo Fito");
}
