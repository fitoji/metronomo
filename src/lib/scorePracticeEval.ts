import {
  DEFAULT_TIMING_THRESHOLDS,
  type TimingThresholds,
} from '@/lib/rhythmEval';
import {
  beatsToMs,
  type ScoreColumn,
  type ScoreNoteResult,
} from '@/lib/scoreTypes';

export type WaitModeOutcome = 'hit' | 'ignored-held' | 'ignored-duplicate' | 'wrong';

export interface WaitModeStepResult {
  outcome: WaitModeOutcome;
  matchedNoteId?: string;
  nextMatchedIds: Set<string>;
  advance: boolean;
}

/**
 * Evaluates a single newly-struck MIDI note-on against the active polyphonic
 * `ScoreColumn`. Notes already ringing in `heldNotes` or already matched inside
 * the current chord never trigger false `wrong` errors.
 */
export function evaluateWaitModeStep(
  column: ScoreColumn,
  matchedAttackIds: ReadonlySet<string>,
  noteMidi: number
): WaitModeStepResult {
  const nextMatchedIds = new Set(matchedAttackIds);

  // 1. Prefer an un-matched required attack note matching this pitch
  const pendingMatch = column.attackNotes.find(
    (n) => n.midi === noteMidi && !nextMatchedIds.has(n.id)
  );
  if (pendingMatch) {
    nextMatchedIds.add(pendingMatch.id);
    const advance = column.attackNotes.every((n) => nextMatchedIds.has(n.id));
    return {
      outcome: 'hit',
      matchedNoteId: pendingMatch.id,
      nextMatchedIds,
      advance,
    };
  }

  // 2. Already matched attack in the same chord (BLE / re-strike tolerance)
  if (column.attackNotes.some((n) => n.midi === noteMidi)) {
    return {
      outcome: 'ignored-duplicate',
      nextMatchedIds,
      advance: false,
    };
  }

  // 3. Held note ringing from a previous column (never penalize)
  if (column.heldNotes.some((n) => n.midi === noteMidi)) {
    return {
      outcome: 'ignored-held',
      nextMatchedIds,
      advance: false,
    };
  }

  // 4. Genuine wrong note
  return {
    outcome: 'wrong',
    nextMatchedIds,
    advance: false,
  };
}

export interface TempoModeHitResult {
  matchedNoteId: string;
  status: 'perfect' | 'ontime' | 'early' | 'late';
  deltaMs: number;
}

/**
 * Evaluates a note-on in Play-Along Tempo Mode against the nearest un-hit
 * column containing that pitch inside `thresholds.maxWindowMs`.
 */
export function evaluateTempoModeOnset(
  columns: readonly ScoreColumn[],
  noteResults: ReadonlyMap<string, ScoreNoteResult>,
  noteMidi: number,
  onsetMs: number,
  anchorMs: number,
  bpm: number,
  startBeats: number,
  thresholds: Partial<TimingThresholds> = {}
): TempoModeHitResult | null {
  const { perfectMs, onTimeMs, maxWindowMs } = {
    ...DEFAULT_TIMING_THRESHOLDS,
    ...thresholds,
  };

  let bestNoteId: string | null = null;
  let bestDelta = Infinity;

  for (const col of columns) {
    const expectedMs = anchorMs + beatsToMs(col.onsetBeats - startBeats, bpm);
    const deltaMs = onsetMs - expectedMs;
    if (Math.abs(deltaMs) > maxWindowMs) continue;

    const matching = col.attackNotes.find(
      (n) => n.midi === noteMidi && !noteResults.has(n.id)
    );
    if (!matching) continue;

    if (Math.abs(deltaMs) < Math.abs(bestDelta)) {
      bestNoteId = matching.id;
      bestDelta = deltaMs;
    }
  }

  if (bestNoteId === null) return null;

  const roundedDelta = Math.round(bestDelta);
  const absDelta = Math.abs(roundedDelta);
  const status: TempoModeHitResult['status'] =
    absDelta <= perfectMs
      ? 'perfect'
      : absDelta <= onTimeMs
        ? 'ontime'
        : roundedDelta < 0
          ? 'early'
          : 'late';

  return {
    matchedNoteId: bestNoteId,
    status,
    deltaMs: roundedDelta,
  };
}

export function findWeakestMeasure(
  columns: readonly ScoreColumn[],
  noteResults: ReadonlyMap<string, ScoreNoteResult>
): { measure: number; misses: number } | null {
  const counts = new Map<number, number>();
  for (const col of columns) {
    for (const note of col.attackNotes) {
      const status = noteResults.get(note.id)?.status;
      if (status === 'missed' || status === 'wrong') {
        counts.set(col.measure, (counts.get(col.measure) ?? 0) + 1);
      }
    }
  }

  let best: { measure: number; misses: number } | null = null;
  for (const [measure, misses] of counts.entries()) {
    if (!best || misses > best.misses) {
      best = { measure, misses };
    }
  }
  return best;
}

export interface ScorePracticeSummary {
  totalExpected: number;
  hitCount: number;
  wrongCount: number;
  missedCount: number;
  accuracyPct: number;
}

export function summarizeScorePractice(
  noteResults: ReadonlyMap<string, ScoreNoteResult>,
  wrongCount: number,
  totalExpected: number
): ScorePracticeSummary {
  let hitCount = 0;
  let missedCount = 0;
  for (const res of noteResults.values()) {
    if (
      res.status === 'hit' ||
      res.status === 'perfect' ||
      res.status === 'ontime' ||
      res.status === 'early' ||
      res.status === 'late'
    ) {
      hitCount += 1;
    } else if (res.status === 'missed') {
      missedCount += 1;
    }
  }

  const attempts = hitCount + wrongCount + missedCount;
  const accuracyPct =
    attempts > 0 ? Math.round((hitCount / attempts) * 100) : totalExpected > 0 ? 0 : 100;

  return {
    totalExpected,
    hitCount,
    wrongCount,
    missedCount,
    accuracyPct,
  };
}
