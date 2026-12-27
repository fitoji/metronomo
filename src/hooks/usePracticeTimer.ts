import { useEffect, useRef, useState } from 'react';

export const POMODORO_MINUTES = 25;
const POMODORO_SECONDS = POMODORO_MINUTES * 60;
const POMODORO_MS = POMODORO_SECONDS * 1000;
const TICK_MS = 250;

export type PracticeStatus = 'idle' | 'running' | 'paused';

export function usePracticeTimer(onComplete?: (startedAt: number, endedAt: number) => void) {
  const [status, setStatus] = useState<PracticeStatus>('idle');
  const [remainingMs, setRemainingMs] = useState(POMODORO_MS);
  const [completedPomodoros, setCompletedPomodoros] = useState(0);

  // Remaining time is tracked as a deadline on the wall clock so background-tab
  // timer throttling and interval drift cannot stretch the pomodoro.
  const remainingRef = useRef(POMODORO_MS);
  const deadlineRef = useRef<number | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (status !== 'running') return;

    const deadline = Date.now() + remainingRef.current;
    deadlineRef.current = deadline;
    let intervalId = 0;

    const check = () => {
      const left = deadline - Date.now();
      if (left > 0) {
        remainingRef.current = left;
        setRemainingMs(left);
        return;
      }

      clearInterval(intervalId);
      deadlineRef.current = null;
      remainingRef.current = POMODORO_MS;
      setRemainingMs(POMODORO_MS);
      setCompletedPomodoros((count) => count + 1);
      setStatus('idle');
      onCompleteRef.current?.(deadline - POMODORO_MS, deadline);
    };

    intervalId = setInterval(check, TICK_MS);

    return () => clearInterval(intervalId);
  }, [status]);

  const start = () => {
    if (status === 'running') return;
    setStatus('running');
  };

  const pause = () => {
    if (status !== 'running') return;
    if (deadlineRef.current !== null) {
      const left = Math.max(0, deadlineRef.current - Date.now());
      remainingRef.current = left;
      setRemainingMs(left);
    }
    setStatus('paused');
  };

  const reset = () => {
    deadlineRef.current = null;
    remainingRef.current = POMODORO_MS;
    setRemainingMs(POMODORO_MS);
    setStatus('idle');
  };

  const secondsLeft = Math.ceil(remainingMs / 1000);
  const minutes = Math.floor(secondsLeft / 60);
  const seconds = secondsLeft % 60;

  return {
    status,
    minutes,
    seconds,
    completedPomodoros,
    start,
    pause,
    reset,
  };
}
