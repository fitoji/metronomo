use std::sync::OnceLock;
use std::time::Instant;

static START_INSTANT: OnceLock<Instant> = OnceLock::new();

pub fn init_clock() {
    let _ = START_INSTANT.get_or_init(Instant::now);
}

/// Returns monotonic milliseconds elapsed since the backend clock was initialized.
/// Shared by both `audio.rs` and `midi.rs` so beat targets and MIDI onsets live
/// in a single jitter-free time domain.
pub fn now_ms() -> f64 {
    let origin = START_INSTANT.get_or_init(Instant::now);
    origin.elapsed().as_secs_f64() * 1000.0
}

#[tauri::command]
pub fn clock_now_ms() -> f64 {
    now_ms()
}
