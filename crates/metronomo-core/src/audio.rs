use crate::clock;
use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use cpal::{BufferSize, SampleFormat, Stream, StreamConfig};
use serde::{Deserialize, Serialize};
use std::f32::consts::TAU;
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};
use std::sync::mpsc::{sync_channel, SyncSender};
use std::sync::{Arc, Mutex};

/// Bound for the realtime audio callback → forwarder thread tick queue.
/// Large enough to absorb scheduling hiccups, small enough to stay cheap.
const TICK_QUEUE_CAPACITY: usize = 256;

pub type TickSink = Arc<dyn Fn(NativeAudioTick) + Send + Sync>;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeAudioTick {
    pub beat: u32,
    pub bar: u32,
    pub lead_ms: f64,
    pub target_native_ms: f64,
    pub output_latency_ms: f64,
    pub is_subdivision: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeAudioLatencies {
    pub output_latency_ms: f64,
    pub base_latency_ms: f64,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioSoundConfig {
    pub sound: String,
    pub volume: f32,
    pub accents: Vec<String>,
    pub gap_pattern: u32,
    pub muted: bool,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CalibrationPingOptions {
    pub frequency: f32,
    pub peak: f32,
    pub duration_seconds: f32,
    pub waveform: String,
    pub delay_ms: f64,
}

#[derive(Clone, Copy)]
enum Waveform {
    Sine,
    Triangle,
    Noise,
}

#[derive(Clone, Copy)]
struct Voice {
    active: bool,
    remaining_samples: u32,
    total_samples: u32,
    phase: f32,
    phase_inc: f32,
    peak: f32,
    waveform: Waveform,
    delay_samples: u32,
}

impl Default for Voice {
    fn default() -> Self {
        Self {
            active: false,
            remaining_samples: 0,
            total_samples: 1,
            phase: 0.0,
            phase_inc: 0.0,
            peak: 0.0,
            waveform: Waveform::Sine,
            delay_samples: 0,
        }
    }
}

struct SharedAudio {
    playing: AtomicBool,
    muted: AtomicBool,
    bpm_bits: AtomicU32,
    volume_bits: AtomicU32,
    beats_per_bar: AtomicU32,
    subdivisions: AtomicU32,
    gap_pattern: AtomicU32,
    /// 0 = click, 1 = woodblock, 2 = hihat
    sound_id: AtomicU32,
    /// Packed accents (up to 16 beats: 0=normal, 1=accent, 2=mute)
    accents_mask: AtomicU64,
    /// Delay from the audio callback's render reference to device playback (DAC).
    output_latency_ms_bits: AtomicU32,
    /// Duration of one output buffer (callback granularity).
    base_latency_ms_bits: AtomicU32,
    sample_rate: u32,
    pending_voices: Mutex<Vec<Voice>>,
    clear_flag: AtomicBool,
    tick_sink: Arc<Mutex<Option<TickSink>>>,
    tick_sender: SyncSender<NativeAudioTick>,
}

impl SharedAudio {
    fn new(sample_rate: u32, output_latency_ms: f32) -> Self {
        let (tick_sender, tick_receiver) = sync_channel::<NativeAudioTick>(TICK_QUEUE_CAPACITY);
        let tick_sink: Arc<Mutex<Option<TickSink>>> = Arc::new(Mutex::new(None));
        // Forward ticks from the realtime audio callback on a dedicated thread so
        // callback delivery / serialization never blocks the audio render loop.
        let forward_sink = tick_sink.clone();
        std::thread::Builder::new()
            .name("metronomo-tick-forward".to_string())
            .spawn(move || {
                while let Ok(tick) = tick_receiver.recv() {
                    if let Ok(guard) = forward_sink.lock() {
                        if let Some(sink) = guard.as_ref() {
                            sink(tick);
                        }
                    }
                }
            })
            .ok();
        Self {
            playing: AtomicBool::new(false),
            muted: AtomicBool::new(false),
            bpm_bits: AtomicU32::new(120.0f32.to_bits()),
            volume_bits: AtomicU32::new(0.8f32.to_bits()),
            beats_per_bar: AtomicU32::new(4),
            subdivisions: AtomicU32::new(1),
            gap_pattern: AtomicU32::new(0),
            sound_id: AtomicU32::new(0),
            accents_mask: AtomicU64::new(1), // beat 0 = accent
            output_latency_ms_bits: AtomicU32::new(output_latency_ms.to_bits()),
            base_latency_ms_bits: AtomicU32::new(output_latency_ms.to_bits()),
            sample_rate,
            pending_voices: Mutex::new(Vec::with_capacity(16)),
            clear_flag: AtomicBool::new(false),
            tick_sink,
            tick_sender,
        }
    }

    fn accent_for(&self, beat: u32) -> u8 {
        if beat >= 16 {
            return if beat == 0 { 1 } else { 0 };
        }
        let shift = (beat * 2) as u64;
        ((self.accents_mask.load(Ordering::Relaxed) >> shift) & 0b11) as u8
    }

    fn queue_voice(&self, voice: Voice) {
        if let Ok(mut list) = self.pending_voices.try_lock() {
            list.push(voice);
        }
    }
}

pub struct AudioEngine {
    shared: Mutex<Option<Arc<SharedAudio>>>,
    /// Keeps the `!Send` `cpal::Stream` alive on a dedicated owner thread.
    /// Dropping this sender shuts down the audio stream cleanly.
    stream_tx: Mutex<Option<std::sync::mpsc::Sender<()>>>,
}

impl Default for AudioEngine {
    fn default() -> Self {
        Self {
            shared: Mutex::new(None),
            stream_tx: Mutex::new(None),
        }
    }
}

fn build_click_voice(
    sample_rate: u32,
    sound_id: u32,
    is_strong: bool,
    is_sub: bool,
    volume: f32,
) -> Voice {
    let base_level = if is_strong {
        0.48
    } else if is_sub {
        0.20
    } else {
        0.36
    };
    let peak = base_level * volume.clamp(0.0, 1.0);

    let (freq, duration, waveform) = match sound_id {
        1 => (
            if is_strong {
                920.0
            } else if is_sub {
                620.0
            } else {
                740.0
            },
            0.065,
            Waveform::Triangle,
        ),
        2 => (
            4200.0,
            if is_strong {
                0.06
            } else if is_sub {
                0.025
            } else {
                0.035
            },
            Waveform::Noise,
        ),
        _ => (
            if is_strong {
                1000.0
            } else if is_sub {
                450.0
            } else {
                600.0
            },
            0.08,
            Waveform::Sine,
        ),
    };

    let total_samples = ((sample_rate as f32 * duration).max(1.0)) as u32;
    Voice {
        active: true,
        remaining_samples: total_samples,
        total_samples,
        phase: 0.0,
        phase_inc: TAU * freq / sample_rate as f32,
        peak,
        waveform,
        delay_samples: 0,
    }
}

fn render_stream<T: cpal::FromSample<f32> + cpal::Sample + cpal::SizedSample>(
    device: &cpal::Device,
    config: &StreamConfig,
    shared: Arc<SharedAudio>,
) -> Result<Stream, String> {
    let channels = config.channels as usize;
    let sample_rate = config.sample_rate.0 as f64;
    let mut voices: [Voice; 12] = [Voice::default(); 12];
    let mut samples_until_next_beat: f64 = 0.0;
    let mut beat_index: u32 = 0;
    let mut bar_index: u32 = 0;
    let mut was_playing = false;
    let mut noise_state: u32 = 0x1234_5678;

    let stream = device
        .build_output_stream(
            config,
            move |data: &mut [T], info: &cpal::OutputCallbackInfo| {
                let callback_native_ms = clock::now_ms();
                let buffer_frames = data.len() / channels;
                let buffer_latency_ms = buffer_frames as f64 / sample_rate * 1000.0;
                // cpal reports when the first sample of this buffer is expected to
                // reach the device (DAC), which is the real audible reference point.
                let timestamp = info.timestamp();
                let output_latency_ms = timestamp
                    .playback
                    .duration_since(&timestamp.callback)
                    .map(|d| d.as_secs_f64() * 1000.0)
                    .filter(|ms| ms.is_finite() && *ms > 0.0)
                    .unwrap_or(buffer_latency_ms);
                shared.output_latency_ms_bits.store(
                    (output_latency_ms as f32).to_bits(),
                    Ordering::Relaxed,
                );
                shared.base_latency_ms_bits.store(
                    (buffer_latency_ms as f32).to_bits(),
                    Ordering::Relaxed,
                );

                if shared.clear_flag.swap(false, Ordering::Relaxed) {
                    for v in &mut voices {
                        v.active = false;
                    }
                }

                if let Ok(mut pending) = shared.pending_voices.try_lock() {
                    for new_voice in pending.drain(..) {
                        if let Some(slot) = voices.iter_mut().find(|v| !v.active) {
                            *slot = new_voice;
                        }
                    }
                }

                let is_playing = shared.playing.load(Ordering::Relaxed);
                if is_playing && !was_playing {
                    samples_until_next_beat = 0.0;
                    beat_index = 0;
                    bar_index = 0;
                }
                was_playing = is_playing;

                let bpm = f32::from_bits(shared.bpm_bits.load(Ordering::Relaxed)).clamp(30.0, 300.0)
                    as f64;
                let beats_per_bar = shared.beats_per_bar.load(Ordering::Relaxed).max(1);
                let subdivisions = shared.subdivisions.load(Ordering::Relaxed).max(1);
                let samples_per_step = sample_rate * (60.0 / bpm) / (subdivisions as f64);
                let gap_pattern = shared.gap_pattern.load(Ordering::Relaxed);
                let muted = shared.muted.load(Ordering::Relaxed);
                let sound_id = shared.sound_id.load(Ordering::Relaxed);
                let volume = f32::from_bits(shared.volume_bits.load(Ordering::Relaxed));

                for (frame_index, frame) in data.chunks_mut(channels).enumerate() {
                    if is_playing {
                        if samples_until_next_beat <= 0.0 {
                            let is_gap_bar =
                                gap_pattern > 0 && (bar_index % (gap_pattern + 1)) == gap_pattern;
                            let accent = shared.accent_for(beat_index);
                            let is_sub = subdivisions > 1 && (beat_index % subdivisions) != 0;

                            if !muted && !is_gap_bar && accent != 2 {
                                let voice = build_click_voice(
                                    shared.sample_rate,
                                    sound_id,
                                    accent == 1,
                                    is_sub,
                                    volume,
                                );
                                if let Some(slot) = voices.iter_mut().find(|v| !v.active) {
                                    *slot = voice;
                                }
                            }

                            // Render reference for this exact frame; consumers add
                            // output_latency_ms to get the audible playback instant.
                            let target_native_ms =
                                callback_native_ms + frame_index as f64 / sample_rate * 1000.0;
                            let lead_ms = (target_native_ms - clock::now_ms()).max(0.0);
                            let _ = shared.tick_sender.try_send(NativeAudioTick {
                                beat: beat_index,
                                bar: bar_index,
                                lead_ms,
                                target_native_ms,
                                output_latency_ms,
                                is_subdivision: is_sub,
                            });

                            beat_index += 1;
                            if beat_index >= beats_per_bar {
                                beat_index = 0;
                                bar_index += 1;
                            }
                            samples_until_next_beat += samples_per_step;
                        }
                        samples_until_next_beat -= 1.0;
                    }

                    let mut mix = 0.0f32;
                    for voice in &mut voices {
                        if !voice.active {
                            continue;
                        }
                        if voice.delay_samples > 0 {
                            voice.delay_samples -= 1;
                            continue;
                        }
                        let progress = 1.0 - (voice.remaining_samples as f32 / voice.total_samples as f32);
                        let env = (-progress * 6.0).exp();
                        let raw = match voice.waveform {
                            Waveform::Sine => voice.phase.sin(),
                            Waveform::Triangle => {
                                (2.0 / std::f32::consts::PI) * voice.phase.sin().asin()
                            }
                            Waveform::Noise => {
                                noise_state = noise_state
                                    .wrapping_mul(1664525)
                                    .wrapping_add(1013904223);
                                ((noise_state as f32 / u32::MAX as f32) * 2.0 - 1.0) * 0.7
                            }
                        };
                        mix += raw * env * voice.peak;
                        voice.phase += voice.phase_inc;
                        if voice.phase > TAU {
                            voice.phase -= TAU;
                        }
                        voice.remaining_samples = voice.remaining_samples.saturating_sub(1);
                        if voice.remaining_samples == 0 {
                            voice.active = false;
                        }
                    }

                    let sample = T::from_sample(mix.clamp(-1.0, 1.0));
                    for out in frame.iter_mut() {
                        *out = sample;
                    }
                }
            },
            |_err| {},
            None,
        )
        .map_err(|e| e.to_string())?;

    stream.play().map_err(|e| e.to_string())?;
    Ok(stream)
}

impl AudioEngine {
    fn ensure_initialized(&self) -> Result<Arc<SharedAudio>, String> {
        let mut shared_guard = self.shared.lock().map_err(|e| e.to_string())?;
        if let Some(existing) = shared_guard.as_ref() {
            return Ok(existing.clone());
        }

        let host = cpal::default_host();
        let device = host
            .default_output_device()
            .ok_or_else(|| "No se encontró dispositivo de salida de audio".to_string())?;
        let default_config = device.default_output_config().map_err(|e| e.to_string())?;
        let sample_rate = default_config.sample_rate().0;
        let output_latency_ms = match default_config.buffer_size() {
            cpal::SupportedBufferSize::Range { min, .. } => {
                ((*min as f32) / (sample_rate as f32)) * 1000.0
            }
            cpal::SupportedBufferSize::Unknown => 12.0,
        };

        let shared = Arc::new(SharedAudio::new(sample_rate, output_latency_ms));
        let (init_tx, init_rx) = std::sync::mpsc::sync_channel::<Result<(), String>>(1);
        let (stop_tx, stop_rx) = std::sync::mpsc::channel::<()>();
        let thread_shared = shared.clone();

        std::thread::Builder::new()
            .name("metronomo-audio-stream".to_string())
            .spawn(move || {
                let result = (|| -> Result<Stream, String> {
                    let host = cpal::default_host();
                    let device = host
                        .default_output_device()
                        .ok_or_else(|| "No se encontró dispositivo de salida de audio".to_string())?;
                    let default_config = device.default_output_config().map_err(|e| e.to_string())?;
                    let stream_config = StreamConfig {
                        channels: default_config.channels(),
                        sample_rate: default_config.sample_rate(),
                        buffer_size: BufferSize::Default,
                    };
                    match default_config.sample_format() {
                        SampleFormat::F32 => {
                            render_stream::<f32>(&device, &stream_config, thread_shared)
                        }
                        SampleFormat::I16 => {
                            render_stream::<i16>(&device, &stream_config, thread_shared)
                        }
                        SampleFormat::U16 => {
                            render_stream::<u16>(&device, &stream_config, thread_shared)
                        }
                        _ => Err("Formato de muestra de audio no soportado".to_string()),
                    }
                })();

                match result {
                    Ok(_stream) => {
                        let _ = init_tx.send(Ok(()));
                        // Block until AudioEngine drops `stop_tx`, keeping `_stream` alive.
                        let _ = stop_rx.recv();
                    }
                    Err(err) => {
                        let _ = init_tx.send(Err(err));
                    }
                }
            })
            .map_err(|e| e.to_string())?;

        init_rx
            .recv()
            .map_err(|_| "El hilo de audio se cerró inesperadamente".to_string())??;

        let mut tx_guard = self.stream_tx.lock().map_err(|e| e.to_string())?;
        *tx_guard = Some(stop_tx);
        *shared_guard = Some(shared.clone());

        Ok(shared)
    }

    pub fn prepare(&self) -> Result<NativeAudioLatencies, String> {
        let shared = self.ensure_initialized()?;
        let output_latency_ms =
            f32::from_bits(shared.output_latency_ms_bits.load(Ordering::Relaxed)) as f64;
        let base_latency_ms =
            f32::from_bits(shared.base_latency_ms_bits.load(Ordering::Relaxed)) as f64;
        Ok(NativeAudioLatencies {
            output_latency_ms,
            base_latency_ms,
        })
    }

    pub fn start(
        &self,
        bpm: f32,
        beats_per_bar: u32,
        subdivisions: u32,
        on_tick: TickSink,
    ) -> Result<(), String> {
        let shared = self.ensure_initialized()?;
        shared
            .bpm_bits
            .store(bpm.clamp(30.0, 300.0).to_bits(), Ordering::Relaxed);
        shared
            .beats_per_bar
            .store(beats_per_bar.max(1), Ordering::Relaxed);
        shared
            .subdivisions
            .store(subdivisions.max(1), Ordering::Relaxed);
        if let Ok(mut sink) = shared.tick_sink.lock() {
            *sink = Some(on_tick);
        }
        shared.playing.store(true, Ordering::Relaxed);
        Ok(())
    }

    pub fn stop(&self) -> Result<(), String> {
        let shared_guard = self.shared.lock().map_err(|e| e.to_string())?;
        if let Some(shared) = shared_guard.as_ref() {
            shared.playing.store(false, Ordering::Relaxed);
            shared.clear_flag.store(true, Ordering::Relaxed);
        }
        Ok(())
    }

    pub fn set_bpm(&self, bpm: f32) -> Result<(), String> {
        let shared_guard = self.shared.lock().map_err(|e| e.to_string())?;
        if let Some(shared) = shared_guard.as_ref() {
            shared
                .bpm_bits
                .store(bpm.clamp(30.0, 300.0).to_bits(), Ordering::Relaxed);
        }
        Ok(())
    }

    pub fn set_time_signature(&self, beats_per_bar: u32, subdivisions: u32) -> Result<(), String> {
        let shared_guard = self.shared.lock().map_err(|e| e.to_string())?;
        if let Some(shared) = shared_guard.as_ref() {
            shared
                .beats_per_bar
                .store(beats_per_bar.max(1), Ordering::Relaxed);
            shared
                .subdivisions
                .store(subdivisions.max(1), Ordering::Relaxed);
        }
        Ok(())
    }

    pub fn update_sound_config(&self, config: AudioSoundConfig) -> Result<(), String> {
        let shared_guard = self.shared.lock().map_err(|e| e.to_string())?;
        if let Some(shared) = shared_guard.as_ref() {
            let sound_id = match config.sound.as_str() {
                "woodblock" => 1,
                "hihat" => 2,
                _ => 0,
            };
            let mut mask = 0u64;
            for (i, accent) in config.accents.iter().take(16).enumerate() {
                let code: u64 = match accent.as_str() {
                    "accent" => 1,
                    "mute" => 2,
                    _ => 0,
                };
                mask |= code << (i * 2);
            }
            shared.sound_id.store(sound_id, Ordering::Relaxed);
            shared
                .volume_bits
                .store(config.volume.clamp(0.0, 1.0).to_bits(), Ordering::Relaxed);
            shared
                .gap_pattern
                .store(config.gap_pattern, Ordering::Relaxed);
            shared.muted.store(config.muted, Ordering::Relaxed);
            shared.accents_mask.store(mask, Ordering::Relaxed);
        }
        Ok(())
    }

    pub fn clear_scheduled(&self) -> Result<(), String> {
        let shared_guard = self.shared.lock().map_err(|e| e.to_string())?;
        if let Some(shared) = shared_guard.as_ref() {
            shared.clear_flag.store(true, Ordering::Relaxed);
        }
        Ok(())
    }

    pub fn play_chime(&self) -> Result<(), String> {
        let shared = self.ensure_initialized()?;
        let sr = shared.sample_rate;
        let total = ((sr as f32 * 0.45).max(1.0)) as u32;

        for (idx, freq) in [523.25f32, 659.25f32].iter().enumerate() {
            shared.queue_voice(Voice {
                active: true,
                remaining_samples: total,
                total_samples: total,
                phase: 0.0,
                phase_inc: TAU * freq / sr as f32,
                peak: 0.18,
                waveform: Waveform::Sine,
                delay_samples: ((sr as f32 * 0.16) * idx as f32) as u32,
            });
        }
        Ok(())
    }

    pub fn schedule_calibration_ping(&self, options: CalibrationPingOptions) -> Result<(), String> {
        let shared = self.ensure_initialized()?;
        let sr = shared.sample_rate;
        let total = ((sr as f32 * options.duration_seconds.max(0.01)).max(1.0)) as u32;
        let delay = ((sr as f64 * (options.delay_ms.max(0.0) / 1000.0)).max(0.0)) as u32;
        let waveform = if options.waveform == "triangle" {
            Waveform::Triangle
        } else {
            Waveform::Sine
        };

        shared.queue_voice(Voice {
            active: true,
            remaining_samples: total,
            total_samples: total,
            phase: 0.0,
            phase_inc: TAU * options.frequency / sr as f32,
            peak: options.peak.clamp(0.001, 1.0),
            waveform,
            delay_samples: delay,
        });
        Ok(())
    }
}
