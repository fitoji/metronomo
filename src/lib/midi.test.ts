import { describe, expect, test } from 'vitest';
import {
  applyMidiEvent,
  createEmptyMidiKeyboardState,
  isBlackKey,
  midiNumberToNoteName,
  parseMidiMessage,
} from '@/lib/midi';

describe('parseMidiMessage', () => {
  test('parses Note On with velocity > 0', () => {
    expect(parseMidiMessage(new Uint8Array([0x90, 60, 100]), 123.4)).toEqual({
      type: 'noteon',
      channel: 0,
      note: 60,
      velocity: 100,
      timestamp: 123.4,
    });
  });

  test('treats Note On with velocity 0 as Note Off', () => {
    expect(parseMidiMessage(new Uint8Array([0x92, 64, 0]), 200)).toEqual({
      type: 'noteoff',
      channel: 2,
      note: 64,
      timestamp: 200,
    });
  });

  test('parses explicit Note Off (0x80) with release velocity', () => {
    expect(parseMidiMessage(new Uint8Array([0x81, 67, 40]), 300)).toEqual({
      type: 'noteoff',
      channel: 1,
      note: 67,
      velocity: 40,
      timestamp: 300,
    });
  });

  test('parses sostenuto (CC 66) and soft pedal (CC 67)', () => {
    expect(parseMidiMessage(new Uint8Array([0xb0, 66, 127]), 30)).toEqual({
      type: 'sostenuto',
      channel: 0,
      pressed: true,
      value: 127,
      timestamp: 30,
    });
    expect(parseMidiMessage(new Uint8Array([0xb0, 67, 0]), 31)).toEqual({
      type: 'softpedal',
      channel: 0,
      pressed: false,
      value: 0,
      timestamp: 31,
    });
  });

  test('parses sustain pedal CC 64 on and off', () => {
    expect(parseMidiMessage(new Uint8Array([0xb0, 64, 127]), 10)).toEqual({
      type: 'sustain',
      channel: 0,
      pressed: true,
      value: 127,
      timestamp: 10,
    });
    expect(parseMidiMessage(new Uint8Array([0xb0, 64, 0]), 20)).toEqual({
      type: 'sustain',
      channel: 0,
      pressed: false,
      value: 0,
      timestamp: 20,
    });
  });

  test('parses Bank Select (CC 0, CC 32) and Program Change (0xC0)', () => {
    expect(parseMidiMessage(new Uint8Array([0xb0, 0, 0]), 50)).toEqual({
      type: 'bankselect',
      channel: 0,
      bank: 'msb',
      value: 0,
      timestamp: 50,
    });
    expect(parseMidiMessage(new Uint8Array([0xb0, 32, 68]), 51)).toEqual({
      type: 'bankselect',
      channel: 0,
      bank: 'lsb',
      value: 68,
      timestamp: 51,
    });
    expect(parseMidiMessage(new Uint8Array([0xc0, 4]), 52)).toEqual({
      type: 'programchange',
      channel: 0,
      program: 5,
      timestamp: 52,
    });
  });

  test('ignores system realtime, other CCs, and malformed data', () => {
    expect(parseMidiMessage(new Uint8Array([0xf8]))).toBeNull();
    expect(parseMidiMessage(new Uint8Array([0xb0, 7, 100]))).toBeNull();
    expect(parseMidiMessage(new Uint8Array([0x90, 60]))).toBeNull();
    expect(parseMidiMessage(null)).toBeNull();
  });
});

describe('midiNumberToNoteName and isBlackKey', () => {
  test('formats standard MIDI note numbers', () => {
    expect(midiNumberToNoteName(21)).toBe('A0');
    expect(midiNumberToNoteName(60)).toBe('C4');
    expect(midiNumberToNoteName(61)).toBe('C#4');
    expect(midiNumberToNoteName(69)).toBe('A4');
    expect(midiNumberToNoteName(108)).toBe('C8');
  });

  test('identifies black keys accurately', () => {
    expect(isBlackKey(60)).toBe(false);
    expect(isBlackKey(61)).toBe(true);
    expect(isBlackKey(64)).toBe(false);
    expect(isBlackKey(66)).toBe(true);
  });
});

describe('applyMidiEvent', () => {
  test('tracks pressed notes and sustain pedal lifecycle', () => {
    let state = createEmptyMidiKeyboardState();
    state = applyMidiEvent(state, {
      type: 'sustain',
      channel: 0,
      pressed: true,
      value: 127,
      timestamp: 10,
    });
    state = applyMidiEvent(state, {
      type: 'noteon',
      channel: 0,
      note: 60,
      velocity: 90,
      timestamp: 20,
    });
    expect(state.pressedNotes).toEqual({ 60: 90 });
    expect(state.lastNote).toEqual({ note: 60, velocity: 90 });

    state = applyMidiEvent(state, {
      type: 'noteoff',
      channel: 0,
      note: 60,
      timestamp: 30,
    });
    expect(state.pressedNotes).toEqual({});
    expect(state.sustainedNotes).toEqual([60]);

    state = applyMidiEvent(state, {
      type: 'sustain',
      channel: 0,
      pressed: false,
      value: 0,
      timestamp: 40,
    });
    expect(state.sustainPedal).toBe(false);
    expect(state.sustainedNotes).toEqual([]);
  });

  test('tracks sostenuto pedal holding only notes pressed when engaged', () => {
    let state = createEmptyMidiKeyboardState();
    state = applyMidiEvent(state, { type: 'noteon', channel: 0, note: 48, velocity: 80, timestamp: 1 });
    state = applyMidiEvent(state, { type: 'sostenuto', channel: 0, pressed: true, value: 127, timestamp: 2 });
    state = applyMidiEvent(state, { type: 'noteon', channel: 0, note: 60, velocity: 80, timestamp: 3 });
    state = applyMidiEvent(state, { type: 'noteoff', channel: 0, note: 48, timestamp: 4 });
    state = applyMidiEvent(state, { type: 'noteoff', channel: 0, note: 60, timestamp: 5 });
    expect(state.sustainedNotes).toEqual([48]);

    state = applyMidiEvent(state, { type: 'sostenuto', channel: 0, pressed: false, value: 0, timestamp: 6 });
    expect(state.sustainedNotes).toEqual([]);
  });
});
