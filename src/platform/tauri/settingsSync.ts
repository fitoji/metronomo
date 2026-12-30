import { tauriInvoke } from '@/platform/tauri/ipc';

export const APP_SETTING_PREFIX = 'metronomo:';
const FLUSH_DEBOUNCE_MS = 150;

export type SettingsMap = Record<string, string>;

export interface SettingsSyncOptions {
  storage?: Storage;
  readSettings: () => Promise<SettingsMap>;
  writeSettings: (settings: SettingsMap) => Promise<void>;
  debounceMs?: number;
  targetWindow?: Window;
}

export interface SettingsSyncHandle {
  flush: () => Promise<void>;
  dispose: () => void;
}

export function collectAppSettings(storage: Storage): SettingsMap {
  const result: SettingsMap = {};
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (!key || !key.startsWith(APP_SETTING_PREFIX)) continue;
    const value = storage.getItem(key);
    if (value !== null) {
      result[key] = value;
    }
  }
  return result;
}

export async function startSettingsSync(
  options: SettingsSyncOptions
): Promise<SettingsSyncHandle> {
  const storage = options.storage ?? window.localStorage;
  const targetWindow = options.targetWindow ?? window;
  const debounceMs = options.debounceMs ?? FLUSH_DEBOUNCE_MS;

  const originalSetItem = storage.setItem.bind(storage);

  let fileSettings: SettingsMap = {};
  try {
    fileSettings = (await options.readSettings()) ?? {};
  } catch {
    fileSettings = {};
  }

  const fileKeys = Object.keys(fileSettings).filter((key) =>
    key.startsWith(APP_SETTING_PREFIX)
  );

  let timer: ReturnType<typeof setTimeout> | null = null;
  let dirty = false;
  let disposed = false;

  const flush = async () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    if (!dirty) return;
    dirty = false;
    const snapshot = collectAppSettings(storage);
    try {
      await options.writeSettings(snapshot);
    } catch {
      // Keep the app responsive even if disk write fails transiently.
    }
  };

  const scheduleFlush = () => {
    if (disposed) return;
    dirty = true;
    if (timer !== null) {
      clearTimeout(timer);
    }
    timer = setTimeout(() => {
      timer = null;
      void flush();
    }, debounceMs);
  };

  if (fileKeys.length > 0) {
    // Hydrate localStorage from settings.json so synchronous initial reads
    // reflect the persisted file values (including manual edits).
    for (const key of fileKeys) {
      originalSetItem(key, fileSettings[key]);
    }
  } else {
    // One-time migration: persist any existing localStorage settings into settings.json.
    const existing = collectAppSettings(storage);
    if (Object.keys(existing).length > 0) {
      dirty = true;
      await flush();
    }
  }

  const storageProto = Object.getPrototypeOf(storage) as Storage;
  const protoSetItem = storageProto.setItem;
  const protoRemoveItem = storageProto.removeItem;
  const protoClear = storageProto.clear;

  storageProto.setItem = function patchedSetItem(this: Storage, key: string, value: string) {
    protoSetItem.call(this, key, value);
    if (this === storage && String(key).startsWith(APP_SETTING_PREFIX)) {
      scheduleFlush();
    }
  };

  storageProto.removeItem = function patchedRemoveItem(this: Storage, key: string) {
    protoRemoveItem.call(this, key);
    if (this === storage && String(key).startsWith(APP_SETTING_PREFIX)) {
      scheduleFlush();
    }
  };

  storageProto.clear = function patchedClear(this: Storage) {
    const hadAppSettings = this === storage && Object.keys(collectAppSettings(storage)).length > 0;
    protoClear.call(this);
    if (hadAppSettings) {
      scheduleFlush();
    }
  };

  const handlePageExit = () => {
    if (dirty) {
      void flush();
    }
  };

  targetWindow.addEventListener('pagehide', handlePageExit);
  targetWindow.addEventListener('beforeunload', handlePageExit);

  return {
    flush,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      targetWindow.removeEventListener('pagehide', handlePageExit);
      targetWindow.removeEventListener('beforeunload', handlePageExit);
      storageProto.setItem = protoSetItem;
      storageProto.removeItem = protoRemoveItem;
      storageProto.clear = protoClear;
    },
  };
}

let activeSyncHandle: SettingsSyncHandle | null = null;

export async function initTauriSettingsSync(): Promise<void> {
  if (activeSyncHandle) return;
  activeSyncHandle = await startSettingsSync({
    readSettings: () => tauriInvoke<SettingsMap>('read_settings_file'),
    writeSettings: (settings) => tauriInvoke<void>('write_settings_file', { settings }),
  });
}
