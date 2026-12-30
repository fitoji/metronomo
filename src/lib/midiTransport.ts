export type MidiTransportKind = 'unknown' | 'usb' | 'ble-5ms';

export const BLE_LATTICE_STEP_MS = 5;
export const BLE_LATTICE_TOLERANCE_MS = 0.35;
export const BLE_LATTICE_MIN_GAP_MS = 2;
export const BLE_LATTICE_MAX_GAP_MS = 45;
export const BLE_LATTICE_MIN_SAMPLES = 20;
export const BLE_LATTICE_MAX_WINDOW = 60;
export const BLE_LATTICE_RATIO_THRESHOLD = 0.99;

export interface TimingLatticeTracker {
  lastTimestampMs: number | null;
  gapsMs: number[];
}

export function createTimingLatticeTracker(): TimingLatticeTracker {
  return {
    lastTimestampMs: null,
    gapsMs: [],
  };
}

export function recordTimingLatticeSample(
  tracker: TimingLatticeTracker,
  timestampMs: number
): boolean {
  if (!Number.isFinite(timestampMs)) {
    return isBle5msLattice(tracker.gapsMs);
  }

  if (tracker.lastTimestampMs !== null) {
    const gap = timestampMs - tracker.lastTimestampMs;
    if (gap >= BLE_LATTICE_MIN_GAP_MS && gap <= BLE_LATTICE_MAX_GAP_MS) {
      tracker.gapsMs.push(gap);
      if (tracker.gapsMs.length > BLE_LATTICE_MAX_WINDOW) {
        tracker.gapsMs.shift();
      }
    }
  }
  tracker.lastTimestampMs = timestampMs;

  return isBle5msLattice(tracker.gapsMs);
}

export function resetTimingLatticeTracker(tracker: TimingLatticeTracker): void {
  tracker.lastTimestampMs = null;
  tracker.gapsMs.length = 0;
}

export function isOn5msLattice(
  gapMs: number,
  toleranceMs = BLE_LATTICE_TOLERANCE_MS
): boolean {
  const nearest = Math.round(gapMs / BLE_LATTICE_STEP_MS) * BLE_LATTICE_STEP_MS;
  return nearest >= BLE_LATTICE_STEP_MS && Math.abs(gapMs - nearest) <= toleranceMs;
}

export function isBle5msLattice(
  gapsMs: readonly number[],
  minSamples = BLE_LATTICE_MIN_SAMPLES,
  ratioThreshold = BLE_LATTICE_RATIO_THRESHOLD
): boolean {
  if (gapsMs.length < minSamples) return false;
  let aligned = 0;
  for (let i = 0; i < gapsMs.length; i += 1) {
    if (isOn5msLattice(gapsMs[i])) {
      aligned += 1;
    }
  }
  return aligned / gapsMs.length >= ratioThreshold;
}

export function classifyMidiTransport(
  gapsMs: readonly number[],
  portIsBluetooth: boolean
): MidiTransportKind {
  if (portIsBluetooth || isBle5msLattice(gapsMs)) {
    return 'ble-5ms';
  }
  if (gapsMs.length >= BLE_LATTICE_MIN_SAMPLES) {
    return 'usb';
  }
  return 'unknown';
}
