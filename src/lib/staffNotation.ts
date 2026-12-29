import type { AccidentalPreference } from '@/lib/chords';

export type ClefMode = 'grand' | 'treble' | 'bass';
export type StaffClef = 'treble' | 'bass';
export type OctaveShiftLabel = '22ma' | '15ma' | '8va' | '8vb' | '15mb' | '22mb' | null;

export const SCORE_ACCIDENTALS_STORAGE_KEY = 'metronomo:score-accidentals:v1';
export const SCORE_CLEF_MODE_STORAGE_KEY = 'metronomo:score-clef-mode:v1';
export const SCORE_SHOW_LABELS_STORAGE_KEY = 'metronomo:score-show-labels:v1';
export const SCORE_KEEP_IN_STAFF_STORAGE_KEY = 'metronomo:score-keep-in-staff:v1';

// Comfortable un-shifted visual range: A1 (MIDI 33) .. E6 (MIDI 88)
export const STAFF_COMFORT_MIN_MIDI = 33; // A1
export const STAFF_COMFORT_MAX_MIDI = 88; // E6

// Strict 5-lines ± 2 ledger lines ranges per clef
export const TREBLE_STRICT_MIN_MIDI = 57; // A3 (2 ledger lines below E4)
export const TREBLE_STRICT_MAX_MIDI = 84; // C6 (2 ledger lines above F5)
export const BASS_STRICT_MIN_MIDI = 36; // C2 (2 ledger lines below G2)
export const BASS_STRICT_MAX_MIDI = 64; // E4 (2 ledger lines above A3)

// Diatonic step = octave * 7 + letterIndex (C=0, D=1, E=2, F=3, G=4, A=5, B=6)
// Reference: C4 = 4 * 7 + 0 = 28
// Treble bottom line E4 = 30, top line F5 = 38
// Bass bottom line G2 = 18, top line A3 = 26
export const TREBLE_BOTTOM_STEP = 30;
export const TREBLE_TOP_STEP = 38;
export const BASS_BOTTOM_STEP = 18;
export const BASS_TOP_STEP = 26;

const SHARP_MAP: readonly { letter: number; acc: '' | 'sharp' }[] = [
  { letter: 0, acc: '' }, // C
  { letter: 0, acc: 'sharp' }, // C#
  { letter: 1, acc: '' }, // D
  { letter: 1, acc: 'sharp' }, // D#
  { letter: 2, acc: '' }, // E
  { letter: 3, acc: '' }, // F
  { letter: 3, acc: 'sharp' }, // F#
  { letter: 4, acc: '' }, // G
  { letter: 4, acc: 'sharp' }, // G#
  { letter: 5, acc: '' }, // A
  { letter: 5, acc: 'sharp' }, // A#
  { letter: 6, acc: '' }, // B
];

const FLAT_MAP: readonly { letter: number; acc: '' | 'flat' }[] = [
  { letter: 0, acc: '' }, // C
  { letter: 1, acc: 'flat' }, // Db
  { letter: 1, acc: '' }, // D
  { letter: 2, acc: 'flat' }, // Eb
  { letter: 2, acc: '' }, // E
  { letter: 3, acc: '' }, // F
  { letter: 4, acc: 'flat' }, // Gb
  { letter: 4, acc: '' }, // G
  { letter: 5, acc: 'flat' }, // Ab
  { letter: 5, acc: '' }, // A
  { letter: 6, acc: 'flat' }, // Bb
  { letter: 6, acc: '' }, // B
];

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;

export interface StaffPosition {
  letter: (typeof LETTERS)[number];
  accidental: '' | 'sharp' | 'flat' | 'natural';
  octave: number;
  diatonicStep: number;
  noteName: string;
}

export interface StaffNoteInput {
  midi: number;
  velocity: number;
  state: 'pressed' | 'sustained';
}

export interface LaidOutStaffNote extends StaffNoteInput {
  clef: StaffClef;
  position: StaffPosition;
  displayMidi: number;
  displayStep: number;
  octaveShiftLabel: OctaveShiftLabel;
  ledgerSteps: number[];
  offsetX: 0 | 1;
  accidentalCol: 0 | 1 | 2;
  displayAccidental: '' | 'sharp' | 'flat' | 'natural';
}

function octaveCountToLabel(octaves: number): OctaveShiftLabel {
  if (octaves === 1) return '8va';
  if (octaves === 2) return '15ma';
  if (octaves >= 3) return '22ma';
  if (octaves === -1) return '8vb';
  if (octaves === -2) return '15mb';
  if (octaves <= -3) return '22mb';
  return null;
}

export function foldMidiIntoComfortRange(
  midi: number,
  clef: StaffClef,
  keepInStaff = false
): { displayMidi: number; octaveShiftLabel: OctaveShiftLabel } {
  const safeMidi = Math.max(0, Math.min(127, Math.round(midi)));

  if (keepInStaff) {
    const min = clef === 'treble' ? TREBLE_STRICT_MIN_MIDI : BASS_STRICT_MIN_MIDI;
    const max = clef === 'treble' ? TREBLE_STRICT_MAX_MIDI : BASS_STRICT_MAX_MIDI;
    let displayMidi = safeMidi;
    let octaves = 0;

    while (displayMidi > max) {
      displayMidi -= 12;
      octaves += 1;
    }
    while (displayMidi < min) {
      displayMidi += 12;
      octaves -= 1;
    }

    return { displayMidi, octaveShiftLabel: octaveCountToLabel(octaves) };
  }

  if (clef === 'treble' && safeMidi > STAFF_COMFORT_MAX_MIDI) {
    if (safeMidi > STAFF_COMFORT_MAX_MIDI + 12) {
      return { displayMidi: safeMidi - 24, octaveShiftLabel: '15ma' };
    }
    return { displayMidi: safeMidi - 12, octaveShiftLabel: '8va' };
  }

  if (clef === 'bass' && safeMidi < STAFF_COMFORT_MIN_MIDI) {
    if (safeMidi < STAFF_COMFORT_MIN_MIDI - 12) {
      return { displayMidi: safeMidi + 24, octaveShiftLabel: '15mb' };
    }
    return { displayMidi: safeMidi + 12, octaveShiftLabel: '8vb' };
  }

  return { displayMidi: safeMidi, octaveShiftLabel: null };
}

export function midiToStaffPosition(
  midi: number,
  preference: AccidentalPreference = 'sharp'
): StaffPosition {
  const clamped = Math.max(0, Math.min(127, Math.round(midi)));
  const pc = clamped % 12;
  const octave = Math.floor(clamped / 12) - 1;
  const entry = preference === 'flat' ? FLAT_MAP[pc] : SHARP_MAP[pc];
  const letter = LETTERS[entry.letter];
  const accidentalSymbol = entry.acc === 'sharp' ? '♯' : entry.acc === 'flat' ? '♭' : '';

  return {
    letter,
    accidental: entry.acc,
    octave,
    diatonicStep: octave * 7 + entry.letter,
    noteName: `${letter}${accidentalSymbol}${octave}`,
  };
}

export function assignClef(midi: number, clefMode: ClefMode): StaffClef {
  if (clefMode === 'treble') return 'treble';
  if (clefMode === 'bass') return 'bass';
  return midi >= 60 ? 'treble' : 'bass';
}

export function getLedgerLines(diatonicStep: number, clef: StaffClef): number[] {
  const bottom = clef === 'treble' ? TREBLE_BOTTOM_STEP : BASS_BOTTOM_STEP;
  const top = clef === 'treble' ? TREBLE_TOP_STEP : BASS_TOP_STEP;
  const lines: number[] = [];

  if (diatonicStep < bottom - 1) {
    for (let step = bottom - 2; step >= diatonicStep; step -= 2) {
      lines.push(step);
    }
  } else if (diatonicStep > top + 1) {
    for (let step = top + 2; step <= diatonicStep; step += 2) {
      lines.push(step);
    }
  }

  return lines;
}

function layoutClefGroup(
  items: StaffNoteInput[],
  clef: StaffClef,
  preference: AccidentalPreference,
  keepInStaff: boolean
): LaidOutStaffNote[] {
  const prepared: LaidOutStaffNote[] = items
    .map((item) => {
      const position = midiToStaffPosition(item.midi, preference);
      const { displayMidi, octaveShiftLabel } = foldMidiIntoComfortRange(
        item.midi,
        clef,
        keepInStaff
      );
      const displayPos = midiToStaffPosition(displayMidi, preference);
      return {
        ...item,
        clef,
        position,
        displayMidi,
        displayStep: displayPos.diatonicStep,
        octaveShiftLabel,
        ledgerSteps: getLedgerLines(displayPos.diatonicStep, clef),
        offsetX: 0 as 0 | 1,
        accidentalCol: 0 as 0 | 1 | 2,
        displayAccidental: position.accidental,
      };
    })
    .sort((a, b) => a.displayStep - b.displayStep || a.midi - b.midi);

  // Detect chromatic unisons (same diatonic step): show explicit natural on natural note
  const stepCounts = new Map<number, LaidOutStaffNote[]>();
  for (const note of prepared) {
    const arr = stepCounts.get(note.displayStep) ?? [];
    arr.push(note);
    stepCounts.set(note.displayStep, arr);
  }
  for (const group of stepCounts.values()) {
    if (group.length > 1) {
      for (const note of group) {
        if (note.displayAccidental === '') {
          note.displayAccidental = 'natural';
        }
      }
    }
  }

  // Head anti-collision for chromatic unisons (diff === 0) and seconds (diff === 1)
  let prevOffset: 0 | 1 = 0;
  let prevStep: number | null = null;
  for (const note of prepared) {
    if (prevStep !== null && note.displayStep - prevStep <= 1) {
      note.offsetX = prevOffset === 0 ? 1 : 0;
    } else {
      note.offsetX = 0;
    }
    prevOffset = note.offsetX;
    prevStep = note.displayStep;
  }

  // Accidental column staggering (up to 3 columns) to avoid vertical collisions
  const accNotes = prepared
    .filter((n) => n.displayAccidental !== '')
    .sort((a, b) => b.displayStep - a.displayStep);
  const lastStepPerCol: (number | null)[] = [null, null, null];
  for (const note of accNotes) {
    let chosen: 0 | 1 | 2 = 0;
    for (let col = 0; col < 3; col += 1) {
      const last = lastStepPerCol[col];
      if (last === null || last - note.displayStep >= 5) {
        chosen = col as 0 | 1 | 2;
        break;
      }
    }
    note.accidentalCol = chosen;
    lastStepPerCol[chosen] = note.displayStep;
  }

  return prepared;
}

export function layoutStaffNotes(
  notes: readonly StaffNoteInput[],
  clefMode: ClefMode,
  preference: AccidentalPreference,
  keepInStaff = false
): { treble: LaidOutStaffNote[]; bass: LaidOutStaffNote[] } {
  const trebleItems: StaffNoteInput[] = [];
  const bassItems: StaffNoteInput[] = [];

  for (const note of notes) {
    if (assignClef(note.midi, clefMode) === 'treble') {
      trebleItems.push(note);
    } else {
      bassItems.push(note);
    }
  }

  return {
    treble: layoutClefGroup(trebleItems, 'treble', preference, keepInStaff),
    bass: layoutClefGroup(bassItems, 'bass', preference, keepInStaff),
  };
}

export function readStoredAccidentalPreference(): AccidentalPreference {
  try {
    const raw = window.localStorage.getItem(SCORE_ACCIDENTALS_STORAGE_KEY);
    return raw === 'flat' ? 'flat' : 'sharp';
  } catch {
    return 'sharp';
  }
}

export function writeStoredAccidentalPreference(pref: AccidentalPreference): void {
  try {
    window.localStorage.setItem(SCORE_ACCIDENTALS_STORAGE_KEY, pref);
  } catch {
    // Ignore storage errors.
  }
}

export function readStoredClefMode(): ClefMode {
  try {
    const raw = window.localStorage.getItem(SCORE_CLEF_MODE_STORAGE_KEY);
    return raw === 'treble' || raw === 'bass' ? raw : 'grand';
  } catch {
    return 'grand';
  }
}

export function writeStoredClefMode(mode: ClefMode): void {
  try {
    window.localStorage.setItem(SCORE_CLEF_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore storage errors.
  }
}

export function readStoredShowNoteLabels(): boolean {
  try {
    return window.localStorage.getItem(SCORE_SHOW_LABELS_STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

export function writeStoredShowNoteLabels(show: boolean): void {
  try {
    window.localStorage.setItem(SCORE_SHOW_LABELS_STORAGE_KEY, show ? '1' : '0');
  } catch {
    // Ignore storage errors.
  }
}

export function readStoredKeepInStaff(): boolean {
  try {
    return window.localStorage.getItem(SCORE_KEEP_IN_STAFF_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeStoredKeepInStaff(enabled: boolean): void {
  try {
    window.localStorage.setItem(SCORE_KEEP_IN_STAFF_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage errors.
  }
}
