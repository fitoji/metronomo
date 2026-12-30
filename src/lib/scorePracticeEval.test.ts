import { describe, expect, test } from 'vitest';
import {
  evaluateWaitModeStep,
  summarizeScorePractice,
} from '@/lib/scorePracticeEval';
import type { ScoreColumn } from '@/lib/scoreTypes';

describe('scorePracticeEval', () => {
  const polyColumn: ScoreColumn = {
    index: 1,
    measure: 1,
    onsetBeats: 1,
    attackNotes: [
      {
        id: 'n1',
        midi: 60,
        onsetBeats: 1,
        durationBeats: 1,
        velocity: 85,
        staff: 1,
        measure: 1,
        beatInMeasure: 2,
      },
      {
        id: 'n2',
        midi: 64,
        onsetBeats: 1,
        durationBeats: 1,
        velocity: 85,
        staff: 1,
        measure: 1,
        beatInMeasure: 2,
      },
    ],
    heldNotes: [
      {
        id: 'h1',
        midi: 48,
        onsetBeats: 0,
        durationBeats: 3,
        velocity: 80,
        staff: 2,
        measure: 1,
        beatInMeasure: 1,
      },
    ],
  };

  test('ignores held notes, accepts chord notes in any order, and flags wrong pitches', () => {
    const start = new Set<string>();

    // Held bass C3 must NOT be flagged wrong
    const heldRes = evaluateWaitModeStep(polyColumn, start, 48);
    expect(heldRes.outcome).toBe('ignored-held');
    expect(heldRes.advance).toBe(false);

    // Wrong note D4 (62)
    const wrongRes = evaluateWaitModeStep(polyColumn, start, 62);
    expect(wrongRes.outcome).toBe('wrong');
    expect(wrongRes.advance).toBe(false);

    // First chord tone E4 (64)
    const hit1 = evaluateWaitModeStep(polyColumn, start, 64);
    expect(hit1.outcome).toBe('hit');
    expect(hit1.matchedNoteId).toBe('n2');
    expect(hit1.advance).toBe(false);

    // Duplicate E4 while waiting for C4
    const dup = evaluateWaitModeStep(polyColumn, hit1.nextMatchedIds, 64);
    expect(dup.outcome).toBe('ignored-duplicate');
    expect(dup.advance).toBe(false);

    // Final chord tone C4 (60) advances column
    const hit2 = evaluateWaitModeStep(polyColumn, hit1.nextMatchedIds, 60);
    expect(hit2.outcome).toBe('hit');
    expect(hit2.matchedNoteId).toBe('n1');
    expect(hit2.advance).toBe(true);
  });

  test('summarizes accuracy percentage cleanly', () => {
    const results = new Map([
      ['n1', { status: 'hit' as const }],
      ['n2', { status: 'hit' as const }],
      ['n3', { status: 'missed' as const }],
    ]);
    expect(summarizeScorePractice(results, 1, 4)).toEqual({
      totalExpected: 4,
      hitCount: 2,
      wrongCount: 1,
      missedCount: 1,
      accuracyPct: 50,
    });
  });
});
