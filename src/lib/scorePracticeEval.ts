import type { ScoreColumn, ScoreNoteResult } from '@/lib/scoreTypes';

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
