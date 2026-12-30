import { describe, expect, test } from 'vitest';
import {
  assignClef,
  foldMidiIntoComfortRange,
  getKeySignatureGlyphs,
  getLedgerLines,
  layoutStaffNotes,
  midiToStaffPosition,
  resolveHandSplitMidi,
} from '@/lib/staffNotation';

describe('staffNotation', () => {
  test('maps MIDI notes to diatonic staff positions with sharp or flat preference', () => {
    const cSharp = midiToStaffPosition(61, 'sharp');
    expect(cSharp.noteName).toBe('C♯4');
    expect(cSharp.diatonicStep).toBe(28);
    expect(cSharp.accidental).toBe('sharp');

    const dFlat = midiToStaffPosition(61, 'flat');
    expect(dFlat.noteName).toBe('D♭4');
    expect(dFlat.diatonicStep).toBe(29);
    expect(dFlat.accidental).toBe('flat');
  });

  test('assigns C4 to treble in grand staff and computes ledger lines', () => {
    expect(assignClef(60, 'grand')).toBe('treble');
    expect(assignClef(59, 'grand')).toBe('bass');
    expect(assignClef(50, 'treble')).toBe('treble');
    expect(assignClef(72, 'bass')).toBe('bass');

    expect(getLedgerLines(28, 'treble')).toEqual([28]); // C4 in treble
    expect(getLedgerLines(28, 'bass')).toEqual([28]); // C4 in bass
    expect(getLedgerLines(30, 'treble')).toEqual([]); // E4 bottom line
    expect(getLedgerLines(42, 'treble')).toEqual([40, 42]); // C6 above treble
  });

  test('folds extreme piano notes with 8va/8vb labels', () => {
    expect(foldMidiIntoComfortRange(60, 'treble')).toEqual({
      displayMidi: 60,
      octaveShiftLabel: null,
    });
    expect(foldMidiIntoComfortRange(96, 'treble')).toEqual({
      displayMidi: 84,
      octaveShiftLabel: '8va',
    });
    expect(foldMidiIntoComfortRange(108, 'treble')).toEqual({
      displayMidi: 84,
      octaveShiftLabel: '15ma',
    });
    expect(foldMidiIntoComfortRange(24, 'bass')).toEqual({
      displayMidi: 36,
      octaveShiftLabel: '8vb',
    });
    expect(foldMidiIntoComfortRange(21, 'bass')).toEqual({
      displayMidi: 33,
      octaveShiftLabel: '8vb',
    });

    // Strict keepInStaff (5 lines ± 2 ledger lines)
    expect(foldMidiIntoComfortRange(36, 'treble', true)).toEqual({
      displayMidi: 60,
      octaveShiftLabel: '15mb',
    });
    expect(foldMidiIntoComfortRange(48, 'treble', true)).toEqual({
      displayMidi: 60,
      octaveShiftLabel: '8vb',
    });
    expect(foldMidiIntoComfortRange(72, 'bass', true)).toEqual({
      displayMidi: 60,
      octaveShiftLabel: '8va',
    });
  });

  test('separates seconds and chromatic unisons with explicit natural sign', () => {
    const { treble } = layoutStaffNotes(
      [
        { midi: 60, velocity: 90, state: 'pressed' },
        { midi: 61, velocity: 90, state: 'pressed' },
        { midi: 62, velocity: 90, state: 'pressed' },
      ],
      'grand',
      'sharp'
    );

    expect(treble[0].offsetX).toBe(0);
    expect(treble[1].offsetX).toBe(1);
    expect(treble[2].offsetX).toBe(0);
    expect(treble[0].displayAccidental).toBe('natural');
    expect(treble[1].displayAccidental).toBe('sharp');
  });

  test('staggers dense accidentals into separate columns', () => {
    const { treble } = layoutStaffNotes(
      [
        { midi: 66, velocity: 80, state: 'pressed' }, // F#4
        { midi: 70, velocity: 80, state: 'pressed' }, // A#4
        { midi: 73, velocity: 80, state: 'pressed' }, // C#5
      ],
      'grand',
      'sharp'
    );

    const cols = treble.map((n) => n.accidentalCol);
    expect(new Set(cols).size).toBeGreaterThanOrEqual(2);
  });

  test('supports E4 and auto hand split modes', () => {
    expect(resolveHandSplitMidi('C4')).toBe(60);
    expect(resolveHandSplitMidi('E4')).toBe(64);
    expect(assignClef(62, 'grand', resolveHandSplitMidi('E4'))).toBe('bass');
    expect(assignClef(64, 'grand', resolveHandSplitMidi('E4'))).toBe('treble');

    const { treble, bass } = layoutStaffNotes(
      [
        { midi: 48, velocity: 80, state: 'pressed' },
        { midi: 62, velocity: 80, state: 'pressed' },
        { midi: 67, velocity: 80, state: 'pressed' },
      ],
      'grand',
      'sharp',
      false,
      'E4'
    );
    expect(bass.map((n) => n.midi)).toEqual([48, 62]);
    expect(treble.map((n) => n.midi)).toEqual([67]);
  });

  test('spells notes relative to selected key signature', () => {
    // In B major (5 sharps), C# prints nothing and C natural prints natural
    expect(midiToStaffPosition(61, 'sharp', 'B').accidental).toBe('');
    expect(midiToStaffPosition(60, 'sharp', 'B').accidental).toBe('natural');
    // In Bb major (2 flats), Bb prints nothing and B natural prints natural
    expect(midiToStaffPosition(70, 'flat', 'Bb').accidental).toBe('');
    expect(midiToStaffPosition(71, 'flat', 'Bb').accidental).toBe('natural');

    // Visual key signature glyphs after the clefs
    expect(getKeySignatureGlyphs('G', 'treble')).toEqual([{ kind: 'sharp', step: 38 }]); // F5
    expect(getKeySignatureGlyphs('G', 'bass')).toEqual([{ kind: 'sharp', step: 24 }]); // F3
    expect(getKeySignatureGlyphs('Bb', 'treble')).toEqual([
      { kind: 'flat', step: 34 }, // B4
      { kind: 'flat', step: 37 }, // E5
    ]);
    expect(getKeySignatureGlyphs('none', 'treble')).toEqual([]);
  });
});
