use std::collections::BTreeSet;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum AccidentalPref {
    #[default]
    Sharps,
    Flats,
}

impl AccidentalPref {
    pub const LABELS: [&'static str; 2] = ["♯", "♭"];

    pub fn index(self) -> usize {
        match self {
            Self::Sharps => 0,
            Self::Flats => 1,
        }
    }

    pub fn from_index(idx: usize) -> Option<Self> {
        match idx {
            0 => Some(Self::Sharps),
            1 => Some(Self::Flats),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum ClefMode {
    #[default]
    Grand,
    Treble,
    Bass,
}

impl ClefMode {
    pub const LABELS: [&'static str; 3] = ["Doble", "Sol", "Fa"];

    pub fn index(self) -> usize {
        match self {
            Self::Grand => 0,
            Self::Treble => 1,
            Self::Bass => 2,
        }
    }

    pub fn from_index(idx: usize) -> Option<Self> {
        match idx {
            0 => Some(Self::Grand),
            1 => Some(Self::Treble),
            2 => Some(Self::Bass),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum HandSplitMode {
    #[default]
    C4,
    E4,
}

impl HandSplitMode {
    pub const LABELS: [&'static str; 2] = ["C4", "E4"];

    pub fn index(self) -> usize {
        match self {
            Self::C4 => 0,
            Self::E4 => 1,
        }
    }

    pub fn from_index(idx: usize) -> Option<Self> {
        match idx {
            0 => Some(Self::C4),
            1 => Some(Self::E4),
            _ => None,
        }
    }

    pub fn split_midi(self) -> u8 {
        match self {
            Self::C4 => 60,
            Self::E4 => 64,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum StaffClef {
    Treble,
    Bass,
}

/// Diatonic step relative to C0 (C=0, D=1, E=2, F=3, G=4, A=5, B=6) + accidental.
#[derive(Debug, Clone, Copy)]
pub struct StaffNotePos {
    pub diatonic_step: i32,
    pub accidental: Option<&'static str>,
}

const SHARP_SPELLING: [(i32, Option<&'static str>); 12] = [
    (0, None),
    (0, Some("♯")),
    (1, None),
    (1, Some("♯")),
    (2, None),
    (3, None),
    (3, Some("♯")),
    (4, None),
    (4, Some("♯")),
    (5, None),
    (5, Some("♯")),
    (6, None),
];

const FLAT_SPELLING: [(i32, Option<&'static str>); 12] = [
    (0, None),
    (1, Some("♭")),
    (1, None),
    (2, Some("♭")),
    (2, None),
    (3, None),
    (4, Some("♭")),
    (4, None),
    (5, Some("♭")),
    (5, None),
    (6, Some("♭")),
    (6, None),
];

const SHARP_NAMES: [&str; 12] = [
    "C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B",
];
const FLAT_NAMES: [&str; 12] = [
    "C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B♭", "B",
];

pub fn midi_to_staff_pos(midi: u8, pref: AccidentalPref) -> StaffNotePos {
    let pc = (midi % 12) as usize;
    let octave = (midi as i32 / 12) - 1;
    let (letter, acc) = match pref {
        AccidentalPref::Sharps => SHARP_SPELLING[pc],
        AccidentalPref::Flats => FLAT_SPELLING[pc],
    };
    StaffNotePos {
        diatonic_step: octave * 7 + letter,
        accidental: acc,
    }
}

pub fn note_label(midi: u8, pref: AccidentalPref) -> String {
    let pc = (midi % 12) as usize;
    let octave = (midi as i32 / 12) - 1;
    let name = match pref {
        AccidentalPref::Sharps => SHARP_NAMES[pc],
        AccidentalPref::Flats => FLAT_NAMES[pc],
    };
    format!("{name}{octave}")
}

pub fn assign_clef(midi: u8, mode: ClefMode, split: HandSplitMode) -> StaffClef {
    match mode {
        ClefMode::Treble => StaffClef::Treble,
        ClefMode::Bass => StaffClef::Bass,
        ClefMode::Grand => {
            if midi >= split.split_midi() {
                StaffClef::Treble
            } else {
                StaffClef::Bass
            }
        }
    }
}

const CHORD_PATTERNS: [(&[u8], &str); 14] = [
    (&[0, 4, 7, 11], "maj7"),
    (&[0, 3, 7, 10], "m7"),
    (&[0, 4, 7, 10], "7"),
    (&[0, 3, 6, 10], "m7♭5"),
    (&[0, 3, 6, 9], "dim7"),
    (&[0, 4, 7, 9], "6"),
    (&[0, 3, 7, 9], "m6"),
    (&[0, 2, 4, 7], "add9"),
    (&[0, 4, 7], ""),
    (&[0, 3, 7], "m"),
    (&[0, 3, 6], "dim"),
    (&[0, 4, 8], "aug"),
    (&[0, 2, 7], "sus2"),
    (&[0, 5, 7], "sus4"),
];

pub fn detect_chord(notes: &[u8], pref: AccidentalPref) -> Option<String> {
    if notes.len() < 2 {
        return None;
    }
    let pcs: BTreeSet<u8> = notes.iter().map(|&m| m % 12).collect();
    if pcs.len() < 2 {
        return None;
    }
    let names = match pref {
        AccidentalPref::Sharps => &SHARP_NAMES,
        AccidentalPref::Flats => &FLAT_NAMES,
    };

    // Prefer lowest note as root first
    let lowest_pc = notes.iter().copied().min().unwrap_or(0) % 12;
    let mut candidates: Vec<u8> = Vec::with_capacity(pcs.len());
    candidates.push(lowest_pc);
    for &pc in &pcs {
        if pc != lowest_pc {
            candidates.push(pc);
        }
    }

    for root in candidates {
        let intervals: BTreeSet<u8> = pcs.iter().map(|&pc| (pc + 12 - root) % 12).collect();
        for &(pattern, suffix) in &CHORD_PATTERNS {
            if pattern.len() == intervals.len() && pattern.iter().all(|iv| intervals.contains(iv)) {
                let root_name = names[root as usize];
                if root != lowest_pc {
                    return Some(format!("{root_name}{suffix}/{}", names[lowest_pc as usize]));
                }
                return Some(format!("{root_name}{suffix}"));
            }
        }
    }
    None
}

#[derive(Debug, Clone)]
pub struct ScoreNote {
    pub midi: u8,
    pub tick: u32,
}

#[derive(Debug, Clone)]
pub struct LoadedScore {
    pub name: String,
    pub ppq: u32,
    pub notes: Vec<ScoreNote>,
}

impl LoadedScore {
    pub fn total_measures(&self) -> usize {
        let ticks_per_bar = (self.ppq.max(1) * 4) as usize;
        let max_tick = self.notes.iter().map(|n| n.tick).max().unwrap_or(0) as usize;
        (max_tick / ticks_per_bar) + 1
    }

    pub fn notes_in_measure(&self, measure: usize) -> Vec<u8> {
        let ticks_per_bar = (self.ppq.max(1) * 4) as u32;
        let start = measure as u32 * ticks_per_bar;
        let end = start + ticks_per_bar;
        let mut set = BTreeSet::new();
        for n in &self.notes {
            if n.tick >= start && n.tick < end {
                set.insert(n.midi);
            }
        }
        set.into_iter().collect()
    }
}

fn read_vlq(data: &[u8], pos: &mut usize) -> Option<u32> {
    let mut val: u32 = 0;
    for _ in 0..4 {
        let b = *data.get(*pos)?;
        *pos += 1;
        val = (val << 7) | (b & 0x7f) as u32;
        if b & 0x80 == 0 {
            return Some(val);
        }
    }
    None
}

/// Minimal Standard MIDI File parser extracting NoteOn events for score reading.
pub fn parse_smf(bytes: &[u8], name: String) -> Result<LoadedScore, String> {
    if bytes.len() < 14 || &bytes[0..4] != b"MThd" {
        return Err("Archivo MIDI inválido (cabecera MThd ausente)".to_string());
    }
    let header_len = u32::from_be_bytes([bytes[4], bytes[5], bytes[6], bytes[7]]) as usize;
    let division = u16::from_be_bytes([bytes[12], bytes[13]]);
    let ppq = (division & 0x7fff).max(1) as u32;

    let mut pos = 8 + header_len;
    let mut notes = Vec::new();

    while pos + 8 <= bytes.len() {
        let chunk_id = &bytes[pos..pos + 4];
        let chunk_len =
            u32::from_be_bytes([bytes[pos + 4], bytes[pos + 5], bytes[pos + 6], bytes[pos + 7]])
                as usize;
        pos += 8;
        let chunk_end = (pos + chunk_len).min(bytes.len());

        if chunk_id == b"MTrk" {
            let mut tpos = pos;
            let mut abs_tick: u32 = 0;
            let mut running_status: u8 = 0;

            while tpos < chunk_end {
                let Some(delta) = read_vlq(bytes, &mut tpos) else {
                    break;
                };
                abs_tick = abs_tick.saturating_add(delta);
                if tpos >= chunk_end {
                    break;
                }
                let mut status = bytes[tpos];
                if status & 0x80 != 0 {
                    tpos += 1;
                    if status < 0xf0 {
                        running_status = status;
                    }
                } else {
                    status = running_status;
                }

                match status & 0xf0 {
                    0x90 if tpos + 2 <= chunk_end => {
                        let note = bytes[tpos];
                        let vel = bytes[tpos + 1];
                        tpos += 2;
                        if vel > 0 {
                            notes.push(ScoreNote {
                                midi: note,
                                tick: abs_tick,
                            });
                        }
                    }
                    0x80 | 0xa0 | 0xb0 | 0xe0 if tpos + 2 <= chunk_end => {
                        tpos += 2;
                    }
                    0xc0 | 0xd0 if tpos + 1 <= chunk_end => {
                        tpos += 1;
                    }
                    _ if status == 0xff && tpos < chunk_end => {
                        tpos += 1; // meta type
                        if let Some(len) = read_vlq(bytes, &mut tpos) {
                            tpos = tpos.saturating_add(len as usize);
                        }
                    }
                    _ if (status == 0xf0 || status == 0xf7) => {
                        if let Some(len) = read_vlq(bytes, &mut tpos) {
                            tpos = tpos.saturating_add(len as usize);
                        }
                    }
                    _ => break,
                }
            }
        }
        pos = chunk_end;
    }

    notes.sort_by_key(|n| (n.tick, n.midi));
    Ok(LoadedScore { name, ppq, notes })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_major_minor_and_maj7_chords() {
        assert_eq!(detect_chord(&[60, 64, 67], AccidentalPref::Sharps).as_deref(), Some("C"));
        assert_eq!(
            detect_chord(&[57, 60, 64, 67], AccidentalPref::Sharps).as_deref(),
            Some("Am7")
        );
        assert_eq!(
            detect_chord(&[60, 64, 67, 71], AccidentalPref::Sharps).as_deref(),
            Some("Cmaj7")
        );
    }

    #[test]
    fn maps_middle_c_between_treble_and_bass() {
        let c4 = midi_to_staff_pos(60, AccidentalPref::Sharps);
        assert_eq!(c4.diatonic_step, 28); // 4 * 7 + 0
        assert_eq!(assign_clef(60, ClefMode::Grand, HandSplitMode::C4), StaffClef::Treble);
        assert_eq!(assign_clef(59, ClefMode::Grand, HandSplitMode::C4), StaffClef::Bass);
    }
}
