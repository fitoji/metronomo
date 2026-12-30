import { useCallback, useEffect, useRef, useState } from 'react';
import type { MidiEvent } from '@/lib/midi';
import type { RhythmEvaluation } from '@/lib/rhythmEval';
import {
  clearMidiReplayBuffer,
  createMidiReplayBuffer,
  DEFAULT_REPLAY_RETENTION_MS,
  getReplayScoreNotes,
  recordReplayEvent,
  sliceReplayWindow,
  type ReplayScoreNote,
} from '@/lib/midiReplayBuffer';
import { isTauriRuntime } from '@/platform';
import { tauriInvoke } from '@/platform/tauri/ipc';

export interface UseMidiRetrospectiveReplayOptions {
  retentionMs?: number;
  sendFramesFallback?: (frames: number[][]) => boolean;
  onPlaybackStart?: () => void;
  onVisualEvent?: (data: number[], rhythm?: RhythmEvaluation) => void;
  onPlaybackEnd?: () => void;
}

export function useMidiRetrospectiveReplay(
  options: UseMidiRetrospectiveReplayOptions = {}
) {
  const {
    retentionMs = DEFAULT_REPLAY_RETENTION_MS,
    sendFramesFallback,
    onPlaybackStart,
    onVisualEvent,
    onPlaybackEnd,
  } = options;

  const bufferRef = useRef(createMidiReplayBuffer(retentionMs));
  const isReplayingRef = useRef(false);
  const stopTimerRef = useRef<number | null>(null);
  const webTimersRef = useRef<number[]>([]);
  const activeChannelsRef = useRef<number[]>([]);
  const onPlaybackStartRef = useRef(onPlaybackStart);
  const onVisualEventRef = useRef(onVisualEvent);
  const onPlaybackEndRef = useRef(onPlaybackEnd);

  useEffect(() => {
    onPlaybackStartRef.current = onPlaybackStart;
    onVisualEventRef.current = onVisualEvent;
    onPlaybackEndRef.current = onPlaybackEnd;
  });

  const [isReplaying, setIsReplaying] = useState(false);
  const [replayNotes, setReplayNotes] = useState<ReplayScoreNote[]>([]);
  const [replayOffsetMs, setReplayOffsetMs] = useState<number | null>(null);
  const replayStartPerfRef = useRef<number | null>(null);
  const replayRafRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (stopTimerRef.current !== null) {
      window.clearTimeout(stopTimerRef.current);
      stopTimerRef.current = null;
    }
    if (replayRafRef.current !== null) {
      window.cancelAnimationFrame(replayRafRef.current);
      replayRafRef.current = null;
    }
    for (const id of webTimersRef.current) {
      window.clearTimeout(id);
    }
    webTimersRef.current = [];
  }, []);

  const stop = useCallback(() => {
    clearTimers();
    if (isTauriRuntime()) {
      void tauriInvoke<boolean>('midi_stop_sequence').catch(() => false);
    } else if (sendFramesFallback && activeChannelsRef.current.length > 0) {
      const cleanup: number[][] = [];
      for (const ch of activeChannelsRef.current) {
        const c = ch & 0x0f;
        cleanup.push([0xb0 | c, 64, 0], [0xb0 | c, 123, 0]);
      }
      sendFramesFallback(cleanup);
    }
    activeChannelsRef.current = [];
    isReplayingRef.current = false;
    replayStartPerfRef.current = null;
    setReplayOffsetMs(null);
    setIsReplaying(false);
    onPlaybackEndRef.current?.();
  }, [clearTimers, sendFramesFallback]);

  const recordEvent = useCallback(
    (event: MidiEvent, rhythm?: RhythmEvaluation | null) => {
      // Pause buffer recording while replaying so playback/playing-along doesn't pollute it
      if (isReplayingRef.current) return;
      recordReplayEvent(bufferRef.current, event, rhythm);
    },
    []
  );

  const playLast = useCallback(
    (windowMs = 30_000): boolean => {
      const { events, channels, durationMs } = sliceReplayWindow(
        bufferRef.current,
        windowMs
      );
      if (events.length === 0) return false;

      clearTimers();
      activeChannelsRef.current = channels;
      isReplayingRef.current = true;
      setReplayNotes(getReplayScoreNotes(events));
      replayStartPerfRef.current = performance.now();
      setReplayOffsetMs(0);
      setIsReplaying(true);
      onPlaybackStartRef.current?.();

      const tickOffset = () => {
        if (!isReplayingRef.current || replayStartPerfRef.current === null) return;
        setReplayOffsetMs(performance.now() - replayStartPerfRef.current);
        replayRafRef.current = window.requestAnimationFrame(tickOffset);
      };
      replayRafRef.current = window.requestAnimationFrame(tickOffset);

      if (isTauriRuntime()) {
        void tauriInvoke<boolean>('midi_play_sequence', { events }).catch(() => {
          stop();
        });
        for (const ev of events) {
          const id = window.setTimeout(() => {
            if (!isReplayingRef.current) return;
            onVisualEventRef.current?.(ev.data, ev.rhythm);
          }, ev.offsetMs);
          webTimersRef.current.push(id);
        }
      } else if (sendFramesFallback) {
        for (const ev of events) {
          const id = window.setTimeout(() => {
            if (!isReplayingRef.current) return;
            sendFramesFallback([ev.data]);
            onVisualEventRef.current?.(ev.data, ev.rhythm);
          }, ev.offsetMs);
          webTimersRef.current.push(id);
        }
      } else {
        stop();
        return false;
      }

      stopTimerRef.current = window.setTimeout(() => {
        if (replayRafRef.current !== null) {
          window.cancelAnimationFrame(replayRafRef.current);
          replayRafRef.current = null;
        }
        activeChannelsRef.current = [];
        isReplayingRef.current = false;
        replayStartPerfRef.current = null;
        setReplayOffsetMs(null);
        setIsReplaying(false);
        onPlaybackEndRef.current?.();
      }, durationMs + 100);

      return true;
    },
    [clearTimers, sendFramesFallback, stop]
  );

  const clear = useCallback(() => {
    stop();
    setReplayNotes([]);
    clearMidiReplayBuffer(bufferRef.current);
  }, [stop]);

  useEffect(() => {
    return () => {
      clearTimers();
    };
  }, [clearTimers]);

  return {
    isReplaying,
    isReplayingRef,
    replayNotes,
    replayOffsetMs,
    recordEvent,
    playLast,
    stop,
    clear,
  };
}
