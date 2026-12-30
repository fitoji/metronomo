import { useCallback, useEffect, useRef, useState } from 'react';
import type { MidiEvent } from '@/lib/midi';
import {
  clearMidiReplayBuffer,
  createMidiReplayBuffer,
  DEFAULT_REPLAY_RETENTION_MS,
  recordReplayEvent,
  sliceReplayWindow,
} from '@/lib/midiReplayBuffer';
import { isTauriRuntime } from '@/platform';
import { tauriInvoke } from '@/platform/tauri/ipc';

export interface UseMidiRetrospectiveReplayOptions {
  retentionMs?: number;
  sendFramesFallback?: (frames: number[][]) => boolean;
}

export function useMidiRetrospectiveReplay(
  options: UseMidiRetrospectiveReplayOptions = {}
) {
  const {
    retentionMs = DEFAULT_REPLAY_RETENTION_MS,
    sendFramesFallback,
  } = options;

  const bufferRef = useRef(createMidiReplayBuffer(retentionMs));
  const isReplayingRef = useRef(false);
  const stopTimerRef = useRef<number | null>(null);
  const webTimersRef = useRef<number[]>([]);
  const activeChannelsRef = useRef<number[]>([]);

  const [isReplaying, setIsReplaying] = useState(false);

  const clearTimers = useCallback(() => {
    if (stopTimerRef.current !== null) {
      window.clearTimeout(stopTimerRef.current);
      stopTimerRef.current = null;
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
    setIsReplaying(false);
  }, [clearTimers, sendFramesFallback]);

  const recordEvent = useCallback((event: MidiEvent) => {
    // Pause buffer recording while replaying so playback/playing-along doesn't pollute it
    if (isReplayingRef.current) return;
    recordReplayEvent(bufferRef.current, event);
  }, []);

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
      setIsReplaying(true);

      if (isTauriRuntime()) {
        void tauriInvoke<boolean>('midi_play_sequence', { events }).catch(() => {
          stop();
        });
      } else if (sendFramesFallback) {
        for (const ev of events) {
          const id = window.setTimeout(() => {
            if (!isReplayingRef.current) return;
            sendFramesFallback([ev.data]);
          }, ev.offsetMs);
          webTimersRef.current.push(id);
        }
      } else {
        stop();
        return false;
      }

      stopTimerRef.current = window.setTimeout(() => {
        activeChannelsRef.current = [];
        isReplayingRef.current = false;
        setIsReplaying(false);
      }, durationMs + 100);

      return true;
    },
    [clearTimers, sendFramesFallback, stop]
  );

  const clear = useCallback(() => {
    stop();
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
    recordEvent,
    playLast,
    stop,
    clear,
  };
}
