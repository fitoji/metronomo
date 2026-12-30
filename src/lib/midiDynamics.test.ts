import { describe, expect, test } from 'vitest';
import {
  computeActivePlayingSeconds,
  summarizeMidiDynamics,
} from '@/lib/midiDynamics';

describe('midiDynamics', () => {
  test('computes dynamic CV, release velocity mean, and legato overlap', () => {
    const summary = summarizeMidiDynamics([
      { note: 60, onsetMs: 0, releaseMs: 220, velocity: 80, releaseVelocity: 40 },
      { note: 62, onsetMs: 200, releaseMs: 420, velocity: 80, releaseVelocity: 50 },
      { note: 64, onsetMs: 400, releaseMs: 600, velocity: 80, releaseVelocity: 60 },
    ]);

    expect(summary.meanVelocity).toBe(80);
    expect(summary.velocityCvPct).toBe(0);
    expect(summary.releaseVelocityCount).toBe(3);
    expect(summary.meanReleaseVelocity).toBe(50);
    // 220 - 200 = +20 ms overlap, 420 - 400 = +20 ms overlap
    expect(summary.avgLegatoOverlapMs).toBe(20);
  });

  test('excludes silence gaps > 4 s from active playing seconds', () => {
    const active = computeActivePlayingSeconds([0, 1000, 2000, 12000, 14000]);
    expect(active).toBe(4);
  });
});
