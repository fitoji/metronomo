import { describe, expect, it } from 'vitest';
import {
  clampCalibrationOffsetMs,
  computeCalibrationResult,
  matchPingDelta,
} from '@/lib/midiCalibration';

describe('midiCalibration', () => {
  it('clamps calibration offset within [-250, 250] and handles non-finite values', () => {
    expect(clampCalibrationOffsetMs(42.6)).toBe(43);
    expect(clampCalibrationOffsetMs(400)).toBe(250);
    expect(clampCalibrationOffsetMs(-350)).toBe(-250);
    expect(clampCalibrationOffsetMs(Number.NaN)).toBe(0);
  });

  it('matches a MIDI hit to the nearest ping inside the match window', () => {
    const pings = [1000, 1600, 2200, 2800];
    expect(matchPingDelta(1045, pings)).toEqual({ pingIndex: 0, deltaMs: 45 });
    expect(matchPingDelta(2175, pings)).toEqual({ pingIndex: 2, deltaMs: -25 });
    expect(matchPingDelta(1300, pings, 250)).toBeNull();
  });

  it('computes a median-based calibration result robust to outliers', () => {
    expect(computeCalibrationResult([40])).toBeNull();
    const result = computeCalibrationResult([42, 45, 48, 120]);
    expect(result).not.toBeNull();
    expect(result?.offsetMs).toBe(47);
    expect(result?.sampleCount).toBe(4);
    expect(typeof result?.spreadMs).toBe('number');
  });
});
