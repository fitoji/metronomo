import type { AccidentalPreference } from '@/lib/chords';
import type { ReplayScoreNote } from '@/lib/midiReplayBuffer';
import {
  assignClef,
  midiToStaffPosition,
  resolveHandSplitMidi,
  type HandSplitMode,
  type KeySignatureId,
} from '@/lib/staffNotation';

const PPQ = 480;
const CHORD_CLUSTER_MS = 35;

const KEY_SIGNATURE_FIFTHS_MAP: Record<KeySignatureId, number> = {
  none: 0,
  C: 0,
  G: 1,
  D: 2,
  A: 3,
  E: 4,
  B: 5,
  F: -1,
  Bb: -2,
  Eb: -3,
  Ab: -4,
  Db: -5,
};

function encodeVlq(value: number): number[] {
  let safe = Math.max(0, Math.round(value));
  const bytes = [safe & 0x7f];
  safe >>= 7;
  while (safe > 0) {
    bytes.unshift((safe & 0x7f) | 0x80);
    safe >>= 7;
  }
  return bytes;
}

function uint32Be(value: number): number[] {
  return [
    (value >>> 24) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 8) & 0xff,
    value & 0xff,
  ];
}

function uint16Be(value: number): number[] {
  return [(value >>> 8) & 0xff, value & 0xff];
}

/**
 * Generates a valid Standard MIDI File (format 0) containing the given note
 * intervals with exact timing relative to `bpm` (default 120).
 */
export function buildStandardMidiFile(
  notes: readonly ReplayScoreNote[],
  bpm = 120
): Uint8Array {
  const safeBpm = Number.isFinite(bpm) && bpm > 0 ? bpm : 120;
  const usPerQuarter = Math.round(60_000_000 / safeBpm);
  const ticksPerMs = (PPQ * safeBpm) / 60_000;

  interface TrackEvent {
    tick: number;
    priority: number;
    bytes: number[];
  }

  const events: TrackEvent[] = [
    {
      tick: 0,
      priority: 0,
      bytes: [
        0xff,
        0x51,
        0x03,
        (usPerQuarter >>> 16) & 0xff,
        (usPerQuarter >>> 8) & 0xff,
        usPerQuarter & 0xff,
      ],
    },
  ];

  for (const n of notes) {
    const startTick = Math.max(0, Math.round(n.onsetMs * ticksPerMs));
    const endTick = Math.max(
      startTick + 1,
      Math.round((n.onsetMs + n.durationMs) * ticksPerMs)
    );
    const midi = Math.max(0, Math.min(127, Math.round(n.midi)));
    const vel = Math.max(1, Math.min(127, Math.round(n.velocity)));

    events.push({ tick: startTick, priority: 2, bytes: [0x90, midi, vel] });
    events.push({ tick: endTick, priority: 1, bytes: [0x80, midi, 0] });
  }

  events.sort((a, b) => a.tick - b.tick || a.priority - b.priority);

  const trackData: number[] = [];
  let prevTick = 0;
  for (const ev of events) {
    const delta = Math.max(0, ev.tick - prevTick);
    prevTick = ev.tick;
    trackData.push(...encodeVlq(delta), ...ev.bytes);
  }
  // End of track meta event
  trackData.push(0x00, 0xff, 0x2f, 0x00);

  const header = [
    0x4d, 0x54, 0x68, 0x64, // MThd
    ...uint32Be(6),
    ...uint16Be(0), // format 0
    ...uint16Be(1), // 1 track
    ...uint16Be(PPQ),
  ];

  const trackHeader = [
    0x4d, 0x54, 0x72, 0x6b, // MTrk
    ...uint32Be(trackData.length),
  ];

  return new Uint8Array([...header, ...trackHeader, ...trackData]);
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function pitchToMusicXmlAlter(
  midi: number,
  preference: AccidentalPreference
): { step: string; alter: number; octave: number } {
  const pos = midiToStaffPosition(midi, preference, 'none');
  const alter = pos.accidental === 'sharp' ? 1 : pos.accidental === 'flat' ? -1 : 0;
  return { step: pos.letter, alter, octave: pos.octave };
}

export interface BuildMusicXmlOptions {
  title?: string;
  bpm?: number;
  keySignature?: KeySignatureId;
  handSplitMode?: HandSplitMode;
  accidental?: AccidentalPreference;
}

/**
 * Generates a valid MusicXML 3.1 partwise document with a Grand Staff
 * (treble + bass clefs), key signature fifths, and chords clustered by onset.
 */
export function buildMusicXml(
  notes: readonly ReplayScoreNote[],
  options: BuildMusicXmlOptions = {}
): string {
  const {
    title = 'Replay Metrónomo',
    bpm = 120,
    keySignature = 'none',
    handSplitMode = 'C4',
    accidental = 'sharp',
  } = options;

  const safeBpm = Number.isFinite(bpm) && bpm > 0 ? bpm : 120;
  const divisions = 4; // 16th-note resolution per quarter note
  const msPerDivision = 60_000 / safeBpm / divisions;
  const fifths = KEY_SIGNATURE_FIFTHS_MAP[keySignature] ?? 0;

  const sorted = [...notes].sort(
    (a, b) => a.onsetMs - b.onsetMs || a.midi - b.midi
  );
  const splitMidi = resolveHandSplitMidi(
    handSplitMode,
    sorted.map((n) => ({ midi: n.midi, velocity: n.velocity, state: 'pressed' }))
  );

  // Cluster simultaneous notes into chord columns
  const columns: { onsetMs: number; notes: ReplayScoreNote[] }[] = [];
  for (const n of sorted) {
    const last = columns[columns.length - 1];
    if (last && n.onsetMs - last.onsetMs <= CHORD_CLUSTER_MS) {
      last.notes.push(n);
    } else {
      columns.push({ onsetMs: n.onsetMs, notes: [n] });
    }
  }

  const noteLines: string[] = [];
  for (let i = 0; i < columns.length; i += 1) {
    const col = columns[i];
    const nextCol = columns[i + 1];
    const maxDurMs = Math.max(...col.notes.map((n) => n.durationMs), msPerDivision);
    const stepDurMs = nextCol ? Math.max(msPerDivision, nextCol.onsetMs - col.onsetMs) : maxDurMs;
    const durationDivs = Math.max(
      1,
      Math.min(16, Math.round(Math.min(maxDurMs, stepDurMs) / msPerDivision))
    );

    const type =
      durationDivs >= 16
        ? 'whole'
        : durationDivs >= 8
          ? 'half'
          : durationDivs >= 4
            ? 'quarter'
            : durationDivs >= 2
              ? 'eighth'
              : '16th';

    col.notes.forEach((n, idx) => {
      const { step, alter, octave } = pitchToMusicXmlAlter(n.midi, accidental);
      const staff = assignClef(n.midi, 'grand', splitMidi) === 'treble' ? 1 : 2;
      noteLines.push('      <note>');
      if (idx > 0) {
        noteLines.push('        <chord/>');
      }
      noteLines.push('        <pitch>');
      noteLines.push(`          <step>${step}</step>`);
      if (alter !== 0) {
        noteLines.push(`          <alter>${alter}</alter>`);
      }
      noteLines.push(`          <octave>${octave}</octave>`);
      noteLines.push('        </pitch>');
      noteLines.push(`        <duration>${durationDivs}</duration>`);
      noteLines.push(`        <type>${type}</type>`);
      noteLines.push(`        <staff>${staff}</staff>`);
      noteLines.push('      </note>');
    });
  }

  if (noteLines.length === 0) {
    noteLines.push(
      '      <note><rest/><duration>4</duration><type>quarter</type><staff>1</staff></note>'
    );
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">',
    '<score-partwise version="3.1">',
    '  <work>',
    `    <work-title>${escapeXml(title)}</work-title>`,
    '  </work>',
    '  <part-list>',
    '    <score-part id="P1">',
    '      <part-name>Piano</part-name>',
    '    </score-part>',
    '  </part-list>',
    '  <part id="P1">',
    '    <measure number="1">',
    '      <attributes>',
    `        <divisions>${divisions}</divisions>`,
    '        <key>',
    `          <fifths>${fifths}</fifths>`,
    '        </key>',
    '        <staves>2</staves>',
    '        <clef number="1">',
    '          <sign>G</sign>',
    '          <line>2</line>',
    '        </clef>',
    '        <clef number="2">',
    '          <sign>F</sign>',
    '          <line>4</line>',
    '        </clef>',
    '      </attributes>',
    '      <direction placement="above">',
    `        <sound tempo="${Math.round(safeBpm)}"/>`,
    '      </direction>',
    ...noteLines,
    '    </measure>',
    '  </part>',
    '</score-partwise>',
  ].join('\n');
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadMidiFile(
  notes: readonly ReplayScoreNote[],
  filename = 'replay-piano.mid',
  bpm = 120
): void {
  const bytes = buildStandardMidiFile(notes, bpm);
  const arrayBuffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer;
  triggerBlobDownload(new Blob([arrayBuffer], { type: 'audio/midi' }), filename);
}

export function downloadMusicXmlFile(
  notes: readonly ReplayScoreNote[],
  filename = 'replay-piano.musicxml',
  options: BuildMusicXmlOptions = {}
): void {
  const xml = buildMusicXml(notes, options);
  triggerBlobDownload(
    new Blob([xml], { type: 'application/vnd.recordare.musicxml+xml' }),
    filename
  );
}
