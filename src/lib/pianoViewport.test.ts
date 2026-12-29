import { describe, expect, test } from 'vitest';
import { isBlackKey } from '@/lib/midi';
import {
  clampPianoWindowStart,
  computeAutoFollowWindowStart,
  getValidWindowStarts,
  PIANO_MAX_MIDI,
  PIANO_MIN_MIDI,
} from '@/lib/pianoViewport';

describe('getValidWindowStarts & clampPianoWindowStart', () => {
  test('never starts or ends on a black key and stays within A0..C8', () => {
    for (const span of [25, 37, 61, 88] as const) {
      const starts = getValidWindowStarts(span);
      expect(starts.length).toBeGreaterThan(0);
      for (const start of starts) {
        const end = start + span - 1;
        expect(start).toBeGreaterThanOrEqual(PIANO_MIN_MIDI);
        expect(end).toBeLessThanOrEqual(PIANO_MAX_MIDI);
        expect(isBlackKey(start)).toBe(false);
        expect(isBlackKey(end)).toBe(false);
      }
    }
  });

  test('clamps arbitrary notes to nearest valid window start', () => {
    expect(clampPianoWindowStart(10, 37)).toBe(21);
    expect(clampPianoWindowStart(50, 37)).toBe(48);
    expect(clampPianoWindowStart(99, 37)).toBe(72);
    expect(clampPianoWindowStart(60, 88)).toBe(21);
  });
});

describe('computeAutoFollowWindowStart', () => {
  test('does not move when all pressed notes already fit inside window', () => {
    const res = computeAutoFollowWindowStart({
      currentStart: 48,
      span: 37,
      pressedNotes: [60, 64, 67],
      lastNoteOn: 67,
      nowMs: 1000,
      lastJumpMs: null,
    });
    expect(res).toEqual({ start: 48, jumped: false });
  });

  test('jumps when a pressed note falls outside the current window', () => {
    const res = computeAutoFollowWindowStart({
      currentStart: 48,
      span: 25,
      pressedNotes: [84],
      lastNoteOn: 84,
      nowMs: 1000,
      lastJumpMs: null,
    });
    expect(res.jumped).toBe(true);
    expect(res.start).toBeLessThanOrEqual(84);
    expect(res.start + 24).toBeGreaterThanOrEqual(84);
  });

  test('follows lastNoteOn when two hands span wider than the viewport', () => {
    const res = computeAutoFollowWindowStart({
      currentStart: 48,
      span: 25,
      pressedNotes: [36, 96],
      lastNoteOn: 96,
      nowMs: 1000,
      lastJumpMs: null,
    });
    expect(res.jumped).toBe(true);
    expect(96).toBeGreaterThanOrEqual(res.start);
    expect(96).toBeLessThanOrEqual(res.start + 24);
  });

  test('respects 300ms cooldown between automatic jumps', () => {
    const res = computeAutoFollowWindowStart({
      currentStart: 48,
      span: 25,
      pressedNotes: [24],
      lastNoteOn: 24,
      nowMs: 1150,
      lastJumpMs: 1000,
    });
    expect(res).toEqual({ start: 48, jumped: false });
  });
});
