import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  collectAppSettings,
  startSettingsSync,
  type SettingsMap,
  type SettingsSyncHandle,
} from '@/platform/tauri/settingsSync';

describe('startSettingsSync', () => {
  let handle: SettingsSyncHandle | null = null;

  beforeEach(() => {
    vi.useFakeTimers();
    window.localStorage.clear();
  });

  afterEach(() => {
    handle?.dispose();
    handle = null;
    vi.useRealTimers();
    window.localStorage.clear();
  });

  it('hydrates localStorage from settings.json entries with metronomo: prefix', async () => {
    const writeSettings = vi.fn(async (_settings: SettingsMap) => {});
    handle = await startSettingsSync({
      storage: window.localStorage,
      readSettings: async () => ({
        'metronomo:sound:v1': 'woodblock',
        'metronomo:volume:v1': '0.6',
        'other:ignored': 'nope',
      }),
      writeSettings,
      debounceMs: 50,
    });

    expect(window.localStorage.getItem('metronomo:sound:v1')).toBe('woodblock');
    expect(window.localStorage.getItem('metronomo:volume:v1')).toBe('0.6');
    expect(window.localStorage.getItem('other:ignored')).toBeNull();
    expect(writeSettings).not.toHaveBeenCalled();
  });

  it('migrates existing localStorage settings when settings.json is empty', async () => {
    window.localStorage.setItem('metronomo:sound:v1', 'hihat');
    window.localStorage.setItem('unrelated-key', '123');
    const writeSettings = vi.fn(async (_settings: SettingsMap) => {});

    handle = await startSettingsSync({
      storage: window.localStorage,
      readSettings: async () => ({}),
      writeSettings,
      debounceMs: 50,
    });

    expect(writeSettings).toHaveBeenCalledTimes(1);
    expect(writeSettings).toHaveBeenCalledWith({
      'metronomo:sound:v1': 'hihat',
    });
  });

  it('debounces writes on setItem, removeItem, and clear for metronomo: keys only', async () => {
    const writeSettings = vi.fn(async (_settings: SettingsMap) => {});
    handle = await startSettingsSync({
      storage: window.localStorage,
      readSettings: async () => ({
        'metronomo:sound:v1': 'click',
      }),
      writeSettings,
      debounceMs: 100,
    });

    window.localStorage.setItem('non-app-key', 'ignored');
    vi.advanceTimersByTime(200);
    expect(writeSettings).not.toHaveBeenCalled();

    window.localStorage.setItem('metronomo:volume:v1', '0.8');
    window.localStorage.setItem('metronomo:count-in:v1', '1');
    expect(writeSettings).not.toHaveBeenCalled();

    vi.advanceTimersByTime(100);
    await Promise.resolve();
    expect(writeSettings).toHaveBeenCalledTimes(1);
    expect(writeSettings).toHaveBeenLastCalledWith({
      'metronomo:sound:v1': 'click',
      'metronomo:volume:v1': '0.8',
      'metronomo:count-in:v1': '1',
    });

    window.localStorage.removeItem('metronomo:count-in:v1');
    vi.advanceTimersByTime(100);
    await Promise.resolve();
    expect(writeSettings).toHaveBeenCalledTimes(2);
    expect(writeSettings).toHaveBeenLastCalledWith({
      'metronomo:sound:v1': 'click',
      'metronomo:volume:v1': '0.8',
    });

    window.localStorage.clear();
    vi.advanceTimersByTime(100);
    await Promise.resolve();
    expect(writeSettings).toHaveBeenCalledTimes(3);
    expect(writeSettings).toHaveBeenLastCalledWith({});
    expect(collectAppSettings(window.localStorage)).toEqual({});
  });

  it('flushes pending changes immediately on pagehide', async () => {
    const writeSettings = vi.fn(async (_settings: SettingsMap) => {});
    handle = await startSettingsSync({
      storage: window.localStorage,
      readSettings: async () => ({ 'metronomo:sound:v1': 'click' }),
      writeSettings,
      debounceMs: 500,
    });

    window.localStorage.setItem('metronomo:sound:v1', 'rim');
    expect(writeSettings).not.toHaveBeenCalled();

    window.dispatchEvent(new Event('pagehide'));
    await Promise.resolve();
    expect(writeSettings).toHaveBeenCalledTimes(1);
    expect(writeSettings).toHaveBeenCalledWith({
      'metronomo:sound:v1': 'rim',
    });
  });
});
