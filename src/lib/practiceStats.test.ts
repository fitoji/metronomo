import { describe, expect, test } from 'vitest';
import { computeMidiStats, computePracticeStats } from '@/lib/practiceStats';

describe('computePracticeStats', () => {
  test('aggregates totals, active days, streak, and recent days', () => {
    const now = new Date(2026, 11, 27, 19, 0, 0);
    const sessions = [
      {
        started_at: new Date(2026, 11, 27, 18, 30, 0).toISOString(),
        total_seconds: 1500,
        pomodoros: 1,
      },
      {
        started_at: new Date(2026, 11, 27, 10, 15, 0).toISOString(),
        total_seconds: 300,
        pomodoros: 0,
      },
      {
        started_at: new Date(2026, 11, 26, 16, 0, 0).toISOString(),
        total_seconds: 3000,
        pomodoros: 2,
      },
      {
        started_at: new Date(2026, 11, 24, 9, 0, 0).toISOString(),
        total_seconds: 1500,
        pomodoros: 1,
      },
    ];

    const stats = computePracticeStats(sessions, now);

    expect(stats.totalPomodoros).toBe(4);
    expect(stats.totalSeconds).toBe(6300);
    expect(stats.activeDays).toBe(3);
    expect(stats.currentStreakDays).toBe(2);
    expect(stats.todayPomodoros).toBe(1);
    expect(stats.todaySeconds).toBe(1800);
    expect(stats.recentDays).toHaveLength(3);
    expect(stats.recentDays[0]).toMatchObject({
      dateKey: '2026-12-27',
      label: 'Hoy',
      totalSeconds: 1800,
      pomodoros: 1,
    });
    expect(stats.recentDays[1]).toMatchObject({
      dateKey: '2026-12-26',
      label: 'Ayer',
      totalSeconds: 3000,
      pomodoros: 2,
    });
  });

  test('returns empty summary when there are no sessions', () => {
    const stats = computePracticeStats([], new Date(2026, 11, 27, 19, 0, 0));
    expect(stats).toEqual({
      totalPomodoros: 0,
      totalSeconds: 0,
      activeDays: 0,
      currentStreakDays: 0,
      todayPomodoros: 0,
      todaySeconds: 0,
      recentDays: [],
    });
  });
});

describe('computeMidiStats', () => {
  test('aggregates MIDI accuracy, offset, and evaluated notes', () => {
    expect(computeMidiStats([])).toEqual({
      totalSessions: 0,
      avgAccuracyPct: 0,
      avgOffsetMs: 0,
      totalNotesEvaluated: 0,
    });

    expect(
      computeMidiStats([
        { accuracy_pct: 80, avg_offset_ms: -10, notes_evaluated: 20 },
        { accuracy_pct: 90, avg_offset_ms: 4, notes_evaluated: 30 },
      ])
    ).toEqual({
      totalSessions: 2,
      avgAccuracyPct: 85,
      avgOffsetMs: -3,
      totalNotesEvaluated: 50,
    });
  });
});
