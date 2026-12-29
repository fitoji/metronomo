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

export interface BeatTarget {
  timeMs: number;
  isSubdivision: boolean;
  beatIntervalMs: number;
}

export interface RhythmEvaluation {
  verdict: TimingVerdict;
  deltaMs: number | null;
  targetTimeMs: number | null;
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

  const effectiveMaxWindow = Math.min(
    Math.max(1, nearest.beatIntervalMs / 2),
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
    targetTimeMs: nearest.timeMs,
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
