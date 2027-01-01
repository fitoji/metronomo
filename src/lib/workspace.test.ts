import { beforeEach, describe, expect, test } from 'vitest';
import {
  matchStudioPreset,
  normalizeStudioPanels,
  readStoredMetronomeMinimized,
  readStoredPianoCollapsed,
  readStoredPianoDockSize,
  readStoredStudioPanels,
  readStoredStudioPreset,
  readStoredWorkspaceMode,
  writeStoredMetronomeMinimized,
  writeStoredPianoCollapsed,
  writeStoredPianoDockSize,
  writeStoredStudioPanels,
  writeStoredStudioPreset,
  writeStoredWorkspaceMode,
} from '@/lib/workspace';

describe('workspace helpers', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  test('normalizeStudioPanels preserves fixed order, deduplicates, and falls back to metronome', () => {
    expect(normalizeStudioPanels(['sync', 'metronome', 'sync'])).toEqual([
      'metronome',
      'sync',
    ]);
    expect(normalizeStudioPanels([])).toEqual(['metronome']);
  });

  test('matchStudioPreset detects focus, reading, session, piano, and custom combinations', () => {
    expect(matchStudioPreset(['score', 'metronome'])).toBe('focus');
    expect(matchStudioPreset(['sync', 'score', 'metronome'])).toBe('reading');
    expect(matchStudioPreset(['repertoire', 'metronome', 'pomodoro'])).toBe('session');
    expect(matchStudioPreset(['sync', 'metronome'])).toBe('piano');
    expect(matchStudioPreset(['metronome', 'pomodoro'])).toBeNull();
  });

  test('defaults to free mode and persists studio preferences in localStorage', () => {
    expect(readStoredWorkspaceMode()).toBe('free');
    writeStoredWorkspaceMode('studio');
    expect(readStoredWorkspaceMode()).toBe('studio');

    expect(readStoredStudioPanels()).toEqual(['metronome', 'pomodoro', 'repertoire']);
    writeStoredStudioPanels(['sync', 'metronome']);
    expect(readStoredStudioPanels()).toEqual(['metronome', 'sync']);

    expect(readStoredStudioPreset()).toBe('session');
    writeStoredStudioPreset('piano');
    expect(readStoredStudioPreset()).toBe('piano');
    writeStoredStudioPreset(null);
    expect(readStoredStudioPreset()).toBe('session');

    expect(readStoredPianoCollapsed()).toBe(false);
    writeStoredPianoCollapsed(true);
    expect(readStoredPianoCollapsed()).toBe(true);

    expect(readStoredPianoDockSize()).toBe('md');
    writeStoredPianoDockSize('lg');
    expect(readStoredPianoDockSize()).toBe('lg');

    expect(readStoredMetronomeMinimized()).toBe(false);
    writeStoredMetronomeMinimized(true);
    expect(readStoredMetronomeMinimized()).toBe(true);
    writeStoredMetronomeMinimized(false);
    expect(readStoredMetronomeMinimized()).toBe(false);
  });
});
