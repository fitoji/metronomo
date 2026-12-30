use crate::clock;
use midir::{Ignore, MidiInput, MidiInputConnection, MidiOutput, MidiOutputConnection};
use serde::{Deserialize, Serialize};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::ipc::Channel;
use tauri::State;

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

struct MidiInner {
    input_conn: Option<MidiInputConnection<()>>,
    output_conn: Option<Arc<Mutex<MidiOutputConnection>>>,
    channel: Option<Channel<NativeMidiMessage>>,
}

pub struct MidiState {
    inner: Mutex<MidiInner>,
}

impl Default for MidiState {
    fn default() -> Self {
        Self {
            inner: Mutex::new(MidiInner {
                input_conn: None,
                output_conn: None,
                channel: None,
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

#[tauri::command]
pub fn midi_list_ports() -> Result<MidiPortsSnapshot, String> {
    enumerate_ports()
}

#[tauri::command]
pub fn midi_connect(
    state: State<'_, MidiState>,
    on_message: Channel<NativeMidiMessage>,
) -> Result<MidiPortsSnapshot, String> {
    let mut inner = state.inner.lock().map_err(|e| e.to_string())?;
    inner.channel = Some(on_message);
    drop(inner);
    enumerate_ports()
}

#[tauri::command]
pub fn midi_disconnect(state: State<'_, MidiState>) -> Result<(), String> {
    let mut inner = state.inner.lock().map_err(|e| e.to_string())?;
    inner.input_conn = None;
    inner.output_conn = None;
    inner.channel = None;
    Ok(())
}

#[tauri::command]
pub fn midi_select_input(state: State<'_, MidiState>, id: Option<String>) -> Result<(), String> {
    let mut inner = state.inner.lock().map_err(|e| e.to_string())?;
    inner.input_conn = None;

    let Some(target_id) = id else {
        return Ok(());
    };
    let Some(channel) = inner.channel.clone() else {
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
                let _ = channel.send(NativeMidiMessage {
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

#[tauri::command]
pub fn midi_select_output(state: State<'_, MidiState>, id: Option<String>) -> Result<(), String> {
    let mut inner = state.inner.lock().map_err(|e| e.to_string())?;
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

#[tauri::command]
pub fn midi_send_frames(state: State<'_, MidiState>, frames: Vec<Vec<u8>>) -> bool {
    let Ok(inner) = state.inner.lock() else {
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

#[tauri::command]
pub fn midi_send_note_ping(state: State<'_, MidiState>, options: MidiNotePingOptions) -> bool {
    let Ok(inner) = state.inner.lock() else {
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
