import type { BeatAccent } from '@/lib/metronomeAudio';
import { TIME_SIGNATURE_CONFIG, type TimeSignature } from '@/lib/tempo';

export const GAP_PATTERNS = [0, 3, 2, 1] as const;
export type GapPattern = (typeof GAP_PATTERNS)[number];

export function nextBeatAccent(current: BeatAccent): BeatAccent {
  if (current === 'accent') return 'normal';
  if (current === 'normal') return 'mute';
  return 'accent';
}

export function nextGapPattern(current: GapPattern): GapPattern {
  const index = GAP_PATTERNS.indexOf(current);
  return GAP_PATTERNS[(index + 1) % GAP_PATTERNS.length];
}

export function defaultAccentsForSignature(signature: TimeSignature): BeatAccent[] {
  const { beatsPerBar } = TIME_SIGNATURE_CONFIG[signature];
  return Array.from({ length: beatsPerBar }, (_, i) => (i === 0 ? 'accent' : 'normal'));
}
