import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { resetNativeClockOffset } from '@/platform/clock';
import { createTauriAudioEngineAdapter } from '@/platform/tauri/audioAdapter';
import type { AudioTickEvent } from '@/platform/types';

const ipcMock = vi.hoisted(() => {
  const state: {
    channelListener: ((payload: unknown) => void) | null;
    channelClosed: boolean;
    invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
  } = {
    channelListener: null,
    channelClosed: false,
    invoke: async () => undefined,
  };
  return state;
});

vi.mock('@/platform/tauri/ipc', () => ({
  tauriInvoke: (cmd: string, args?: Record<string, unknown>) => ipcMock.invoke(cmd, args),
  createTauriChannel: (listener: (payload: unknown) => void) => {
    ipcMock.channelListener = listener;
    return {
      id: 1,
      toJSON: () => '__CHANNEL__:1',
      close: () => {
        ipcMock.channelClosed = true;
      },
    };
  },
}));

describe('tauri audio adapter tick mapping', () => {
  beforeEach(() => {
    resetNativeClockOffset();
    ipcMock.channelListener = null;
    ipcMock.channelClosed = false;
    ipcMock.invoke = vi.fn(async (cmd: string) => {
      if (cmd === 'clock_now_ms') return 500;
      if (cmd === 'audio_prepare') return { outputLatencyMs: 12, baseLatencyMs: 6 };
      return undefined;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('maps native playback targets and latencies onto the performance timeline', async () => {
    vi.spyOn(performance, 'now').mockReturnValue(1000);
    const adapter = createTauriAudioEngineAdapter();
    const ticks: AudioTickEvent[] = [];
    adapter.onTick((event) => ticks.push(event));

    await adapter.prepare();
    expect(adapter.getOutputLatencyMs()).toBe(12);
    expect(adapter.getBaseLatencyMs()).toBe(6);

    adapter.start(120, '4/4');
    await vi.waitFor(() => expect(ipcMock.invoke).toHaveBeenCalledWith('audio_start', expect.anything()));
    expect(ipcMock.channelListener).toBeTruthy();

    // Clock midpoint is 1000, native now 500 → offset 500 ms.
    ipcMock.channelListener?.({
      beat: 1,
      bar: 0,
      leadMs: 20,
      targetNativeMs: 700,
      outputLatencyMs: 25,
      isSubdivision: false,
    });

    expect(ticks).toHaveLength(1);
    expect(ticks[0]).toEqual({
      beat: 1,
      bar: 0,
      leadMs: 20,
      targetTimeMs: 1200,
      outputLatencyMs: 25,
      isSubdivision: false,
    });
  });
});
