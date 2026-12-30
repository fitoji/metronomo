import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTauriChannel } from '@/platform/tauri/ipc';

interface FakeInternals {
  invoke: ReturnType<typeof vi.fn>;
  transformCallback: ReturnType<typeof vi.fn>;
  unregisterCallback: ReturnType<typeof vi.fn>;
  callbacks: Map<number, (payload: unknown) => void>;
  nextId: number;
}

function installFakeInternals(): FakeInternals {
  const internals: FakeInternals = {
    invoke: vi.fn(),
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

function emitChunk<T>(
  internals: FakeInternals,
  id: number,
  message: T,
  index: number
) {
  internals.callbacks.get(id)?.({ message, index });
}

function emitEnd(internals: FakeInternals, id: number, index: number) {
  internals.callbacks.get(id)?.({ end: true, index });
}

describe('createTauriChannel', () => {
  let internals: FakeInternals;

  beforeEach(() => {
    internals = installFakeInternals();
  });

  afterEach(() => {
    delete (window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
  });

  it('unwraps Tauri v2 ordering envelopes before invoking the listener', () => {
    const received: Array<{ data: number[]; nativeMs: number }> = [];
    const channel = createTauriChannel<{ data: number[]; nativeMs: number }>(
      (payload) => received.push(payload)
    );

    emitChunk(internals, channel.id, { data: [0x90, 60, 100], nativeMs: 12 }, 0);

    expect(received).toEqual([{ data: [0x90, 60, 100], nativeMs: 12 }]);
  });

  it('buffers out-of-order messages and delivers them in send order', () => {
    const received: number[] = [];
    const channel = createTauriChannel<number>((payload) => received.push(payload));

    emitChunk(internals, channel.id, 1, 1);
    emitChunk(internals, channel.id, 2, 2);
    expect(received).toEqual([]);

    emitChunk(internals, channel.id, 0, 0);
    expect(received).toEqual([0, 1, 2]);
  });

  it('serializes as an IPC channel token for invoke payloads', () => {
    const channel = createTauriChannel<number>(() => {});
    const payload = JSON.stringify({ onMessage: channel });

    expect(JSON.parse(payload)).toEqual({ onMessage: `__CHANNEL__:${channel.id}` });
  });

  it('resets ordering state on end so a reused channel streams again', () => {
    const received: number[] = [];
    const channel = createTauriChannel<number>((payload) => received.push(payload));

    emitChunk(internals, channel.id, 10, 0);
    emitChunk(internals, channel.id, 20, 1);
    emitEnd(internals, channel.id, 2);
    emitChunk(internals, channel.id, 30, 0);

    expect(received).toEqual([10, 20, 30]);
    expect(internals.callbacks.has(channel.id)).toBe(true);
  });

  it('unregisters the callback on close', () => {
    const channel = createTauriChannel<number>(() => {});
    expect(internals.callbacks.has(channel.id)).toBe(true);

    channel.close();
    expect(internals.unregisterCallback).toHaveBeenCalledWith(channel.id);
    expect(internals.callbacks.has(channel.id)).toBe(false);
  });
});
