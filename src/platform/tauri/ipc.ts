/**
 * Lightweight typed wrapper over Tauri v2's global IPC internals (`__TAURI_INTERNALS__`).
 * Avoids hard-requiring `@tauri-apps/api` in the web/PWA bundle.
 */

interface TauriInternals {
  invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T>;
  transformCallback<T>(
    callback: (response: T) => void,
    once?: boolean
  ): number;
  unregisterCallback?: (id: number) => void;
}

function getInternals(): TauriInternals {
  const internals = (window as unknown as { __TAURI_INTERNALS__?: TauriInternals })
    .__TAURI_INTERNALS__;
  if (!internals || typeof internals.invoke !== 'function') {
    throw new Error('Tauri runtime is not available.');
  }
  return internals;
}

export function tauriInvoke<T>(
  cmd: string,
  args?: Record<string, unknown>
): Promise<T> {
  return getInternals().invoke<T>(cmd, args);
}

/**
 * Minimal Tauri v2 Channel-compatible object for streaming events from Rust.
 * Rust receives `tauri::ipc::Channel<T>` deserialized from `"__CHANNEL__:<id>"`.
 *
 * Tauri v2 delivers each channel message wrapped in an ordering envelope:
 * `{ message, index }` (and `{ end: true, index }` when the Rust handle drops).
 * Messages are buffered by index so the listener observes them in send order,
 * matching the official `@tauri-apps/api` Channel contract. The `end` marker
 * resets the ordering state instead of unregistering the callback, because
 * adapters reuse the same channel object across invocations (e.g. every
 * `audio_start`); `close()` owns unregistration.
 */
export interface TauriStreamChannel {
  id: number;
  toJSON(): string;
  close(): void;
  ['__TAURI_TO_IPC_KEY__']?: () => string;
}

interface ChannelEnvelope<T> {
  index: number;
  message?: T;
  end?: boolean;
}

export function createTauriChannel<T>(
  onMessage: (payload: T) => void
): TauriStreamChannel {
  const internals = getInternals();
  let nextIndex = 0;
  let closed = false;
  let registered = true;
  const pending = new Map<number, T>();

  const unregister = (id: number) => {
    if (registered) {
      registered = false;
      internals.unregisterCallback?.(id);
    }
  };

  const resetOrdering = () => {
    nextIndex = 0;
    pending.clear();
  };

  const deliver = (payload: T) => {
    try {
      onMessage(payload);
    } catch (error) {
      queueMicrotask(() => {
        throw error;
      });
    }
  };

  const drain = () => {
    while (pending.has(nextIndex)) {
      const payload = pending.get(nextIndex) as T;
      pending.delete(nextIndex);
      nextIndex += 1;
      deliver(payload);
    }
  };

  const id = internals.transformCallback<ChannelEnvelope<T>>((envelope) => {
    if (closed || !envelope || typeof envelope !== 'object') return;
    if (typeof envelope.index !== 'number') return;

    if (envelope.end) {
      // A new Rust `Channel` deserialized from the same handler id restarts its
      // message index at 0, so clear the previous stream's ordering state.
      resetOrdering();
      return;
    }

    if (envelope.index < nextIndex) return;
    pending.set(envelope.index, envelope.message as T);
    drain();
  }, false);

  const serialize = () => `__CHANNEL__:${id}`;

  return {
    id,
    toJSON: serialize,
    ['__TAURI_TO_IPC_KEY__']: serialize,
    close: () => {
      if (closed) return;
      closed = true;
      resetOrdering();
      unregister(id);
    },
  };
}
