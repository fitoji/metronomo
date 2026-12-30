const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
const BLACK_KEY_PITCH_CLASSES = new Set([1, 3, 6, 8, 10]);

export type MidiEvent =
  | { type: 'noteon'; channel: number; note: number; velocity: number; timestamp: number }
  | { type: 'noteoff'; channel: number; note: number; velocity?: number; timestamp: number }
  | { type: 'sustain'; channel: number; pressed: boolean; value: number; timestamp: number }
  | { type: 'sostenuto'; channel: number; pressed: boolean; value: number; timestamp: number }
  | { type: 'softpedal'; channel: number; pressed: boolean; value: number; timestamp: number }
  | { type: 'bankselect'; channel: number; bank: 'msb' | 'lsb'; value: number; timestamp: number }
  | { type: 'programchange'; channel: number; program: number; timestamp: number };

export interface MidiKeyboardState {
  pressedNotes: Record<number, number>;
  sustainedNotes: number[];
  sustainPedal: boolean;
  sostenutoPedal?: boolean;
  sostenutoNotes?: number[];
  softPedal?: boolean;
  lastNote: { note: number; velocity: number } | null;
}

export function createEmptyMidiKeyboardState(): MidiKeyboardState {
  return {
    pressedNotes: {},
    sustainedNotes: [],
    sustainPedal: false,
    lastNote: null,
  };
}

export function parseMidiMessage(
  data: Uint8Array | readonly number[] | null | undefined,
  timestamp = 0
): MidiEvent | null {
  if (!data || data.length < 2) return null;
  const status = data[0];
  if (status < 0x80 || status >= 0xf0) return null;

  const command = status & 0xf0;
  const channel = status & 0x0f;

  if (command === 0x90) {
    if (data.length < 3) return null;
    const note = data[1] & 0x7f;
    const velocity = data[2] & 0x7f;
    if (velocity > 0) {
      return { type: 'noteon', channel, note, velocity, timestamp };
    }
    return { type: 'noteoff', channel, note, timestamp };
  }

  if (command === 0x80) {
    if (data.length < 3) return null;
    const note = data[1] & 0x7f;
    const velocity = data[2] & 0x7f;
    return { type: 'noteoff', channel, note, velocity, timestamp };
  }

  if (command === 0xb0) {
    if (data.length < 3) return null;
    const controller = data[1] & 0x7f;
    const value = data[2] & 0x7f;
    if (controller === 64) {
      return { type: 'sustain', channel, pressed: value >= 64, value, timestamp };
    }
    if (controller === 66) {
      return { type: 'sostenuto', channel, pressed: value >= 64, value, timestamp };
    }
    if (controller === 67) {
      return { type: 'softpedal', channel, pressed: value >= 64, value, timestamp };
    }
    if (controller === 0) {
      return { type: 'bankselect', channel, bank: 'msb', value, timestamp };
    }
    if (controller === 32) {
      return { type: 'bankselect', channel, bank: 'lsb', value, timestamp };
    }
    return null;
  }

  if (command === 0xc0) {
    const program = (data[1] & 0x7f) + 1;
    return { type: 'programchange', channel, program, timestamp };
  }

  return null;
}

export function midiNumberToNoteName(midi: number): string {
  const clamped = Math.max(0, Math.min(127, Math.round(midi)));
  const pitchClass = clamped % 12;
  const octave = Math.floor(clamped / 12) - 1;
  return `${NOTE_NAMES[pitchClass]}${octave}`;
}

export function isBlackKey(midi: number): boolean {
  const pitchClass = ((Math.round(midi) % 12) + 12) % 12;
  return BLACK_KEY_PITCH_CLASSES.has(pitchClass);
}

export function applyMidiEvent(
  state: MidiKeyboardState,
  event: MidiEvent
): MidiKeyboardState {
  if (event.type === 'noteon') {
    const nextPressed = { ...state.pressedNotes, [event.note]: event.velocity };
    const nextSustained = state.sustainedNotes.includes(event.note)
      ? state.sustainedNotes.filter((n) => n !== event.note)
      : state.sustainedNotes;
    return {
      ...state,
      pressedNotes: nextPressed,
      sustainedNotes: nextSustained,
      lastNote: { note: event.note, velocity: event.velocity },
    };
  }

  if (event.type === 'noteoff') {
    if (!(event.note in state.pressedNotes)) {
      return state;
    }
    const nextPressed = { ...state.pressedNotes };
    delete nextPressed[event.note];
    const heldBySostenuto = Boolean(state.sostenutoNotes?.includes(event.note));
    const shouldKeepSustained = state.sustainPedal || heldBySostenuto;
    const nextSustained =
      shouldKeepSustained && !state.sustainedNotes.includes(event.note)
        ? [...state.sustainedNotes, event.note]
        : state.sustainedNotes;
    return {
      ...state,
      pressedNotes: nextPressed,
      sustainedNotes: nextSustained,
    };
  }

  if (event.type === 'sustain') {
    if (event.pressed) {
      return state.sustainPedal ? state : { ...state, sustainPedal: true };
    }

    const sostenutoSet = new Set(state.sostenutoNotes ?? []);
    const remainingSustained = state.sustainedNotes.filter((n) => sostenutoSet.has(n));
    return {
      ...state,
      sustainPedal: false,
      sustainedNotes: remainingSustained,
    };
  }

  if (event.type === 'sostenuto') {
    if (event.pressed) {
      if (state.sostenutoPedal) return state;
      const captured = Object.keys(state.pressedNotes).map(Number);
      return {
        ...state,
        sostenutoPedal: true,
        sostenutoNotes: captured,
      };
    }

    const nextSustained = state.sustainPedal ? state.sustainedNotes : [];
    return {
      ...state,
      sostenutoPedal: false,
      sostenutoNotes: [],
      sustainedNotes: nextSustained,
    };
  }

  if (event.type === 'softpedal') {
    if (Boolean(state.softPedal) === event.pressed) return state;
    return {
      ...state,
      softPedal: event.pressed,
    };
  }

  return state;
}
