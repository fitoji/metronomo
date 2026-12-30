export type StumbleKind = 'grab' | 'double' | 'brush' | 'hesitation';

export interface NoteInterval {
  note: number;
  onsetMs: number;
  releaseMs: number;
  velocity: number;
  releaseVelocity?: number;
}

export interface StumbleThresholds {
  /** Max duration (ms) for a struck note to count as abandoned/short. */
  shortMs: number;
  /** Max gap (ms) between a short note release and its neighbor correction. */
  reachMs: number;
  /** Required duration multiplier of the correcting note vs the short note. */
  holdRatio: number;
  /** Max gap (ms) between same-key release and re-strike. */
  retriggerMs: number;
  /** Max velocity ratio of a brush note relative to the held adjacent note. */
  brushVelRatio: number;
  /** Silence multiple of local median IOI required to flag hesitation. */
  hesitationRatio: number;
  /** Minimum silence (ms) required to flag hesitation. */
  hesitationMinMs: number;
}

/** Exact defaults measured in fp30x_studio/stumbles.py (for free-playing). */
export const DEFAULT_STUMBLE_THRESHOLDS: StumbleThresholds = {
  shortMs: 90,
  reachMs: 220,
  holdRatio: 2.5,
  retriggerMs: 120,
  brushVelRatio: 0.7,
  hesitationRatio: 6.0,
  hesitationMinMs: 1200,
};

/**
 * Scales SHORT and RETRIGGER thresholds when a metronome is running so
 * intentional fast repeated notes (e.g. 16ths at 140 BPM ~107 ms) are not
 * flagged as accidental `double` re-strikes.
 */
export function buildStumbleThresholdsForTempo(
  bpm?: number | null,
  subdivisions = 1
): StumbleThresholds {
  if (!bpm || !Number.isFinite(bpm) || bpm <= 0) {
    return DEFAULT_STUMBLE_THRESHOLDS;
  }
  const safeSubs = Math.max(1, Math.round(subdivisions));
  const stepMs = 60000 / bpm / safeSubs;
  return {
    ...DEFAULT_STUMBLE_THRESHOLDS,
    shortMs: Math.min(DEFAULT_STUMBLE_THRESHOLDS.shortMs, Math.max(30, stepMs * 0.45)),
    retriggerMs: Math.min(
      DEFAULT_STUMBLE_THRESHOLDS.retriggerMs,
      Math.max(35, stepMs * 0.55)
    ),
  };
}

export interface StumbleEvent {
  kind: StumbleKind;
  timeMs: number;
  note: number;
  relatedNote?: number;
}

export interface StumbleSummary {
  totalNotes: number;
  grabCount: number;
  doubleCount: number;
  brushCount: number;
  hesitationCount: number;
  /** Technical cleanliness: corrections (grab+double+brush) per 100 notes. */
  errorRatePer100: number;
  events: StumbleEvent[];
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

export function detectStumbles(
  intervals: readonly NoteInterval[],
  thresholds: Partial<StumbleThresholds> = {}
): StumbleSummary {
  const t: StumbleThresholds = { ...DEFAULT_STUMBLE_THRESHOLDS, ...thresholds };
  const sorted = [...intervals].sort(
    (a, b) => a.onsetMs - b.onsetMs || a.note - b.note
  );

  const events: StumbleEvent[] = [];
  let grabCount = 0;
  let doubleCount = 0;
  let brushCount = 0;
  let hesitationCount = 0;

  for (let i = 0; i < sorted.length; i += 1) {
    const cur = sorted[i];
    const curDur = Math.max(0, cur.releaseMs - cur.onsetMs);

    // 1. grab & 2. double (start from a short abandoned strike)
    if (curDur <= t.shortMs) {
      for (let j = i + 1; j < sorted.length; j += 1) {
        const next = sorted[j];
        const gap = next.onsetMs - cur.releaseMs;
        if (gap > Math.max(t.reachMs, t.retriggerMs)) break;
        if (gap < -10) continue;

        const pitchDiff = Math.abs(next.note - cur.note);
        const nextDur = Math.max(0, next.releaseMs - next.onsetMs);

        if (pitchDiff === 0 && gap >= 0 && gap <= t.retriggerMs) {
          doubleCount += 1;
          events.push({
            kind: 'double',
            timeMs: cur.onsetMs,
            note: cur.note,
            relatedNote: next.note,
          });
          break;
        }

        if (
          pitchDiff >= 1 &&
          pitchDiff <= 2 &&
          gap >= -10 &&
          gap <= t.reachMs &&
          nextDur >= Math.max(curDur * t.holdRatio, t.shortMs)
        ) {
          grabCount += 1;
          events.push({
            kind: 'grab',
            timeMs: cur.onsetMs,
            note: cur.note,
            relatedNote: next.note,
          });
          break;
        }
      }
    }

    // 3. brush (short low-velocity adjacent semitone overlapping a held note)
    if (curDur <= t.shortMs) {
      for (let j = Math.max(0, i - 8); j < Math.min(sorted.length, i + 8); j += 1) {
        if (j === i) continue;
        const other = sorted[j];
        if (Math.abs(other.note - cur.note) !== 1) continue;
        const overlaps =
          cur.onsetMs < other.releaseMs && cur.releaseMs > other.onsetMs;
        if (!overlaps) continue;
        const otherDur = Math.max(0, other.releaseMs - other.onsetMs);
        if (otherDur > curDur && cur.velocity <= other.velocity * t.brushVelRatio) {
          brushCount += 1;
          events.push({
            kind: 'brush',
            timeMs: cur.onsetMs,
            note: cur.note,
            relatedNote: other.note,
          });
          break;
        }
      }
    }
  }

  // 4. hesitation (long silence followed by pitch material seen just before the gap)
  if (sorted.length >= 6) {
    const iois: number[] = [];
    for (let i = 1; i < sorted.length; i += 1) {
      const ioi = sorted[i].onsetMs - sorted[i - 1].onsetMs;
      if (ioi > 20 && ioi < 5000) {
        iois.push(ioi);
      }
    }
    const localIoi = iois.length >= 4 ? median(iois) : 0;
    if (localIoi > 0) {
      const minGap = Math.max(t.hesitationMinMs, localIoi * t.hesitationRatio);
      for (let i = 3; i < sorted.length; i += 1) {
        const gap = sorted[i].onsetMs - sorted[i - 1].releaseMs;
        if (gap < minGap) continue;
        const recentPitches = new Set(
          sorted.slice(Math.max(0, i - 6), i).map((n) => n.note)
        );
        if (recentPitches.has(sorted[i].note)) {
          hesitationCount += 1;
          events.push({
            kind: 'hesitation',
            timeMs: sorted[i].onsetMs,
            note: sorted[i].note,
          });
        }
      }
    }
  }

  const technicalCount = grabCount + doubleCount + brushCount;
  const errorRatePer100 =
    sorted.length > 0
      ? Math.round((technicalCount / sorted.length) * 1000) / 10
      : 0;

  return {
    totalNotes: sorted.length,
    grabCount,
    doubleCount,
    brushCount,
    hesitationCount,
    errorRatePer100,
    events,
  };
}
