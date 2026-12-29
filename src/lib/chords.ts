export type AccidentalPreference = 'sharp' | 'flat';

const SHARP_PITCH_CLASS_NAMES = [
  'C',
  'C♯',
  'D',
  'D♯',
  'E',
  'F',
  'F♯',
  'G',
  'G♯',
  'A',
  'A♯',
  'B',
] as const;

const SHARP_ASCII_PITCH_CLASS_NAMES = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
] as const;

const FLAT_PITCH_CLASS_NAMES = [
  'C',
  'D♭',
  'D',
  'E♭',
  'E',
  'F',
  'G♭',
  'G',
  'A♭',
  'A',
  'B♭',
  'B',
] as const;

interface ChordTemplate {
  suffix: string;
  intervals: readonly number[];
  priority: number;
  allowOmit5?: boolean;
}

const CHORD_TEMPLATES: readonly ChordTemplate[] = [
  { suffix: '', intervals: [0, 4, 7], priority: 10 },
  { suffix: 'm', intervals: [0, 3, 7], priority: 10 },
  { suffix: 'dim', intervals: [0, 3, 6], priority: 8 },
  { suffix: 'aug', intervals: [0, 4, 8], priority: 7 },
  { suffix: 'sus4', intervals: [0, 5, 7], priority: 8 },
  { suffix: 'sus2', intervals: [0, 2, 7], priority: 7 },
  { suffix: 'maj7', intervals: [0, 4, 7, 11], priority: 10, allowOmit5: true },
  { suffix: '7', intervals: [0, 4, 7, 10], priority: 10, allowOmit5: true },
  { suffix: 'm7', intervals: [0, 3, 7, 10], priority: 10, allowOmit5: true },
  { suffix: '7sus4', intervals: [0, 5, 7, 10], priority: 9, allowOmit5: true },
  { suffix: 'm7b5', intervals: [0, 3, 6, 10], priority: 9 },
  { suffix: 'dim7', intervals: [0, 3, 6, 9], priority: 8 },
  { suffix: 'm(maj7)', intervals: [0, 3, 7, 11], priority: 8, allowOmit5: true },
  { suffix: 'add9', intervals: [0, 2, 4, 7], priority: 7 },
  { suffix: 'madd9', intervals: [0, 2, 3, 7], priority: 7 },
  { suffix: '6', intervals: [0, 4, 7, 9], priority: 6 },
  { suffix: 'm6', intervals: [0, 3, 7, 9], priority: 6 },
  { suffix: 'maj9', intervals: [0, 2, 4, 7, 11], priority: 11, allowOmit5: true },
  { suffix: '9', intervals: [0, 2, 4, 7, 10], priority: 11, allowOmit5: true },
  { suffix: 'm9', intervals: [0, 2, 3, 7, 10], priority: 11, allowOmit5: true },
];

export interface DetectedChord {
  symbol: string;
  root: string;
  bass: string;
  suffix: string;
  alternatives: string[];
}

function toPitchClass(midi: number): number {
  return ((Math.round(midi) % 12) + 12) % 12;
}

export function formatPitchClassName(
  midiOrPc: number,
  accidental: AccidentalPreference | 'ascii-sharp' = 'ascii-sharp'
): string {
  const pc = toPitchClass(midiOrPc);
  if (accidental === 'flat') return FLAT_PITCH_CLASS_NAMES[pc];
  if (accidental === 'sharp') return SHARP_PITCH_CLASS_NAMES[pc];
  return SHARP_ASCII_PITCH_CLASS_NAMES[pc];
}

function matchesIntervals(
  relativeSet: Set<number>,
  intervals: readonly number[],
  allowOmit5: boolean
): { matched: boolean; omitted5: boolean } {
  if (
    intervals.length === relativeSet.size &&
    intervals.every((interval) => relativeSet.has(interval))
  ) {
    return { matched: true, omitted5: false };
  }

  if (allowOmit5 && intervals.includes(7)) {
    const without5 = intervals.filter((interval) => interval !== 7);
    if (
      without5.length >= 3 &&
      without5.length === relativeSet.size &&
      without5.every((interval) => relativeSet.has(interval))
    ) {
      return { matched: true, omitted5: true };
    }
  }

  return { matched: false, omitted5: false };
}

export function detectChord(
  notes: readonly number[],
  accidental: AccidentalPreference | 'ascii-sharp' = 'ascii-sharp'
): DetectedChord | null {
  if (notes.length < 3) return null;

  const pitchClasses = Array.from(new Set(notes.map(toPitchClass)));
  if (pitchClasses.length < 3) return null;

  const lowestMidi = Math.min(...notes);
  const bassPc = toPitchClass(lowestMidi);
  const bassName = formatPitchClassName(bassPc, accidental);

  const candidates: Array<{
    symbol: string;
    root: string;
    suffix: string;
    score: number;
  }> = [];

  for (const rootPc of pitchClasses) {
    const relativeSet = new Set(pitchClasses.map((pc) => (pc - rootPc + 12) % 12));

    for (const template of CHORD_TEMPLATES) {
      const { matched, omitted5 } = matchesIntervals(
        relativeSet,
        template.intervals,
        Boolean(template.allowOmit5)
      );
      if (!matched) continue;

      const rootName = formatPitchClassName(rootPc, accidental);
      const isRootPosition = rootPc === bassPc;
      const symbol = isRootPosition
        ? `${rootName}${template.suffix}`
        : `${rootName}${template.suffix}/${bassName}`;

      candidates.push({
        symbol,
        root: rootName,
        suffix: template.suffix,
        score: template.priority + (isRootPosition ? 5 : 0) - (omitted5 ? 3 : 0),
      });
    }
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => b.score - a.score);
  const [best, ...rest] = candidates;

  return {
    symbol: best.symbol,
    root: best.root,
    bass: bassName,
    suffix: best.suffix,
    alternatives: Array.from(new Set(rest.map((c) => c.symbol))).slice(0, 2),
  };
}

/**
 * Prefers soundingNotes (pressed + sustained), falling back to pressedNotes
 * when sustain briefly blurs two chords together during a pedal change.
 */
export function detectActiveChord(
  pressedNotes: readonly number[],
  sustainedNotes: readonly number[],
  accidental: AccidentalPreference | 'ascii-sharp' = 'sharp'
): DetectedChord | null {
  const sounding = Array.from(new Set([...pressedNotes, ...sustainedNotes]));
  const fromSounding = detectChord(sounding, accidental);
  if (fromSounding) return fromSounding;

  if (pressedNotes.length >= 3) {
    return detectChord(pressedNotes, accidental);
  }
  return null;
}
