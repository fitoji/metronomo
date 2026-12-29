import { useCallback, useEffect, useRef, useState } from 'react';
import type { PracticeSummary, SavePracticeSessionInput } from '@/lib/practiceDb';

export const POMODORO_MINUTES = 25;
export const POMODORO_LONG_MINUTES = 50;
export type PomodoroDurationMinutes = typeof POMODORO_MINUTES | typeof POMODORO_LONG_MINUTES;
const POMODORO_MS = POMODORO_MINUTES * 60 * 1000;
const TICK_MS = 250;

export type PracticeStatus = 'idle' | 'running' | 'paused';

export interface UsePracticeTimerOptions {
  initialSummary?: PracticeSummary;
  onSaveSession?: (session: SavePracticeSessionInput) => Promise<number | void> | number | void;
  onComplete?: () => void;
}

export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function usePracticeTimer(options: UsePracticeTimerOptions = {}) {
  const [status, setStatus] = useState<PracticeStatus>('idle');
  const [durationMinutes, setDurationMinutesState] = useState<PomodoroDurationMinutes>(POMODORO_MINUTES);
  const [remainingMs, setRemainingMs] = useState(POMODORO_MS);
  const [baseSummary, setBaseSummary] = useState<PracticeSummary>(
    options.initialSummary ?? { totalSeconds: 0, totalPomodoros: 0 }
  );
  const [sessionElapsedMs, setSessionElapsedMs] = useState(0);
  const [sessionPomodoros, setSessionPomodoros] = useState(0);
  const [studyTopic, setStudyTopicState] = useState('');

  // Remaining time is tracked as a deadline on the wall clock so background-tab
  // timer throttling and interval drift cannot stretch the pomodoro.
  const durationMinutesRef = useRef<PomodoroDurationMinutes>(POMODORO_MINUTES);
  const remainingRef = useRef(POMODORO_MS);
  const studyTopicRef = useRef('');
  const deadlineRef = useRef<number | null>(null);
  const runStartedAtRef = useRef<number | null>(null);
  const sessionStartedAtRef = useRef<number | null>(null);
  const sessionElapsedBeforeRunRef = useRef(0);
  const sessionPomodorosRef = useRef(0);
  const sessionIdRef = useRef<number | null>(null);

  const onSaveSessionRef = useRef(options.onSaveSession);
  const onCompleteRef = useRef(options.onComplete);

  useEffect(() => {
    onSaveSessionRef.current = options.onSaveSession;
    onCompleteRef.current = options.onComplete;
  }, [options.onSaveSession, options.onComplete]);

  const hydrateSummary = useCallback((summary: PracticeSummary) => {
    setBaseSummary(summary);
  }, []);

  const persistCurrentSession = useCallback(
    async (endedAt: number, totalMs: number, pomodoros: number) => {
      const startedAt = sessionStartedAtRef.current;
      const totalSeconds = Math.floor(totalMs / 1000);
      if (startedAt === null || (totalSeconds <= 0 && pomodoros <= 0)) return;

      const savedId = await onSaveSessionRef.current?.({
        id: sessionIdRef.current,
        startedAt,
        endedAt,
        totalSeconds,
        pomodoros,
        studyTopic: studyTopicRef.current,
      });

      if (typeof savedId === 'number') {
        sessionIdRef.current = savedId;
      }
    },
    []
  );

  useEffect(() => {
    if (status !== 'running') return;

    const now = Date.now();
    const deadline = now + remainingRef.current;
    deadlineRef.current = deadline;
    runStartedAtRef.current = now;
    if (sessionStartedAtRef.current === null) {
      sessionStartedAtRef.current = now;
    }

    let intervalId = 0;

    const check = () => {
      const current = Date.now();
      const left = deadline - current;
      const runElapsed = Math.max(0, current - (runStartedAtRef.current ?? current));
      const totalSessionMs = sessionElapsedBeforeRunRef.current + runElapsed;

      if (left > 0) {
        remainingRef.current = left;
        setRemainingMs(left);
        setSessionElapsedMs(totalSessionMs);
        return;
      }

      clearInterval(intervalId);
      const completedAt = deadline;
      const completedElapsedMs =
        sessionElapsedBeforeRunRef.current + Math.max(0, completedAt - (runStartedAtRef.current ?? completedAt));
      const pomodoroWeight = durationMinutesRef.current === POMODORO_LONG_MINUTES ? 2 : 1;
      const nextPomodoros = sessionPomodorosRef.current + pomodoroWeight;
      const nextDurationMs = durationMinutesRef.current * 60_000;

      deadlineRef.current = null;
      runStartedAtRef.current = null;
      remainingRef.current = nextDurationMs;
      sessionElapsedBeforeRunRef.current = completedElapsedMs;
      sessionPomodorosRef.current = nextPomodoros;

      setRemainingMs(nextDurationMs);
      setSessionElapsedMs(completedElapsedMs);
      setSessionPomodoros(nextPomodoros);
      setStatus('idle');

      onCompleteRef.current?.();
      void persistCurrentSession(completedAt, completedElapsedMs, nextPomodoros);
    };

    intervalId = window.setInterval(check, TICK_MS);

    return () => window.clearInterval(intervalId);
  }, [persistCurrentSession, status]);

  const start = () => {
    if (status === 'running') return;
    setStatus('running');
  };

  const pause = () => {
    if (status !== 'running') return;
    const now = Date.now();
    if (deadlineRef.current !== null) {
      const left = Math.max(0, deadlineRef.current - now);
      remainingRef.current = left;
      setRemainingMs(left);
    }
    if (runStartedAtRef.current !== null) {
      const runElapsed = Math.max(0, now - runStartedAtRef.current);
      const totalSessionMs = sessionElapsedBeforeRunRef.current + runElapsed;
      sessionElapsedBeforeRunRef.current = totalSessionMs;
      setSessionElapsedMs(totalSessionMs);
    }
    deadlineRef.current = null;
    runStartedAtRef.current = null;
    setStatus('paused');
  };

  const reset = () => {
    const now = Date.now();
    const runElapsed =
      status === 'running' && runStartedAtRef.current !== null
        ? Math.max(0, now - runStartedAtRef.current)
        : 0;
    const finalSessionMs = sessionElapsedBeforeRunRef.current + runElapsed;
    const finalSeconds = Math.floor(finalSessionMs / 1000);
    const finalPomodoros = sessionPomodorosRef.current;

    if (finalSeconds > 0 || finalPomodoros > 0) {
      void persistCurrentSession(now, finalSessionMs, finalPomodoros);
      setBaseSummary((prev) => ({
        totalSeconds: prev.totalSeconds + finalSeconds,
        totalPomodoros: prev.totalPomodoros + finalPomodoros,
      }));
    }

    const nextDurationMs = durationMinutesRef.current * 60_000;

    deadlineRef.current = null;
    runStartedAtRef.current = null;
    sessionStartedAtRef.current = null;
    sessionElapsedBeforeRunRef.current = 0;
    sessionPomodorosRef.current = 0;
    sessionIdRef.current = null;
    remainingRef.current = nextDurationMs;

    setRemainingMs(nextDurationMs);
    setSessionElapsedMs(0);
    setSessionPomodoros(0);
    setStatus('idle');
  };

  const setDurationMinutes = useCallback(
    (nextMinutes: PomodoroDurationMinutes) => {
      if (status !== 'idle' || durationMinutesRef.current === nextMinutes) return;
      const nextDurationMs = nextMinutes * 60_000;
      durationMinutesRef.current = nextMinutes;
      remainingRef.current = nextDurationMs;
      setDurationMinutesState(nextMinutes);
      setRemainingMs(nextDurationMs);
    },
    [status]
  );

  const setStudyTopic = useCallback((topic: string) => {
    studyTopicRef.current = topic;
    setStudyTopicState(topic);
  }, []);

  const secondsLeft = Math.ceil(remainingMs / 1000);
  const minutes = Math.floor(secondsLeft / 60);
  const seconds = secondsLeft % 60;
  const totalDurationMs = durationMinutes * 60_000;
  const progress = Math.min(100, Math.max(0, ((totalDurationMs - remainingMs) / totalDurationMs) * 100));
  const totalSeconds = baseSummary.totalSeconds + Math.floor(sessionElapsedMs / 1000);
  const completedPomodoros = baseSummary.totalPomodoros + sessionPomodoros;

  return {
    status,
    durationMinutes,
    minutes,
    seconds,
    progress,
    studyTopic,
    totalSeconds,
    completedPomodoros,
    hydrateSummary,
    setDurationMinutes,
    setStudyTopic,
    start,
    pause,
    reset,
  };
}
