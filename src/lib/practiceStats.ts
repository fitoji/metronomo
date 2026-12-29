import type { MidiSessionRow, PracticeSessionRow } from '@/lib/practiceDb';

export interface DailyPracticeStat {
  dateKey: string;
  label: string;
  firstStartedAt: string;
  totalSeconds: number;
  pomodoros: number;
  topics: string[];
}

export interface PracticeStatsSummary {
  totalPomodoros: number;
  totalSeconds: number;
  activeDays: number;
  currentStreakDays: number;
  todayPomodoros: number;
  todaySeconds: number;
  recentDays: DailyPracticeStat[];
}

export type PracticeSessionLike = Pick<
  PracticeSessionRow,
  'started_at' | 'total_seconds' | 'pomodoros' | 'study_topic'
>;

function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function shiftDays(date: Date, delta: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + delta);
  return copy;
}

const DAY_LABEL_FORMATTER = new Intl.DateTimeFormat('es-ES', {
  day: 'numeric',
  month: 'short',
});

const START_TIME_FORMATTER = new Intl.DateTimeFormat('es-ES', {
  hour: '2-digit',
  minute: '2-digit',
});

function formatDayLabel(dateKey: string, todayKey: string, yesterdayKey: string): string {
  if (dateKey === todayKey) return 'Hoy';
  if (dateKey === yesterdayKey) return 'Ayer';

  const [year, month, day] = dateKey.split('-').map(Number);
  const date = new Date(year, (month ?? 1) - 1, day ?? 1);
  return DAY_LABEL_FORMATTER.format(date);
}

export function formatStartTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '--:--';
  return START_TIME_FORMATTER.format(date);
}

export function computePracticeStats(
  sessions: PracticeSessionLike[],
  now: Date = new Date(),
  maxDays: number = 5
): PracticeStatsSummary {
  const todayKey = toLocalDateKey(now);
  const yesterdayKey = toLocalDateKey(shiftDays(now, -1));

  const byDay = new Map<
    string,
    { totalSeconds: number; pomodoros: number; firstStartedAt: string; topics: Set<string> }
  >();

  let totalPomodoros = 0;
  let totalSeconds = 0;

  for (const session of sessions) {
    const secs = Math.max(0, Math.round(session.total_seconds));
    const poms = Math.max(0, Math.round(session.pomodoros));
    if (secs === 0 && poms === 0) continue;

    const started = new Date(session.started_at);
    if (Number.isNaN(started.getTime())) continue;

    const key = toLocalDateKey(started);
    const topic = (session.study_topic ?? '').trim();
    totalPomodoros += poms;
    totalSeconds += secs;

    const existing = byDay.get(key);
    if (!existing) {
      byDay.set(key, {
        totalSeconds: secs,
        pomodoros: poms,
        firstStartedAt: session.started_at,
        topics: new Set(topic ? [topic] : []),
      });
    } else {
      existing.totalSeconds += secs;
      existing.pomodoros += poms;
      if (topic) existing.topics.add(topic);
      if (new Date(session.started_at).getTime() < new Date(existing.firstStartedAt).getTime()) {
        existing.firstStartedAt = session.started_at;
      }
    }
  }

  let currentStreakDays = 0;
  let cursor = byDay.has(todayKey) ? now : shiftDays(now, -1);
  while (byDay.has(toLocalDateKey(cursor))) {
    currentStreakDays += 1;
    cursor = shiftDays(cursor, -1);
  }

  const todayEntry = byDay.get(todayKey);
  const recentDays: DailyPracticeStat[] = [...byDay.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .slice(0, maxDays)
    .map(([dateKey, entry]) => ({
      dateKey,
      label: formatDayLabel(dateKey, todayKey, yesterdayKey),
      firstStartedAt: entry.firstStartedAt,
      totalSeconds: entry.totalSeconds,
      pomodoros: entry.pomodoros,
      topics: [...entry.topics],
    }));

  return {
    totalPomodoros,
    totalSeconds,
    activeDays: byDay.size,
    currentStreakDays,
    todayPomodoros: todayEntry?.pomodoros ?? 0,
    todaySeconds: todayEntry?.totalSeconds ?? 0,
    recentDays,
  };
}

export interface MidiStatsSummary {
  totalSessions: number;
  avgAccuracyPct: number;
  avgOffsetMs: number;
  totalNotesEvaluated: number;
}

export type MidiSessionLike = Pick<
  MidiSessionRow,
  'accuracy_pct' | 'avg_offset_ms' | 'notes_evaluated'
>;

export function computeMidiStats(sessions: MidiSessionLike[]): MidiStatsSummary {
  if (sessions.length === 0) {
    return {
      totalSessions: 0,
      avgAccuracyPct: 0,
      avgOffsetMs: 0,
      totalNotesEvaluated: 0,
    };
  }

  let totalAccuracy = 0;
  let totalOffset = 0;
  let totalNotes = 0;

  for (const session of sessions) {
    totalAccuracy += session.accuracy_pct;
    totalOffset += session.avg_offset_ms;
    totalNotes += session.notes_evaluated;
  }

  return {
    totalSessions: sessions.length,
    avgAccuracyPct: Math.round(totalAccuracy / sessions.length),
    avgOffsetMs: Math.round(totalOffset / sessions.length),
    totalNotesEvaluated: totalNotes,
  };
}
