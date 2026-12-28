import { describe, expect, test, vi } from 'vitest';

vi.mock('@tursodatabase/database-wasm/vite', () => ({
  connect: vi.fn(),
}));

import {
  DEFAULT_PRACTICE_USER,
  getActivePracticeUser,
  getStoredPracticeUsers,
  normalizePracticeUser,
  parsePracticeBackup,
  setActivePracticeUser,
} from '@/lib/practiceDb';

describe('parsePracticeBackup', () => {
  test('parses valid backup payload and filters malformed entries', () => {
    const raw = JSON.stringify({
      v: 1,
      exportedAt: '2026-12-27T19:00:00.000Z',
      sessions: [
        {
          started_at: '2026-12-27T18:00:00.000Z',
          ended_at: '2026-12-27T18:25:00.000Z',
          total_seconds: 1500,
          pomodoros: 1,
        },
        {
          started_at: 'not-a-date',
          ended_at: '2026-12-27T18:25:00.000Z',
          total_seconds: 100,
          pomodoros: 0,
        },
      ],
    });

    expect(parsePracticeBackup(raw)).toEqual([
      {
        started_at: '2026-12-27T18:00:00.000Z',
        ended_at: '2026-12-27T18:25:00.000Z',
        total_seconds: 1500,
        pomodoros: 1,
      },
    ]);
  });

  test('parses exported user backup with study_topic and user field', () => {
    const raw = JSON.stringify({
      v: 1,
      user: 'Fito',
      exportedAt: '2026-12-28T11:27:15.641Z',
      sessions: [
        {
          started_at: '2026-12-27T22:52:45.029Z',
          ended_at: '2026-12-27T23:17:45.029Z',
          total_seconds: 1500,
          pomodoros: 1,
          study_topic: 'progresiones tango 01',
        },
      ],
    });

    expect(parsePracticeBackup(raw)).toEqual([
      {
        started_at: '2026-12-27T22:52:45.029Z',
        ended_at: '2026-12-27T23:17:45.029Z',
        total_seconds: 1500,
        pomodoros: 1,
        study_topic: 'progresiones tango 01',
      },
    ]);
  });

  test('returns null on invalid JSON or wrong version', () => {
    expect(parsePracticeBackup('{bad')).toBeNull();
    expect(parsePracticeBackup(JSON.stringify({ v: 2, sessions: [] }))).toBeNull();
    expect(parsePracticeBackup(JSON.stringify({ v: 1, sessions: 'nope' }))).toBeNull();
  });
});

describe('multi-user profile helpers', () => {
  test('normalizes usernames and stores active and known users', () => {
    window.localStorage.clear();
    expect(getActivePracticeUser()).toBe(DEFAULT_PRACTICE_USER);
    expect(normalizePracticeUser('   ')).toBe(DEFAULT_PRACTICE_USER);
    expect(normalizePracticeUser('  Fito   Test  ')).toBe('Fito Test');

    const selected = setActivePracticeUser('  Ana  ');
    expect(selected).toBe('Ana');
    expect(getActivePracticeUser()).toBe('Ana');
    expect(getStoredPracticeUsers()).toEqual([DEFAULT_PRACTICE_USER, 'Ana']);

    setActivePracticeUser('Fito');
    expect(getStoredPracticeUsers()).toEqual([DEFAULT_PRACTICE_USER, 'Fito', 'Ana']);
  });
});
