export const MIDI_CALIBRATION_MIN_MS = -200;
export const MIDI_CALIBRATION_MAX_MS = 500;

export const CALIBRATION_PING_INTERVAL_MS = 1000;
export const CALIBRATION_COUNT_IN_PINGS = 3;
export const CALIBRATION_MEASURE_PINGS = 4;
export const CALIBRATION_TOTAL_PINGS =
  CALIBRATION_COUNT_IN_PINGS + CALIBRATION_MEASURE_PINGS;
export const CALIBRATION_MIN_DELTA_MS = -180;
export const CALIBRATION_MAX_DELTA_MS = 650;
export const CALIBRATION_MIN_SAMPLES = 2;

export const ACOUSTIC_PING_INTERVAL_MS = 850;
export const ACOUSTIC_PING_COUNT = 3;
export const ACOUSTIC_MIN_DETECT_MS = 6;
export const ACOUSTIC_MAX_DETECT_MS = 680;
export const DEFAULT_MIC_LATENCY_ESTIMATE_MS = 16;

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
  minDeltaMs = CALIBRATION_MIN_DELTA_MS,
  maxDeltaMs = CALIBRATION_MAX_DELTA_MS
): MatchedPingDelta | null {
  if (pingTimesMs.length === 0) return null;

  let bestIndex = -1;
  let bestDelta = 0;

  for (let i = 0; i < pingTimesMs.length; i += 1) {
    const delta = hitTimeMs - pingTimesMs[i];
    if (delta < minDeltaMs || delta > maxDeltaMs) continue;
    if (bestIndex === -1 || Math.abs(delta) < Math.abs(bestDelta)) {
      bestIndex = i;
      bestDelta = delta;
    }
  }

  if (bestIndex === -1) return null;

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
  deltasMs: readonly number[],
  minSamples = CALIBRATION_MIN_SAMPLES
): CalibrationResult | null {
  if (deltasMs.length < minSamples) return null;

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

export function computePeakAmplitude(
  samples: Float32Array | readonly number[]
): number {
  let peak = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const abs = Math.abs(samples[i]);
    if (abs > peak) peak = abs;
  }
  return peak;
}

export function computeAcousticThreshold(noisePeak: number): number {
  const safeNoise = Number.isFinite(noisePeak) && noisePeak >= 0 ? noisePeak : 0;
  return Math.max(0.012, Math.min(0.35, safeNoise * 5));
}

export function findBufferOnsetSampleIndex(
  samples: Float32Array | readonly number[],
  threshold: number
): number {
  for (let i = 0; i < samples.length; i += 1) {
    if (Math.abs(samples[i]) >= threshold) {
      return i;
    }
  }
  return -1;
}
