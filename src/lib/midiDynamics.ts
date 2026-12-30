import type { NoteInterval } from '@/lib/stumbles';

/** Silence gap threshold from fp30x_studio/segment.py (GAP_S = 4.0 s). */
export const ACTIVE_PLAYING_GAP_MS = 4000;

export interface MidiDynamicsSummary {
  noteCount: number;
  meanVelocity: number;
  /** Coefficient of variation (%) of strike velocity (lower = more even). */
  velocityCvPct: number;
  releaseVelocityCount: number;
  meanReleaseVelocity: number | null;
  /**
   * Average transition between consecutive note-off and next note-on in ms.
   * Positive values indicate legato overlap; negative values indicate detachment/gap.
   */
  avgLegatoOverlapMs: number | null;
  /** Seconds spent actively playing (gaps > 4 s excluded). */
  activeSeconds: number;
}

export function summarizeMidiDynamics(
  intervals: readonly NoteInterval[],
  gapThresholdMs = ACTIVE_PLAYING_GAP_MS
): MidiDynamicsSummary {
  if (intervals.length === 0) {
    return {
      noteCount: 0,
      meanVelocity: 0,
      velocityCvPct: 0,
      releaseVelocityCount: 0,
      meanReleaseVelocity: null,
      avgLegatoOverlapMs: null,
      activeSeconds: 0,
    };
  }

  const sorted = [...intervals].sort(
    (a, b) => a.onsetMs - b.onsetMs || a.note - b.note
  );

  let velSum = 0;
  let relVelSum = 0;
  let relVelCount = 0;
  for (const n of sorted) {
    velSum += n.velocity;
    if (typeof n.releaseVelocity === 'number' && Number.isFinite(n.releaseVelocity)) {
      relVelSum += n.releaseVelocity;
      relVelCount += 1;
    }
  }
  const meanVel = velSum / sorted.length;

  let sqDiffSum = 0;
  for (const n of sorted) {
    const diff = n.velocity - meanVel;
    sqDiffSum += diff * diff;
  }
  const stdDev = Math.sqrt(sqDiffSum / sorted.length);
  const velocityCvPct = meanVel > 0 ? Math.round((stdDev / meanVel) * 1000) / 10 : 0;

  // Legato overlap/gap between consecutive non-chord notes (skipping near-simultaneous onsets)
  const overlaps: number[] = [];
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = sorted[i - 1];
    const cur = sorted[i];
    if (cur.onsetMs - prev.onsetMs < 35) continue;
    const overlap = prev.releaseMs - cur.onsetMs;
    if (Math.abs(overlap) <= 1000) {
      overlaps.push(overlap);
    }
  }
  const avgLegatoOverlapMs =
    overlaps.length > 0
      ? Math.round((overlaps.reduce((a, b) => a + b, 0) / overlaps.length) * 10) / 10
      : null;

  return {
    noteCount: sorted.length,
    meanVelocity: Math.round(meanVel * 10) / 10,
    velocityCvPct,
    releaseVelocityCount: relVelCount,
    meanReleaseVelocity:
      relVelCount > 0 ? Math.round((relVelSum / relVelCount) * 10) / 10 : null,
    avgLegatoOverlapMs,
    activeSeconds: computeActivePlayingSeconds(
      sorted.map((n) => n.onsetMs),
      gapThresholdMs
    ),
  };
}

export function computeActivePlayingSeconds(
  onsetTimestampsMs: readonly number[],
  gapThresholdMs = ACTIVE_PLAYING_GAP_MS
): number {
  if (onsetTimestampsMs.length < 2) return 0;
  const sorted = [...onsetTimestampsMs].sort((a, b) => a - b);
  let activeMs = 0;
  for (let i = 1; i < sorted.length; i += 1) {
    const gap = sorted[i] - sorted[i - 1];
    if (gap > 0 && gap <= gapThresholdMs) {
      activeMs += gap;
    }
  }
  return Math.round(activeMs / 1000);
}
