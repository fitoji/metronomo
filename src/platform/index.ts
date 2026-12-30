import { createWebAudioEngineAdapter } from '@/platform/web/audioAdapter';
import { createWebMidiAdapter } from '@/platform/web/midiAdapter';
import type {
  AudioEngineAdapter,
  FileExportAdapter,
  MidiAdapter,
  SqlStorageAdapter,
} from '@/platform/types';

export function isTauriRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    '__TAURI_INTERNALS__' in (window as unknown as Record<string, unknown>)
  );
}

let storageAdapterPromise: Promise<SqlStorageAdapter> | null = null;
let fileExportAdapterPromise: Promise<FileExportAdapter> | null = null;
let midiAdapterInstance: MidiAdapter | null = null;
let audioEngineAdapterInstance: AudioEngineAdapter | null = null;

export function getStorageAdapter(): Promise<SqlStorageAdapter> {
  if (!storageAdapterPromise) {
    storageAdapterPromise = isTauriRuntime()
      ? import('@/platform/tauri/storageAdapter').then((mod) => mod.createTauriStorageAdapter())
      : import('@/platform/web/storageAdapter').then((mod) => mod.createWebStorageAdapter());
  }
  return storageAdapterPromise;
}

export function getFileExportAdapter(): Promise<FileExportAdapter> {
  if (!fileExportAdapterPromise) {
    fileExportAdapterPromise = isTauriRuntime()
      ? import('@/platform/tauri/fileExport').then((mod) => mod.createTauriFileExportAdapter())
      : import('@/platform/web/fileExport').then((mod) => mod.createWebFileExportAdapter());
  }
  return fileExportAdapterPromise;
}

export async function getLocalDataDir(): Promise<string | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  const { tauriInvoke } = await import('@/platform/tauri/ipc');
  return tauriInvoke<string>('get_data_dir');
}

export async function openLocalDataDir(): Promise<void> {
  if (!isTauriRuntime()) {
    return;
  }
  const { tauriInvoke } = await import('@/platform/tauri/ipc');
  await tauriInvoke<void>('open_data_dir');
}

export function createMidiAdapter(): MidiAdapter {
  if (!isTauriRuntime()) {
    return createWebMidiAdapter();
  }
  if (!midiAdapterInstance) {
    midiAdapterInstance = createDeferredMidiAdapter();
  }
  return midiAdapterInstance;
}

export function getAudioEngineAdapter(): AudioEngineAdapter {
  if (!isTauriRuntime()) {
    if (!audioEngineAdapterInstance) {
      audioEngineAdapterInstance = createWebAudioEngineAdapter();
    }
    return audioEngineAdapterInstance;
  }
  if (!audioEngineAdapterInstance) {
    audioEngineAdapterInstance = createDeferredAudioEngineAdapter();
  }
  return audioEngineAdapterInstance;
}

export function disposeAudioEngineAdapter(): void {
  if (audioEngineAdapterInstance) {
    audioEngineAdapterInstance.dispose();
    audioEngineAdapterInstance = null;
  }
}

function createDeferredMidiAdapter(): MidiAdapter {
  let inner: MidiAdapter | null = null;
  let loadPromise: Promise<MidiAdapter> | null = null;
  const portsListeners = new Set<(snapshot: Parameters<Parameters<MidiAdapter['onPortsChange']>[0]>[0]) => void>();
  const msgListeners = new Set<(event: Parameters<Parameters<MidiAdapter['onMessage']>[0]>[0]) => void>();
  let unsubPorts: (() => void) | null = null;
  let unsubMsg: (() => void) | null = null;

  const ensureLoaded = (): Promise<MidiAdapter> => {
    if (inner) return Promise.resolve(inner);
    if (!loadPromise) {
      loadPromise = (
        isTauriRuntime()
          ? import('@/platform/tauri/midiAdapter').then((m) => m.createTauriMidiAdapter())
          : import('@/platform/web/midiAdapter').then((m) => m.createWebMidiAdapter())
      ).then((adapter) => {
        inner = adapter;
        unsubPorts = adapter.onPortsChange((snapshot) => {
          for (const listener of portsListeners) listener(snapshot);
        });
        unsubMsg = adapter.onMessage((event) => {
          for (const listener of msgListeners) listener(event);
        });
        return adapter;
      });
    }
    return loadPromise;
  };

  return {
    isSupported: () =>
      isTauriRuntime()
        ? true
        : typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function',
    supportsSysEx: () => isTauriRuntime(),
    connect: async (options) => {
      const adapter = await ensureLoaded();
      return adapter.connect(options);
    },
    disconnect: () => {
      if (inner) {
        void inner.disconnect();
      }
      unsubPorts?.();
      unsubMsg?.();
      unsubPorts = null;
      unsubMsg = null;
      inner = null;
      loadPromise = null;
    },
    selectInput: (id) => {
      void ensureLoaded().then((adapter) => adapter.selectInput(id));
    },
    selectOutput: (id) => {
      void ensureLoaded().then((adapter) => adapter.selectOutput(id));
    },
    sendFrames: (frames) => inner?.sendFrames(frames) ?? false,
    sendNotePing: (options) => inner?.sendNotePing(options) ?? false,
    onPortsChange: (listener) => {
      portsListeners.add(listener);
      return () => {
        portsListeners.delete(listener);
      };
    },
    onMessage: (listener) => {
      msgListeners.add(listener);
      return () => {
        msgListeners.delete(listener);
      };
    },
  };
}

function createDeferredAudioEngineAdapter(): AudioEngineAdapter {
  let inner: AudioEngineAdapter | null = null;
  let loadPromise: Promise<AudioEngineAdapter> | null = null;
  const tickListeners = new Set<Parameters<AudioEngineAdapter['onTick']>[0]>();
  const stateListeners = new Set<Parameters<AudioEngineAdapter['onStateChange']>[0]>();
  let unsubTick: (() => void) | null = null;
  let unsubState: (() => void) | null = null;
  let pendingConfig: Parameters<AudioEngineAdapter['updateSoundConfig']>[0] | null = null;
  let pendingBpm: number | null = null;
  let pendingTimeSignature: Parameters<AudioEngineAdapter['setTimeSignature']>[0] | null = null;

  const ensureLoaded = (): Promise<AudioEngineAdapter> => {
    if (inner) return Promise.resolve(inner);
    if (!loadPromise) {
      loadPromise = (
        isTauriRuntime()
          ? import('@/platform/tauri/audioAdapter').then((m) => m.createTauriAudioEngineAdapter())
          : import('@/platform/web/audioAdapter').then((m) => m.createWebAudioEngineAdapter())
      ).then((adapter) => {
        inner = adapter;
        if (pendingConfig) adapter.updateSoundConfig(pendingConfig);
        if (pendingBpm !== null) adapter.setBpm(pendingBpm);
        if (pendingTimeSignature !== null) adapter.setTimeSignature(pendingTimeSignature);
        unsubTick = adapter.onTick((event) => {
          for (const listener of tickListeners) listener(event);
        });
        unsubState = adapter.onStateChange((isPlaying) => {
          for (const listener of stateListeners) listener(isPlaying);
        });
        return adapter;
      });
    }
    return loadPromise;
  };

  return {
    prepare: async () => {
      const adapter = await ensureLoaded();
      return adapter.prepare();
    },
    start: (bpm, timeSignature) => {
      pendingBpm = bpm;
      pendingTimeSignature = timeSignature;
      void ensureLoaded().then((adapter) => adapter.start(bpm, timeSignature));
    },
    stop: () => {
      inner?.stop();
    },
    setBpm: (bpm) => {
      pendingBpm = bpm;
      inner?.setBpm(bpm);
    },
    setTimeSignature: (timeSignature) => {
      pendingTimeSignature = timeSignature;
      inner?.setTimeSignature(timeSignature);
    },
    updateSoundConfig: (config) => {
      pendingConfig = config;
      inner?.updateSoundConfig(config);
    },
    clearScheduled: () => {
      inner?.clearScheduled();
    },
    playChime: (enabled) => {
      if (!enabled) return;
      void ensureLoaded().then((adapter) => adapter.playChime(enabled));
    },
    scheduleCalibrationPing: (options) => {
      void ensureLoaded().then((adapter) => adapter.scheduleCalibrationPing(options));
    },
    getOutputLatencyMs: () => inner?.getOutputLatencyMs() ?? 0,
    getBaseLatencyMs: () => inner?.getBaseLatencyMs() ?? 0,
    dispose: () => {
      unsubTick?.();
      unsubState?.();
      unsubTick = null;
      unsubState = null;
      inner?.dispose();
      inner = null;
      loadPromise = null;
      audioEngineAdapterInstance = null;
    },
    onTick: (listener) => {
      tickListeners.add(listener);
      return () => {
        tickListeners.delete(listener);
      };
    },
    onStateChange: (listener) => {
      stateListeners.add(listener);
      return () => {
        stateListeners.delete(listener);
      };
    },
  };
}
