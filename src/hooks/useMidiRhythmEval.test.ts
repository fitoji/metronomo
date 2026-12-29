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
      result.current.handleChangeMidiCalibration(150);
    });
    expect(result.current.midiCalibrationOffsetMs).toBe(100);

    act(() => {
      result.current.handleChangeMidiCalibration(-140);
    });
    expect(result.current.midiCalibrationOffsetMs).toBe(-100);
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
});
