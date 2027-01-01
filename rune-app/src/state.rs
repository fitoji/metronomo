use std::collections::{BTreeMap, VecDeque};
use std::path::PathBuf;
use std::sync::mpsc::{Receiver, SyncSender, sync_channel};
use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use anomaly_rune_ui::PaletteState;
use metronomo_core::audio::{AudioEngine, AudioSoundConfig, NativeAudioTick};
use metronomo_core::clock;
use metronomo_core::db::{
    MidiSessionRow, PracticeBackupSessionRow, PracticeDb, SaveMidiSessionInput,
    SavePracticeSessionInput,
};
use metronomo_core::midi::{MidiEngine, MidiNotePingOptions, MidiPortDescriptor, NativeMidiMessage};
use metronomo_core::storage;
use rune::{Tx, WakeKey};
use serde::{Deserialize, Serialize};

pub const DAILY_GOAL_OPTIONS: [u32; 4] = [30, 60, 90, 120];
pub const SOUND_PRESETS_DB_KEY: &str = "metronomo:midi-sound-presets:v1";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SoundPresetLayer {
    pub keyboard_mode: u8,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub split_point: Option<u8>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SoundPreset {
    pub id: String,
    pub name: String,
    pub tone_id: String,
    #[serde(default)]
    pub cc_values: BTreeMap<String, u8>,
    #[serde(default = "default_tuning_hz")]
    pub tuning_hz: f64,
    #[serde(default)]
    pub transpose_semitones: i8,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub layer: Option<SoundPresetLayer>,
}

fn default_tuning_hz() -> f64 {
    440.0
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RepertoireItem {
    pub id: String,
    pub title: String,
    pub target_bpm: u16,
    pub beats: u32,
    pub note_value: u32,
}

use crate::midi_replay::MidiReplayBuffer;
use crate::midi_transport::{MidiTransportKind, TimingLatticeTracker};
use crate::rhythm_eval::RhythmEvaluator;
use crate::roland::{self, FP30X_DEFAULT_OUT_CHANNEL};
use crate::score_model::{AccidentalPref, ClefMode, HandSplitMode, LoadedScore, parse_smf};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum MetronomeEngine {
    #[default]
    App,
    Piano,
}

impl MetronomeEngine {
    pub const LABELS: [&'static str; 2] = ["App", "Piano"];

    pub fn index(self) -> usize {
        match self {
            Self::App => 0,
            Self::Piano => 1,
        }
    }

    pub fn from_index(idx: usize) -> Option<Self> {
        match idx {
            0 => Some(Self::App),
            1 => Some(Self::Piano),
            _ => None,
        }
    }
}

const BEAT_WAKE_KEY: WakeKey = WakeKey::new(0x4D45_5452_0001);
const TIMER_WAKE_KEY: WakeKey = WakeKey::new(0x4D45_5452_0002);
const MIDI_WAKE_KEY: WakeKey = WakeKey::new(0x4D45_5452_0003);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum KeyboardMode {
    #[default]
    Single,
    Split,
    Dual,
    Twin,
}

impl KeyboardMode {
    pub const ALL: [Self; 4] = [Self::Single, Self::Split, Self::Dual, Self::Twin];
    pub const LABELS: [&'static str; 4] = ["Single", "Split", "Dual", "Twin"];

    pub fn index(self) -> usize {
        match self {
            Self::Single => 0,
            Self::Split => 1,
            Self::Dual => 2,
            Self::Twin => 3,
        }
    }

    pub fn from_index(idx: usize) -> Option<Self> {
        Self::ALL.get(idx).copied()
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum PianoSize {
    Compact,
    #[default]
    Normal,
    Tall,
}

impl PianoSize {
    pub const ALL: [Self; 3] = [Self::Compact, Self::Normal, Self::Tall];
    pub const LABELS: [&'static str; 3] = ["Bajo", "Medio", "Alto"];

    pub fn index(self) -> usize {
        match self {
            Self::Compact => 0,
            Self::Normal => 1,
            Self::Tall => 2,
        }
    }

    pub fn from_index(idx: usize) -> Option<Self> {
        Self::ALL.get(idx).copied()
    }

    pub fn heights(self) -> (f32, f32) {
        match self {
            Self::Compact => (104.0, 64.0),
            Self::Normal => (148.0, 90.0),
            Self::Tall => (196.0, 120.0),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum PianoRange {
    Compact3Oct,
    #[default]
    Standard5Oct,
    Full88,
}

impl PianoRange {
    pub const ALL: [Self; 3] = [Self::Compact3Oct, Self::Standard5Oct, Self::Full88];
    pub const LABELS: [&'static str; 3] = ["3 oct", "5 oct", "88"];

    pub fn index(self) -> usize {
        match self {
            Self::Compact3Oct => 0,
            Self::Standard5Oct => 1,
            Self::Full88 => 2,
        }
    }

    pub fn from_index(idx: usize) -> Option<Self> {
        Self::ALL.get(idx).copied()
    }

    pub fn bounds(self) -> (u8, u8) {
        match self {
            Self::Compact3Oct => (48, 84), // C3..=C6
            Self::Standard5Oct => (36, 96), // C2..=C7
            Self::Full88 => (21, 108),      // A0..=C8
        }
    }
}

pub const BPM_MIN: u16 = 30;
pub const BPM_MAX: u16 = 300;
pub const TEMPO_PRESETS: [u16; 6] = [60, 80, 100, 120, 140, 160];
pub const SUBDIVISIONS: [u32; 4] = [1, 2, 3, 4];
pub const GAP_PATTERNS: [u32; 4] = [0, 1, 2, 3];
pub const POMODORO_SECONDS: u64 = 25 * 60;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum View {
    #[default]
    Practice,
    Score,
    Repertoire,
    Progress,
}

impl View {
    pub const ALL: [View; 4] = [View::Practice, View::Score, View::Repertoire, View::Progress];
    pub const LABELS: [&'static str; 4] = ["Práctica", "Partitura", "Repertorio", "Progreso"];

    pub fn index(self) -> usize {
        match self {
            Self::Practice => 0,
            Self::Score => 1,
            Self::Repertoire => 2,
            Self::Progress => 3,
        }
    }

    pub fn from_index(idx: usize) -> Option<Self> {
        Self::ALL.get(idx).copied()
    }

    pub fn from_digit(digit: char) -> Option<Self> {
        match digit {
            '1' => Some(Self::Practice),
            '2' => Some(Self::Score),
            '3' => Some(Self::Repertoire),
            '4' => Some(Self::Progress),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum Accent {
    #[default]
    Normal,
    Accent,
    Mute,
}

impl Accent {
    pub fn cycle(self) -> Self {
        match self {
            Self::Normal => Self::Accent,
            Self::Accent => Self::Mute,
            Self::Mute => Self::Normal,
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Normal => "normal",
            Self::Accent => "accent",
            Self::Mute => "mute",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum MetronomeSound {
    #[default]
    Click,
    Woodblock,
    HiHat,
}

impl MetronomeSound {
    pub const ALL: [MetronomeSound; 3] = [Self::Click, Self::Woodblock, Self::HiHat];
    pub const LABELS: [&'static str; 3] = ["Click", "Wood", "Hi-Hat"];

    pub fn index(self) -> usize {
        match self {
            Self::Click => 0,
            Self::Woodblock => 1,
            Self::HiHat => 2,
        }
    }

    pub fn from_index(idx: usize) -> Option<Self> {
        Self::ALL.get(idx).copied()
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Click => "click",
            Self::Woodblock => "woodblock",
            Self::HiHat => "hihat",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct TimeSignature {
    pub beats: u32,
    pub note_value: u32,
}

impl TimeSignature {
    pub const ALL: [TimeSignature; 6] = [
        Self { beats: 2, note_value: 4 },
        Self { beats: 3, note_value: 4 },
        Self { beats: 4, note_value: 4 },
        Self { beats: 5, note_value: 4 },
        Self { beats: 6, note_value: 8 },
        Self { beats: 7, note_value: 8 },
    ];
    pub const LABELS: [&'static str; 6] = ["2/4", "3/4", "4/4", "5/4", "6/8", "7/8"];

    pub fn index(self) -> usize {
        Self::ALL.iter().position(|&ts| ts == self).unwrap_or(2)
    }

    pub fn from_index(idx: usize) -> Option<Self> {
        Self::ALL.get(idx).copied()
    }

    pub fn label(self) -> String {
        format!("{}/{}", self.beats, self.note_value)
    }
}

impl Default for TimeSignature {
    fn default() -> Self {
        Self { beats: 4, note_value: 4 }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum TimerMode {
    Free,
    #[default]
    Pomodoro,
}

impl TimerMode {
    pub const LABELS: [&'static str; 2] = ["Libre", "25:00"];

    pub fn index(self) -> usize {
        match self {
            Self::Free => 0,
            Self::Pomodoro => 1,
        }
    }

    pub fn from_index(idx: usize) -> Option<Self> {
        match idx {
            0 => Some(Self::Free),
            1 => Some(Self::Pomodoro),
            _ => None,
        }
    }
}

pub struct PracticeTimer {
    pub mode: TimerMode,
    pub running: bool,
    pub elapsed_secs: f64,
    pub last_tick_ms: Option<f64>,
    pub started_epoch_ms: Option<i64>,
    pub pomodoros_done: u32,
    pub session_db_id: Option<i64>,
}

impl Default for PracticeTimer {
    fn default() -> Self {
        Self {
            mode: TimerMode::Pomodoro,
            running: false,
            elapsed_secs: 0.0,
            last_tick_ms: None,
            started_epoch_ms: None,
            pomodoros_done: 0,
            session_db_id: None,
        }
    }
}

impl PracticeTimer {
    pub fn display_text(&self) -> String {
        let secs = match self.mode {
            TimerMode::Free => self.elapsed_secs.floor() as u64,
            TimerMode::Pomodoro => POMODORO_SECONDS.saturating_sub(self.elapsed_secs.floor() as u64),
        };
        let mins = secs / 60;
        let rem = secs % 60;
        format!("{mins:02}:{rem:02}")
    }
}

struct PendingPulse {
    due_ms: f64,
    beat: u32,
    bar: u32,
}

pub struct StudioApp {
    pub view: View,
    /// `None` follows macOS system appearance; `Some(true)` = dark, `Some(false)` = light.
    pub dark: Option<bool>,
    pub bpm: u16,
    pub playing: bool,
    pub time_signature: TimeSignature,
    pub accents: Vec<Accent>,
    pub subdivision: u32,
    pub gap_pattern: u32,
    pub sound: MetronomeSound,
    pub volume: f32,
    pub muted: bool,

    // Live beat visualization synchronized to `target_native_ms + output_latency_ms`
    pub current_beat: Option<u32>,
    pub current_bar: u32,
    pub beat_flash_active: bool,
    pub beat_flash_until_ms: f64,
    pub is_gap_bar: bool,

    // Tap tempo
    tap_times_ms: VecDeque<f64>,

    // Practice timer / Pomodoro
    pub timer: PracticeTimer,
    pub status_notice: Option<String>,

    // MIDI, Piano Dock & Roland FP-30X
    pub piano_open: bool,
    pub piano_range: PianoRange,
    pub piano_size: PianoSize,
    pub midi_drawer_open: bool,
    pub midi_connected: bool,
    pub midi_inputs: Vec<MidiPortDescriptor>,
    pub midi_outputs: Vec<MidiPortDescriptor>,
    pub selected_input: Option<String>,
    pub selected_output: Option<String>,
    pub active_notes: BTreeMap<u8, (u8, u8)>, // midi -> (velocity, channel)
    pub keyboard_mode: KeyboardMode,
    pub split_point_midi: u8,
    pub transport_kind: MidiTransportKind,
    pub midi_notice: Option<String>,
    transport_tracker: TimingLatticeTracker,

    // Roland FP-30X bidirectional auto-sync & engine choice
    pub metronome_engine: MetronomeEngine,
    pub roland_synced: bool,
    pub roland_master_volume: u8,
    pub roland_key_touch: u8,
    pub roland_brilliance: i8,
    pub roland_ambience: u8,
    pub roland_metronome_volume: u8,
    pub roland_metronome_tone: u8,
    pub active_tone_idx: usize,
    pub tone_category_idx: usize,
    pub tone_browser_open: bool,
    pub sound_presets: Vec<SoundPreset>,
    pub active_sound_preset_id: Option<String>,
    piano_next_beat_ms: f64,
    piano_beat_cursor: u32,

    // Rhythm evaluation, dynamics & retrospective replay (Phase 3)
    pub rhythm: RhythmEvaluator,
    pub replay: MidiReplayBuffer,
    pub replay_playing: bool,
    pub session_saved_notice: Option<String>,

    // Repertoire, Progress, Users & Settings (Phase 4)
    pub repertoire: Vec<RepertoireItem>,
    pub daily_goal_minutes: u32,
    pub practice_users: Vec<String>,
    pub progress_total_seconds: i64,
    pub progress_total_pomodoros: i64,
    pub midi_sessions: Vec<MidiSessionRow>,
    pub settings_open: bool,
    pub settings_notice: Option<String>,
    pub shortcuts_open: bool,
    pub palette: PaletteState,
    pub data_dir: Option<PathBuf>,
    pub active_db_path: Option<PathBuf>,
    pub auto_connect_midi: bool,
    auto_connect_attempted: bool,

    // Score / Grand Staff (Phase 5)
    pub score_accidental_pref: AccidentalPref,
    pub score_clef_mode: ClefMode,
    pub score_hand_split: HandSplitMode,
    pub loaded_score: Option<LoadedScore>,
    pub score_measure: usize,

    // Native Rust core (in-process, zero IPC)
    audio: AudioEngine,
    tick_tx: SyncSender<NativeAudioTick>,
    tick_rx: Receiver<NativeAudioTick>,
    pending_pulses: VecDeque<PendingPulse>,
    midi: MidiEngine,
    midi_tx: SyncSender<NativeMidiMessage>,
    midi_rx: Receiver<NativeMidiMessage>,
    db: Option<PracticeDb>,
    db_rx: Option<Receiver<PracticeDb>>,
    pub active_user: String,
    pub headless_scene: bool,
}

impl Default for StudioApp {
    fn default() -> Self {
        let (tick_tx, tick_rx) = sync_channel::<NativeAudioTick>(256);
        let (midi_tx, midi_rx) = sync_channel::<NativeMidiMessage>(512);
        let (db_tx, db_rx) = sync_channel::<PracticeDb>(1);

        let data_dir = storage::default_data_dir();
        let initial_settings = data_dir
            .as_deref()
            .and_then(|d| storage::read_settings_file(d).ok())
            .unwrap_or_default();
        let active_db_path: Option<PathBuf> = initial_settings
            .get("rune_db_path")
            .filter(|s| !s.trim().is_empty())
            .map(PathBuf::from)
            .filter(|p| p.exists())
            .or_else(|| data_dir.as_ref().map(|d| d.join(storage::DB_FILENAME)));

        // Open SQLite on a background thread so `init` stays non-blocking on the UI thread.
        let thread_db_path = active_db_path.clone();
        std::thread::Builder::new()
            .name("metronomo-db-open".to_string())
            .spawn(move || {
                if let Some(path) = thread_db_path
                    && let Ok(db) = PracticeDb::open(&path)
                {
                    let _ = db_tx.try_send(db);
                }
            })
            .ok();
        let initial_repertoire: Vec<RepertoireItem> = initial_settings
            .get("rune_repertoire")
            .and_then(|raw| serde_json::from_str(raw).ok())
            .unwrap_or_default();
        let initial_goal: u32 = initial_settings
            .get("rune_daily_goal_minutes")
            .and_then(|v| v.parse().ok())
            .unwrap_or(60);
        let initial_bpm: u16 = initial_settings
            .get("rune_bpm")
            .and_then(|v| v.parse().ok())
            .map(|v: u16| v.clamp(BPM_MIN, BPM_MAX))
            .unwrap_or(120);
        let initial_dark: Option<bool> = match initial_settings.get("rune_theme").map(String::as_str) {
            Some("light") => Some(false),
            Some("system") => None,
            _ => Some(true),
        };
        let initial_volume: f32 = initial_settings
            .get("rune_volume")
            .and_then(|v| v.parse().ok())
            .map(|v: f32| v.clamp(0.0, 1.0))
            .unwrap_or(0.8);
        let initial_engine = match initial_settings.get("rune_engine").map(String::as_str) {
            Some("piano") => MetronomeEngine::Piano,
            _ => MetronomeEngine::App,
        };
        let initial_piano_size = match initial_settings.get("rune_piano_size").map(String::as_str) {
            Some("compact") => PianoSize::Compact,
            Some("tall") => PianoSize::Tall,
            _ => PianoSize::Normal,
        };
        let initial_piano_range = match initial_settings.get("rune_piano_range").map(String::as_str) {
            Some("3oct") => PianoRange::Compact3Oct,
            Some("88") => PianoRange::Full88,
            _ => PianoRange::Standard5Oct,
        };
        let initial_cal_ms: f64 = initial_settings
            .get("rune_calibration_ms")
            .and_then(|v| v.parse().ok())
            .map(|v: f64| v.clamp(-150.0, 150.0))
            .unwrap_or(0.0);
        let initial_auto_midi: bool = initial_settings
            .get("rune_auto_connect_midi")
            .map(|v| v == "1" || v.eq_ignore_ascii_case("true"))
            .unwrap_or(false);
        let mut initial_rhythm = RhythmEvaluator::default();
        initial_rhythm.calibration_offset_ms = initial_cal_ms;

        Self {
            view: View::Practice,
            dark: initial_dark,
            bpm: initial_bpm,
            playing: false,
            time_signature: TimeSignature::default(),
            accents: vec![Accent::Accent, Accent::Normal, Accent::Normal, Accent::Normal],
            subdivision: 1,
            gap_pattern: 0,
            sound: MetronomeSound::Click,
            volume: initial_volume,
            muted: false,
            current_beat: None,
            current_bar: 0,
            beat_flash_active: false,
            beat_flash_until_ms: 0.0,
            is_gap_bar: false,
            tap_times_ms: VecDeque::with_capacity(8),
            timer: PracticeTimer::default(),
            status_notice: None,
            piano_open: false,
            piano_range: initial_piano_range,
            piano_size: initial_piano_size,
            midi_drawer_open: false,
            midi_connected: false,
            midi_inputs: Vec::new(),
            midi_outputs: Vec::new(),
            selected_input: None,
            selected_output: None,
            active_notes: BTreeMap::new(),
            keyboard_mode: KeyboardMode::Single,
            split_point_midi: 54,
            transport_kind: MidiTransportKind::Unknown,
            midi_notice: None,
            transport_tracker: TimingLatticeTracker::default(),
            metronome_engine: initial_engine,
            roland_synced: false,
            roland_master_volume: 100,
            roland_key_touch: 3,
            roland_brilliance: 0,
            roland_ambience: 4,
            roland_metronome_volume: 6,
            roland_metronome_tone: 0,
            active_tone_idx: 0,
            tone_category_idx: 0,
            tone_browser_open: false,
            sound_presets: Vec::new(),
            active_sound_preset_id: None,
            piano_next_beat_ms: 0.0,
            piano_beat_cursor: 0,
            rhythm: initial_rhythm,
            replay: MidiReplayBuffer::default(),
            replay_playing: false,
            session_saved_notice: None,
            repertoire: initial_repertoire,
            daily_goal_minutes: initial_goal,
            practice_users: vec!["Invitado".to_string()],
            progress_total_seconds: 0,
            progress_total_pomodoros: 0,
            midi_sessions: Vec::new(),
            settings_open: false,
            settings_notice: None,
            shortcuts_open: false,
            palette: PaletteState::default(),
            data_dir,
            active_db_path,
            auto_connect_midi: initial_auto_midi,
            auto_connect_attempted: false,
            score_accidental_pref: AccidentalPref::Sharps,
            score_clef_mode: ClefMode::Grand,
            score_hand_split: HandSplitMode::C4,
            loaded_score: None,
            score_measure: 0,
            audio: AudioEngine::default(),
            tick_tx,
            tick_rx,
            pending_pulses: VecDeque::with_capacity(32),
            midi: MidiEngine::default(),
            midi_tx,
            midi_rx,
            db: None,
            db_rx: Some(db_rx),
            active_user: "Invitado".to_string(),
            headless_scene: false,
        }
    }
}

fn now_epoch_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

impl StudioApp {
    /// Used by headless `--snap` scenes so we don't open CoreAudio hardware in screenshots.
    pub fn enter_playing_scene(&mut self) {
        self.headless_scene = true;
        self.playing = true;
        self.current_beat = Some(0);
        self.current_bar = 1;
        self.beat_flash_active = true;
        self.beat_flash_until_ms = f64::INFINITY;
        self.timer.running = true;
        self.timer.elapsed_secs = 4.0 * 60.0 + 18.0;
    }

    pub fn enter_piano_scene(&mut self) {
        self.headless_scene = true;
        self.piano_open = true;
        self.keyboard_mode = KeyboardMode::Split;
        self.split_point_midi = 54;
        self.active_notes.insert(48, (88, 0));
        self.active_notes.insert(60, (92, 0));
        self.active_notes.insert(64, (86, 0));
        self.active_notes.insert(67, (90, 0));
    }

    pub fn set_daily_goal_minutes(&mut self, minutes: u32) {
        self.daily_goal_minutes = minutes.clamp(10, 480);
        self.save_settings_file();
    }

    pub fn add_current_as_repertoire_item(&mut self) {
        let idx = self.repertoire.len() + 1;
        let item = RepertoireItem {
            id: format!("rep-{}-{}", now_epoch_ms(), idx),
            title: format!("Estudio {idx} ({} BPM)", self.bpm),
            target_bpm: self.bpm,
            beats: self.time_signature.beats,
            note_value: self.time_signature.note_value,
        };
        self.repertoire.push(item);
        self.save_settings_file();
    }

    pub fn load_repertoire_item(&mut self, id: &str) {
        let Some(item) = self.repertoire.iter().find(|r| r.id == id).cloned() else {
            return;
        };
        self.set_bpm(item.target_bpm);
        if let Some(ts) = TimeSignature::ALL
            .iter()
            .copied()
            .find(|t| t.beats == item.beats && t.note_value == item.note_value)
        {
            self.set_time_signature(ts);
        }
        self.view = View::Practice;
    }

    pub fn remove_repertoire_item(&mut self, id: &str) {
        self.repertoire.retain(|r| r.id != id);
        self.save_settings_file();
    }

    pub fn select_user(&mut self, user: String) {
        self.active_user = user;
        self.reload_progress_from_db();
    }

    pub fn reload_progress_from_db(&mut self) {
        let Some(db) = self.db.as_ref() else {
            return;
        };
        if let Ok(mut users) = db.list_practice_users() {
            if !users.iter().any(|u| u == "Invitado") {
                users.insert(0, "Invitado".to_string());
            }
            if !users.iter().any(|u| u == &self.active_user) {
                users.push(self.active_user.clone());
            }
            self.practice_users = users;
        }
        if let Ok(summary) = db.get_practice_summary(&self.active_user) {
            self.progress_total_seconds = summary.total_seconds;
            self.progress_total_pomodoros = summary.total_pomodoros;
        }
        if let Ok(sessions) = db.list_midi_sessions(&self.active_user, 20) {
            self.midi_sessions = sessions;
        }
        // Load sound presets from SQLite `user_settings` (shared with Web & Tauri).
        let mut loaded_from_db: Option<Vec<SoundPreset>> = None;
        if let Ok(settings) = db.get_user_settings(&self.active_user)
            && let Some(val) = settings.get(SOUND_PRESETS_DB_KEY)
        {
            if let Ok(list) = serde_json::from_value::<Vec<SoundPreset>>(val.clone()) {
                loaded_from_db = Some(list);
            } else if let Some(raw_str) = val.as_str()
                && let Ok(list) = serde_json::from_str::<Vec<SoundPreset>>(raw_str)
            {
                loaded_from_db = Some(list);
            }
        }
        if let Some(list) = loaded_from_db {
            self.sound_presets = list;
        } else if let Some(dir) = &self.data_dir
            && let Ok(file_map) = storage::read_settings_file(dir)
            && let Some(raw) = file_map.get(SOUND_PRESETS_DB_KEY)
            && let Ok(list) = serde_json::from_str::<Vec<SoundPreset>>(raw)
            && !list.is_empty()
        {
            // One-time migration from settings.json into SQLite `user_settings`.
            self.sound_presets = list.clone();
            if let Ok(val) = serde_json::to_value(&list) {
                let _ = db.set_user_setting(&self.active_user, SOUND_PRESETS_DB_KEY, val);
            }
        }
    }

    fn persist_sound_presets_to_db(&mut self) {
        if let Some(db) = self.db.as_ref()
            && let Ok(val) = serde_json::to_value(&self.sound_presets)
        {
            let _ = db.set_user_setting(&self.active_user, SOUND_PRESETS_DB_KEY, val);
        }
        if let Some(dir) = self.data_dir.clone() {
            let mut map = storage::read_settings_file(&dir).unwrap_or_default();
            if let Ok(json) = serde_json::to_string(&self.sound_presets) {
                map.insert(SOUND_PRESETS_DB_KEY.to_string(), json);
                let _ = storage::write_settings_file(&dir, &map);
            }
        }
    }

    pub fn save_new_sound_preset(&mut self) {
        let tone = crate::roland_tones::ALL_TONES
            .get(self.active_tone_idx)
            .copied();
        let (tone_id, tone_name) = match tone {
            Some(t) => (t.id.to_string(), t.name.to_string()),
            None => ("fp30x-concert-piano".to_string(), "Concert Piano".to_string()),
        };
        let preset = SoundPreset {
            id: format!("midi-preset-{}", now_epoch_ms()),
            name: format!("{tone_name} ({})", KeyboardMode::LABELS[self.keyboard_mode.index()]),
            tone_id,
            cc_values: BTreeMap::new(),
            tuning_hz: 440.0,
            transpose_semitones: 0,
            layer: Some(SoundPresetLayer {
                keyboard_mode: self.keyboard_mode.index() as u8,
                split_point: if self.keyboard_mode == KeyboardMode::Split {
                    Some(self.split_point_midi)
                } else {
                    None
                },
            }),
        };
        let id = preset.id.clone();
        self.sound_presets.insert(0, preset);
        self.active_sound_preset_id = Some(id);
        self.persist_sound_presets_to_db();
        self.midi_notice = Some("Preset guardado en SQLite".to_string());
    }

    pub fn update_active_sound_preset(&mut self) {
        let Some(active_id) = self.active_sound_preset_id.clone() else {
            self.save_new_sound_preset();
            return;
        };
        let tone = crate::roland_tones::ALL_TONES
            .get(self.active_tone_idx)
            .copied();
        if let Some(p) = self.sound_presets.iter_mut().find(|p| p.id == active_id) {
            if let Some(t) = tone {
                p.tone_id = t.id.to_string();
                p.name = format!("{} ({})", t.name, KeyboardMode::LABELS[self.keyboard_mode.index()]);
            }
            p.layer = Some(SoundPresetLayer {
                keyboard_mode: self.keyboard_mode.index() as u8,
                split_point: if self.keyboard_mode == KeyboardMode::Split {
                    Some(self.split_point_midi)
                } else {
                    None
                },
            });
            self.persist_sound_presets_to_db();
            self.midi_notice = Some("Preset actualizado en SQLite".to_string());
        }
    }

    pub fn apply_sound_preset(&mut self, id: &str) {
        let Some(preset) = self.sound_presets.iter().find(|p| p.id == id).cloned() else {
            return;
        };
        if let Some((idx, _)) = crate::roland_tones::ALL_TONES
            .iter()
            .enumerate()
            .find(|(_, t)| t.id == preset.tone_id)
        {
            self.select_roland_tone(idx);
        }
        if let Some(layer) = preset.layer {
            if let Some(mode) = KeyboardMode::from_index(layer.keyboard_mode as usize) {
                self.set_keyboard_mode(mode);
            }
            if let Some(sp) = layer.split_point {
                self.split_point_midi = sp.clamp(21, 108);
                if self.midi_connected && !self.headless_scene {
                    let _ = self
                        .midi
                        .send_frames(vec![roland::build_split_point_set(self.split_point_midi)]);
                }
            }
        }
        self.active_sound_preset_id = Some(preset.id);
        self.midi_notice = Some(format!("Preset: {}", preset.name));
    }

    pub fn delete_sound_preset(&mut self, id: &str) {
        self.sound_presets.retain(|p| p.id != id);
        if self.active_sound_preset_id.as_deref() == Some(id) {
            self.active_sound_preset_id = None;
        }
        self.persist_sound_presets_to_db();
    }

    pub fn nudge_volume(&mut self, delta: f32) {
        self.volume = (self.volume + delta).clamp(0.0, 1.0);
        self.sync_audio_sound();
        self.save_settings_file();
    }

    pub fn save_settings_file(&mut self) {
        let Some(dir) = self.data_dir.clone() else {
            return;
        };
        let mut map = storage::read_settings_file(&dir).unwrap_or_default();
        let theme = match self.dark {
            Some(true) => "dark",
            Some(false) => "light",
            None => "system",
        };
        map.insert("rune_theme".to_string(), theme.to_string());
        map.insert("rune_bpm".to_string(), self.bpm.to_string());
        map.insert("rune_volume".to_string(), format!("{:.2}", self.volume));
        map.insert(
            "rune_calibration_ms".to_string(),
            format!("{:.0}", self.rhythm.calibration_offset_ms),
        );
        map.insert(
            "rune_engine".to_string(),
            match self.metronome_engine {
                MetronomeEngine::App => "app",
                MetronomeEngine::Piano => "piano",
            }
            .to_string(),
        );
        map.insert(
            "rune_piano_size".to_string(),
            match self.piano_size {
                PianoSize::Compact => "compact",
                PianoSize::Normal => "normal",
                PianoSize::Tall => "tall",
            }
            .to_string(),
        );
        map.insert(
            "rune_piano_range".to_string(),
            match self.piano_range {
                PianoRange::Compact3Oct => "3oct",
                PianoRange::Standard5Oct => "5oct",
                PianoRange::Full88 => "88",
            }
            .to_string(),
        );
        map.insert(
            "rune_daily_goal_minutes".to_string(),
            self.daily_goal_minutes.to_string(),
        );
        map.insert(
            "rune_auto_connect_midi".to_string(),
            if self.auto_connect_midi { "1" } else { "0" }.to_string(),
        );
        if let Some(db_path) = &self.active_db_path {
            map.insert(
                "rune_db_path".to_string(),
                db_path.to_string_lossy().into_owned(),
            );
        }
        if let Ok(json) = serde_json::to_string(&self.repertoire) {
            map.insert("rune_repertoire".to_string(), json);
        }
        let _ = storage::write_settings_file(&dir, &map);
    }

    pub fn toggle_auto_connect_midi(&mut self) {
        self.auto_connect_midi = !self.auto_connect_midi;
        self.save_settings_file();
    }

    pub fn open_custom_db(&mut self) {
        let Some(path) = rfd::FileDialog::new()
            .add_filter("SQLite", &["db", "sqlite", "sqlite3"])
            .pick_file()
        else {
            return;
        };
        match PracticeDb::open(&path) {
            Ok(db) => {
                self.db = Some(db);
                self.active_db_path = Some(path.clone());
                self.save_settings_file();
                self.reload_progress_from_db();
                let name = path
                    .file_name()
                    .map(|n| n.to_string_lossy().into_owned())
                    .unwrap_or_else(|| "DB".to_string());
                self.settings_notice = Some(format!("DB activa: {name}"));
            }
            Err(err) => {
                self.settings_notice = Some(format!("Error abriendo DB: {err}"));
            }
        }
    }

    pub fn open_data_folder(&mut self) {
        if let Some(dir) = &self.data_dir {
            if let Err(err) = storage::open_data_dir(dir) {
                self.settings_notice = Some(err);
            }
        }
    }

    pub fn export_backup_json(&mut self) {
        let Some(db) = self.db.as_ref() else {
            self.settings_notice = Some("Base de datos no disponible".to_string());
            return;
        };
        let sessions = match db.list_all_practice_sessions_for_export(&self.active_user) {
            Ok(rows) => rows,
            Err(err) => {
                self.settings_notice = Some(err);
                return;
            }
        };
        let payload = serde_json::json!({
            "version": 1,
            "user": self.active_user,
            "dailyGoalMinutes": self.daily_goal_minutes,
            "repertoire": self.repertoire,
            "sessions": sessions,
        });
        let Ok(json) = serde_json::to_string_pretty(&payload) else {
            self.settings_notice = Some("Error serializando backup".to_string());
            return;
        };
        match storage::save_json_file("metronomo-backup.json", &json) {
            Ok(true) => self.settings_notice = Some("Backup JSON exportado".to_string()),
            Ok(false) => {}
            Err(err) => self.settings_notice = Some(err),
        }
    }

    pub fn import_backup_json(&mut self) {
        let Some(db) = self.db.as_ref() else {
            self.settings_notice = Some("Base de datos no disponible".to_string());
            return;
        };
        let Some(path) = rfd::FileDialog::new()
            .add_filter("JSON", &["json"])
            .pick_file()
        else {
            return;
        };
        let raw = match std::fs::read_to_string(&path) {
            Ok(c) => c,
            Err(err) => {
                self.settings_notice = Some(err.to_string());
                return;
            }
        };
        let parsed: serde_json::Value = match serde_json::from_str(&raw) {
            Ok(v) => v,
            Err(err) => {
                self.settings_notice = Some(format!("JSON inválido: {err}"));
                return;
            }
        };
        let Some(sessions_val) = parsed.get("sessions").cloned() else {
            self.settings_notice = Some("Backup sin campo 'sessions'".to_string());
            return;
        };
        let rows: Vec<PracticeBackupSessionRow> = match serde_json::from_value(sessions_val) {
            Ok(r) => r,
            Err(err) => {
                self.settings_notice = Some(format!("Formato de sesiones inválido: {err}"));
                return;
            }
        };
        let imported_result = db.import_practice_sessions_batch(&self.active_user, rows);
        let mut rep_changed = false;
        if let Some(rep_val) = parsed.get("repertoire").cloned()
            && let Ok(rep_items) = serde_json::from_value::<Vec<RepertoireItem>>(rep_val)
        {
            for item in rep_items {
                if !self.repertoire.iter().any(|r| r.id == item.id) {
                    self.repertoire.push(item);
                    rep_changed = true;
                }
            }
        }
        if rep_changed {
            self.save_settings_file();
        }
        match imported_result {
            Ok(n) => {
                self.settings_notice = Some(format!("{n} sesiones importadas"));
                self.reload_progress_from_db();
            }
            Err(err) => {
                self.settings_notice = Some(err);
            }
        }
    }

    pub fn import_score_midi(&mut self) {
        let Some(path) = rfd::FileDialog::new()
            .add_filter("MIDI", &["mid", "midi"])
            .pick_file()
        else {
            return;
        };
        let name = path
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_else(|| "partitura.mid".to_string());
        if let Ok(bytes) = std::fs::read(&path) {
            if let Ok(score) = parse_smf(&bytes, name) {
                self.loaded_score = Some(score);
                self.score_measure = 0;
            }
        }
    }

    pub fn clear_loaded_score(&mut self) {
        self.loaded_score = None;
        self.score_measure = 0;
    }

    pub fn nudge_score_measure(&mut self, delta: i32) {
        let Some(score) = &self.loaded_score else {
            return;
        };
        let total = score.total_measures();
        let next = (self.score_measure as i32 + delta).clamp(0, total.saturating_sub(1) as i32);
        self.score_measure = next as usize;
    }

    pub fn enter_score_scene(&mut self) {
        self.headless_scene = true;
        self.view = View::Score;
        self.active_notes.insert(48, (82, 0)); // C3
        self.active_notes.insert(55, (84, 0)); // G3
        self.active_notes.insert(60, (88, 0)); // C4
        self.active_notes.insert(64, (90, 0)); // E4
        self.active_notes.insert(67, (86, 0)); // G4
        self.active_notes.insert(71, (92, 0)); // B4
    }

    pub fn enter_repertoire_scene(&mut self) {
        self.headless_scene = true;
        self.view = View::Repertoire;
        self.progress_total_seconds = 38 * 60;
        self.daily_goal_minutes = 60;
        self.repertoire = vec![
            RepertoireItem {
                id: "d1".to_string(),
                title: "Prelude in C Major — BWV 846".to_string(),
                target_bpm: 72,
                beats: 4,
                note_value: 4,
            },
            RepertoireItem {
                id: "d2".to_string(),
                title: "Gymnopédie No. 1".to_string(),
                target_bpm: 64,
                beats: 3,
                note_value: 4,
            },
            RepertoireItem {
                id: "d3".to_string(),
                title: "Escala Do Mayor (corcheas)".to_string(),
                target_bpm: 120,
                beats: 4,
                note_value: 4,
            },
        ];
    }

    pub fn enter_progress_scene(&mut self) {
        self.headless_scene = true;
        self.view = View::Progress;
        self.practice_users = vec!["Invitado".to_string(), "Fito".to_string()];
        self.active_user = "Fito".to_string();
        self.progress_total_seconds = 7 * 3600 + 42 * 60;
        self.progress_total_pomodoros = 14;
        self.midi_sessions = vec![
            MidiSessionRow {
                id: 1,
                user_name: "Fito".to_string(),
                bpm: 120,
                avg_offset_ms: 4,
                std_dev_ms: 14,
                accuracy_pct: 92,
                notes_evaluated: 64,
                repertoire_item_id: None,
                transport: Some("usb".to_string()),
                created_at: String::new(),
            },
            MidiSessionRow {
                id: 2,
                user_name: "Fito".to_string(),
                bpm: 96,
                avg_offset_ms: -9,
                std_dev_ms: 21,
                accuracy_pct: 84,
                notes_evaluated: 48,
                repertoire_item_id: None,
                transport: Some("ble-5ms".to_string()),
                created_at: String::new(),
            },
        ];
    }

    pub fn enter_settings_scene(&mut self) {
        self.headless_scene = true;
        self.settings_open = true;
    }

    pub fn enter_rhythm_scene(&mut self) {
        self.enter_playing_scene();
        self.midi_connected = true;
        self.roland_synced = true;
        self.transport_kind = MidiTransportKind::Usb;
        self.rhythm.seed_demo();
        self.replay.seed_demo();
        self.piano_open = true;
        self.piano_size = PianoSize::Compact;
    }

    pub fn play_replay(&mut self) {
        if self.replay.is_empty() {
            self.session_saved_notice = Some("Toca algunas notas primero".to_string());
            return;
        }
        let events = self.replay.to_scheduled_events();
        if self.midi.play_sequence(events) {
            self.replay_playing = true;
            self.session_saved_notice = Some("Reproduciendo replay MIDI…".to_string());
        } else {
            self.session_saved_notice = Some("Conecta una salida MIDI para replay".to_string());
        }
    }

    pub fn stop_replay(&mut self) {
        let _ = self.midi.stop_sequence();
        self.replay_playing = false;
    }

    pub fn clear_rhythm_and_replay(&mut self) {
        self.rhythm.reset();
        self.replay.clear();
        self.replay_playing = false;
        self.session_saved_notice = None;
    }

    pub fn export_replay_midi(&mut self) {
        if self.replay.is_empty() {
            self.session_saved_notice = Some("Sin notas para exportar".to_string());
            return;
        }
        let bytes = self.replay.to_smf_bytes(self.bpm);
        let default_name = format!("replay-{}bpm.mid", self.bpm);
        if let Some(path) = rfd::FileDialog::new()
            .add_filter("MIDI", &["mid"])
            .set_file_name(&default_name)
            .save_file()
        {
            match std::fs::write(&path, bytes) {
                Ok(()) => {
                    self.session_saved_notice = Some("Archivo .mid guardado".to_string());
                }
                Err(err) => {
                    self.session_saved_notice = Some(err.to_string());
                }
            }
        }
    }

    pub fn save_midi_session(&mut self) {
        let summary = self.rhythm.summary();
        if summary.notes_evaluated == 0 {
            self.session_saved_notice = Some("Sin notas evaluadas".to_string());
            return;
        }
        let Some(db) = self.db.as_ref() else {
            self.session_saved_notice = Some("Base de datos no disponible".to_string());
            return;
        };
        let input = SaveMidiSessionInput {
            bpm: self.bpm as f64,
            avg_offset_ms: summary.avg_offset_ms,
            std_dev_ms: summary.std_dev_ms,
            accuracy_pct: summary.accuracy_pct,
            notes_evaluated: summary.notes_evaluated as f64,
            repertoire_item_id: None,
            transport: Some(self.transport_kind.as_db_str().to_string()),
        };
        match db.save_midi_session(&self.active_user, input) {
            Ok(_) => {
                self.session_saved_notice = Some("Sesión MIDI guardada".to_string());
            }
            Err(err) => {
                self.session_saved_notice = Some(err);
            }
        }
    }

    pub fn nudge_calibration(&mut self, delta_ms: f64) {
        self.rhythm.calibration_offset_ms =
            (self.rhythm.calibration_offset_ms + delta_ms).clamp(-150.0, 150.0);
    }

    pub fn enter_midi_drawer_scene(&mut self) {
        self.enter_piano_scene();
        self.midi_drawer_open = true;
        self.midi_connected = true;
        self.roland_synced = true;
        self.transport_kind = MidiTransportKind::Usb;
        self.midi_inputs = vec![MidiPortDescriptor {
            id: "in:FP-30X".to_string(),
            name: "FP-30X".to_string(),
            manufacturer: "Roland".to_string(),
            state: "connected".to_string(),
        }];
        self.midi_outputs = vec![MidiPortDescriptor {
            id: "out:FP-30X".to_string(),
            name: "FP-30X".to_string(),
            manufacturer: "Roland".to_string(),
            state: "connected".to_string(),
        }];
        self.selected_input = Some("in:FP-30X".to_string());
        self.selected_output = Some("out:FP-30X".to_string());
    }

    pub fn refresh_midi_ports(&mut self) {
        if self.headless_scene {
            return;
        }
        match MidiEngine::list_ports() {
            Ok(snapshot) => {
                self.midi_inputs = snapshot.inputs;
                self.midi_outputs = snapshot.outputs;
                self.midi_notice = None;
            }
            Err(err) => {
                self.midi_notice = Some(err);
            }
        }
    }

    fn pick_preferred_port(ports: &[MidiPortDescriptor]) -> Option<String> {
        ports
            .iter()
            .find(|p| {
                let lower = p.name.to_lowercase();
                lower.contains("fp-30") || lower.contains("roland")
            })
            .or_else(|| ports.first())
            .map(|p| p.id.clone())
    }

    pub fn toggle_midi_connection(&mut self, tx: &mut Tx) {
        if self.midi_connected {
            let _ = self.midi.disconnect();
            self.midi_connected = false;
            self.selected_input = None;
            self.selected_output = None;
            self.active_notes.clear();
            self.transport_tracker.reset();
            self.transport_kind = MidiTransportKind::Unknown;
            self.midi_notice = None;
            tx.cancel_wake(MIDI_WAKE_KEY);
            return;
        }

        let midi_tx = self.midi_tx.clone();
        match self.midi.connect(Arc::new(move |msg| {
            let _ = midi_tx.try_send(msg);
        })) {
            Ok(snapshot) => {
                self.midi_inputs = snapshot.inputs;
                self.midi_outputs = snapshot.outputs;
                self.midi_connected = true;
                self.midi_notice = None;
                self.transport_tracker.reset();
                self.transport_kind = MidiTransportKind::Unknown;

                if let Some(in_id) = Self::pick_preferred_port(&self.midi_inputs) {
                    self.select_midi_input(Some(in_id), tx);
                }
                if let Some(out_id) = Self::pick_preferred_port(&self.midi_outputs) {
                    self.select_midi_output(Some(out_id));
                    self.send_roland_auto_sync();
                }
                tx.wake_after_key(MIDI_WAKE_KEY, Duration::from_millis(8));
            }
            Err(err) => {
                self.midi_connected = false;
                self.midi_notice = Some(err);
            }
        }
    }

    pub fn select_midi_input(&mut self, id: Option<String>, tx: &mut Tx) {
        match self.midi.select_input(id.clone()) {
            Ok(()) => {
                self.selected_input = id;
                self.active_notes.clear();
                self.transport_tracker.reset();
                self.transport_kind = MidiTransportKind::Unknown;
                if self.selected_input.is_some() {
                    tx.wake_after_key(MIDI_WAKE_KEY, Duration::from_millis(8));
                }
            }
            Err(err) => {
                self.midi_notice = Some(err);
            }
        }
    }

    pub fn select_midi_output(&mut self, id: Option<String>) {
        match self.midi.select_output(id.clone()) {
            Ok(()) => {
                self.selected_output = id;
            }
            Err(err) => {
                self.midi_notice = Some(err);
            }
        }
    }

    pub fn set_keyboard_mode(&mut self, mode: KeyboardMode) {
        self.keyboard_mode = mode;
        if self.midi_connected && !self.headless_scene {
            let _ = self
                .midi
                .send_frames(vec![roland::build_keyboard_mode_set(mode.index() as u8)]);
        }
    }

    pub fn nudge_split_point(&mut self, delta: i16) {
        let next = (self.split_point_midi as i16 + delta).clamp(24, 96) as u8;
        self.split_point_midi = next;
        if self.midi_connected && !self.headless_scene {
            let _ = self
                .midi
                .send_frames(vec![roland::build_split_point_set(next)]);
        }
    }

    pub fn select_roland_tone(&mut self, global_idx: usize) {
        let Some(&tone) = crate::roland_tones::ALL_TONES.get(global_idx) else {
            return;
        };
        self.active_tone_idx = global_idx;
        self.tone_category_idx = tone.category_idx as usize;
        if !self.midi_connected || self.headless_scene {
            return;
        }
        let frames = roland::roland_tone_frames(tone, FP30X_DEFAULT_OUT_CHANNEL);
        if self.midi.send_frames(frames) {
            self.midi_notice = Some(format!("Tono: {}", tone.name));
        }
    }

    pub fn select_quick_tone(&mut self, idx: usize) {
        self.select_roland_tone(idx);
    }

    pub fn nudge_roland_master_volume(&mut self, delta: i16) {
        let next = (self.roland_master_volume as i16 + delta).clamp(0, 100) as u8;
        self.roland_master_volume = next;
        if self.midi_connected && !self.headless_scene {
            let _ = self
                .midi
                .send_frames(vec![roland::build_master_volume_set(next)]);
        }
    }

    pub fn set_roland_key_touch(&mut self, val: u8) {
        self.roland_key_touch = val.min(5);
        if self.midi_connected && !self.headless_scene {
            let _ = self
                .midi
                .send_frames(vec![roland::build_key_touch_set(self.roland_key_touch)]);
        }
    }

    pub fn set_roland_brilliance(&mut self, val: i8) {
        self.roland_brilliance = val.clamp(-1, 1);
        if self.midi_connected && !self.headless_scene {
            let _ = self
                .midi
                .send_frames(vec![roland::build_brilliance_set(self.roland_brilliance)]);
        }
    }

    pub fn nudge_roland_ambience(&mut self, delta: i16) {
        let next = (self.roland_ambience as i16 + delta).clamp(0, 10) as u8;
        self.roland_ambience = next;
        if self.midi_connected && !self.headless_scene {
            let _ = self
                .midi
                .send_frames(vec![roland::build_ambience_set(next)]);
        }
    }

    pub fn set_roland_metronome_tone(&mut self, val: u8) {
        self.roland_metronome_tone = val.min(3);
        if self.midi_connected && !self.headless_scene {
            let _ = self.midi.send_frames(vec![roland::build_metronome_tone_set(
                self.roland_metronome_tone,
            )]);
        }
    }

    pub fn nudge_roland_metronome_volume(&mut self, delta: i16) {
        let next = (self.roland_metronome_volume as i16 + delta).clamp(0, 10) as u8;
        self.roland_metronome_volume = next;
        if self.midi_connected && !self.headless_scene {
            let _ = self
                .midi
                .send_frames(vec![roland::build_metronome_volume_set(next)]);
        }
    }

    pub fn send_roland_auto_sync(&mut self) {
        if !self.midi_connected || self.selected_output.is_none() || self.headless_scene {
            return;
        }
        let mut frames = Vec::with_capacity(12);
        frames.push(roland::build_app_connect_handshake());
        frames.extend(roland::build_piano_settings_read_requests());
        if self.midi.send_frames(frames) {
            self.midi_notice = Some("Auto-sync RQ1 enviado al FP-30X".to_string());
        }
    }

    pub fn send_roland_handshake(&mut self) {
        if !self.midi_connected || self.selected_output.is_none() {
            self.midi_notice = Some("Conecta una salida MIDI primero".to_string());
            return;
        }
        self.send_roland_auto_sync();
    }

    pub fn send_test_note_ping(&mut self) {
        if !self.midi_connected || self.selected_output.is_none() {
            self.midi_notice = Some("Conecta una salida MIDI primero".to_string());
            return;
        }
        let ok = self.midi.send_note_ping(MidiNotePingOptions {
            note: 60,
            velocity: 84,
            duration_ms: 280,
            channel1_based: 1,
        });
        if !ok {
            self.midi_notice = Some("No se pudo enviar nota C4".to_string());
        }
    }

    fn handle_midi_message(&mut self, msg: NativeMidiMessage) -> bool {
        let Some(&status) = msg.data.first() else {
            return false;
        };
        let msg_type = status & 0xf0;
        let channel = status & 0x0f;
        match msg_type {
            0x90 if msg.data.len() >= 3 => {
                let note = msg.data[1];
                let vel = msg.data[2];
                if vel > 0 {
                    self.active_notes.insert(note, (vel, channel));
                    self.transport_kind = self.transport_tracker.record(msg.native_ms);
                    self.replay.note_on(note, channel, vel, msg.native_ms);
                    if self.playing {
                        self.rhythm.record_note_on(msg.native_ms, self.bpm);
                    }
                } else {
                    self.active_notes.remove(&note);
                    self.replay.note_off(note, channel, None, msg.native_ms);
                }
                true
            }
            0x80 if msg.data.len() >= 2 => {
                let note = msg.data[1];
                let rel_vel = msg.data.get(2).copied();
                self.active_notes.remove(&note);
                self.replay.note_off(note, channel, rel_vel, msg.native_ms);
                true
            }
            0xb0 if msg.data.len() >= 3 && (msg.data[1] == 120 || msg.data[1] == 123) => {
                self.active_notes.clear();
                true
            }
            0xf0 => self.handle_roland_sysex(&msg.data),
            _ => false,
        }
    }

    fn handle_roland_sysex(&mut self, raw: &[u8]) -> bool {
        let Some(dt1) = roland::parse_roland_dt1(raw) else {
            return false;
        };
        self.roland_synced = true;
        match dt1.address {
            [0x01, 0x00, 0x02, 0x00] if !dt1.data.is_empty() => {
                if let Some(mode) = KeyboardMode::from_index(dt1.data[0] as usize) {
                    self.keyboard_mode = mode;
                    return true;
                }
            }
            [0x01, 0x00, 0x02, 0x01] if !dt1.data.is_empty() => {
                self.split_point_midi = dt1.data[0].clamp(21, 108);
                return true;
            }
            [0x01, 0x00, 0x02, 0x07] if dt1.data.len() >= 3 => {
                let cat = dt1.data[0];
                let t_idx = (dt1.data[1] as u16) * 128 + dt1.data[2] as u16;
                if let Some((global_idx, tone)) = crate::roland_tones::ALL_TONES
                    .iter()
                    .enumerate()
                    .find(|(_, t)| t.category_idx == cat && t.tone_idx == t_idx)
                {
                    self.active_tone_idx = global_idx;
                    self.tone_category_idx = tone.category_idx as usize;
                    return true;
                }
            }
            [0x01, 0x00, 0x02, 0x13] if !dt1.data.is_empty() => {
                self.roland_master_volume = dt1.data[0].min(100);
                return true;
            }
            [0x01, 0x00, 0x02, 0x1d] if !dt1.data.is_empty() => {
                self.roland_key_touch = dt1.data[0].min(5);
                return true;
            }
            [0x01, 0x00, 0x02, 0x1c] if !dt1.data.is_empty() => {
                self.roland_brilliance = (dt1.data[0] as i8 - 64).clamp(-1, 1);
                return true;
            }
            [0x01, 0x00, 0x02, 0x1a] if !dt1.data.is_empty() => {
                self.roland_ambience = dt1.data[0].min(10);
                return true;
            }
            [0x01, 0x00, 0x02, 0x21] if !dt1.data.is_empty() => {
                self.roland_metronome_volume = dt1.data[0].min(10);
                return true;
            }
            [0x01, 0x00, 0x02, 0x22] if !dt1.data.is_empty() => {
                self.roland_metronome_tone = dt1.data[0].min(3);
                return true;
            }
            [0x01, 0x00, 0x01, 0x08] if dt1.data.len() >= 2 => {
                let bpm = (dt1.data[0] as u16) * 128 + dt1.data[1] as u16;
                if (BPM_MIN..=BPM_MAX).contains(&bpm) {
                    self.bpm = bpm;
                    return true;
                }
            }
            [0x01, 0x00, 0x01, 0x0f] if !dt1.data.is_empty() => {
                if self.metronome_engine == MetronomeEngine::Piano {
                    let on = dt1.data[0] != 0;
                    if on && !self.playing {
                        self.playing = true;
                        self.piano_beat_cursor = 0;
                        self.piano_next_beat_ms = clock::now_ms();
                    } else if !on && self.playing {
                        self.playing = false;
                        self.beat_flash_active = false;
                    }
                    return true;
                }
            }
            _ => {}
        }
        false
    }

    fn effective_steps_per_bar(&self) -> u32 {
        self.time_signature.beats * self.subdivision.max(1)
    }

    fn expanded_accents(&self) -> Vec<String> {
        let sub = self.subdivision.max(1) as usize;
        let mut expanded = Vec::with_capacity(self.time_signature.beats as usize * sub);
        for beat in 0..self.time_signature.beats as usize {
            let accent = self.accents.get(beat).copied().unwrap_or(Accent::Normal);
            expanded.push(accent.as_str().to_string());
            for _ in 1..sub {
                expanded.push("normal".to_string());
            }
        }
        expanded
    }

    fn sync_audio_sound(&self) {
        let _ = self.audio.update_sound_config(AudioSoundConfig {
            sound: self.sound.as_str().to_string(),
            volume: self.volume,
            accents: self.expanded_accents(),
            gap_pattern: self.gap_pattern,
            muted: self.muted,
        });
    }

    pub fn toggle_play(&mut self, tx: &mut Tx) {
        if self.playing {
            self.stop_metronome(tx);
        } else {
            self.start_metronome(tx);
        }
    }

    pub fn start_metronome(&mut self, tx: &mut Tx) {
        if self.headless_scene {
            self.playing = true;
            return;
        }
        self.pending_pulses.clear();
        while self.tick_rx.try_recv().is_ok() {}
        self.current_beat = None;
        self.current_bar = 0;
        self.beat_flash_active = false;
        self.beat_flash_until_ms = 0.0;
        self.is_gap_bar = false;

        if self.metronome_engine == MetronomeEngine::Piano {
            if !self.midi_connected || self.selected_output.is_none() {
                self.playing = false;
                self.status_notice = Some("Conecta el FP-30X para usar su metrónomo".to_string());
                return;
            }
            let frames = vec![
                roland::build_metronome_tempo_set(self.bpm),
                roland::build_metronome_beat_set(self.time_signature.beats),
                roland::build_metronome_switch_set(true),
            ];
            let _ = self.midi.send_frames(frames);
            let now = clock::now_ms();
            self.playing = true;
            self.piano_beat_cursor = 0;
            self.piano_next_beat_ms = now;
            self.status_notice = None;
            tx.wake_after_key(BEAT_WAKE_KEY, Duration::from_millis(4));
            return;
        }

        let tick_tx = self.tick_tx.clone();
        let res = self.audio.start(
            self.bpm as f32,
            self.effective_steps_per_bar(),
            self.subdivision.max(1),
            Arc::new(move |tick| {
                let _ = tick_tx.try_send(tick);
            }),
        );
        match res {
            Ok(()) => {
                self.sync_audio_sound();
                self.playing = true;
                self.status_notice = None;
                tx.wake_after_key(BEAT_WAKE_KEY, Duration::from_millis(4));
            }
            Err(err) => {
                self.playing = false;
                self.status_notice = Some(err);
                tx.cancel_wake(BEAT_WAKE_KEY);
            }
        }
    }

    pub fn stop_metronome(&mut self, tx: &mut Tx) {
        if self.metronome_engine == MetronomeEngine::Piano && self.midi_connected {
            let _ = self
                .midi
                .send_frames(vec![roland::build_metronome_switch_set(false)]);
        }
        let _ = self.audio.stop();
        self.playing = false;
        self.pending_pulses.clear();
        while self.tick_rx.try_recv().is_ok() {}
        self.current_beat = None;
        self.beat_flash_active = false;
        self.beat_flash_until_ms = 0.0;
        self.is_gap_bar = false;
        tx.cancel_wake(BEAT_WAKE_KEY);
    }

    pub fn set_metronome_engine(&mut self, engine: MetronomeEngine, tx: &mut Tx) {
        if self.metronome_engine == engine {
            return;
        }
        let was_playing = self.playing;
        if was_playing {
            self.stop_metronome(tx);
        }
        self.metronome_engine = engine;
        if was_playing {
            self.start_metronome(tx);
        }
    }

    pub fn set_bpm(&mut self, bpm: u16) {
        let clamped = bpm.clamp(BPM_MIN, BPM_MAX);
        self.bpm = clamped;
        if !self.headless_scene {
            if self.metronome_engine == MetronomeEngine::Piano && self.midi_connected {
                let _ = self
                    .midi
                    .send_frames(vec![roland::build_metronome_tempo_set(clamped)]);
            } else if self.playing {
                let _ = self.audio.set_bpm(clamped as f32);
            }
        }
    }

    pub fn nudge_bpm(&mut self, delta: i16) {
        let next = (self.bpm as i16 + delta).clamp(BPM_MIN as i16, BPM_MAX as i16) as u16;
        self.set_bpm(next);
    }

    pub fn tap_tempo(&mut self) {
        let now = clock::now_ms();
        if let Some(&last) = self.tap_times_ms.back()
            && now - last > 2400.0
        {
            self.tap_times_ms.clear();
        }
        self.tap_times_ms.push_back(now);
        while self.tap_times_ms.len() > 6 {
            self.tap_times_ms.pop_front();
        }
        if self.tap_times_ms.len() >= 2 {
            let mut sum = 0.0;
            let mut count = 0usize;
            let items: Vec<f64> = self.tap_times_ms.iter().copied().collect();
            for pair in items.windows(2) {
                let dt = pair[1] - pair[0];
                if (150.0..=2200.0).contains(&dt) {
                    sum += dt;
                    count += 1;
                }
            }
            if count > 0 {
                let avg_ms = sum / count as f64;
                let bpm = (60_000.0 / avg_ms).round() as u16;
                self.set_bpm(bpm);
            }
        }
    }

    pub fn set_time_signature(&mut self, ts: TimeSignature) {
        self.time_signature = ts;
        let beats = ts.beats as usize;
        if self.accents.len() < beats {
            self.accents.resize(beats, Accent::Normal);
        } else {
            self.accents.truncate(beats);
        }
        if let Some(first) = self.accents.first_mut()
            && *first == Accent::Normal
        {
            *first = Accent::Accent;
        }
        if self.playing && !self.headless_scene {
            if self.metronome_engine == MetronomeEngine::Piano && self.midi_connected {
                let _ = self
                    .midi
                    .send_frames(vec![roland::build_metronome_beat_set(
                        self.time_signature.beats,
                    )]);
            } else {
                let _ = self
                    .audio
                    .set_time_signature(self.effective_steps_per_bar(), self.subdivision.max(1));
                self.sync_audio_sound();
            }
        }
    }

    pub fn cycle_accent(&mut self, beat_index: usize) {
        if let Some(accent) = self.accents.get_mut(beat_index) {
            *accent = accent.cycle();
            self.sync_audio_sound();
        }
    }

    pub fn set_subdivision(&mut self, sub: u32) {
        self.subdivision = sub.clamp(1, 4);
        if self.playing && !self.headless_scene {
            if self.metronome_engine == MetronomeEngine::Piano && self.midi_connected {
                let _ = self
                    .midi
                    .send_frames(vec![roland::build_metronome_beat_set(
                        self.time_signature.beats,
                    )]);
            } else {
                let _ = self
                    .audio
                    .set_time_signature(self.effective_steps_per_bar(), self.subdivision.max(1));
                self.sync_audio_sound();
            }
        }
    }

    pub fn set_gap_pattern(&mut self, gap: u32) {
        self.gap_pattern = gap.min(3);
        self.sync_audio_sound();
    }

    pub fn set_sound(&mut self, sound: MetronomeSound) {
        self.sound = sound;
        self.sync_audio_sound();
    }

    pub fn toggle_mute(&mut self) {
        self.muted = !self.muted;
        self.sync_audio_sound();
    }

    pub fn set_timer_mode(&mut self, mode: TimerMode) {
        if self.timer.mode == mode {
            return;
        }
        self.timer.mode = mode;
        self.timer.running = false;
        self.timer.elapsed_secs = 0.0;
        self.timer.last_tick_ms = None;
        self.timer.started_epoch_ms = None;
        self.timer.session_db_id = None;
    }

    pub fn toggle_timer(&mut self, tx: &mut Tx) {
        if self.timer.running {
            self.timer.running = false;
            self.timer.last_tick_ms = None;
            tx.cancel_wake(TIMER_WAKE_KEY);
            self.persist_timer_session();
        } else {
            self.timer.running = true;
            self.timer.last_tick_ms = Some(clock::now_ms());
            if self.timer.started_epoch_ms.is_none() {
                self.timer.started_epoch_ms = Some(now_epoch_ms());
            }
            tx.wake_after_key(TIMER_WAKE_KEY, Duration::from_millis(250));
        }
    }

    pub fn reset_timer(&mut self, tx: &mut Tx) {
        if self.timer.elapsed_secs >= 5.0 {
            self.persist_timer_session();
        }
        self.timer.running = false;
        self.timer.elapsed_secs = 0.0;
        self.timer.last_tick_ms = None;
        self.timer.started_epoch_ms = None;
        self.timer.session_db_id = None;
        tx.cancel_wake(TIMER_WAKE_KEY);
    }

    fn persist_timer_session(&mut self) {
        let Some(db) = self.db.as_ref() else {
            return;
        };
        let total_seconds = self.timer.elapsed_secs.round();
        if total_seconds < 1.0 {
            return;
        }
        let started_at = self.timer.started_epoch_ms.unwrap_or_else(now_epoch_ms);
        let input = SavePracticeSessionInput {
            id: self.timer.session_db_id,
            started_at,
            ended_at: now_epoch_ms(),
            total_seconds,
            active_seconds: Some(total_seconds),
            pomodoros: self.timer.pomodoros_done as f64,
            study_topic: Some(String::new()),
        };
        if let Ok(id) = db.save_practice_session(&self.active_user, input) {
            self.timer.session_db_id = Some(id);
        }
    }

    pub fn tick(&mut self, _rune_now: f64, tx: &mut Tx) -> bool {
        if self.headless_scene {
            return false;
        }
        let mut changed = false;
        let now_ms = clock::now_ms();

        // Pick up background-opened SQLite handle when ready.
        if let Some(rx) = &self.db_rx
            && let Ok(db) = rx.try_recv()
        {
            self.db = Some(db);
            self.db_rx = None;
            self.reload_progress_from_db();
            changed = true;
        }

        // Optional MIDI auto-connect once on startup when enabled in Settings.
        if self.auto_connect_midi && !self.auto_connect_attempted && !self.midi_connected {
            self.auto_connect_attempted = true;
            if let Ok(snapshot) = MidiEngine::list_ports()
                && !snapshot.inputs.is_empty()
            {
                self.toggle_midi_connection(tx);
                changed = true;
            }
        }

        // Drain incoming native MIDI events (zero IPC).
        while let Ok(msg) = self.midi_rx.try_recv() {
            changed |= self.handle_midi_message(msg);
        }
        if self.midi_connected && self.selected_input.is_some() {
            tx.wake_after_key(MIDI_WAKE_KEY, Duration::from_millis(8));
        } else {
            tx.cancel_wake(MIDI_WAKE_KEY);
        }

        // Drain audio ticks scheduled ahead by cpal and hold them until their audible instant.
        while let Ok(tick) = self.tick_rx.try_recv() {
            let due_ms = tick.target_native_ms + tick.output_latency_ms;
            self.pending_pulses.push_back(PendingPulse {
                due_ms,
                beat: tick.beat,
                bar: tick.bar,
            });
        }

        if self.playing {
            if self.metronome_engine == MetronomeEngine::Piano {
                let beat_period_ms = 60_000.0 / (self.bpm.max(30) as f64);
                let beats = self.time_signature.beats.max(1);
                if now_ms >= self.piano_next_beat_ms {
                    let cur = self.piano_beat_cursor % beats;
                    self.current_beat = Some(cur);
                    self.beat_flash_active = true;
                    self.beat_flash_until_ms = now_ms + 130.0;
                    self.rhythm.record_beat(now_ms);
                    self.piano_beat_cursor = (cur + 1) % beats;
                    self.piano_next_beat_ms = now_ms + beat_period_ms;
                    changed = true;
                }
                if self.beat_flash_active && now_ms >= self.beat_flash_until_ms {
                    self.beat_flash_active = false;
                    changed = true;
                }
                let mut next_wake_ms = (self.piano_next_beat_ms - now_ms).clamp(1.0, 20.0);
                if self.beat_flash_active {
                    next_wake_ms = next_wake_ms.min((self.beat_flash_until_ms - now_ms).max(1.0));
                }
                tx.wake_after_key(BEAT_WAKE_KEY, Duration::from_secs_f64(next_wake_ms / 1000.0));
            } else {
                let sub = self.subdivision.max(1);
                while let Some(front) = self.pending_pulses.front() {
                    if now_ms + 2.0 >= front.due_ms {
                        if let Some(p) = self.pending_pulses.pop_front() {
                            let main_beat = p.beat / sub;
                            self.current_beat = Some(main_beat);
                            self.current_bar = p.bar;
                            self.is_gap_bar = self.gap_pattern > 0
                                && (p.bar % (self.gap_pattern + 1)) == self.gap_pattern;
                            let is_sub = sub > 1 && (p.beat % sub) != 0;
                            if !is_sub {
                                self.beat_flash_active = true;
                                self.beat_flash_until_ms = now_ms + 130.0;
                                self.rhythm.record_beat(p.due_ms);
                            }
                            changed = true;
                        }
                    } else {
                        break;
                    }
                }

                if self.beat_flash_active && now_ms >= self.beat_flash_until_ms {
                    self.beat_flash_active = false;
                    changed = true;
                }

                // Wake precisely for the next audible beat (or flash-off), capped at 8 ms
                // so newly arriving cpal ticks are noticed promptly without busy-spinning.
                let mut next_wake_ms: f64 = 8.0;
                if let Some(front) = self.pending_pulses.front() {
                    next_wake_ms = next_wake_ms.min((front.due_ms - now_ms).max(1.0));
                }
                if self.beat_flash_active {
                    next_wake_ms = next_wake_ms.min((self.beat_flash_until_ms - now_ms).max(1.0));
                }
                tx.wake_after_key(BEAT_WAKE_KEY, Duration::from_secs_f64(next_wake_ms / 1000.0));
            }
        } else {
            tx.cancel_wake(BEAT_WAKE_KEY);
        }

        if self.timer.running {
            let last = self.timer.last_tick_ms.unwrap_or(now_ms);
            let dt = ((now_ms - last) / 1000.0).max(0.0);
            self.timer.last_tick_ms = Some(now_ms);
            let prev_sec = self.timer.elapsed_secs.floor() as u64;
            self.timer.elapsed_secs += dt;
            let cur_sec = self.timer.elapsed_secs.floor() as u64;
            if cur_sec != prev_sec {
                changed = true;
            }

            if self.timer.mode == TimerMode::Pomodoro
                && self.timer.elapsed_secs >= POMODORO_SECONDS as f64
            {
                self.timer.elapsed_secs = POMODORO_SECONDS as f64;
                self.timer.running = false;
                self.timer.last_tick_ms = None;
                self.timer.pomodoros_done = self.timer.pomodoros_done.saturating_add(1);
                let _ = self.audio.play_chime();
                self.persist_timer_session();
                self.status_notice = Some("Pomodoro completado".to_string());
                tx.cancel_wake(TIMER_WAKE_KEY);
                changed = true;
            } else {
                tx.wake_after_key(TIMER_WAKE_KEY, Duration::from_millis(250));
            }
        } else {
            tx.cancel_wake(TIMER_WAKE_KEY);
        }

        if changed {
            tx.animated();
        }
        changed
    }
}
