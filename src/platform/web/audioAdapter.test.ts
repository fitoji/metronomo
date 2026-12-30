import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createWebAudioEngineAdapter } from '@/platform/web/audioAdapter';
import type { AudioTickEvent } from '@/platform/types';

const workerMock = vi.hoisted(() => {
  const instances: FakeWorker[] = [];
  class FakeWorker {
    onmessage: ((event: { data: unknown }) => void) | null = null;
    posted: unknown[] = [];
    terminated = false;

    constructor() {
      instances.push(this);
    }

    postMessage(message: unknown) {
      this.posted.push(message);
    }

    terminate() {
      this.terminated = true;
    }
  }
  return { FakeWorker, instances };
});

vi.mock('@/worker/metronome.worker?worker', () => ({
  default: workerMock.FakeWorker,
}));

const clickMock = vi.hoisted(() => ({ whens: [] as number[] }));

vi.mock('@/lib/metronomeAudio', () => ({
  DEFAULT_METRONOME_SOUND: 'click',
  DEFAULT_METRONOME_VOLUME: 0.8,
  scheduleMetronomeClick: (
    _ctx: unknown,
    options: { when: number }
  ) => {
    clickMock.whens.push(options.when);
  },
}));

class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  currentTime = 2;
  outputLatency = 0.03;
  baseLatency = 0.01;
  state = 'running';
  destination = {};

  constructor() {
    FakeAudioContext.instances.push(this);
  }

  resume() {
    return Promise.resolve();
  }

  close() {
    return Promise.resolve();
  }
}

describe('web audio adapter tick scheduling', () => {
  const originalAudioContext = (globalThis as { AudioContext?: unknown }).AudioContext;

  beforeEach(() => {
    workerMock.instances.length = 0;
    FakeAudioContext.instances.length = 0;
    clickMock.whens.length = 0;
    (globalThis as { AudioContext?: unknown }).AudioContext = FakeAudioContext;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    (globalThis as { AudioContext?: unknown }).AudioContext = originalAudioContext;
  });

  test('uses the remaining time to the absolute target for the click and tick event', () => {
    const nowSpy = vi.spyOn(performance, 'now').mockReturnValue(1000);
    const adapter = createWebAudioEngineAdapter();
    const ticks: AudioTickEvent[] = [];
    adapter.onTick((event) => ticks.push(event));

    adapter.start(120, '4/4');
    const worker = workerMock.instances[0];
    const targetEpochMs = performance.timeOrigin + 1100;

    worker.onmessage?.({
      data: {
        type: 'tick',
        beat: 0,
        bar: 0,
        leadMs: 400,
        targetEpochMs,
        subdivisions: 1,
      },
    });

    expect(clickMock.whens).toEqual([2.1]);
    expect(ticks).toHaveLength(1);
    expect(ticks[0]).toMatchObject({
      beat: 0,
      bar: 0,
      leadMs: 100,
      targetTimeMs: 1100,
      outputLatencyMs: 30,
    });

    // A delayed message must shrink the remaining lead instead of replaying the stale one.
    nowSpy.mockReturnValue(1040);
    worker.onmessage?.({
      data: {
        type: 'tick',
        beat: 1,
        bar: 0,
        leadMs: 400,
        targetEpochMs,
        subdivisions: 1,
      },
    });

    expect(clickMock.whens).toEqual([2.1, 2.06]);
    expect(ticks[1]).toMatchObject({ beat: 1, leadMs: 60, targetTimeMs: 1100 });
  });

  test('falls back to now + leadMs when the worker omits targetEpochMs', () => {
    const nowSpy = vi.spyOn(performance, 'now').mockReturnValue(2000);
    const adapter = createWebAudioEngineAdapter();
    const ticks: AudioTickEvent[] = [];
    adapter.onTick((event) => ticks.push(event));

    adapter.start(120, '4/4');
    const worker = workerMock.instances[0];

    worker.onmessage?.({
      data: { type: 'tick', beat: 2, bar: 1, leadMs: 50, subdivisions: 1 },
    });

    expect(clickMock.whens).toEqual([2.05]);
    expect(ticks[0]).toMatchObject({
      beat: 2,
      bar: 1,
      leadMs: 50,
      targetTimeMs: 2050,
    });
    nowSpy.mockRestore();
  });
});
