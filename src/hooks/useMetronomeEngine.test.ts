import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { useMetronomeEngine } from '@/hooks/useMetronomeEngine';
import type { AudioTickEvent } from '@/platform/types';

const harness = vi.hoisted(() => {
  type TickListener = (event: {
    beat: number;
    bar: number;
    leadMs: number;
    targetTimeMs: number;
    outputLatencyMs: number;
    isSubdivision: boolean;
  }) => void;
  const state: { listener: TickListener | null } = { listener: null };
  const adapter = {
    prepare: async () => {},
    start: () => {},
    stop: () => {},
    setBpm: () => {},
    setTimeSignature: () => {},
    updateSoundConfig: () => {},
    clearScheduled: () => {},
    playChime: () => {},
    scheduleCalibrationPing: () => {},
    getOutputLatencyMs: () => 0,
    getBaseLatencyMs: () => 0,
    dispose: () => {},
    onTick: (listener: TickListener) => {
      state.listener = listener;
      return () => {
        state.listener = null;
      };
    },
    onStateChange: () => () => {},
  };
  return { state, adapter };
});

vi.mock('@/platform', () => ({
  getAudioEngineAdapter: () => harness.adapter,
  disposeAudioEngineAdapter: () => {},
}));

function makeTick(overrides: Partial<AudioTickEvent>): AudioTickEvent {
  return {
    beat: 0,
    bar: 0,
    leadMs: 0,
    targetTimeMs: performance.now(),
    outputLatencyMs: 0,
    isSubdivision: false,
    ...overrides,
  };
}

function setup() {
  return renderHook(() =>
    useMetronomeEngine({
      metronomeSound: 'click',
      metronomeVolume: 0.8,
      pomodoroSoundEnabled: false,
      countInEnabled: false,
      onBeatTarget: vi.fn(),
      onBeforeStart: vi.fn(),
      onAfterStop: vi.fn(),
      onCountInComplete: vi.fn(),
    })
  );
}

describe('useMetronomeEngine visual scheduling', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    harness.state.listener = null;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('schedules the visual beat from the absolute target instead of stale leadMs', () => {
    const { result } = setup();
    act(() => {
      result.current.handlePlayStop();
    });

    act(() => {
      harness.state.listener?.(
        makeTick({
          beat: 2,
          leadMs: 900,
          targetTimeMs: performance.now() + 200,
          outputLatencyMs: 25,
        })
      );
    });

    expect(result.current.activeBeat).toBe(-1);

    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(result.current.activeBeat).toBe(-1);

    act(() => {
      vi.advanceTimersByTime(50);
    });
    expect(result.current.activeBeat).toBe(2);
  });

  test('fires right away when the audible target is already in the past', () => {
    const { result } = setup();
    act(() => {
      result.current.handlePlayStop();
    });

    act(() => {
      harness.state.listener?.(
        makeTick({
          beat: 1,
          leadMs: 500,
          targetTimeMs: performance.now() - 100,
          outputLatencyMs: 20,
        })
      );
      vi.advanceTimersByTime(1);
    });

    expect(result.current.activeBeat).toBe(1);
  });
});
