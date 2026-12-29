export const MIDI_CALIBRATION_MIN_MS = -250;
export const MIDI_CALIBRATION_MAX_MS = 250;

export const CALIBRATION_PING_INTERVAL_MS = 600;
export const CALIBRATION_COUNT_IN_PINGS = 2;
export const CALIBRATION_MEASURE_PINGS = 4;
export const CALIBRATION_TOTAL_PINGS =
  CALIBRATION_COUNT_IN_PINGS + CALIBRATION_MEASURE_PINGS;
export const CALIBRATION_MAX_MATCH_WINDOW_MS = 280;
export const CALIBRATION_MIN_SAMPLES = 2;

export function clampCalibrationOffsetMs(offsetMs: number): number {
  if (!Number.isFinite(offsetMs)) return 0;
  return Math.max(
    MIDI_CALIBRATION_MIN_MS,
    Math.min(MIDI_CALIBRATION_MAX_MS, Math.round(offsetMs))
  );
}

export interface MatchedPingDelta {
  pingIndex: number;
  deltaMs: number;
}

export function matchPingDelta(
  hitTimeMs: number,
  pingTimesMs: readonly number[],
  maxWindowMs = CALIBRATION_MAX_MATCH_WINDOW_MS
): MatchedPingDelta | null {
  if (pingTimesMs.length === 0) return null;

  let bestIndex = 0;
  let bestDelta = hitTimeMs - pingTimesMs[0];

  for (let i = 1; i < pingTimesMs.length; i += 1) {
    const delta = hitTimeMs - pingTimesMs[i];
    if (Math.abs(delta) < Math.abs(bestDelta)) {
      bestIndex = i;
      bestDelta = delta;
    }
  }

  if (Math.abs(bestDelta) > maxWindowMs) return null;

  return {
    pingIndex: bestIndex,
    deltaMs: Math.round(bestDelta),
  };
}

export interface CalibrationResult {
  offsetMs: number;
  spreadMs: number;
  sampleCount: number;
}

export function computeCalibrationResult(
  deltasMs: readonly number[]
): CalibrationResult | null {
  if (deltasMs.length < CALIBRATION_MIN_SAMPLES) return null;

  const sorted = [...deltasMs].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 0
      ? (sorted[mid - 1] + sorted[mid]) / 2
      : sorted[mid];

  const deviations = sorted.map((d) => Math.abs(d - median));
  const avgDeviation =
    deviations.reduce((sum, value) => sum + value, 0) / deviations.length;

  return {
    offsetMs: clampCalibrationOffsetMs(median),
    spreadMs: Math.round(avgDeviation),
    sampleCount: sorted.length,
  };
}
