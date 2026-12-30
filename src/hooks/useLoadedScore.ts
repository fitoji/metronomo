import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parseStandardMidiFile } from '@/lib/midiImport';
import type { ScheduledMidiEvent } from '@/lib/midiReplayBuffer';
import { importMusicXmlOrMxl } from '@/lib/musicXmlImport';
import {
  evaluateWaitModeStep,
  summarizeScorePractice,
  type ScorePracticeSummary,
} from '@/lib/scorePracticeEval';
import {
  beatsToMs,
  buildScoreColumns,
  matchesHandFilter,
  msToBeats,
  type LoadedScore,
  type ScoreHandFilter,
  type ScoreNoteResult,
} from '@/lib/scoreTypes';
import type { HandSplitMode } from '@/lib/staffNotation';
import { isTauriRuntime } from '@/platform';
import { tauriInvoke } from '@/platform/tauri/ipc';

export interface UseLoadedScoreOptions {
  handSplitMode?: HandSplitMode;
  sendFramesFallback?: (frames: number[][]) => boolean;
  onVisualEvent?: (data: number[]) => void;
  onPlaybackEnd?: () => void;
  onScoreLoaded?: (score: LoadedScore) => void;
  onLoadError?: (message: string) => void;
}

export type ScorePracticeMode = 'off' | 'wait';

export interface LoadedScoreControls {
  score: LoadedScore | null;
  isLoading: boolean;
  error: string | null;
  handFilter: ScoreHandFilter;
  setHandFilter: (next: ScoreHandFilter) => void;
  practiceMode: ScorePracticeMode;
  setPracticeMode: (next: ScorePracticeMode) => void;
  activeColumnIndex: number;
  setActiveColumnIndex: (idx: number) => void;
  noteResults: ReadonlyMap<string, ScoreNoteResult>;
  practiceSummary: ScorePracticeSummary;
  lastWrongMidi: number | null;
  isAuditioning: boolean;
  playheadBeatsGetterRef: React.RefObject<(() => number | null) | null>;
  loadFile: (file: File) => Promise<boolean>;
  clearScore: () => void;
  resetPractice: () => void;
  handlePracticeNoteOn: (midi: number) => boolean;
  startAudition: (bpm: number) => boolean;
  stopAudition: () => void;
}

function stripExtension(filename: string): string {
  return filename.replace(/\.(mid|midi|musicxml|xml|mxl)$/i, '').trim();
}

export function buildScoreAuditionEvents(
  score: LoadedScore,
  bpm: number,
  handFilter: ScoreHandFilter,
  loopRange: { startMeasure: number; endMeasure: number } | null = null,
  channel0Based = 0
): { events: ScheduledMidiEvent[]; durationMs: number; startBeats: number } {
  const ch = channel0Based & 0x0f;
  const filtered = score.notes.filter((n) => {
    if (!matchesHandFilter(n, handFilter)) return false;
    if (
      loopRange &&
      (n.measure < loopRange.startMeasure || n.measure > loopRange.endMeasure)
    ) {
      return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    return { events: [], durationMs: 0, startBeats: 0 };
  }

  const startBeats = filtered[0].onsetBeats;
  const rawEvents: { offsetMs: number; priority: number; data: number[] }[] = [];
  let maxOffsetMs = 0;

  for (const note of filtered) {
    const onMs = Math.max(0, beatsToMs(note.onsetBeats - startBeats, bpm));
    const offMs = Math.max(
      onMs + 25,
      beatsToMs(note.onsetBeats - startBeats + note.durationBeats, bpm)
    );
    if (offMs > maxOffsetMs) maxOffsetMs = offMs;

    rawEvents.push({
      offsetMs: onMs,
      priority: 2,
      data: [0x90 | ch, note.midi & 0x7f, Math.max(1, Math.min(127, note.velocity))],
    });
    rawEvents.push({
      offsetMs: offMs,
      priority: 1,
      data: [0x80 | ch, note.midi & 0x7f, 0],
    });
  }

  rawEvents.sort((a, b) => a.offsetMs - b.offsetMs || a.priority - b.priority);

  const endMs = maxOffsetMs + 60;
  const events: ScheduledMidiEvent[] = rawEvents.map((e) => ({
    offsetMs: e.offsetMs,
    data: e.data,
  }));
  events.push({ offsetMs: endMs, data: [0xb0 | ch, 64, 0] });
  events.push({ offsetMs: endMs, data: [0xb0 | ch, 123, 0] });

  return { events, durationMs: endMs, startBeats };
}

export function useLoadedScore(
  options: UseLoadedScoreOptions = {}
): LoadedScoreControls & { isAuditioningRef: React.RefObject<boolean> } {
  const {
    handSplitMode = 'E4',
    sendFramesFallback,
    onVisualEvent,
    onPlaybackEnd,
    onScoreLoaded,
    onLoadError,
  } = options;

  const [score, setScore] = useState<LoadedScore | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [handFilter, setHandFilterState] = useState<ScoreHandFilter>('both');
  const [practiceMode, setPracticeModeState] = useState<ScorePracticeMode>('off');
  const [activeColumnIndex, setActiveColumnIndexState] = useState<number>(0);
  const [noteResults, setNoteResults] = useState<Map<string, ScoreNoteResult>>(
    () => new Map()
  );
  const [wrongCount, setWrongCount] = useState(0);
  const [lastWrongMidi, setLastWrongMidi] = useState<number | null>(null);
  const [isAuditioning, setIsAuditioning] = useState(false);

  const isAuditioningRef = useRef(false);
  const matchedAttackIdsRef = useRef<Set<string>>(new Set());
  const wrongTimerRef = useRef<number | null>(null);
  const practiceModeRef = useRef<ScorePracticeMode>(practiceMode);
  const activeColRef = useRef(activeColumnIndex);

  const columns = useMemo(
    () => (score ? buildScoreColumns(score.notes, handFilter) : []),
    [score, handFilter]
  );
  const columnsRef = useRef(columns);

  const totalExpected = useMemo(
    () => columns.reduce((sum, col) => sum + col.attackNotes.length, 0),
    [columns]
  );

  const practiceSummary = useMemo(
    () => summarizeScorePractice(noteResults, wrongCount, totalExpected),
    [noteResults, wrongCount, totalExpected]
  );

  useEffect(() => {
    practiceModeRef.current = practiceMode;
    activeColRef.current = activeColumnIndex;
    columnsRef.current = columns;
  });
  const timersRef = useRef<number[]>([]);
  const stopTimerRef = useRef<number | null>(null);
  const auditionOriginRef = useRef<{
    startedPerfMs: number;
    startBeats: number;
    bpm: number;
  } | null>(null);

  const onVisualEventRef = useRef(onVisualEvent);
  const onPlaybackEndRef = useRef(onPlaybackEnd);
  const onScoreLoadedRef = useRef(onScoreLoaded);
  const onLoadErrorRef = useRef(onLoadError);

  useEffect(() => {
    onVisualEventRef.current = onVisualEvent;
    onPlaybackEndRef.current = onPlaybackEnd;
    onScoreLoadedRef.current = onScoreLoaded;
    onLoadErrorRef.current = onLoadError;
  });

  const playheadBeatsGetterRef = useRef<(() => number | null) | null>(() => {
    const origin = auditionOriginRef.current;
    if (!origin || !isAuditioningRef.current) return null;
    const elapsedMs = Math.max(0, performance.now() - origin.startedPerfMs);
    return origin.startBeats + msToBeats(elapsedMs, origin.bpm);
  });

  const clearTimers = useCallback(() => {
    if (stopTimerRef.current !== null) {
      window.clearTimeout(stopTimerRef.current);
      stopTimerRef.current = null;
    }
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const stopAudition = useCallback(() => {
    clearTimers();
    if (isTauriRuntime()) {
      void tauriInvoke<boolean>('midi_stop_sequence').catch(() => false);
    } else if (sendFramesFallback) {
      sendFramesFallback([
        [0xb0, 64, 0],
        [0xb0, 123, 0],
      ]);
    }
    auditionOriginRef.current = null;
    if (isAuditioningRef.current) {
      isAuditioningRef.current = false;
      setIsAuditioning(false);
      onPlaybackEndRef.current?.();
    }
  }, [clearTimers, sendFramesFallback]);

  const setActiveColumnIndex = useCallback((idx: number) => {
    matchedAttackIdsRef.current = new Set();
    setActiveColumnIndexState(idx);
  }, []);

  const resetPractice = useCallback(() => {
    matchedAttackIdsRef.current = new Set();
    setActiveColumnIndexState(0);
    setNoteResults(new Map());
    setWrongCount(0);
    setLastWrongMidi(null);
  }, []);

  const setPracticeMode = useCallback(
    (next: ScorePracticeMode) => {
      if (next !== 'off') {
        stopAudition();
      }
      setPracticeModeState(next);
      if (next === 'wait') {
        resetPractice();
      }
    },
    [resetPractice, stopAudition]
  );

  const setHandFilter = useCallback(
    (next: ScoreHandFilter) => {
      stopAudition();
      setHandFilterState(next);
      resetPractice();
    },
    [resetPractice, stopAudition]
  );

  const handlePracticeNoteOn = useCallback((noteMidi: number): boolean => {
    if (practiceModeRef.current !== 'wait' || isAuditioningRef.current) {
      return false;
    }
    const cols = columnsRef.current;
    const colIdx = activeColRef.current;
    const column = cols[colIdx];
    if (!column) return false;

    const step = evaluateWaitModeStep(column, matchedAttackIdsRef.current, noteMidi);
    matchedAttackIdsRef.current = step.nextMatchedIds;

    if (step.outcome === 'hit' && step.matchedNoteId) {
      const matchedId = step.matchedNoteId;
      setNoteResults((prev) => {
        const next = new Map(prev);
        next.set(matchedId, { status: 'hit' });
        return next;
      });
      setLastWrongMidi(null);
      if (step.advance) {
        matchedAttackIdsRef.current = new Set();
        if (colIdx + 1 < cols.length) {
          setActiveColumnIndexState(colIdx + 1);
        } else {
          // Completed the whole score in Wait Mode
          setPracticeModeState('off');
          onPlaybackEndRef.current?.();
        }
      }
      return true;
    }

    if (step.outcome === 'wrong') {
      setWrongCount((c) => c + 1);
      setLastWrongMidi(noteMidi);
      if (wrongTimerRef.current !== null) {
        window.clearTimeout(wrongTimerRef.current);
      }
      wrongTimerRef.current = window.setTimeout(() => {
        setLastWrongMidi(null);
        wrongTimerRef.current = null;
      }, 650);
      return true;
    }

    return true;
  }, []);

  const loadFile = useCallback(
    async (file: File): Promise<boolean> => {
      stopAudition();
      setIsLoading(true);
      setError(null);
      try {
        const buffer = await file.arrayBuffer();
        const fallbackTitle = stripExtension(file.name) || 'Partitura';
        const lower = file.name.toLowerCase();

        let parsed: LoadedScore;
        if (lower.endsWith('.mid') || lower.endsWith('.midi')) {
          parsed = parseStandardMidiFile(buffer, {
            title: fallbackTitle,
            handSplitMode,
          });
        } else {
          parsed = await importMusicXmlOrMxl(buffer, {
            title: undefined,
            handSplitMode,
          });
          if (
            parsed.title === 'Partitura MusicXML' &&
            fallbackTitle
          ) {
            parsed = { ...parsed, title: fallbackTitle };
          }
        }

        setScore(parsed);
        setHandFilterState('both');
        setPracticeModeState('off');
        resetPractice();
        onScoreLoadedRef.current?.(parsed);
        return true;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'No se pudo leer el archivo de partitura.';
        setError(message);
        onLoadErrorRef.current?.(message);
        return false;
      } finally {
        setIsLoading(false);
      }
    },
    [handSplitMode, stopAudition]
  );

  const clearScore = useCallback(() => {
    stopAudition();
    setScore(null);
    setError(null);
    setPracticeModeState('off');
    resetPractice();
  }, [resetPractice, stopAudition]);

  const startAudition = useCallback(
    (bpm: number): boolean => {
      if (!score) return false;
      const { events, durationMs, startBeats } = buildScoreAuditionEvents(
        score,
        bpm,
        handFilter
      );
      if (events.length === 0) return false;

      clearTimers();
      setPracticeModeState('off');
      isAuditioningRef.current = true;
      auditionOriginRef.current = {
        startedPerfMs: performance.now(),
        startBeats,
        bpm,
      };
      setIsAuditioning(true);

      if (isTauriRuntime()) {
        void tauriInvoke<boolean>('midi_play_sequence', { events }).catch(() => {
          stopAudition();
        });
        for (const ev of events) {
          const id = window.setTimeout(() => {
            if (!isAuditioningRef.current) return;
            onVisualEventRef.current?.(ev.data);
          }, ev.offsetMs);
          timersRef.current.push(id);
        }
      } else {
        for (const ev of events) {
          const id = window.setTimeout(() => {
            if (!isAuditioningRef.current) return;
            sendFramesFallback?.([ev.data]);
            onVisualEventRef.current?.(ev.data);
          }, ev.offsetMs);
          timersRef.current.push(id);
        }
      }

      stopTimerRef.current = window.setTimeout(() => {
        auditionOriginRef.current = null;
        isAuditioningRef.current = false;
        setIsAuditioning(false);
        onPlaybackEndRef.current?.();
      }, durationMs + 80);

      return true;
    },
    [clearTimers, handFilter, score, sendFramesFallback, stopAudition]
  );

  useEffect(() => {
    return () => {
      if (wrongTimerRef.current !== null) {
        window.clearTimeout(wrongTimerRef.current);
      }
      clearTimers();
    };
  }, [clearTimers]);

  return {
    score,
    isLoading,
    error,
    handFilter,
    setHandFilter,
    practiceMode,
    setPracticeMode,
    activeColumnIndex,
    setActiveColumnIndex,
    noteResults,
    practiceSummary,
    lastWrongMidi,
    isAuditioning,
    isAuditioningRef,
    playheadBeatsGetterRef,
    loadFile,
    clearScore,
    resetPractice,
    handlePracticeNoteOn,
    startAudition,
    stopAudition,
  };
}
