export type RhythmGridMode = 'main' | 'all';

export type TimingVerdict = 'perfect' | 'ontime' | 'early' | 'late' | 'unmatched';

export const RHYTHM_VERDICT_LABEL: Record<string, string> = {
  perfect: 'Perfecto',
  ontime: 'A tiempo',
  early: 'Adelantado',
  late: 'Atrasado',
  unmatched: 'Fuera de rejilla',
};

export interface TimingThresholds {
  perfectMs: number;
  onTimeMs: number;
  maxWindowMs: number;
}

export const DEFAULT_TIMING_THRESHOLDS: TimingThresholds = {
  perfectMs: 15,
  onTimeMs: 30,
  maxWindowMs: 130,
};

export const TIMING_TOLERANCE_MIN_MS = 15;
export const TIMING_TOLERANCE_MAX_MS = 80;
export const TIMING_TOLERANCE_STEP_MS = 5;

export function clampTimingToleranceMs(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_TIMING_THRESHOLDS.onTimeMs;
  return Math.max(
    TIMING_TOLERANCE_MIN_MS,
    Math.min(TIMING_TOLERANCE_MAX_MS, Math.round(value))
  );
}

export function buildTimingThresholds(onTimeMs: number): TimingThresholds {
  const safeOnTime = clampTimingToleranceMs(onTimeMs);
  return {
    perfectMs: Math.max(8, Math.round(safeOnTime / 2)),
    onTimeMs: safeOnTime,
    maxWindowMs: Math.max(DEFAULT_TIMING_THRESHOLDS.maxWindowMs, safeOnTime * 3),
  };
}

export interface BeatTarget {
  timeMs: number;
  isSubdivision: boolean;
  beatIntervalMs: number;
}

export interface RhythmEvaluation {
  verdict: TimingVerdict;
  deltaMs: number | null;
  targetTimeMs: number | null;
  isHalfBeat?: boolean;
}

export interface RhythmSessionStats {
  evaluatedCount: number;
  unmatchedCount: number;
  onTimeCount: number;
  perfectCount: number;
  accuracyPct: number;
  avgOffsetMs: number;
  stdDevMs: number;
}

export const CHORD_ONSET_CLUSTER_MS = 35;

export function shouldClusterOnset(
  noteTimeMs: number,
  lastClusterStartMs: number | null,
  clusterWindowMs = CHORD_ONSET_CLUSTER_MS
): boolean {
  if (lastClusterStartMs === null) return false;
  const elapsed = noteTimeMs - lastClusterStartMs;
  return elapsed >= 0 && elapsed <= clusterWindowMs;
}

export function evaluateNoteOnset(
  noteTimeMs: number,
  targets: readonly BeatTarget[],
  gridMode: RhythmGridMode = 'main',
  thresholds: Partial<TimingThresholds> = {}
): RhythmEvaluation {
  const { perfectMs, onTimeMs, maxWindowMs } = {
    ...DEFAULT_TIMING_THRESHOLDS,
    ...thresholds,
  };

  const candidates =
    gridMode === 'main' ? targets.filter((t) => !t.isSubdivision) : targets;

  if (candidates.length === 0) {
    return { verdict: 'unmatched', deltaMs: null, targetTimeMs: null };
  }

  let nearest = candidates[0];
  let bestDelta = noteTimeMs - nearest.timeMs;

  for (let i = 1; i < candidates.length; i += 1) {
    const candidate = candidates[i];
    const delta = noteTimeMs - candidate.timeMs;
    if (Math.abs(delta) < Math.abs(bestDelta)) {
      nearest = candidate;
      bestDelta = delta;
    }
  }

  let isHalfBeat = false;
  let targetTimeMs = nearest.timeMs;
  let referenceIntervalMs = nearest.beatIntervalMs;

  if (gridMode === 'main' && nearest.beatIntervalMs >= 240) {
    // Also check the exact 50% midpoint (corchea "y") before or after the nearest beat.
    const halfStepMs = nearest.beatIntervalMs / 2;
    const midpointTimeMs =
      bestDelta >= 0 ? nearest.timeMs + halfStepMs : nearest.timeMs - halfStepMs;
    const midDelta = noteTimeMs - midpointTimeMs;

    if (Math.abs(midDelta) < Math.abs(bestDelta)) {
      bestDelta = midDelta;
      targetTimeMs = midpointTimeMs;
      isHalfBeat = true;
      referenceIntervalMs = halfStepMs;
    }
  }

  const effectiveMaxWindow = Math.min(
    Math.max(1, referenceIntervalMs / 2),
    maxWindowMs
  );

  if (Math.abs(bestDelta) > effectiveMaxWindow) {
    return { verdict: 'unmatched', deltaMs: null, targetTimeMs: null };
  }

  const roundedDelta = Math.round(bestDelta);
  const absDelta = Math.abs(roundedDelta);

  let verdict: TimingVerdict;
  if (absDelta <= perfectMs) {
    verdict = 'perfect';
  } else if (absDelta <= onTimeMs) {
    verdict = 'ontime';
  } else if (roundedDelta < 0) {
    verdict = 'early';
  } else {
    verdict = 'late';
  }

  return {
    verdict,
    deltaMs: roundedDelta,
    targetTimeMs,
    ...(isHalfBeat ? { isHalfBeat: true } : {}),
  };
}

export function summarizeRhythmSession(
  deltasMs: readonly number[],
  unmatchedCount = 0,
  thresholds: Partial<TimingThresholds> = {}
): RhythmSessionStats {
  const { perfectMs, onTimeMs } = {
    ...DEFAULT_TIMING_THRESHOLDS,
    ...thresholds,
  };

  const evaluatedCount = deltasMs.length;
  if (evaluatedCount === 0) {
    return {
      evaluatedCount: 0,
      unmatchedCount,
      onTimeCount: 0,
      perfectCount: 0,
      accuracyPct: 0,
      avgOffsetMs: 0,
      stdDevMs: 0,
    };
  }

  let sum = 0;
  let onTimeCount = 0;
  let perfectCount = 0;

  for (const delta of deltasMs) {
    sum += delta;
    const abs = Math.abs(delta);
    if (abs <= onTimeMs) onTimeCount += 1;
    if (abs <= perfectMs) perfectCount += 1;
  }

  const avgOffsetMs = sum / evaluatedCount;
  let varianceSum = 0;
  for (const delta of deltasMs) {
    const diff = delta - avgOffsetMs;
    varianceSum += diff * diff;
  }
  const stdDevMs = Math.sqrt(varianceSum / evaluatedCount);

  return {
    evaluatedCount,
    unmatchedCount,
    onTimeCount,
    perfectCount,
    accuracyPct: Math.round((onTimeCount / evaluatedCount) * 100),
    avgOffsetMs: Math.round(avgOffsetMs),
    stdDevMs: Math.round(stdDevMs),
  };
}
