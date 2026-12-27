export const MÄLZEL_SCALE = [
  40, 42, 44, 46, 48, 50, 52, 54, 56, 58, 60, 63, 66, 69, 72, 76, 80, 84, 88,
  92, 96, 100, 104, 108, 112, 116, 120, 126, 132, 138, 144, 152, 160, 168, 176,
  184, 192, 200, 208,
];
export const MIN_BPM = MÄLZEL_SCALE[0];
export const MAX_BPM = MÄLZEL_SCALE[MÄLZEL_SCALE.length - 1];

export type TempoPreset = { label: string; bpm: number };

export const PRESETS: TempoPreset[] = [
  { label: 'Largo', bpm: 50 },
  { label: 'Adagio', bpm: 76 },
  { label: 'Andante', bpm: 100 },
  { label: 'Moderato', bpm: 120 },
  { label: 'Allegro', bpm: 156 },
  { label: 'Presto', bpm: 190 },
];

export function nearestScaleIndex(value: number): number {
  let best = 0;
  for (let i = 1; i < MÄLZEL_SCALE.length; i++) {
    if (Math.abs(MÄLZEL_SCALE[i] - value) < Math.abs(MÄLZEL_SCALE[best] - value)) best = i;
  }
  return best;
}
