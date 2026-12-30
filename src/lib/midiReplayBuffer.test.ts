import { describe, expect, test } from 'vitest';
import {
  clearMidiReplayBuffer,
  createMidiReplayBuffer,
  recordReplayEvent,
  sliceReplayWindow,
} from '@/lib/midiReplayBuffer';

describe('midiReplayBuffer', () => {
  test('chases prior CC64 sustain state into the clipped window and preserves channel 1', () => {
    const buffer = createMidiReplayBuffer(60_000);
    // Pedal pressed before window
    recordReplayEvent(buffer, {
      type: 'sustain',
      channel: 0,
      pressed: true,
      value: 127,
      timestamp: 1000,
    });
    // Notes inside the last 5 s window
    recordReplayEvent(buffer, {
      type: 'noteon',
      channel: 0,
      note: 60,
      velocity: 88,
      timestamp: 12_000,
    });
    recordReplayEvent(buffer, {
      type: 'noteoff',
      channel: 0,
      note: 60,
      velocity: 40,
      timestamp: 12_500,
    });

    const sliced = sliceReplayWindow(buffer, 5000, 13_000);
    expect(sliced.channels).toEqual([0]);
    // First event should be chased CC64 = 127 on channel 0 at offset 0
    expect(sliced.events[0]).toEqual({ offsetMs: 0, data: [0xb0, 64, 127] });
    // Followed by note on / note off preserving original channel 0
    expect(sliced.events[1]).toEqual({ offsetMs: 0, data: [0x90, 60, 88] });
    expect(sliced.events[2]).toEqual({ offsetMs: 500, data: [0x80, 60, 40] });
    // Ends with pedal release + All Notes Off
    expect(sliced.events[sliced.events.length - 2].data).toEqual([0xb0, 64, 0]);
    expect(sliced.events[sliced.events.length - 1].data).toEqual([0xb0, 123, 0]);

    clearMidiReplayBuffer(buffer);
    expect(buffer.entries).toHaveLength(0);
  });
});
