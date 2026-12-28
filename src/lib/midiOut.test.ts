import { describe, expect, test } from 'vitest';
import {
  buildBankSelectAndProgramChange,
  buildControlChange,
  clampMidiChannel0,
  clampMidiData,
} from '@/lib/midiOut';
import { findMatchingRolandTone } from '@/lib/rolandFp30x';

describe('midiOut builders', () => {
  test('clamps channel (1..16 -> 0..15) and data bytes (0..127)', () => {
    expect(clampMidiChannel0(0)).toBe(0);
    expect(clampMidiChannel0(4)).toBe(3);
    expect(clampMidiChannel0(20)).toBe(15);
    expect(clampMidiData(-5)).toBe(0);
    expect(clampMidiData(200)).toBe(127);
  });

  test('builds Bank Select (CC#0, CC#32) and Program Change (pc - 1) on Channel 4', () => {
    expect(buildBankSelectAndProgramChange(4, 0, 71, 5)).toEqual([
      [0xb3, 0, 0],
      [0xb3, 32, 71],
      [0xc3, 4],
    ]);
    expect(buildBankSelectAndProgramChange(4, 0, 68, 1)).toEqual([
      [0xb3, 0, 0],
      [0xb3, 32, 68],
      [0xc3, 0],
    ]);
  });

  test('builds Control Change messages on Channel 4', () => {
    expect(buildControlChange(4, 7, 100)).toEqual([0xb3, 7, 100]);
  });
});

describe('rolandFp30x catalog', () => {
  test('matches verified tones by LSB and PC', () => {
    expect(findMatchingRolandTone(68, 1)?.id).toBe('fp30x-grand-piano-1');
    expect(findMatchingRolandTone(71, 5)?.id).toBe('fp30x-e-piano-1');
    expect(findMatchingRolandTone(0, 5)?.id).toBe('fp30x-other-1');
    expect(findMatchingRolandTone(99, 99)).toBeUndefined();
  });
});
