import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTauriMidiAdapter } from '@/platform/tauri/midiAdapter';
import type { MidiPortsSnapshot, MidiRawMessageEvent } from '@/platform/types';

interface FakeInternals {
  invoke: ReturnType<typeof vi.fn>;
  transformCallback: ReturnType<typeof vi.fn>;
  unregisterCallback: ReturnType<typeof vi.fn>;
  callbacks: Map<number, (payload: unknown) => void>;
  nextId: number;
}

const snapshot: MidiPortsSnapshot = {
  inputs: [{ id: 'in:FP-30X', name: 'FP-30X', manufacturer: '', state: 'connected' }],
  outputs: [{ id: 'out:FP-30X', name: 'FP-30X', manufacturer: '', state: 'connected' }],
};

function installFakeInternals(): FakeInternals {
  const internals: FakeInternals = {
    invoke: vi.fn(async (cmd: string) => {
      if (cmd === 'clock_now_ms') return 0;
      if (cmd === 'midi_connect' || cmd === 'midi_list_ports') return snapshot;
      return null;
    }),
    transformCallback: vi.fn((callback: (payload: unknown) => void) => {
      const id = internals.nextId;
      internals.nextId += 1;
      internals.callbacks.set(id, callback);
      return id;
    }),
    unregisterCallback: vi.fn((id: number) => {
      internals.callbacks.delete(id);
    }),
    callbacks: new Map(),
    nextId: 1,
  };
  (window as unknown as { __TAURI_INTERNALS__: FakeInternals }).__TAURI_INTERNALS__ =
    internals;
  return internals;
}

describe('createTauriMidiAdapter', () => {
  let internals: FakeInternals;

  beforeEach(() => {
    internals = installFakeInternals();
  });

  afterEach(() => {
    delete (window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
  });

  it('forwards native MIDI channel messages to subscribers', async () => {
    const adapter = createTauriMidiAdapter();
    const received: MidiRawMessageEvent[] = [];
    adapter.onMessage((event) => received.push(event));

    await adapter.connect();

    const channelId = internals.callbacks.keys().next().value as number;
    internals.callbacks.get(channelId)?.({
      index: 0,
      message: { data: [0x90, 60, 100], nativeMs: 5 },
    });

    expect(received).toHaveLength(1);
    expect(received[0].data).toEqual([0x90, 60, 100]);
    expect(Number.isFinite(received[0].perfTimestampMs)).toBe(true);

    await adapter.disconnect();
  });
});
