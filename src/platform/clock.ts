/**
 * Shared monotonic clock helpers for aligning timestamps coming from
 * Web Audio / Web MIDI / Rust (Tauri) onto the frontend `performance.now()` timeline.
 */

let nativeToPerfOffsetMs: number | null = null;

/**
 * Calibrates the offset between a native monotonic clock (in ms from backend start)
 * and the frontend `performance.now()` clock using a simple midpoint sample.
 */
export function calibrateNativeClockOffset(
  requestSentPerfMs: number,
  responseReceivedPerfMs: number,
  nativeNowMs: number
): number {
  const midpointPerfMs = (requestSentPerfMs + responseReceivedPerfMs) / 2;
  const offset = midpointPerfMs - nativeNowMs;
  nativeToPerfOffsetMs = offset;
  return offset;
}

export function resetNativeClockOffset(): void {
  nativeToPerfOffsetMs = null;
}

/**
 * Converts a native monotonic timestamp (ms) into the frontend `performance.now()` scale.
 * Falls back to the current `performance.now()` if calibration has not yet occurred.
 */
export function nativeMsToPerfMs(nativeMs: number): number {
  if (nativeToPerfOffsetMs === null || !Number.isFinite(nativeMs)) {
    return performance.now();
  }
  return nativeMs + nativeToPerfOffsetMs;
}

/**
 * Normalizes a browser `MIDIMessageEvent.timeStamp` onto `performance.now()`.
 * Some browsers report DOMHighResTimeStamp slightly out of range or 0.
 */
export function normalizeWebMidiTimestamp(rawTimestamp: number | undefined): number {
  const now = performance.now();
  if (
    typeof rawTimestamp === 'number' &&
    Number.isFinite(rawTimestamp) &&
    rawTimestamp > 0 &&
    Math.abs(rawTimestamp - now) < 1000
  ) {
    return rawTimestamp;
  }
  return now;
}
