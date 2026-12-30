import { describe, expect, test } from 'vitest';
import { buildMusicXml, buildStandardMidiFile } from '@/lib/midiExport';

describe('midiExport', () => {
  const sampleNotes = [
    { onsetMs: 0, durationMs: 400, midi: 48, velocity: 85 }, // C3 (bass)
    { onsetMs: 10, durationMs: 400, midi: 64, velocity: 90 }, // E4 (treble)
    { onsetMs: 500, durationMs: 300, midi: 67, velocity: 88 }, // G4 (treble)
  ];

  test('builds a valid Standard MIDI File (format 0) header and track', () => {
    const bytes = buildStandardMidiFile(sampleNotes, 120);
    // MThd magic
    expect(Array.from(bytes.slice(0, 4))).toEqual([0x4d, 0x54, 0x68, 0x64]);
    // MTrk magic
    expect(Array.from(bytes.slice(14, 18))).toEqual([0x4d, 0x54, 0x72, 0x6b]);
    // Ends with End of Track meta event (FF 2F 00)
    expect(Array.from(bytes.slice(-3))).toEqual([0xff, 0x2f, 0x00]);
  });

  test('builds valid MusicXML 3.1 with grand staff, key signature, and chords', () => {
    const xml = buildMusicXml(sampleNotes, {
      title: 'Prueba',
      bpm: 120,
      keySignature: 'G',
      handSplitMode: 'E4',
    });

    expect(xml).toContain('<score-partwise version="3.1">');
    expect(xml).toContain('<fifths>1</fifths>');
    expect(xml).toContain('<staves>2</staves>');
    expect(xml).toContain('<chord/>');
    expect(xml).toContain('<staff>2</staff>');
    expect(xml).toContain('<staff>1</staff>');
  });
});
