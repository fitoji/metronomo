import { describe, expect, test } from 'vitest';
import { detectActiveChord, detectChord } from '@/lib/chords';

describe('detectChord', () => {
  test('returns null for fewer than 3 distinct pitch classes', () => {
    expect(detectChord([])).toBeNull();
    expect(detectChord([60])).toBeNull();
    expect(detectChord([60, 64])).toBeNull();
    expect(detectChord([60, 72, 64])).toBeNull();
  });

  test('detects triads in root position and inversions', () => {
    expect(detectChord([60, 64, 67])?.symbol).toBe('C');
    expect(detectChord([64, 67, 72])?.symbol).toBe('C/E');
    expect(detectChord([67, 72, 76])?.symbol).toBe('C/G');
    expect(detectChord([57, 60, 64])?.symbol).toBe('Am');
    expect(detectChord([62, 65, 68])?.symbol).toBe('Ddim');
    expect(detectChord([60, 64, 68])?.symbol).toBe('Caug');
  });

  test('detects sus2 and sus4 chords', () => {
    expect(detectChord([60, 62, 67])?.symbol).toBe('Csus2');
    expect(detectChord([60, 65, 67])?.symbol).toBe('Csus4');
    expect(detectChord([60, 65, 67, 70])?.symbol).toBe('C7sus4');
  });

  test('detects seventh, ninth, and omit5 voicings', () => {
    expect(detectChord([48, 60, 64, 67, 71])?.symbol).toBe('Cmaj7');
    expect(detectChord([55, 59, 62, 65])?.symbol).toBe('G7');
    expect(detectChord([50, 53, 57, 60])?.symbol).toBe('Dm7');
    expect(detectChord([59, 62, 65, 69])?.symbol).toBe('Bm7b5');
    expect(detectChord([60, 63, 66, 69])?.symbol).toBe('Cdim7');
    expect(detectChord([60, 64, 71])?.symbol).toBe('Cmaj7');
    expect(detectChord([60, 64, 67, 70, 74])?.symbol).toBe('C9');
    expect(detectChord([60, 63, 67, 70, 74])?.symbol).toBe('Cm9');
    expect(detectChord([60, 64, 67, 71, 74])?.symbol).toBe('Cmaj9');
  });

  test('formats roots and bass notes using flat or sharp preference', () => {
    expect(detectChord([51, 55, 58, 62], 'flat')?.symbol).toBe('E♭maj7');
    expect(detectChord([51, 55, 58, 62], 'sharp')?.symbol).toBe('D♯maj7');
    expect(detectChord([55, 58, 62, 63], 'flat')?.symbol).toBe('E♭maj7/G');
  });

  test('detectActiveChord falls back to pressedNotes when sustain blurs two chords', () => {
    // Sustained Dm7 + pressed G7 (or noisy cluster) -> pressed G7 wins
    const active = detectActiveChord([55, 59, 62, 65], [50, 53, 57, 60], 'flat');
    expect(active?.symbol).toBe('G7');
  });
});
