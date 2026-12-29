import { describe, expect, it } from 'vitest';
import {
  clampCalibrationOffsetMs,
  computeAcousticThreshold,
  computeCalibrationResult,
  computePeakAmplitude,
  findBufferOnsetSampleIndex,
  matchPingDelta,
} from '@/lib/midiCalibration';

describe('midiCalibration', () => {
  it('clamps calibration offset within [-200, 500] and handles non-finite values', () => {
    expect(clampCalibrationOffsetMs(42.6)).toBe(43);
    expect(clampCalibrationOffsetMs(620)).toBe(500);
    expect(clampCalibrationOffsetMs(-350)).toBe(-200);
    expect(clampCalibrationOffsetMs(Number.NaN)).toBe(0);
  });

  it('matches high Bluetooth latency hits causally without aliasing to the next ping', () => {
    const pings = [1000, 2000, 3000, 4000];
    // +380 ms Bluetooth lag belongs to ping 0, NOT -620 ms on ping 1
    expect(matchPingDelta(1380, pings)).toEqual({ pingIndex: 0, deltaMs: 380 });
    expect(matchPingDelta(2520, pings)).toEqual({ pingIndex: 1, deltaMs: 520 });
    expect(matchPingDelta(2940, pings)).toEqual({ pingIndex: 2, deltaMs: -60 });
    // Dead zone between +650 ms and next ping's -180 ms
    expect(matchPingDelta(1750, pings)).toBeNull();
  });

  it('computes a median-based calibration result robust to outliers', () => {
    expect(computeCalibrationResult([40])).toBeNull();
    const result = computeCalibrationResult([182, 188, 190, 340]);
    expect(result).not.toBeNull();
    expect(result?.offsetMs).toBe(189);
    expect(result?.sampleCount).toBe(4);
  });

  it('computes acoustic threshold and detects onset sample index', () => {
    const quiet = new Float32Array([0.001, -0.002, 0.0015]);
    const noisePeak = computePeakAmplitude(quiet);
    expect(noisePeak).toBeCloseTo(0.002, 5);

    const threshold = computeAcousticThreshold(noisePeak);
    expect(threshold).toBe(0.012);

    const signal = new Float32Array([0.001, 0.004, -0.045, 0.08]);
    expect(findBufferOnsetSampleIndex(signal, threshold)).toBe(2);
    expect(findBufferOnsetSampleIndex(quiet, threshold)).toBe(-1);
  });
});
