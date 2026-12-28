import { describe, expect, test } from 'vitest';
import { detectChord } from '@/lib/chords';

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
  });

  test('detects seventh chords and handles duplicated octaves', () => {
    expect(detectChord([48, 60, 64, 67, 71])?.symbol).toBe('Cmaj7');
    expect(detectChord([55, 59, 62, 65])?.symbol).toBe('G7');
    expect(detectChord([50, 53, 57, 60])?.symbol).toBe('Dm7');
    expect(detectChord([59, 62, 65, 69])?.symbol).toBe('Bm7b5');
    expect(detectChord([60, 63, 66, 69])?.symbol).toBe('Cdim7');
  });
});
