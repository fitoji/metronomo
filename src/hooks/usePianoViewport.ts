import { useCallback, useEffect, useRef, useState } from 'react';
import {
  clampPianoWindowStart,
  computeAutoFollowWindowStart,
  readStoredPianoAutoFollow,
  readStoredPianoKeySpan,
  readStoredPianoWindowStart,
  writeStoredPianoAutoFollow,
  writeStoredPianoKeySpan,
  writeStoredPianoWindowStart,
  type PianoKeySpan,
} from '@/lib/pianoViewport';

const MANUAL_PAUSE_MS = 3000;

export interface UsePianoViewportOptions {
  pressedNotes: number[];
  lastNoteOn: number | null;
}

export interface UsePianoViewportResult {
  keySpan: PianoKeySpan;
  autoFollow: boolean;
  windowStart: number;
  endNote: number;
  setKeySpan: (nextSpan: PianoKeySpan) => void;
  setAutoFollow: (nextEnabled: boolean) => void;
  setManualWindowStart: (nextStart: number) => void;
}

export function usePianoViewport({
  pressedNotes,
  lastNoteOn,
}: UsePianoViewportOptions): UsePianoViewportResult {
  const [keySpan, setKeySpanState] = useState<PianoKeySpan>(() => readStoredPianoKeySpan());
  const [autoFollow, setAutoFollowState] = useState<boolean>(() => readStoredPianoAutoFollow());
  const [windowStart, setWindowStart] = useState<number>(() =>
    readStoredPianoWindowStart(readStoredPianoKeySpan())
  );
  const lastAutoJumpRef = useRef<number | null>(null);
  const manualPauseUntilRef = useRef<number>(0);

  const setKeySpan = useCallback(
    (nextSpan: PianoKeySpan) => {
      setKeySpanState(nextSpan);
      writeStoredPianoKeySpan(nextSpan);
      setWindowStart((prev) => {
        const clamped = clampPianoWindowStart(prev, nextSpan);
        writeStoredPianoWindowStart(clamped);
        return clamped;
      });
    },
    []
  );

  const setAutoFollow = useCallback((nextEnabled: boolean) => {
    setAutoFollowState(nextEnabled);
    writeStoredPianoAutoFollow(nextEnabled);
    manualPauseUntilRef.current = 0;
  }, []);

  const setManualWindowStart = useCallback(
    (nextStart: number) => {
      const clamped = clampPianoWindowStart(nextStart, keySpan);
      setWindowStart(clamped);
      writeStoredPianoWindowStart(clamped);
      manualPauseUntilRef.current = Date.now() + MANUAL_PAUSE_MS;
    },
    [keySpan]
  );

  const pressedKey = pressedNotes.join(',');
  useEffect(() => {
    if (!autoFollow || keySpan === 88 || pressedNotes.length === 0) return;
    const now = Date.now();
    if (now < manualPauseUntilRef.current) return;
    const result = computeAutoFollowWindowStart({
      currentStart: windowStart,
      span: keySpan,
      pressedNotes,
      lastNoteOn,
      nowMs: now,
      lastJumpMs: lastAutoJumpRef.current,
    });
    if (result.jumped) {
      lastAutoJumpRef.current = now;
      setWindowStart(result.start);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pressedKey, lastNoteOn, autoFollow, keySpan]);

  return {
    keySpan,
    autoFollow,
    windowStart,
    endNote: windowStart + keySpan - 1,
    setKeySpan,
    setAutoFollow,
    setManualWindowStart,
  };
}
