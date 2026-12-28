const PITCH_CLASS_NAMES = [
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

interface ChordTemplate {
  suffix: string;
  intervals: readonly number[];
  priority: number;
}

const CHORD_TEMPLATES: readonly ChordTemplate[] = [
  { suffix: '', intervals: [0, 4, 7], priority: 10 },
  { suffix: 'm', intervals: [0, 3, 7], priority: 10 },
  { suffix: 'dim', intervals: [0, 3, 6], priority: 8 },
  { suffix: 'aug', intervals: [0, 4, 8], priority: 7 },
  { suffix: 'sus4', intervals: [0, 5, 7], priority: 8 },
  { suffix: 'sus2', intervals: [0, 2, 7], priority: 7 },
  { suffix: 'maj7', intervals: [0, 4, 7, 11], priority: 10 },
  { suffix: '7', intervals: [0, 4, 7, 10], priority: 10 },
  { suffix: 'm7', intervals: [0, 3, 7, 10], priority: 10 },
  { suffix: 'm7b5', intervals: [0, 3, 6, 10], priority: 9 },
  { suffix: 'dim7', intervals: [0, 3, 6, 9], priority: 8 },
  { suffix: 'm(maj7)', intervals: [0, 3, 7, 11], priority: 8 },
  { suffix: 'add9', intervals: [0, 2, 4, 7], priority: 7 },
  { suffix: 'madd9', intervals: [0, 2, 3, 7], priority: 7 },
  { suffix: '6', intervals: [0, 4, 7, 9], priority: 6 },
  { suffix: 'm6', intervals: [0, 3, 7, 9], priority: 6 },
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

export function detectChord(notes: readonly number[]): DetectedChord | null {
  if (notes.length < 3) return null;

  const pitchClasses = Array.from(new Set(notes.map(toPitchClass)));
  if (pitchClasses.length < 3) return null;

  const lowestMidi = Math.min(...notes);
  const bassPc = toPitchClass(lowestMidi);
  const bassName = PITCH_CLASS_NAMES[bassPc];

  const candidates: Array<{
    symbol: string;
    root: string;
    suffix: string;
    score: number;
  }> = [];

  for (const rootPc of pitchClasses) {
    const relativeSet = new Set(pitchClasses.map((pc) => (pc - rootPc + 12) % 12));

    for (const template of CHORD_TEMPLATES) {
      if (template.intervals.length !== relativeSet.size) continue;
      const matchesAll = template.intervals.every((interval) => relativeSet.has(interval));
      if (!matchesAll) continue;

      const rootName = PITCH_CLASS_NAMES[rootPc];
      const isRootPosition = rootPc === bassPc;
      const symbol = isRootPosition
        ? `${rootName}${template.suffix}`
        : `${rootName}${template.suffix}/${bassName}`;

      candidates.push({
        symbol,
        root: rootName,
        suffix: template.suffix,
        score: template.priority + (isRootPosition ? 5 : 0),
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
