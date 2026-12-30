import type { MidiEvent } from '@/lib/midi';
import type { RhythmEvaluation } from '@/lib/rhythmEval';

export const DEFAULT_REPLAY_RETENTION_MS = 60_000;

export interface ReplayBufferEntry {
  timestampMs: number;
  channel: number;
  data: [number, number, number];
  kind: 'noteon' | 'noteoff' | 'sustain';
  cc64Value?: number;
  rhythm?: RhythmEvaluation;
}

export interface ScheduledMidiEvent {
  offsetMs: number;
  data: number[];
  rhythm?: RhythmEvaluation;
}

export interface MidiReplayBuffer {
  retentionMs: number;
  entries: ReplayBufferEntry[];
}

export function createMidiReplayBuffer(
  retentionMs = DEFAULT_REPLAY_RETENTION_MS
): MidiReplayBuffer {
  return {
    retentionMs,
    entries: [],
  };
}

export function recordReplayEvent(
  buffer: MidiReplayBuffer,
  event: MidiEvent,
  rhythm?: RhythmEvaluation | null
): void {
  const ch = event.channel & 0x0f;
  let entry: ReplayBufferEntry | null = null;

  if (event.type === 'noteon') {
    entry = {
      timestampMs: event.timestamp,
      channel: ch,
      data: [0x90 | ch, event.note & 0x7f, event.velocity & 0x7f],
      kind: 'noteon',
      ...(rhythm ? { rhythm } : {}),
    };
  } else if (event.type === 'noteoff') {
    const vel = typeof event.velocity === 'number' ? event.velocity & 0x7f : 0;
    entry = {
      timestampMs: event.timestamp,
      channel: ch,
      data: [0x80 | ch, event.note & 0x7f, vel],
      kind: 'noteoff',
    };
  } else if (event.type === 'sustain') {
    const val = event.value & 0x7f;
    entry = {
      timestampMs: event.timestamp,
      channel: ch,
      data: [0xb0 | ch, 64, val],
      kind: 'sustain',
      cc64Value: val,
    };
  }

  if (!entry) return;

  buffer.entries.push(entry);
  const cutoff = event.timestamp - buffer.retentionMs * 1.25;
  while (buffer.entries.length > 0 && buffer.entries[0].timestampMs < cutoff) {
    buffer.entries.shift();
  }
}

export function clearMidiReplayBuffer(buffer: MidiReplayBuffer): void {
  buffer.entries.length = 0;
}

/**
 * Slices the last `windowMs` from the rolling buffer, preserving each event's
 * original MIDI channel (typically channel 1 on FP-30X rather than output ch 4).
 *
 * Applies "Chase Events" for CC64 (adapted from fp30x_studio/slicekit.py):
 * if sustain was active before the window start, injects its last value at t = 0.
 * Appends All Notes Off + CC64 = 0 at the end so no notes hang.
 */
export function sliceReplayWindow(
  buffer: MidiReplayBuffer,
  windowMs: number,
  referenceNowMs?: number
): { events: ScheduledMidiEvent[]; channels: number[]; durationMs: number } {
  if (buffer.entries.length === 0) {
    return { events: [], channels: [], durationMs: 0 };
  }

  const latestMs =
    referenceNowMs ?? buffer.entries[buffer.entries.length - 1].timestampMs;
  const startMs = latestMs - Math.max(100, windowMs);

  // Track last known CC64 value per channel prior to `startMs` (Chase Events).
  const chasedCc64 = new Map<number, number>();
  const inWindow: ReplayBufferEntry[] = [];

  for (const entry of buffer.entries) {
    if (entry.timestampMs < startMs) {
      if (entry.kind === 'sustain' && typeof entry.cc64Value === 'number') {
        chasedCc64.set(entry.channel, entry.cc64Value);
      }
      continue;
    }
    inWindow.push(entry);
  }

  if (inWindow.length === 0) {
    return { events: [], channels: [], durationMs: 0 };
  }

  const originMs = inWindow[0].timestampMs;
  const channelSet = new Set<number>();
  const events: ScheduledMidiEvent[] = [];

  // Chase active sustain pedal state into t = 0
  for (const entry of inWindow) {
    channelSet.add(entry.channel);
  }
  for (const [ch, val] of chasedCc64.entries()) {
    if (val >= 64 && channelSet.has(ch)) {
      events.push({ offsetMs: 0, data: [0xb0 | ch, 64, val] });
    }
  }

  let lastOffsetMs = 0;
  for (const entry of inWindow) {
    const offsetMs = Math.max(0, entry.timestampMs - originMs);
    lastOffsetMs = offsetMs;
    events.push({
      offsetMs,
      data: [...entry.data],
      ...(entry.rhythm ? { rhythm: entry.rhythm } : {}),
    });
  }

  const endOffsetMs = lastOffsetMs + 50;
  const channels = Array.from(channelSet).sort((a, b) => a - b);
  for (const ch of channels) {
    events.push({ offsetMs: endOffsetMs, data: [0xb0 | ch, 64, 0] });
    events.push({ offsetMs: endOffsetMs, data: [0xb0 | ch, 123, 0] });
  }

  return {
    events,
    channels,
    durationMs: endOffsetMs,
  };
}

export interface ReplayScoreNote {
  onsetMs: number;
  durationMs: number;
  midi: number;
  velocity: number;
}

/**
 * Pairs noteon/noteoff events from a replay slice into clean note intervals
 * starting at offsetMs = 0, suitable for rendering a scrollable score strip.
 */
export function getReplayScoreNotes(
  events: readonly ScheduledMidiEvent[]
): ReplayScoreNote[] {
  const held = new Map<number, { onsetMs: number; velocity: number }>();
  const notes: ReplayScoreNote[] = [];

  for (const ev of events) {
    if (ev.data.length < 3) continue;
    const cmd = ev.data[0] & 0xf0;
    const midi = ev.data[1] & 0x7f;
    const vel = ev.data[2] & 0x7f;

    if (cmd === 0x90 && vel > 0) {
      const prev = held.get(midi);
      if (prev) {
        notes.push({
          onsetMs: prev.onsetMs,
          durationMs: Math.max(40, ev.offsetMs - prev.onsetMs),
          midi,
          velocity: prev.velocity,
        });
      }
      held.set(midi, { onsetMs: ev.offsetMs, velocity: vel });
    } else if (cmd === 0x80 || (cmd === 0x90 && vel === 0)) {
      const open = held.get(midi);
      if (!open) continue;
      held.delete(midi);
      notes.push({
        onsetMs: open.onsetMs,
        durationMs: Math.max(40, ev.offsetMs - open.onsetMs),
        midi,
        velocity: open.velocity,
      });
    }
  }

  return notes.sort((a, b) => a.onsetMs - b.onsetMs || a.midi - b.midi);
}
