import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { useMidiRhythmEval } from '@/hooks/useMidiRhythmEval';

describe('useMidiRhythmEval', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('clamps calibration offset and persists it', () => {
    const { result } = renderHook(() => useMidiRhythmEval());

    act(() => {
      result.current.handleChangeMidiCalibration(650);
    });
    expect(result.current.midiCalibrationOffsetMs).toBe(500);

    act(() => {
      result.current.handleChangeMidiCalibration(-340);
    });
    expect(result.current.midiCalibrationOffsetMs).toBe(-200);
  });

  it('evaluates note onsets against pushed beat targets and resets cleanly', () => {
    const { result } = renderHook(() => useMidiRhythmEval());

    act(() => {
      result.current.pushBeatTarget(1000, 0, false, 120, 1);
      result.current.evaluateOnset(1005);
    });

    expect(result.current.lastRhythmEval?.verdict).toBe('perfect');
    expect(result.current.lastRhythmEval?.deltaMs).toBe(5);
    expect(result.current.rhythmStats.evaluatedCount).toBe(1);
    expect(result.current.getSessionSummaryForSave()).toBeNull();

    act(() => {
      result.current.handleResetRhythmStats();
    });

    expect(result.current.lastRhythmEval).toBeNull();
    expect(result.current.rhythmStats.evaluatedCount).toBe(0);
  });

  it('adjusts timing tolerance, persists it, and recalculates accuracy live', () => {
    const { result } = renderHook(() => useMidiRhythmEval());

    act(() => {
      result.current.pushBeatTarget(1000, 0, false, 120, 1);
      result.current.evaluateOnset(1040);
    });
    expect(result.current.rhythmStats.accuracyPct).toBe(0);

    act(() => {
      result.current.handleChangeRhythmTolerance(50);
    });
    expect(result.current.rhythmToleranceMs).toBe(50);
    expect(result.current.rhythmStats.accuracyPct).toBe(100);
    expect(window.localStorage.getItem('metronomo:midi-rhythm-tolerance-ms:v1')).toBe('50');

    act(() => {
      result.current.handleChangeRhythmTolerance(120);
    });
    expect(result.current.rhythmToleranceMs).toBe(80);
  });
});
