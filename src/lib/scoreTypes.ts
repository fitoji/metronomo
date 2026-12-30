import type { ScheduledMidiEvent } from '@/lib/midiReplayBuffer';
import type { KeySignatureId } from '@/lib/staffNotation';
import {
  MÄLZEL_SCALE,
  nearestScaleIndex,
  TIME_SIGNATURES,
  type TimeSignature,
} from '@/lib/tempo';

export type ScoreSourceFormat = 'midi' | 'musicxml' | 'mxl';
export type ScoreHandFilter = 'both' | 'right' | 'left';
export type ScoreNoteStatus =
  | 'pending'
  | 'active'
  | 'hit'
  | 'perfect'
  | 'ontime'
  | 'early'
  | 'late'
  | 'wrong'
  | 'missed';

export interface ScoreNoteResult {
  status: ScoreNoteStatus;
  deltaMs?: number | null;
}

export interface ScoreNote {
  id: string;
  midi: number;
  /** Exact position in quarter-note beats from the start of the score (0-indexed). */
  onsetBeats: number;
  /** Musical duration in quarter-note beats (already merged across <tie/>). */
  durationBeats: number;
  velocity: number;
  /** 1 = Treble (right hand), 2 = Bass (left hand). */
  staff: 1 | 2;
  /** Measure number (0 for implicit pickup/anacrusis, >= 1 for regular bars). */
  measure: number;
  /** 1-indexed quarter-note beat position inside the measure (e.g. 1, 2.5). */
  beatInMeasure: number;
}

export interface ScoreMeasureMeta {
  number: number;
  startBeats: number;
  durationBeats: number;
  isPickup?: boolean;
}

export interface ScoreColumn {
  index: number;
  measure: number;
  onsetBeats: number;
  /** Notes that must be newly struck at this column. */
  attackNotes: ScoreNote[];
  /** Earlier notes still ringing across this column (must NOT require re-striking). */
  heldNotes: ScoreNote[];
}

export interface LoadedScore {
  id: string;
  title: string;
  sourceFormat: ScoreSourceFormat;
  suggestedBpm: number;
  timeSignature: string;
  keySignature: KeySignatureId;
  measures: ScoreMeasureMeta[];
  notes: ScoreNote[];
  totalBeats: number;
}

const FIFTHS_TO_KEY: Record<number, KeySignatureId> = {
  [-5]: 'Db',
  [-4]: 'Ab',
  [-3]: 'Eb',
  [-2]: 'Bb',
  [-1]: 'F',
  0: 'C',
  1: 'G',
  2: 'D',
  3: 'A',
  4: 'E',
  5: 'B',
};

export function fifthsToKeySignature(fifths: number | null | undefined): KeySignatureId {
  if (fifths === null || fifths === undefined || !Number.isFinite(fifths)) {
    return 'none';
  }
  const rounded = Math.max(-5, Math.min(5, Math.round(fifths)));
  return FIFTHS_TO_KEY[rounded] ?? 'none';
}

export function beatsToMs(beats: number, bpm: number): number {
  const safeBpm = Number.isFinite(bpm) && bpm > 0 ? bpm : 120;
  return (beats * 60_000) / safeBpm;
}

export function msToBeats(ms: number, bpm: number): number {
  const safeBpm = Number.isFinite(bpm) && bpm > 0 ? bpm : 120;
  return (ms * safeBpm) / 60_000;
}

export function parseTimeSignatureBeats(timeSignature: string): number {
  const match = /^(\d+)\s*\/\s*(\d+)$/.exec(timeSignature.trim());
  if (!match) return 4;
  const num = Number(match[1]);
  const den = Number(match[2]);
  if (!Number.isFinite(num) || !Number.isFinite(den) || num <= 0 || den <= 0) {
    return 4;
  }
  return num * (4 / den);
}

export function buildRegularMeasures(
  totalBeats: number,
  beatsPerMeasure: number
): ScoreMeasureMeta[] {
  const safeStep = Number.isFinite(beatsPerMeasure) && beatsPerMeasure > 0.25 ? beatsPerMeasure : 4;
  const count = Math.max(1, Math.ceil(Math.max(0.01, totalBeats - 1e-6) / safeStep));
  const measures: ScoreMeasureMeta[] = [];
  for (let i = 0; i < count; i += 1) {
    measures.push({
      number: i + 1,
      startBeats: i * safeStep,
      durationBeats: safeStep,
    });
  }
  return measures;
}

export function locateMeasureForBeat(
  onsetBeats: number,
  measures: readonly ScoreMeasureMeta[]
): { measure: number; beatInMeasure: number } {
  if (measures.length === 0) {
    const m = Math.floor(Math.max(0, onsetBeats) / 4) + 1;
    const b = (Math.max(0, onsetBeats) % 4) + 1;
    return { measure: m, beatInMeasure: Math.round(b * 1000) / 1000 };
  }

  for (let i = measures.length - 1; i >= 0; i -= 1) {
    const meta = measures[i];
    if (onsetBeats >= meta.startBeats - 1e-5 || i === 0) {
      const offset = Math.max(0, onsetBeats - meta.startBeats);
      return {
        measure: meta.number,
        beatInMeasure: Math.round((offset + 1) * 1000) / 1000,
      };
    }
  }

  return { measure: measures[0].number, beatInMeasure: 1 };
}

export function matchesHandFilter(note: ScoreNote, handFilter: ScoreHandFilter): boolean {
  if (handFilter === 'both') return true;
  if (handFilter === 'right') return note.staff === 1;
  return note.staff === 2;
}

/**
 * Groups filtered score notes into simultaneous attack columns (`clusterBeats`
 * defaults to 1/16th of a beat = 64th-note tolerance) and attaches any earlier
 * notes still sounding across each column into `heldNotes`.
 */
export function buildScoreColumns(
  notes: readonly ScoreNote[],
  handFilter: ScoreHandFilter = 'both',
  clusterBeats = 0.0625
): ScoreColumn[] {
  const filtered = notes
    .filter((n) => matchesHandFilter(n, handFilter))
    .sort((a, b) => a.onsetBeats - b.onsetBeats || a.midi - b.midi);

  if (filtered.length === 0) return [];

  const rawGroups: { onsetBeats: number; measure: number; attacks: ScoreNote[] }[] = [];
  for (const note of filtered) {
    const last = rawGroups[rawGroups.length - 1];
    if (last && note.onsetBeats - last.onsetBeats <= clusterBeats) {
      last.attacks.push(note);
    } else {
      rawGroups.push({
        onsetBeats: note.onsetBeats,
        measure: note.measure,
        attacks: [note],
      });
    }
  }

  const sustainEpsilon = 0.02;
  return rawGroups.map((group, index) => {
    const heldNotes = filtered.filter(
      (candidate) =>
        candidate.onsetBeats < group.onsetBeats - clusterBeats &&
        candidate.onsetBeats + candidate.durationBeats > group.onsetBeats + sustainEpsilon
    );

    return {
      index,
      measure: group.measure,
      onsetBeats: group.onsetBeats,
      attackNotes: group.attacks,
      heldNotes,
    };
  });
}

export function nearestMaelzelBpm(bpm: number): number {
  return MÄLZEL_SCALE[nearestScaleIndex(bpm)];
}

export function mapScoreTimeSignatureToMetronome(raw: string): {
  signature: TimeSignature;
  isExact: boolean;
} {
  const normalized = raw.trim();
  if ((TIME_SIGNATURES as readonly string[]).includes(normalized)) {
    return { signature: normalized as TimeSignature, isExact: true };
  }
  if (normalized === '2/2') return { signature: '2/4', isExact: false };
  if (normalized === '3/8') return { signature: '3/4', isExact: false };
  if (normalized === '6/8') return { signature: '12/8', isExact: false };
  if (normalized === '9/8') return { signature: '3/4', isExact: false };
  return { signature: '4/4', isExact: false };
}

export type { ScheduledMidiEvent };
