use std::collections::VecDeque;
use std::sync::mpsc::{Receiver, SyncSender, sync_channel};
use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use metronomo_core::audio::{AudioEngine, AudioSoundConfig, NativeAudioTick};
use metronomo_core::clock;
use metronomo_core::db::{PracticeDb, SavePracticeSessionInput};
use metronomo_core::storage;
use rune::{Tx, WakeKey};

const BEAT_WAKE_KEY: WakeKey = WakeKey::new(0x4D45_5452_0001);
const TIMER_WAKE_KEY: WakeKey = WakeKey::new(0x4D45_5452_0002);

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

    pub fn label(self) -> &'static str {
        Self::LABELS[self.index()]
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

    // Native Rust core (in-process, zero IPC)
    audio: AudioEngine,
    tick_tx: SyncSender<NativeAudioTick>,
    tick_rx: Receiver<NativeAudioTick>,
    pending_pulses: VecDeque<PendingPulse>,
    db: Option<PracticeDb>,
    active_user: String,
    headless_scene: bool,
}

impl Default for StudioApp {
    fn default() -> Self {
        let (tick_tx, tick_rx) = sync_channel::<NativeAudioTick>(256);
        let db = storage::default_data_dir()
            .map(|dir| dir.join(storage::DB_FILENAME))
            .and_then(|path| PracticeDb::open(&path).ok());

        Self {
            view: View::Practice,
            dark: Some(true),
            bpm: 120,
            playing: false,
            time_signature: TimeSignature::default(),
            accents: vec![Accent::Accent, Accent::Normal, Accent::Normal, Accent::Normal],
            subdivision: 1,
            gap_pattern: 0,
            sound: MetronomeSound::Click,
            volume: 0.8,
            muted: false,
            current_beat: None,
            current_bar: 0,
            beat_flash_active: false,
            beat_flash_until_ms: 0.0,
            is_gap_bar: false,
            tap_times_ms: VecDeque::with_capacity(8),
            timer: PracticeTimer::default(),
            status_notice: None,
            audio: AudioEngine::default(),
            tick_tx,
            tick_rx,
            pending_pulses: VecDeque::with_capacity(32),
            db,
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

    pub fn set_bpm(&mut self, bpm: u16) {
        let clamped = bpm.clamp(BPM_MIN, BPM_MAX);
        self.bpm = clamped;
        if self.playing && !self.headless_scene {
            let _ = self.audio.set_bpm(clamped as f32);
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
            let _ = self
                .audio
                .set_time_signature(self.effective_steps_per_bar(), self.subdivision.max(1));
            self.sync_audio_sound();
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
            let _ = self
                .audio
                .set_time_signature(self.effective_steps_per_bar(), self.subdivision.max(1));
            self.sync_audio_sound();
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
