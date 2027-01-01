use std::collections::HashMap;

use metronomo_core::midi::ScheduledMidiEvent;

const ACTIVE_PLAYING_GAP_MS: f64 = 4000.0;
const MAX_REPLAY_NOTES: usize = 256;

#[derive(Debug, Clone, Copy)]
pub struct ReplayNote {
    pub midi: u8,
    pub channel: u8,
    pub velocity: u8,
    pub release_velocity: Option<u8>,
    pub onset_ms: f64,
    pub offset_ms: f64,
}

#[derive(Debug, Clone, Copy, Default)]
pub struct DynamicsSummary {
    pub note_count: usize,
    pub mean_velocity: f64,
    pub velocity_cv_pct: f64,
    pub avg_legato_overlap_ms: Option<f64>,
    pub active_seconds: f64,
}

#[derive(Default)]
pub struct MidiReplayBuffer {
    open_notes: HashMap<(u8, u8), (u8, f64)>, // (midi, channel) -> (velocity, onset_ms)
    notes: Vec<ReplayNote>,
}

impl MidiReplayBuffer {
    pub fn clear(&mut self) {
        self.open_notes.clear();
        self.notes.clear();
    }

    pub fn note_count(&self) -> usize {
        self.notes.len()
    }

    pub fn is_empty(&self) -> bool {
        self.notes.is_empty()
    }

    pub fn note_on(&mut self, midi: u8, channel: u8, velocity: u8, now_ms: f64) {
        if let Some((prev_vel, prev_onset)) = self.open_notes.remove(&(midi, channel)) {
            self.push_note(ReplayNote {
                midi,
                channel,
                velocity: prev_vel,
                release_velocity: None,
                onset_ms: prev_onset,
                offset_ms: now_ms.max(prev_onset + 10.0),
            });
        }
        self.open_notes.insert((midi, channel), (velocity, now_ms));
    }

    pub fn note_off(&mut self, midi: u8, channel: u8, release_vel: Option<u8>, now_ms: f64) {
        if let Some((vel, onset)) = self.open_notes.remove(&(midi, channel)) {
            self.push_note(ReplayNote {
                midi,
                channel,
                velocity: vel,
                release_velocity: release_vel,
                onset_ms: onset,
                offset_ms: now_ms.max(onset + 10.0),
            });
        }
    }

    fn push_note(&mut self, note: ReplayNote) {
        self.notes.push(note);
        if self.notes.len() > MAX_REPLAY_NOTES {
            let drain = self.notes.len() - MAX_REPLAY_NOTES;
            self.notes.drain(0..drain);
        }
    }

    pub fn summarize_dynamics(&self) -> DynamicsSummary {
        let n = self.notes.len();
        if n == 0 {
            return DynamicsSummary::default();
        }
        let vel_sum: f64 = self.notes.iter().map(|note| note.velocity as f64).sum();
        let mean_vel = vel_sum / n as f64;
        let vel_var: f64 = self
            .notes
            .iter()
            .map(|note| {
                let d = note.velocity as f64 - mean_vel;
                d * d
            })
            .sum::<f64>()
            / n as f64;
        let cv_pct = if mean_vel > 0.0 {
            (vel_var.sqrt() / mean_vel) * 100.0
        } else {
            0.0
        };

        let mut sorted = self.notes.clone();
        sorted.sort_by(|a, b| a.onset_ms.total_cmp(&b.onset_ms));

        let mut overlap_sum = 0.0;
        let mut overlap_count = 0usize;
        let mut active_ms = (sorted[0].offset_ms - sorted[0].onset_ms).max(0.0);

        for pair in sorted.windows(2) {
            let prev = pair[0];
            let next = pair[1];
            let transition = prev.offset_ms - next.onset_ms;
            if transition.abs() <= 500.0 {
                overlap_sum += transition;
                overlap_count += 1;
            }
            let gap = next.onset_ms - prev.offset_ms;
            if gap <= ACTIVE_PLAYING_GAP_MS {
                active_ms += (next.offset_ms - prev.offset_ms.min(next.onset_ms)).max(0.0);
            } else {
                active_ms += (next.offset_ms - next.onset_ms).max(0.0);
            }
        }

        DynamicsSummary {
            note_count: n,
            mean_velocity: mean_vel,
            velocity_cv_pct: cv_pct,
            avg_legato_overlap_ms: if overlap_count > 0 {
                Some(overlap_sum / overlap_count as f64)
            } else {
                None
            },
            active_seconds: active_ms / 1000.0,
        }
    }

    pub fn to_scheduled_events(&self) -> Vec<ScheduledMidiEvent> {
        let Some(min_onset) = self
            .notes
            .iter()
            .map(|n| n.onset_ms)
            .reduce(f64::min)
        else {
            return Vec::new();
        };

        let mut events = Vec::with_capacity(self.notes.len() * 2);
        for note in &self.notes {
            let ch = note.channel & 0x0f;
            events.push(ScheduledMidiEvent {
                offset_ms: (note.onset_ms - min_onset).max(0.0),
                data: vec![0x90 | ch, note.midi & 0x7f, note.velocity & 0x7f],
            });
            events.push(ScheduledMidiEvent {
                offset_ms: (note.offset_ms - min_onset).max(0.0),
                data: vec![
                    0x80 | ch,
                    note.midi & 0x7f,
                    note.release_velocity.unwrap_or(0) & 0x7f,
                ],
            });
        }
        events.sort_by(|a, b| a.offset_ms.total_cmp(&b.offset_ms));
        events
    }

    /// Encodes captured notes as a standard MIDI file (SMF Format 0, 480 PPQ).
    pub fn to_smf_bytes(&self, bpm: u16) -> Vec<u8> {
        let ppq: u32 = 480;
        let safe_bpm = bpm.max(30) as u32;
        let us_per_quarter: u32 = 60_000_000 / safe_bpm;
        let ticks_per_ms = (ppq as f64 * safe_bpm as f64) / 60_000.0;

        let scheduled = self.to_scheduled_events();
        let mut track: Vec<u8> = Vec::new();

        // Set tempo meta event at tick 0
        track.push(0x00);
        track.extend_from_slice(&[0xff, 0x51, 0x03]);
        track.push(((us_per_quarter >> 16) & 0xff) as u8);
        track.push(((us_per_quarter >> 8) & 0xff) as u8);
        track.push((us_per_quarter & 0xff) as u8);

        let mut last_tick: u32 = 0;
        for ev in scheduled {
            let tick = (ev.offset_ms * ticks_per_ms).round().max(0.0) as u32;
            let delta = tick.saturating_sub(last_tick);
            last_tick = tick;
            encode_vlq(delta, &mut track);
            track.extend_from_slice(&ev.data);
        }

        // End of track
        track.push(0x00);
        track.extend_from_slice(&[0xff, 0x2f, 0x00]);

        let mut out = Vec::with_capacity(22 + track.len());
        out.extend_from_slice(b"MThd");
        out.extend_from_slice(&6u32.to_be_bytes());
        out.extend_from_slice(&0u16.to_be_bytes()); // Format 0
        out.extend_from_slice(&1u16.to_be_bytes()); // 1 track
        out.extend_from_slice(&(ppq as u16).to_be_bytes());
        out.extend_from_slice(b"MTrk");
        out.extend_from_slice(&(track.len() as u32).to_be_bytes());
        out.extend_from_slice(&track);
        out
    }

    pub fn seed_demo(&mut self) {
        self.clear();
        let notes = [
            (60, 86, 0.0, 480.0),
            (64, 82, 460.0, 960.0),
            (67, 90, 950.0, 1450.0),
            (72, 94, 1440.0, 2000.0),
        ];
        for (midi, vel, onset, offset) in notes {
            self.notes.push(ReplayNote {
                midi,
                channel: 0,
                velocity: vel,
                release_velocity: Some(64),
                onset_ms: onset,
                offset_ms: offset,
            });
        }
    }
}

fn encode_vlq(mut value: u32, out: &mut Vec<u8>) {
    let mut buf = [0u8; 5];
    let mut len = 1;
    buf[0] = (value & 0x7f) as u8;
    value >>= 7;
    while value > 0 && len < buf.len() {
        buf[len] = ((value & 0x7f) | 0x80) as u8;
        value >>= 7;
        len += 1;
    }
    for i in (0..len).rev() {
        out.push(buf[i]);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn summarizes_dynamics_and_exports_valid_smf_header() {
        let mut buf = MidiReplayBuffer::default();
        buf.seed_demo();
        let dyn_summary = buf.summarize_dynamics();
        assert_eq!(dyn_summary.note_count, 4);
        assert!(dyn_summary.mean_velocity > 80.0);
        assert!(dyn_summary.avg_legato_overlap_ms.unwrap_or(-1.0) > 0.0);

        let smf = buf.to_smf_bytes(120);
        assert_eq!(&smf[0..4], b"MThd");
        assert_eq!(&smf[14..18], b"MTrk");
        assert!(smf.len() > 26);
    }
}
