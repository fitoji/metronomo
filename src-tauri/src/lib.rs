mod audio;
mod clock;
mod db;
mod midi;

use tauri::Manager;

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
            let data_dir = app
                .path()
                .app_data_dir()
                .map_err(|e| e.to_string())?;
            let db_path = data_dir.join("metronomo-practice.db");
            let db_state = db::DbState::open(&db_path)?;
            app.manage(db_state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            clock::clock_now_ms,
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
