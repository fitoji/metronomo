import { describe, expect, test } from 'vitest';
import {
  buildAllSoundsOff,
  buildBankSelectAndProgramChange,
  buildCoarseTransposeFrames,
  buildControlChange,
  buildResetAllControllers,
  buildRpnFrames,
  clampMidiChannel0,
  clampMidiData,
} from '@/lib/midiOut';
import {
  findMatchingRolandTone,
  FP30X_TUNING_PRESETS,
  readStoredFavoriteToneIds,
  readStoredSoundPresets,
  ROLAND_FP30X_TONES,
  toggleFavoriteToneId,
  writeStoredFavoriteToneIds,
  writeStoredSoundPresets,
} from '@/lib/rolandFp30x';

describe('midiOut builders', () => {
  test('clamps channel (1..16 -> 0..15) and data bytes (0..127)', () => {
    expect(clampMidiChannel0(0)).toBe(0);
    expect(clampMidiChannel0(4)).toBe(3);
    expect(clampMidiChannel0(20)).toBe(15);
    expect(clampMidiData(-5)).toBe(0);
    expect(clampMidiData(200)).toBe(127);
  });

  test('builds Bank Select (CC#0, CC#32) and Program Change (pc - 1) on Channel 4', () => {
    expect(buildBankSelectAndProgramChange(4, 0, 68, 1)).toEqual([
      [0xb3, 0, 0],
      [0xb3, 32, 68],
      [0xc3, 0],
    ]);
    expect(buildBankSelectAndProgramChange(4, 8, 71, 5)).toEqual([
      [0xb3, 0, 8],
      [0xb3, 32, 71],
      [0xc3, 4],
    ]);
  });

  test('builds Control Change, Reset All Controllers, and All Sounds Off', () => {
    expect(buildControlChange(4, 7, 100)).toEqual([0xb3, 7, 100]);
    expect(buildResetAllControllers(4)).toEqual([0xb3, 121, 0]);
    expect(buildAllSoundsOff(4)).toEqual([0xb3, 120, 0]);
  });

  test('builds RPN frames with RPN Null closure and coarse transpose', () => {
    expect(buildRpnFrames(4, 0x00, 0x01, 0x45, 0x03)).toEqual([
      [0xb3, 101, 0],
      [0xb3, 100, 1],
      [0xb3, 6, 0x45],
      [0xb3, 38, 0x03],
      [0xb3, 101, 0x7f],
      [0xb3, 100, 0x7f],
    ]);
    expect(buildCoarseTransposeFrames(4, 2)).toEqual([
      [0xb3, 101, 0],
      [0xb3, 100, 2],
      [0xb3, 6, 66],
      [0xb3, 101, 0x7f],
      [0xb3, 100, 0x7f],
    ]);
  });
});

describe('rolandFp30x catalog', () => {
  test('contains all 56 official panel tones with valid MIDI ranges', () => {
    expect(ROLAND_FP30X_TONES).toHaveLength(56);
    for (const tone of ROLAND_FP30X_TONES) {
      expect(tone.msb).toBeGreaterThanOrEqual(0);
      expect(tone.msb).toBeLessThanOrEqual(127);
      expect(tone.lsb).toBeGreaterThanOrEqual(0);
      expect(tone.lsb).toBeLessThanOrEqual(127);
      expect(tone.pc).toBeGreaterThanOrEqual(1);
      expect(tone.pc).toBeLessThanOrEqual(128);
    }
    expect(FP30X_TUNING_PRESETS.some((p) => p.hz === 440 && p.msb === 0x40 && p.lsb === 0)).toBe(
      true
    );
  });

  test('matches official tones by MSB/LSB/PC', () => {
    expect(findMatchingRolandTone(68, 1, 0)?.id).toBe('fp30x-concert-piano');
    expect(findMatchingRolandTone(71, 5, 8)?.id).toBe('fp30x-1976-suitcase');
    expect(findMatchingRolandTone(71, 50, 0)?.id).toBe('fp30x-rich-strings');
    expect(findMatchingRolandTone(99, 99, 0)).toBeUndefined();
  });

  test('manages favorite tones and sound presets storage', () => {
    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    };

    const initialFavs = readStoredFavoriteToneIds(mockStorage);
    expect(initialFavs.length).toBe(4);
    const updatedFavs = toggleFavoriteToneId(initialFavs, 'fp30x-mellow-piano');
    expect(updatedFavs).toContain('fp30x-mellow-piano');
    writeStoredFavoriteToneIds(updatedFavs, mockStorage);
    expect(readStoredFavoriteToneIds(mockStorage)).toEqual(updatedFavs);

    const preset = {
      id: 'preset-1',
      name: 'Jazz cálido',
      toneId: 'fp30x-1976-suitcase',
      ccValues: { 7: 100, 91: 60 },
      tuningHz: 440,
      transposeSemitones: 0,
    };
    writeStoredSoundPresets([preset], mockStorage);
    expect(readStoredSoundPresets(mockStorage)).toEqual([preset]);
  });
});
