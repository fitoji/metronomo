use crate::clock;
use midir::{Ignore, MidiInput, MidiInputConnection, MidiOutput, MidiOutputConnection};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

pub type MidiSink = Arc<dyn Fn(NativeMidiMessage) + Send + Sync>;

#[derive(Debug, Clone, Serialize)]
pub struct MidiPortDescriptor {
    pub id: String,
    pub name: String,
    pub manufacturer: String,
    pub state: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct MidiPortsSnapshot {
    pub inputs: Vec<MidiPortDescriptor>,
    pub outputs: Vec<MidiPortDescriptor>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeMidiMessage {
    pub data: Vec<u8>,
    pub native_ms: f64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MidiNotePingOptions {
    pub note: u8,
    pub velocity: u8,
    pub duration_ms: u64,
    pub channel1_based: u8,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScheduledMidiEvent {
    pub offset_ms: f64,
    pub data: Vec<u8>,
}

struct MidiInner {
    input_conn: Option<MidiInputConnection<()>>,
    output_conn: Option<Arc<Mutex<MidiOutputConnection>>>,
    sink: Option<MidiSink>,
    replay_cancel: Option<Arc<AtomicBool>>,
}

pub struct MidiEngine {
    inner: Mutex<MidiInner>,
}

impl Default for MidiEngine {
    fn default() -> Self {
        Self {
            inner: Mutex::new(MidiInner {
                input_conn: None,
                output_conn: None,
                sink: None,
                replay_cancel: None,
            }),
        }
    }
}

fn enumerate_ports() -> Result<MidiPortsSnapshot, String> {
    let midi_in = MidiInput::new("metronomo-fito-enum-in").map_err(|e| e.to_string())?;
    let midi_out = MidiOutput::new("metronomo-fito-enum-out").map_err(|e| e.to_string())?;

    let inputs = midi_in
        .ports()
        .iter()
        .enumerate()
        .map(|(idx, port)| {
            let name = midi_in
                .port_name(port)
                .unwrap_or_else(|_| format!("Entrada MIDI {}", idx + 1));
            MidiPortDescriptor {
                id: format!("in:{}", name),
                name,
                manufacturer: String::new(),
                state: "connected".to_string(),
            }
        })
        .collect();

    let outputs = midi_out
        .ports()
        .iter()
        .enumerate()
        .map(|(idx, port)| {
            let name = midi_out
                .port_name(port)
                .unwrap_or_else(|_| format!("Salida MIDI {}", idx + 1));
            MidiPortDescriptor {
                id: format!("out:{}", name),
                name,
                manufacturer: String::new(),
                state: "connected".to_string(),
            }
        })
        .collect();

    Ok(MidiPortsSnapshot { inputs, outputs })
}

fn release_channels(out_arc: &Arc<Mutex<MidiOutputConnection>>, channels: &HashSet<u8>) {
    if let Ok(mut out) = out_arc.lock() {
        for &ch in channels {
            let c = ch & 0x0f;
            let _ = out.send(&[0xb0 | c, 64, 0]);
            let _ = out.send(&[0xb0 | c, 123, 0]);
        }
    }
}

impl MidiEngine {
    pub fn list_ports() -> Result<MidiPortsSnapshot, String> {
        enumerate_ports()
    }

    pub fn connect(&self, on_message: MidiSink) -> Result<MidiPortsSnapshot, String> {
        let mut inner = self.inner.lock().map_err(|e| e.to_string())?;
        inner.sink = Some(on_message);
        drop(inner);
        enumerate_ports()
    }

    pub fn disconnect(&self) -> Result<(), String> {
        let mut inner = self.inner.lock().map_err(|e| e.to_string())?;
        if let Some(flag) = inner.replay_cancel.take() {
            flag.store(true, Ordering::SeqCst);
        }
        inner.input_conn = None;
        inner.output_conn = None;
        inner.sink = None;
        Ok(())
    }

    pub fn select_input(&self, id: Option<String>) -> Result<(), String> {
        let mut inner = self.inner.lock().map_err(|e| e.to_string())?;
        inner.input_conn = None;

        let Some(target_id) = id else {
            return Ok(());
        };
        let Some(sink) = inner.sink.clone() else {
            return Ok(());
        };

        let target_name = target_id.strip_prefix("in:").unwrap_or(&target_id);
        let mut midi_in = MidiInput::new("metronomo-fito-in").map_err(|e| e.to_string())?;
        midi_in.ignore(Ignore::None); // Keep SysEx + all messages for Roland FP-30X.

        let port = midi_in
            .ports()
            .into_iter()
            .find(|p| midi_in.port_name(p).ok().as_deref() == Some(target_name))
            .ok_or_else(|| "No se encontró el puerto MIDI de entrada".to_string())?;

        let mut anchor_offset_ms: Option<f64> = None;

        let conn = midi_in
            .connect(
                &port,
                "metronomo-fito-read",
                move |stamp, message, _| {
                    let now_ms = clock::now_ms();
                    let stamp_ms = stamp as f64 / 1000.0;
                    // midir on CoreMIDI provides mach host time in microseconds (same
                    // monotonic base as std::time::Instant on macOS), so a single constant
                    // anchor aligns driver timestamps to clock::now_ms() without drift.
                    let offset = *anchor_offset_ms.get_or_insert_with(|| now_ms - stamp_ms);
                    let native_ms = if stamp > 0 { stamp_ms + offset } else { now_ms };
                    sink(NativeMidiMessage {
                        data: message.to_vec(),
                        native_ms,
                    });
                },
                (),
            )
            .map_err(|e| e.to_string())?;

        inner.input_conn = Some(conn);
        Ok(())
    }

    pub fn select_output(&self, id: Option<String>) -> Result<(), String> {
        let mut inner = self.inner.lock().map_err(|e| e.to_string())?;
        inner.output_conn = None;

        let Some(target_id) = id else {
            return Ok(());
        };

        let target_name = target_id.strip_prefix("out:").unwrap_or(&target_id);
        let midi_out = MidiOutput::new("metronomo-fito-out").map_err(|e| e.to_string())?;
        let port = midi_out
            .ports()
            .into_iter()
            .find(|p| midi_out.port_name(p).ok().as_deref() == Some(target_name))
            .ok_or_else(|| "No se encontró el puerto MIDI de salida".to_string())?;

        let conn = midi_out
            .connect(&port, "metronomo-fito-write")
            .map_err(|e| e.to_string())?;

        inner.output_conn = Some(Arc::new(Mutex::new(conn)));
        Ok(())
    }

    pub fn send_frames(&self, frames: Vec<Vec<u8>>) -> bool {
        let Ok(inner) = self.inner.lock() else {
            return false;
        };
        let Some(out_arc) = inner.output_conn.clone() else {
            return false;
        };
        drop(inner);

        let Ok(mut out) = out_arc.lock() else {
            return false;
        };
        for frame in frames {
            if out.send(&frame).is_err() {
                return false;
            }
        }
        true
    }

    pub fn send_note_ping(&self, options: MidiNotePingOptions) -> bool {
        let Ok(inner) = self.inner.lock() else {
            return false;
        };
        let Some(out_arc) = inner.output_conn.clone() else {
            return false;
        };
        drop(inner);

        let ch = options.channel1_based.clamp(1, 16) - 1;
        let note = options.note.min(127);
        let vel = options.velocity.min(127);

        {
            let Ok(mut out) = out_arc.lock() else {
                return false;
            };
            if out.send(&[0x90 | ch, note, vel]).is_err() {
                return false;
            }
        }

        let duration_ms = options.duration_ms.max(25);
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(duration_ms));
            if let Ok(mut out) = out_arc.lock() {
                let _ = out.send(&[0x80 | ch, note, 0]);
            }
        });

        true
    }

    pub fn stop_sequence(&self) -> bool {
        let Ok(mut inner) = self.inner.lock() else {
            return false;
        };
        if let Some(flag) = inner.replay_cancel.take() {
            flag.store(true, Ordering::SeqCst);
            return true;
        }
        false
    }

    pub fn play_sequence(&self, events: Vec<ScheduledMidiEvent>) -> bool {
        if events.is_empty() {
            return false;
        }

        let Ok(mut inner) = self.inner.lock() else {
            return false;
        };
        if let Some(prev_flag) = inner.replay_cancel.take() {
            prev_flag.store(true, Ordering::SeqCst);
        }
        let Some(out_arc) = inner.output_conn.clone() else {
            return false;
        };

        let cancel = Arc::new(AtomicBool::new(false));
        inner.replay_cancel = Some(cancel.clone());
        drop(inner);

        let mut channels: HashSet<u8> = HashSet::new();
        for ev in &events {
            if let Some(&status) = ev.data.first() {
                if (0x80..0xf0).contains(&status) {
                    channels.insert(status & 0x0f);
                }
            }
        }

        std::thread::spawn(move || {
            let start = Instant::now();
            for ev in events {
                let target = start + Duration::from_secs_f64((ev.offset_ms.max(0.0)) / 1000.0);
                loop {
                    if cancel.load(Ordering::SeqCst) {
                        release_channels(&out_arc, &channels);
                        return;
                    }
                    let now = Instant::now();
                    if now >= target {
                        break;
                    }
                    let remaining = target - now;
                    std::thread::sleep(remaining.min(Duration::from_millis(10)));
                }
                if cancel.load(Ordering::SeqCst) {
                    release_channels(&out_arc, &channels);
                    return;
                }
                if let Ok(mut out) = out_arc.lock() {
                    let _ = out.send(&ev.data);
                }
            }
            release_channels(&out_arc, &channels);
        });

        true
    }
}
