import { useCallback, useRef, useState } from 'react';
import type { MidiEvent } from '@/lib/midi';
import {
  summarizeMidiDynamics,
  type MidiDynamicsSummary,
} from '@/lib/midiDynamics';
import {
  buildStumbleThresholdsForTempo,
  detectStumbles,
  type NoteInterval,
  type StumbleSummary,
} from '@/lib/stumbles';

const MAX_RETAINED_INTERVALS = 400;

export function useMidiStumbles() {
  const heldRef = useRef<Map<number, { onsetMs: number; velocity: number }>>(
    new Map()
  );
  const intervalsRef = useRef<NoteInterval[]>([]);

  const [stumbles, setStumbles] = useState<StumbleSummary>(() =>
    detectStumbles([])
  );
  const [dynamics, setDynamics] = useState<MidiDynamicsSummary>(() =>
    summarizeMidiDynamics([])
  );

  const recompute = useCallback((bpm?: number | null, subdivisions = 1) => {
    const thresholds = buildStumbleThresholdsForTempo(bpm, subdivisions);
    setStumbles(detectStumbles(intervalsRef.current, thresholds));
    setDynamics(summarizeMidiDynamics(intervalsRef.current));
  }, []);

  const recordMidiEvent = useCallback(
    (event: MidiEvent, bpm?: number | null, subdivisions = 1) => {
      if (event.type === 'noteon') {
        // Close legato re-strike on same key at the new onset (fp30x-studio invariant)
        const existing = heldRef.current.get(event.note);
        if (existing) {
          intervalsRef.current.push({
            note: event.note,
            onsetMs: existing.onsetMs,
            releaseMs: Math.max(existing.onsetMs, event.timestamp),
            velocity: existing.velocity,
          });
        }
        heldRef.current.set(event.note, {
          onsetMs: event.timestamp,
          velocity: event.velocity,
        });
        return;
      }

      if (event.type === 'noteoff') {
        const open = heldRef.current.get(event.note);
        if (!open) return;
        heldRef.current.delete(event.note);
        intervalsRef.current.push({
          note: event.note,
          onsetMs: open.onsetMs,
          releaseMs: Math.max(open.onsetMs, event.timestamp),
          velocity: open.velocity,
          ...(typeof event.velocity === 'number'
            ? { releaseVelocity: event.velocity }
            : {}),
        });
        if (intervalsRef.current.length > MAX_RETAINED_INTERVALS) {
          intervalsRef.current.splice(
            0,
            intervalsRef.current.length - MAX_RETAINED_INTERVALS
          );
        }
        recompute(bpm, subdivisions);
      }
    },
    [recompute]
  );

  const reset = useCallback(() => {
    heldRef.current.clear();
    intervalsRef.current = [];
    recompute();
  }, [recompute]);

  return {
    stumbles,
    dynamics,
    recordMidiEvent,
    reset,
  };
}
