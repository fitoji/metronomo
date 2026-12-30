import {
  fifthsToKeySignature,
  locateMeasureForBeat,
  type LoadedScore,
  type ScoreMeasureMeta,
  type ScoreNote,
} from '@/lib/scoreTypes';
import {
  assignClef,
  resolveHandSplitMidi,
  type HandSplitMode,
  type KeySignatureId,
} from '@/lib/staffNotation';

export interface MidiImportOptions {
  title?: string;
  handSplitMode?: HandSplitMode;
}

interface RawTrackNote {
  trackIndex: number;
  channel: number;
  midi: number;
  velocity: number;
  startTick: number;
  endTick: number;
}

interface MeterChange {
  tick: number;
  label: string;
  beatsPerMeasure: number;
}

function readUint16Be(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function readUint32Be(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) >>> 0) +
    ((bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3])
  );
}

function readVlq(bytes: Uint8Array, start: number, end: number): { value: number; next: number } {
  let value = 0;
  let pos = start;
  while (pos < end) {
    const byte = bytes[pos];
    pos += 1;
    value = (value << 7) | (byte & 0x7f);
    if ((byte & 0x80) === 0) {
      return { value, next: pos };
    }
  }
  return { value, next: pos };
}

function decodeText(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8').decode(bytes).replace(/\0+/g, '').trim();
  } catch {
    return '';
  }
}

function medianPitch(notes: readonly RawTrackNote[]): number {
  const sorted = notes.map((n) => n.midi).sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

function buildMeasuresFromMeterChanges(
  totalBeats: number,
  ppq: number,
  meters: readonly MeterChange[]
): ScoreMeasureMeta[] {
  const sorted =
    meters.length > 0
      ? [...meters].sort((a, b) => a.tick - b.tick)
      : [{ tick: 0, label: '4/4', beatsPerMeasure: 4 }];

  const targetBeats = Math.max(sorted[0].beatsPerMeasure, totalBeats);
  const measures: ScoreMeasureMeta[] = [];
  let cursorBeats = 0;
  let measureNumber = 1;
  let meterIdx = 0;

  while (cursorBeats < targetBeats - 1e-5 && measureNumber <= 4000) {
    while (
      meterIdx + 1 < sorted.length &&
      sorted[meterIdx + 1].tick / ppq <= cursorBeats + 1e-5
    ) {
      meterIdx += 1;
    }
    const currentStep = Math.max(0.5, sorted[meterIdx].beatsPerMeasure);
    const nextMeterBeat =
      meterIdx + 1 < sorted.length ? sorted[meterIdx + 1].tick / ppq : Infinity;
    const dur =
      nextMeterBeat > cursorBeats + 1e-4
        ? Math.min(currentStep, nextMeterBeat - cursorBeats)
        : currentStep;

    measures.push({
      number: measureNumber,
      startBeats: Math.round(cursorBeats * 10_000) / 10_000,
      durationBeats: Math.round(dur * 10_000) / 10_000,
    });
    cursorBeats += dur;
    measureNumber += 1;
  }

  return measures;
}

/**
 * Parses a Standard MIDI File (Format 0 or Format 1) into a beat-canonical
 * `LoadedScore` ready for Wait Mode, Play-Along Tempo Mode, or playback.
 */
export function parseStandardMidiFile(
  input: ArrayBuffer | Uint8Array,
  options: MidiImportOptions = {}
): LoadedScore {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.length < 14) {
    throw new Error('Archivo MIDI demasiado corto o inválido.');
  }

  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (magic !== 'MThd') {
    throw new Error('Cabecera MIDI inválida (se esperaba MThd).');
  }

  const headerLen = readUint32Be(bytes, 4);
  const trackCount = readUint16Be(bytes, 10);
  const division = readUint16Be(bytes, 12);
  if ((division & 0x8000) !== 0 || division === 0) {
    throw new Error('División temporal SMPTE no soportada en archivos MIDI.');
  }
  const ppq = division;

  let offset = 8 + headerLen;
  let suggestedBpm: number | null = null;
  let keySignature: KeySignatureId = 'none';
  let keyFound = false;
  let firstTrackTitle = '';
  const meterChanges: MeterChange[] = [];
  const rawNotes: RawTrackNote[] = [];

  for (let trk = 0; trk < trackCount && offset + 8 <= bytes.length; trk += 1) {
    const chunkId = String.fromCharCode(
      bytes[offset],
      bytes[offset + 1],
      bytes[offset + 2],
      bytes[offset + 3]
    );
    const chunkLen = readUint32Be(bytes, offset + 4);
    const trackStart = offset + 8;
    const trackEnd = Math.min(bytes.length, trackStart + chunkLen);
    offset = trackStart + chunkLen;

    if (chunkId !== 'MTrk') continue;

    let pos = trackStart;
    let tick = 0;
    let runningStatus = 0;
    const held = new Map<number, { startTick: number; velocity: number }>();

    while (pos < trackEnd) {
      const delta = readVlq(bytes, pos, trackEnd);
      tick += delta.value;
      pos = delta.next;
      if (pos >= trackEnd) break;

      let status = bytes[pos];
      if (status < 0x80) {
        if (runningStatus < 0x80) break;
        status = runningStatus;
      } else {
        pos += 1;
        if (status < 0xf0) {
          runningStatus = status;
        } else if (status === 0xf0 || status === 0xf7) {
          runningStatus = 0;
        }
      }

      if (status === 0xff) {
        if (pos >= trackEnd) break;
        const metaType = bytes[pos];
        pos += 1;
        const lenInfo = readVlq(bytes, pos, trackEnd);
        const metaStart = lenInfo.next;
        const metaEnd = Math.min(trackEnd, metaStart + lenInfo.value);
        pos = metaEnd;

        const payload = bytes.subarray(metaStart, metaEnd);
        if (metaType === 0x03 && !firstTrackTitle) {
          const text = decodeText(payload);
          if (text) firstTrackTitle = text;
        } else if (metaType === 0x51 && payload.length === 3 && suggestedBpm === null) {
          const usPerQuarter = (payload[0] << 16) | (payload[1] << 8) | payload[2];
          if (usPerQuarter > 0) {
            suggestedBpm = Math.max(20, Math.min(300, Math.round(60_000_000 / usPerQuarter)));
          }
        } else if (metaType === 0x58 && payload.length >= 2) {
          const num = payload[0];
          const den = 1 << payload[1];
          if (num > 0 && den > 0) {
            meterChanges.push({
              tick,
              label: `${num}/${den}`,
              beatsPerMeasure: num * (4 / den),
            });
          }
        } else if (metaType === 0x59 && payload.length >= 1 && !keyFound) {
          const sf = payload[0] > 127 ? payload[0] - 256 : payload[0];
          keySignature = fifthsToKeySignature(sf);
          keyFound = true;
        }
        continue;
      }

      if (status === 0xf0 || status === 0xf7) {
        const lenInfo = readVlq(bytes, pos, trackEnd);
        pos = Math.min(trackEnd, lenInfo.next + lenInfo.value);
        continue;
      }

      const cmd = status & 0xf0;
      const ch = status & 0x0f;

      if (cmd === 0xc0 || cmd === 0xd0) {
        pos = Math.min(trackEnd, pos + 1);
        continue;
      }

      if (cmd >= 0x80 && cmd <= 0xe0) {
        if (pos + 1 >= trackEnd) break;
        const d1 = bytes[pos] & 0x7f;
        const d2 = bytes[pos + 1] & 0x7f;
        pos += 2;

        const key = (ch << 8) | d1;
        if (cmd === 0x90 && d2 > 0) {
          const existing = held.get(key);
          if (existing && tick > existing.startTick) {
            rawNotes.push({
              trackIndex: trk,
              channel: ch,
              midi: d1,
              velocity: existing.velocity,
              startTick: existing.startTick,
              endTick: tick,
            });
          }
          held.set(key, { startTick: tick, velocity: d2 });
        } else if (cmd === 0x80 || (cmd === 0x90 && d2 === 0)) {
          const open = held.get(key);
          if (open) {
            held.delete(key);
            rawNotes.push({
              trackIndex: trk,
              channel: ch,
              midi: d1,
              velocity: open.velocity,
              startTick: open.startTick,
              endTick: Math.max(open.startTick + 1, tick),
            });
          }
        }
        continue;
      }

      break;
    }

    for (const [key, open] of held.entries()) {
      const ch = (key >> 8) & 0x0f;
      const midi = key & 0x7f;
      rawNotes.push({
        trackIndex: trk,
        channel: ch,
        midi,
        velocity: open.velocity,
        startTick: open.startTick,
        endTick: Math.max(open.startTick + Math.round(ppq / 4), tick),
      });
    }
  }

  // Prefer non-percussion notes unless percussion channel 9 is all there is
  const melodicNotes = rawNotes.filter((n) => n.channel !== 9);
  const effectiveNotes = melodicNotes.length > 0 ? melodicNotes : rawNotes;

  if (effectiveNotes.length === 0) {
    throw new Error('El archivo MIDI no contiene notas reproducibles.');
  }

  const byTrack = new Map<number, RawTrackNote[]>();
  for (const n of effectiveNotes) {
    const list = byTrack.get(n.trackIndex) ?? [];
    list.push(n);
    byTrack.set(n.trackIndex, list);
  }

  const trackStaffMap = new Map<number, 1 | 2>();
  if (byTrack.size >= 2) {
    const ranked = Array.from(byTrack.entries())
      .map(([trackIndex, list]) => ({
        trackIndex,
        median: medianPitch(list),
      }))
      .sort((a, b) => b.median - a.median || a.trackIndex - b.trackIndex);

    ranked.forEach((entry, idx) => {
      trackStaffMap.set(entry.trackIndex, idx === 0 ? 1 : 2);
    });
  }

  const handSplitMode = options.handSplitMode ?? 'E4';
  const splitMidi = resolveHandSplitMidi(
    handSplitMode,
    effectiveNotes.map((n) => ({ midi: n.midi, velocity: n.velocity, state: 'pressed' }))
  );

  let maxEndBeats = 0;
  for (const n of effectiveNotes) {
    const endBeats = n.endTick / ppq;
    if (endBeats > maxEndBeats) maxEndBeats = endBeats;
  }

  const sortedMeters = [...meterChanges].sort((a, b) => a.tick - b.tick);
  const primaryTimeSignature = sortedMeters[0]?.label ?? '4/4';
  const measures = buildMeasuresFromMeterChanges(maxEndBeats, ppq, sortedMeters);

  const sortedRaw = [...effectiveNotes].sort(
    (a, b) => a.startTick - b.startTick || a.midi - b.midi || a.trackIndex - b.trackIndex
  );

  const notes: ScoreNote[] = sortedRaw.map((raw, idx) => {
    const onsetBeats = Math.round((raw.startTick / ppq) * 10_000) / 10_000;
    const durationBeats = Math.max(
      0.03125,
      Math.round(((raw.endTick - raw.startTick) / ppq) * 10_000) / 10_000
    );
    const staff: 1 | 2 =
      trackStaffMap.get(raw.trackIndex) ??
      (assignClef(raw.midi, 'grand', splitMidi) === 'treble' ? 1 : 2);
    const loc = locateMeasureForBeat(onsetBeats, measures);

    return {
      id: `m-${idx + 1}`,
      midi: raw.midi,
      onsetBeats,
      durationBeats,
      velocity: raw.velocity,
      staff,
      measure: loc.measure,
      beatInMeasure: loc.beatInMeasure,
    };
  });

  const lastMeasure = measures[measures.length - 1];
  const totalBeats = lastMeasure
    ? Math.max(maxEndBeats, lastMeasure.startBeats + lastMeasure.durationBeats)
    : maxEndBeats;

  return {
    id: `score-midi-${Date.now()}`,
    title: options.title?.trim() || firstTrackTitle || 'Partitura MIDI',
    sourceFormat: 'midi',
    suggestedBpm: suggestedBpm ?? 120,
    timeSignature: primaryTimeSignature,
    keySignature,
    measures,
    notes,
    totalBeats: Math.round(totalBeats * 10_000) / 10_000,
  };
}
