import { describe, expect, test } from 'vitest';
import { buildStandardMidiFile } from '@/lib/midiExport';
import { parseStandardMidiFile } from '@/lib/midiImport';
import { beatsToMs, buildScoreColumns, msToBeats } from '@/lib/scoreTypes';

function buildMultiTrackFormat1Midi(): Uint8Array {
  // Track 0: tempo 96 BPM (625000 us = 0x098968), time sig 3/4, key sig Bb (-2 flats = 0xFE)
  const trk0 = [
    0x00, 0xff, 0x03, 0x08, ...Array.from(new TextEncoder().encode('Nocturno')),
    0x00, 0xff, 0x51, 0x03, 0x09, 0x89, 0x68,
    0x00, 0xff, 0x58, 0x04, 0x03, 0x02, 0x18, 0x08,
    0x00, 0xff, 0x59, 0x02, 0xfe, 0x00,
    0x00, 0xff, 0x2f, 0x00,
  ];

  // Track 1 (Right Hand, PPQ = 480): uses running status 0x90
  // Beat 0: C5 (72) held 1 beat; Beat 1: D5 (74) held 2 beats (into measure 1 end)
  const trk1 = [
    0x00, 0x90, 72, 90,
    0x83, 0x60, 72, 0, // delta 480 (1 beat), running status 0x90 vel 0 = noteoff
    0x00, 74, 92, // delta 0, running status 0x90 noteon D5
    0x87, 0x40, 74, 0, // delta 960 (2 beats)
    0x00, 0xff, 0x2f, 0x00,
  ];

  // Track 2 (Left Hand): dotted half C3 (48) held all 3 beats across measure 1, then F3 (53) in measure 2
  const trk2 = [
    0x00, 0x91, 48, 75,
    0x8b, 0x20, 0x81, 48, 0, // delta 1440 (3 beats = 0x5A0 -> VLQ 0x8B 0x20)
    0x00, 0x91, 53, 78,
    0x83, 0x60, 0x81, 53, 0, // delta 480
    0x00, 0xff, 0x2f, 0x00,
  ];

  const chunk = (id: string, body: number[]) => [
    ...Array.from(id).map((c) => c.charCodeAt(0)),
    (body.length >>> 24) & 0xff,
    (body.length >>> 16) & 0xff,
    (body.length >>> 8) & 0xff,
    body.length & 0xff,
    ...body,
  ];

  return new Uint8Array([
    ...chunk('MThd', [0x00, 0x01, 0x00, 0x03, 0x01, 0xe0]), // Format 1, 3 tracks, 480 PPQ
    ...chunk('MTrk', trk0),
    ...chunk('MTrk', trk1),
    ...chunk('MTrk', trk2),
  ]);
}

describe('midiImport & scoreTypes', () => {
  test('round-trips notes, chords, tempo and durations with buildStandardMidiFile', () => {
    const exported = buildStandardMidiFile(
      [
        { onsetMs: 0, durationMs: 500, midi: 48, velocity: 80 }, // C3 (1 beat at 120 BPM)
        { onsetMs: 10, durationMs: 500, midi: 67, velocity: 95 }, // G4 chord
        { onsetMs: 500, durationMs: 1000, midi: 69, velocity: 88 }, // A4 (2 beats)
      ],
      120
    );

    const score = parseStandardMidiFile(exported, {
      title: 'Estudio Test',
      handSplitMode: 'E4',
    });

    expect(score.title).toBe('Estudio Test');
    expect(score.suggestedBpm).toBe(120);
    expect(score.timeSignature).toBe('4/4');
    expect(score.notes).toHaveLength(3);

    expect(score.notes[0]).toMatchObject({
      midi: 48,
      staff: 2,
      onsetBeats: 0,
      durationBeats: 1,
      measure: 1,
    });
    expect(score.notes[1].midi).toBe(67);
    expect(score.notes[1].staff).toBe(1);
    expect(score.notes[1].onsetBeats).toBeCloseTo(0.02, 2);

    expect(score.notes[2]).toMatchObject({
      midi: 69,
      staff: 1,
      onsetBeats: 1,
      durationBeats: 2,
    });

    // Dynamic BPM independence
    expect(beatsToMs(score.notes[2].onsetBeats, 60)).toBe(1000);
    expect(msToBeats(1000, 60)).toBe(1);
  });

  test('parses SMF Format 1 multi-track RH/LH, running status, 3/4 meter, key signature and polyphonic heldNotes', () => {
    const smf1 = buildMultiTrackFormat1Midi();
    const score = parseStandardMidiFile(smf1);

    expect(score.title).toBe('Nocturno');
    expect(score.suggestedBpm).toBe(96);
    expect(score.timeSignature).toBe('3/4');
    expect(score.keySignature).toBe('Bb');
    expect(score.measures).toHaveLength(2);
    expect(score.notes).toHaveLength(4);

    // Track 1 (median 73) -> staff 1 (RH); Track 2 (median 50.5) -> staff 2 (LH)
    const c3 = score.notes.find((n) => n.midi === 48)!;
    const c5 = score.notes.find((n) => n.midi === 72)!;
    const d5 = score.notes.find((n) => n.midi === 74)!;
    const f3 = score.notes.find((n) => n.midi === 53)!;

    expect(c3.staff).toBe(2);
    expect(c5.staff).toBe(1);
    expect(d5.staff).toBe(1);
    expect(f3.measure).toBe(2);
    expect(f3.beatInMeasure).toBe(1);

    // Polyphonic columns: at beat 1 (col 1), D5 is attacked while C3 is held from beat 0!
    const bothCols = buildScoreColumns(score.notes, 'both');
    expect(bothCols).toHaveLength(3);
    expect(bothCols[0].attackNotes.map((n) => n.midi)).toEqual([48, 72]);
    expect(bothCols[0].heldNotes).toHaveLength(0);

    expect(bothCols[1].onsetBeats).toBe(1);
    expect(bothCols[1].attackNotes.map((n) => n.midi)).toEqual([74]);
    expect(bothCols[1].heldNotes.map((n) => n.midi)).toEqual([48]);

    // Right-hand filter isolates only staff 1 columns
    const rhCols = buildScoreColumns(score.notes, 'right');
    expect(rhCols).toHaveLength(2);
    expect(rhCols.flatMap((c) => c.attackNotes.map((n) => n.midi))).toEqual([72, 74]);
  });
});
