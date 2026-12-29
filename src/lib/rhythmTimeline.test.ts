import { describe, expect, it } from 'vitest';
import {
  buildVisibleTimelineBeats,
  computePitchRange,
  describeBeatPulse,
  pitchToYPercent,
  type TimelineBeat,
  type TimelineNote,
} from '@/lib/rhythmTimeline';

describe('rhythmTimeline', () => {
  it('describes main beats, downbeats, and compound subdivisions', () => {
    expect(describeBeatPulse(0, 1)).toEqual({
      isDownbeat: true,
      isSubdivision: false,
      pulseLabel: '1',
    });
    expect(describeBeatPulse(2, 1)).toEqual({
      isDownbeat: false,
      isSubdivision: false,
      pulseLabel: '3',
    });
    expect(describeBeatPulse(3, 3)).toEqual({
      isDownbeat: false,
      isSubdivision: false,
      pulseLabel: '2',
    });
    expect(describeBeatPulse(4, 3)).toEqual({
      isDownbeat: false,
      isSubdivision: true,
      pulseLabel: null,
    });
  });

  it('projects upcoming beat lines into the future while playing', () => {
    const anchor: TimelineBeat = {
      id: 1,
      timeMs: 1000,
      isSubdivision: false,
      isDownbeat: true,
      pulseLabel: '1',
      stepIntervalMs: 500,
      beatIndex: 0,
      beatsPerBar: 4,
      subdivisions: 1,
    };

    const projected = buildVisibleTimelineBeats([anchor], 'main', true, 1000);
    expect(projected.map((b) => b.timeMs)).toEqual([1000, 1500, 2000]);
    expect(projected.map((b) => b.pulseLabel)).toEqual(['1', '2', '3']);

    const stopped = buildVisibleTimelineBeats([anchor], 'main', false, 1000);
    expect(stopped).toHaveLength(1);
  });

  it('computes a comfortable pitch range and maps higher pitches near the top', () => {
    const singleNote: TimelineNote[] = [
      {
        id: 1,
        timeMs: 1000,
        note: 60,
        velocity: 90,
        verdict: 'perfect',
        deltaMs: 0,
        targetTimeMs: 1000,
        isClusterPrimary: true,
      },
    ];
    const range = computePitchRange(singleNote);
    expect(range.minPitch).toBeLessThan(60);
    expect(range.maxPitch).toBeGreaterThan(60);

    const highY = pitchToYPercent(72, range.minPitch, range.maxPitch);
    const lowY = pitchToYPercent(48, range.minPitch, range.maxPitch);
    expect(highY).toBeLessThan(lowY);
  });
});
