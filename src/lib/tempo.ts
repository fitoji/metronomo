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

export const TIME_SIGNATURES = ['4/4', '3/4', '2/4', '12/8'] as const;
export type TimeSignature = (typeof TIME_SIGNATURES)[number];
export const DEFAULT_TIME_SIGNATURE: TimeSignature = '4/4';

export const TIME_SIGNATURE_CONFIG: Record<
  TimeSignature,
  { beatsPerBar: number; subdivisions: number }
> = {
  '2/4': { beatsPerBar: 2, subdivisions: 1 },
  '3/4': { beatsPerBar: 3, subdivisions: 1 },
  '4/4': { beatsPerBar: 4, subdivisions: 1 },
  '12/8': { beatsPerBar: 12, subdivisions: 3 },
};

export function nextTimeSignature(current: TimeSignature): TimeSignature {
  const index = TIME_SIGNATURES.indexOf(current);
  return TIME_SIGNATURES[(index + 1) % TIME_SIGNATURES.length];
}

export const TAP_TEMPO_RESET_MS = 2000;

export function computeTapBpm(timestamps: number[]): number | null {
  if (timestamps.length < 2) return null;
  let totalInterval = 0;
  for (let i = 1; i < timestamps.length; i++) {
    totalInterval += timestamps[i] - timestamps[i - 1];
  }
  const averageMs = totalInterval / (timestamps.length - 1);
  if (averageMs <= 0) return null;
  const rawBpm = Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(60000 / averageMs)));
  return MÄLZEL_SCALE[nearestScaleIndex(rawBpm)];
}
