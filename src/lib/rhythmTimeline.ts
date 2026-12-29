import type { RhythmGridMode, TimingVerdict } from '@/lib/rhythmEval';

export const TIMELINE_PAST_MS = 3200;
export const TIMELINE_FUTURE_MS = 1000;
export const TIMELINE_TOTAL_MS = TIMELINE_PAST_MS + TIMELINE_FUTURE_MS;
export const TIMELINE_PLAYHEAD_RATIO = TIMELINE_PAST_MS / TIMELINE_TOTAL_MS;
export const TIMELINE_RETENTION_MS = 6500;

export interface TimelineBeat {
  id: number;
  timeMs: number;
  isSubdivision: boolean;
  isDownbeat: boolean;
  pulseLabel: string | null;
  stepIntervalMs: number;
  beatIndex: number;
  beatsPerBar: number;
  subdivisions: number;
}

export interface TimelineNote {
  id: number;
  timeMs: number;
  note: number;
  velocity: number;
  verdict: TimingVerdict;
  deltaMs: number | null;
  targetTimeMs: number | null;
  isClusterPrimary: boolean;
}

export function describeBeatPulse(
  beatIndex: number,
  subdivisions: number
): {
  isDownbeat: boolean;
  isSubdivision: boolean;
  pulseLabel: string | null;
} {
  const safeSubs = Math.max(1, subdivisions);
  const safeBeat = Math.max(0, beatIndex);
  const isSubdivision = safeSubs > 1 && safeBeat % safeSubs !== 0;
  const isDownbeat = safeBeat === 0;
  const pulseLabel = isSubdivision
    ? null
    : String(Math.floor(safeBeat / safeSubs) + 1);

  return { isDownbeat, isSubdivision, pulseLabel };
}

export function buildVisibleTimelineBeats(
  recordedBeats: readonly TimelineBeat[],
  gridMode: RhythmGridMode,
  isPlaying: boolean,
  futureHorizonMs = TIMELINE_FUTURE_MS + 300
): TimelineBeat[] {
  const visible =
    gridMode === 'main'
      ? recordedBeats.filter((beat) => !beat.isSubdivision)
      : [...recordedBeats];

  if (!isPlaying || recordedBeats.length === 0) {
    return visible;
  }

  const anchor = recordedBeats[recordedBeats.length - 1];
  if (!Number.isFinite(anchor.stepIntervalMs) || anchor.stepIntervalMs <= 20) {
    return visible;
  }

  const maxSteps = Math.min(
    16,
    Math.ceil(futureHorizonMs / anchor.stepIntervalMs)
  );
  const safeBeatsPerBar = Math.max(1, anchor.beatsPerBar);

  for (let step = 1; step <= maxSteps; step += 1) {
    const nextBeatIndex = (anchor.beatIndex + step) % safeBeatsPerBar;
    const { isDownbeat, isSubdivision, pulseLabel } = describeBeatPulse(
      nextBeatIndex,
      anchor.subdivisions
    );
    if (gridMode === 'main' && isSubdivision) continue;

    visible.push({
      id: -step,
      timeMs: anchor.timeMs + step * anchor.stepIntervalMs,
      isSubdivision,
      isDownbeat,
      pulseLabel,
      stepIntervalMs: anchor.stepIntervalMs,
      beatIndex: nextBeatIndex,
      beatsPerBar: safeBeatsPerBar,
      subdivisions: anchor.subdivisions,
    });
  }

  return visible;
}

export function computePitchRange(notes: readonly TimelineNote[]): {
  minPitch: number;
  maxPitch: number;
} {
  if (notes.length === 0) {
    return { minPitch: 48, maxPitch: 76 };
  }

  let rawMin = notes[0].note;
  let rawMax = notes[0].note;
  for (let i = 1; i < notes.length; i += 1) {
    const n = notes[i].note;
    if (n < rawMin) rawMin = n;
    if (n > rawMax) rawMax = n;
  }

  const minSpan = 20;
  const center = (rawMin + rawMax) / 2;
  const halfSpan = Math.max(minSpan / 2, (rawMax - rawMin) / 2 + 4);

  const minPitch = Math.max(21, Math.floor(center - halfSpan));
  const maxPitch = Math.min(108, Math.ceil(center + halfSpan));

  return {
    minPitch,
    maxPitch: Math.max(minPitch + 12, maxPitch),
  };
}

export function pitchToYPercent(
  note: number,
  minPitch: number,
  maxPitch: number
): number {
  const span = Math.max(1, maxPitch - minPitch);
  const ratio = Math.max(0, Math.min(1, (note - minPitch) / span));
  // Higher pitch renders closer to top (18%), lower pitch closer to bottom (86%)
  return 86 - ratio * 68;
}
