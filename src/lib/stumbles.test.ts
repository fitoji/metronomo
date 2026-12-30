import { describe, expect, test } from 'vitest';
import {
  buildStumbleThresholdsForTempo,
  DEFAULT_STUMBLE_THRESHOLDS,
  detectStumbles,
  type NoteInterval,
} from '@/lib/stumbles';

describe('stumbles detector', () => {
  test('detects grab, double, and brush patterns without harmony rules', () => {
    const intervals: NoteInterval[] = [
      // grab: short C#4 abandoned before held C4
      { note: 61, onsetMs: 0, releaseMs: 50, velocity: 70 },
      { note: 60, onsetMs: 80, releaseMs: 420, velocity: 90 },
      // double: same key short bounce
      { note: 64, onsetMs: 1000, releaseMs: 1040, velocity: 75 },
      { note: 64, onsetMs: 1090, releaseMs: 1400, velocity: 85 },
      // brush: soft short semitone overlapping held G4
      { note: 67, onsetMs: 2000, releaseMs: 2600, velocity: 100 },
      { note: 66, onsetMs: 2010, releaseMs: 2060, velocity: 45 },
    ];

    const summary = detectStumbles(intervals);
    expect(summary.grabCount).toBe(1);
    expect(summary.doubleCount).toBe(1);
    expect(summary.brushCount).toBe(1);
    expect(summary.totalNotes).toBe(6);
    expect(summary.errorRatePer100).toBe(50);
  });

  test('scales SHORT and RETRIGGER thresholds down at fast metronome tempos', () => {
    const free = buildStumbleThresholdsForTempo(null);
    expect(free.shortMs).toBe(DEFAULT_STUMBLE_THRESHOLDS.shortMs);
    expect(free.retriggerMs).toBe(DEFAULT_STUMBLE_THRESHOLDS.retriggerMs);

    // 140 BPM 16ths (~107 ms per step)
    const fast = buildStumbleThresholdsForTempo(140, 4);
    expect(fast.shortMs).toBeLessThan(DEFAULT_STUMBLE_THRESHOLDS.shortMs);
    expect(fast.retriggerMs).toBeLessThan(DEFAULT_STUMBLE_THRESHOLDS.retriggerMs);
  });
});
