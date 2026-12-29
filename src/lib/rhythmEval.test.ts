import { describe, expect, test } from 'vitest';
import {
  evaluateNoteOnset,
  shouldClusterOnset,
  summarizeRhythmSession,
  type BeatTarget,
} from '@/lib/rhythmEval';

describe('shouldClusterOnset', () => {
  test('clusters chord notes within 35ms of the first Note On', () => {
    expect(shouldClusterOnset(1010, null)).toBe(false);
    expect(shouldClusterOnset(1012, 1000)).toBe(true);
    expect(shouldClusterOnset(1035, 1000)).toBe(true);
    expect(shouldClusterOnset(1036, 1000)).toBe(false);
  });
});

describe('evaluateNoteOnset', () => {
  const targets: BeatTarget[] = [
    { timeMs: 1000, isSubdivision: false, beatIntervalMs: 500 },
    { timeMs: 1250, isSubdivision: true, beatIntervalMs: 500 },
    { timeMs: 1500, isSubdivision: false, beatIntervalMs: 500 },
  ];

  test('classifies perfect, early, and late onsets on main beats', () => {
    expect(evaluateNoteOnset(1008, targets, 'main')).toEqual({
      verdict: 'perfect',
      deltaMs: 8,
      targetTimeMs: 1000,
    });
    expect(evaluateNoteOnset(955, targets, 'main')).toEqual({
      verdict: 'early',
      deltaMs: -45,
      targetTimeMs: 1000,
    });
    expect(evaluateNoteOnset(1545, targets, 'main')).toEqual({
      verdict: 'late',
      deltaMs: 45,
      targetTimeMs: 1500,
    });
  });

  test('evaluates 50% off-beat midpoints in main mode and explicit subdivisions in all mode', () => {
    expect(evaluateNoteOnset(1252, targets, 'main')).toEqual({
      verdict: 'perfect',
      deltaMs: 2,
      targetTimeMs: 1250,
      isHalfBeat: true,
    });
    expect(evaluateNoteOnset(1252, targets, 'all')).toEqual({
      verdict: 'perfect',
      deltaMs: 2,
      targetTimeMs: 1250,
    });
  });

  test('caps matching window at 130ms even at slow tempos', () => {
    const slowTargets: BeatTarget[] = [
      { timeMs: 1000, isSubdivision: false, beatIntervalMs: 1000 },
    ];
    expect(evaluateNoteOnset(1200, slowTargets, 'main').verdict).toBe('unmatched');
    expect(evaluateNoteOnset(1120, slowTargets, 'main').verdict).toBe('late');
  });
});

describe('summarizeRhythmSession', () => {
  test('computes accuracy, mean offset, and standard deviation', () => {
    const summary = summarizeRhythmSession([-10, 0, 10, 40], 2);
    expect(summary).toEqual({
      evaluatedCount: 4,
      unmatchedCount: 2,
      onTimeCount: 3,
      perfectCount: 3,
      accuracyPct: 75,
      avgOffsetMs: 10,
      stdDevMs: 19,
    });
  });
});
