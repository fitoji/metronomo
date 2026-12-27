import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  formatDuration,
  POMODORO_LONG_MINUTES,
  POMODORO_MINUTES,
  usePracticeTimer,
} from '@/hooks/usePracticeTimer';

describe('formatDuration', () => {
  test('formats minutes and seconds under an hour', () => {
    expect(formatDuration(0)).toBe('00:00');
    expect(formatDuration(65)).toBe('01:05');
    expect(formatDuration(1500)).toBe('25:00');
  });

  test('includes hours when 3600 seconds or more', () => {
    expect(formatDuration(3661)).toBe('1:01:01');
  });
});

describe('usePracticeTimer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-27T18:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('tracks total elapsed seconds and saves startedAt, totalSeconds, and pomodoros on completion and reset', async () => {
    const onSaveSession = vi.fn(() => 42);
    const { result } = renderHook(() => usePracticeTimer({ onSaveSession }));

    act(() => {
      result.current.start();
    });

    // Advance 10 seconds, then pause for 30 seconds (paused time must not count)
    act(() => {
      vi.advanceTimersByTime(10_000);
      result.current.pause();
    });
    expect(result.current.totalSeconds).toBe(10);

    act(() => {
      vi.advanceTimersByTime(30_000);
      result.current.start();
    });
    expect(result.current.totalSeconds).toBe(10);

    // Complete the remaining 25m - 10s
    await act(async () => {
      vi.advanceTimersByTime(POMODORO_MINUTES * 60_000 - 10_000);
      await Promise.resolve();
    });

    expect(result.current.completedPomodoros).toBe(1);
    expect(result.current.totalSeconds).toBe(POMODORO_MINUTES * 60);
    expect(onSaveSession).toHaveBeenCalledTimes(1);
    expect(onSaveSession).toHaveBeenLastCalledWith(
      expect.objectContaining({
        id: null,
        startedAt: new Date('2026-12-27T18:00:00.000Z').getTime(),
        totalSeconds: POMODORO_MINUTES * 60,
        pomodoros: 1,
      })
    );

    // Practice 5 more seconds and reset -> updates existing session row
    act(() => {
      result.current.start();
    });
    await act(async () => {
      vi.advanceTimersByTime(5_000);
      result.current.reset();
      await Promise.resolve();
    });

    expect(onSaveSession).toHaveBeenCalledTimes(2);
    expect(onSaveSession).toHaveBeenLastCalledWith(
      expect.objectContaining({
        id: 42,
        totalSeconds: POMODORO_MINUTES * 60 + 5,
        pomodoros: 1,
      })
    );
    expect(result.current.totalSeconds).toBe(POMODORO_MINUTES * 60 + 5);
  });

  test('50-minute pomodoro counts as 2 pomodoros and locks duration while active', async () => {
    const onSaveSession = vi.fn(() => 99);
    const { result } = renderHook(() => usePracticeTimer({ onSaveSession }));

    act(() => {
      result.current.setDurationMinutes(POMODORO_LONG_MINUTES);
      result.current.setStudyTopic('Estudios de Chopin');
    });

    expect(result.current.durationMinutes).toBe(50);
    expect(result.current.minutes).toBe(50);
    expect(result.current.seconds).toBe(0);
    expect(result.current.progress).toBe(0);

    act(() => {
      result.current.start();
    });

    // Advance half of 50 minutes (25 min) -> progress should be 50%
    act(() => {
      vi.advanceTimersByTime(25 * 60_000);
    });
    expect(result.current.progress).toBeCloseTo(50, 1);

    // Switching duration while running should be ignored
    act(() => {
      result.current.setDurationMinutes(POMODORO_MINUTES);
    });
    expect(result.current.durationMinutes).toBe(50);

    await act(async () => {
      vi.advanceTimersByTime(25 * 60_000);
      await Promise.resolve();
    });

    expect(result.current.completedPomodoros).toBe(2);
    expect(result.current.totalSeconds).toBe(POMODORO_LONG_MINUTES * 60);
    expect(result.current.minutes).toBe(50);
    expect(onSaveSession).toHaveBeenLastCalledWith(
      expect.objectContaining({
        totalSeconds: POMODORO_LONG_MINUTES * 60,
        pomodoros: 2,
        studyTopic: 'Estudios de Chopin',
      })
    );
  });
});
