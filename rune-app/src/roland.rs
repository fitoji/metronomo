pub const ROLAND_ID: u8 = 0x41;
pub const ROLAND_DEVICE_ID: u8 = 0x10;
pub const FP30X_MODEL_ID: [u8; 4] = [0x00, 0x00, 0x00, 0x28];
pub const ROLAND_CMD_RQ1: u8 = 0x11;
pub const ROLAND_CMD_DT1: u8 = 0x12;

pub const FP30X_DEFAULT_OUT_CHANNEL: u8 = 3; // 0-based channel 4

pub const KEY_TOUCH_LABELS: [&str; 6] = ["Fix", "S.Light", "Light", "Medium", "Heavy", "S.Heavy"];
pub const BRILLIANCE_LABELS: [&str; 3] = ["−1", "0", "+1"];
pub const PIANO_METRONOME_TONE_LABELS: [&str; 4] = ["Click", "Elec", "JP", "EN"];

#[derive(Debug, Clone, Copy)]
pub struct QuickTone {
    pub label: &'static str,
    pub msb: u8,
    pub lsb: u8,
    pub pc: u8, // 1-based Program Change (as in FP-30X MIDI list)
}

pub const QUICK_TONES: [QuickTone; 8] = [
    QuickTone { label: "Concert", msb: 0, lsb: 68, pc: 1 },
    QuickTone { label: "Ballad", msb: 16, lsb: 67, pc: 1 },
    QuickTone { label: "Upright", msb: 16, lsb: 64, pc: 1 },
    QuickTone { label: "Suitcase", msb: 8, lsb: 71, pc: 5 },
    QuickTone { label: "Wurly", msb: 25, lsb: 64, pc: 5 },
    QuickTone { label: "Organ", msb: 1, lsb: 65, pc: 19 },
    QuickTone { label: "Strings", msb: 0, lsb: 71, pc: 50 },
    QuickTone { label: "Soft Pad", msb: 0, lsb: 64, pc: 90 },
];

pub fn tone_select_frames(tone: QuickTone, channel0: u8) -> Vec<Vec<u8>> {
    let ch = channel0 & 0x0f;
    let pc0 = tone.pc.saturating_sub(1) & 0x7f;
    vec![
        vec![0xb0 | ch, 0x00, tone.msb & 0x7f],
        vec![0xb0 | ch, 0x20, tone.lsb & 0x7f],
        vec![0xc0 | ch, pc0],
    ]
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParsedDt1 {
    pub address: [u8; 4],
    pub data: Vec<u8>,
}

pub fn roland_checksum(values: &[u8]) -> u8 {
    let sum: u32 = values.iter().map(|&v| (v & 0x7f) as u32).sum();
    ((128 - (sum % 128)) % 128) as u8
}

pub fn build_roland_dt1(address: [u8; 4], data: &[u8]) -> Vec<u8> {
    let mut payload = Vec::with_capacity(4 + data.len());
    for b in address {
        payload.push(b & 0x7f);
    }
    for &b in data {
        payload.push(b & 0x7f);
    }
    let cs = roland_checksum(&payload);
    let mut frame = Vec::with_capacity(payload.len() + 10);
    frame.push(0xf0);
    frame.push(ROLAND_ID);
    frame.push(ROLAND_DEVICE_ID);
    frame.extend_from_slice(&FP30X_MODEL_ID);
    frame.push(ROLAND_CMD_DT1);
    frame.extend_from_slice(&payload);
    frame.push(cs);
    frame.push(0xf7);
    frame
}

pub fn build_roland_rq1(address: [u8; 4], size: [u8; 4]) -> Vec<u8> {
    let mut payload = Vec::with_capacity(8);
    for b in address {
        payload.push(b & 0x7f);
    }
    for b in size {
        payload.push(b & 0x7f);
    }
    let cs = roland_checksum(&payload);
    let mut frame = Vec::with_capacity(18);
    frame.push(0xf0);
    frame.push(ROLAND_ID);
    frame.push(ROLAND_DEVICE_ID);
    frame.extend_from_slice(&FP30X_MODEL_ID);
    frame.push(ROLAND_CMD_RQ1);
    frame.extend_from_slice(&payload);
    frame.push(cs);
    frame.push(0xf7);
    frame
}

pub fn parse_roland_dt1(raw: &[u8]) -> Option<ParsedDt1> {
    if raw.len() < 15 {
        return None;
    }
    if raw[0] != 0xf0 || raw[raw.len() - 1] != 0xf7 {
        return None;
    }
    if raw[1] != ROLAND_ID || (raw[2] != ROLAND_DEVICE_ID && raw[2] != 0x7f) {
        return None;
    }
    if raw[3..7] != FP30X_MODEL_ID || raw[7] != ROLAND_CMD_DT1 {
        return None;
    }
    let checksum = raw[raw.len() - 2];
    if checksum > 0x7f {
        return None;
    }
    let payload = &raw[8..raw.len() - 2];
    if payload.len() < 5 || payload.iter().any(|&b| b > 0x7f) {
        return None;
    }
    if roland_checksum(payload) != checksum {
        return None;
    }
    Some(ParsedDt1 {
        address: [payload[0], payload[1], payload[2], payload[3]],
        data: payload[4..].to_vec(),
    })
}

pub fn build_tone_single_set(category_idx: u8, tone_idx: u16) -> Vec<u8> {
    build_roland_dt1(
        [0x01, 0x00, 0x02, 0x07],
        &[
            category_idx & 0x7f,
            ((tone_idx / 128) & 0x7f) as u8,
            (tone_idx % 128) as u8,
        ],
    )
}

pub fn build_tone_single_read() -> Vec<u8> {
    build_roland_rq1([0x01, 0x00, 0x02, 0x07], [0, 0, 0, 3])
}

pub fn roland_tone_frames(tone: crate::roland_tones::RolandTone, channel0: u8) -> Vec<Vec<u8>> {
    if tone.uses_bank_program() {
        let ch = channel0 & 0x0f;
        let pc0 = tone.pc.saturating_sub(1) & 0x7f;
        vec![
            vec![0xb0 | ch, 0x00, tone.msb & 0x7f],
            vec![0xb0 | ch, 0x20, tone.lsb & 0x7f],
            vec![0xc0 | ch, pc0],
        ]
    } else {
        vec![build_tone_single_set(tone.category_idx, tone.tone_idx)]
    }
}

pub fn build_app_connect_handshake() -> Vec<u8> {
    build_roland_dt1([0x01, 0x00, 0x03, 0x06], &[0x01])
}

pub fn build_keyboard_mode_set(mode: u8) -> Vec<u8> {
    build_roland_dt1([0x01, 0x00, 0x02, 0x00], &[mode.min(3)])
}

pub fn build_split_point_set(midi: u8) -> Vec<u8> {
    build_roland_dt1([0x01, 0x00, 0x02, 0x01], &[midi.clamp(21, 108)])
}

pub fn build_master_volume_set(val: u8) -> Vec<u8> {
    build_roland_dt1([0x01, 0x00, 0x02, 0x13], &[val.min(100)])
}

pub fn build_key_touch_set(val: u8) -> Vec<u8> {
    build_roland_dt1([0x01, 0x00, 0x02, 0x1d], &[val.min(5)])
}

pub fn build_brilliance_set(val_neg1_to_1: i8) -> Vec<u8> {
    let clamped = val_neg1_to_1.clamp(-1, 1);
    build_roland_dt1([0x01, 0x00, 0x02, 0x1c], &[(64 + clamped) as u8])
}

pub fn build_ambience_set(val: u8) -> Vec<u8> {
    build_roland_dt1([0x01, 0x00, 0x02, 0x1a], &[val.min(10)])
}

pub fn build_metronome_switch_set(on: bool) -> Vec<u8> {
    build_roland_dt1([0x01, 0x00, 0x03, 0x1a], &[u8::from(on)])
}

pub fn build_metronome_tempo_set(bpm: u16) -> Vec<u8> {
    let clamped = bpm.clamp(10, 500);
    build_roland_dt1(
        [0x01, 0x00, 0x03, 0x09],
        &[((clamped / 128) & 0x7f) as u8, (clamped % 128) as u8],
    )
}

pub fn build_metronome_volume_set(val: u8) -> Vec<u8> {
    build_roland_dt1([0x01, 0x00, 0x02, 0x21], &[val.min(10)])
}

pub fn build_metronome_tone_set(val: u8) -> Vec<u8> {
    build_roland_dt1([0x01, 0x00, 0x02, 0x22], &[val.min(3)])
}

pub fn build_metronome_beat_set(beats: u32) -> Vec<u8> {
    // FP-30X beat encoding: 0=0/4, 1=2/4, 2=3/4, 3=4/4, 4=5/4, 5=6/4
    let code = match beats {
        0 => 0,
        2 => 1,
        3 => 2,
        4 => 3,
        5 => 4,
        6 => 5,
        _ => 3,
    };
    build_roland_dt1([0x01, 0x00, 0x02, 0x1f], &[code])
}

/// Full RQ1 read batch sent automatically when connecting to the FP-30X.
pub fn build_piano_settings_read_requests() -> Vec<Vec<u8>> {
    vec![
        build_roland_rq1([0x01, 0x00, 0x02, 0x13], [0, 0, 0, 1]), // master volume
        build_roland_rq1([0x01, 0x00, 0x02, 0x1d], [0, 0, 0, 1]), // key touch
        build_roland_rq1([0x01, 0x00, 0x02, 0x1c], [0, 0, 0, 1]), // brilliance
        build_roland_rq1([0x01, 0x00, 0x02, 0x1a], [0, 0, 0, 1]), // ambience
        build_roland_rq1([0x01, 0x00, 0x02, 0x00], [0, 0, 0, 1]), // keyboard mode
        build_roland_rq1([0x01, 0x00, 0x02, 0x01], [0, 0, 0, 1]), // split point
        build_tone_single_read(),                                  // single tone
        build_roland_rq1([0x01, 0x00, 0x01, 0x0f], [0, 0, 0, 1]), // metronome status
        build_roland_rq1([0x01, 0x00, 0x01, 0x08], [0, 0, 0, 2]), // metronome tempo
        build_roland_rq1([0x01, 0x00, 0x02, 0x21], [0, 0, 0, 1]), // metronome volume
        build_roland_rq1([0x01, 0x00, 0x02, 0x22], [0, 0, 0, 1]), // metronome tone
        build_roland_rq1([0x01, 0x00, 0x02, 0x1f], [0, 0, 0, 1]), // metronome beat
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trips_dt1_with_valid_checksum() {
        let frame = build_keyboard_mode_set(1);
        let parsed = parse_roland_dt1(&frame).expect("valid DT1");
        assert_eq!(parsed.address, [0x01, 0x00, 0x02, 0x00]);
        assert_eq!(parsed.data, vec![1]);
    }

    #[test]
    fn rejects_corrupted_checksum() {
        let mut frame = build_metronome_tempo_set(120);
        let last = frame.len() - 2;
        frame[last] = (frame[last] + 1) & 0x7f;
        assert!(parse_roland_dt1(&frame).is_none());
    }

    #[test]
    fn builds_bank_select_and_program_change() {
        let frames = tone_select_frames(QUICK_TONES[0], FP30X_DEFAULT_OUT_CHANNEL);
        assert_eq!(frames.len(), 3);
        assert_eq!(frames[0], vec![0xb3, 0x00, 0]);
        assert_eq!(frames[1], vec![0xb3, 0x20, 68]);
        assert_eq!(frames[2], vec![0xc3, 0]);
    }
}
