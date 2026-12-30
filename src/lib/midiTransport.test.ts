import { describe, expect, test } from 'vitest';
import {
  classifyMidiTransport,
  createTimingLatticeTracker,
  isBle5msLattice,
  isOn5msLattice,
  recordTimingLatticeSample,
  resetTimingLatticeTracker,
} from '@/lib/midiTransport';

describe('midiTransport timing lattice', () => {
  test('detects multiples of 5 ms within tolerance', () => {
    expect(isOn5msLattice(5.0)).toBe(true);
    expect(isOn5msLattice(10.2)).toBe(true);
    expect(isOn5msLattice(14.8)).toBe(true);
    expect(isOn5msLattice(6.3)).toBe(false);
    expect(isOn5msLattice(12.5)).toBe(false);
  });

  test('requires at least 20 samples and >= 99% alignment for ble-5ms', () => {
    const tracker = createTimingLatticeTracker();
    let t = 1000;
    recordTimingLatticeSample(tracker, t); // initial timestamp (0 gaps)
    let detected = false;
    for (let i = 0; i < 19; i += 1) {
      t += i % 2 === 0 ? 5 : 10;
      detected = recordTimingLatticeSample(tracker, t);
    }
    expect(detected).toBe(false);

    // 20th gap (21st timestamp) -> 20/20 = 100% aligned
    t += 5;
    expect(recordTimingLatticeSample(tracker, t)).toBe(true);
    expect(classifyMidiTransport(tracker.gapsMs, false)).toBe('ble-5ms');

    // One off-lattice sample drops 20/21 (~95.2%) below 99%
    t += 7.4;
    expect(recordTimingLatticeSample(tracker, t)).toBe(false);
    expect(classifyMidiTransport(tracker.gapsMs, false)).toBe('usb');

    resetTimingLatticeTracker(tracker);
    expect(tracker.gapsMs).toHaveLength(0);
    expect(tracker.lastTimestampMs).toBeNull();
  });

  test('ignores gaps outside 2..45 ms and classifies explicit bluetooth ports', () => {
    const jittery = Array.from({ length: 25 }, (_, i) => 5 + (i % 4) * 1.1);
    expect(isBle5msLattice(jittery)).toBe(false);
    expect(classifyMidiTransport(jittery, true)).toBe('ble-5ms');
    expect(classifyMidiTransport([], false)).toBe('unknown');
  });
});
