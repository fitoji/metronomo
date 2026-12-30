import { extractMusicXmlFromMxl, isMxlBytes } from '@/lib/mxlUnzip';
import {
  fifthsToKeySignature,
  type LoadedScore,
  type ScoreMeasureMeta,
  type ScoreNote,
  type ScoreSourceFormat,
} from '@/lib/scoreTypes';
import {
  assignClef,
  resolveHandSplitMidi,
  type HandSplitMode,
  type KeySignatureId,
} from '@/lib/staffNotation';

export interface MusicXmlImportOptions {
  title?: string;
  handSplitMode?: HandSplitMode;
  sourceFormat?: Extract<ScoreSourceFormat, 'musicxml' | 'mxl'>;
}

const STEP_TO_SEMITONE: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

function childText(parent: Element | Document, tagName: string): string | null {
  const el = parent.getElementsByTagName(tagName)[0];
  return el?.textContent?.trim() ?? null;
}

function directChildrenByTag(parent: Element, tagName: string): Element[] {
  const result: Element[] = [];
  for (let i = 0; i < parent.children.length; i += 1) {
    const child = parent.children[i];
    if (child.tagName === tagName || child.localName === tagName) {
      result.push(child);
    }
  }
  return result;
}

function hasDirectChild(parent: Element, tagName: string): boolean {
  return directChildrenByTag(parent, tagName).length > 0;
}

function pitchElementToMidi(pitchEl: Element): number | null {
  const stepRaw = childText(pitchEl, 'step')?.toUpperCase() ?? '';
  const base = STEP_TO_SEMITONE[stepRaw];
  const octaveStr = childText(pitchEl, 'octave');
  if (base === undefined || octaveStr === null) return null;
  const octave = Number(octaveStr);
  const alter = Number(childText(pitchEl, 'alter') ?? '0');
  if (!Number.isFinite(octave)) return null;
  const safeAlter = Number.isFinite(alter) ? Math.round(alter) : 0;
  const midi = (octave + 1) * 12 + base + safeAlter;
  return Math.max(0, Math.min(127, midi));
}

function collectTieTypes(noteEl: Element): { hasStart: boolean; hasStop: boolean } {
  let hasStart = false;
  let hasStop = false;

  const tieEls = [
    ...directChildrenByTag(noteEl, 'tie'),
    ...Array.from(noteEl.getElementsByTagName('tied')),
  ];
  for (const el of tieEls) {
    const t = el.getAttribute('type')?.toLowerCase();
    if (t === 'start') hasStart = true;
    if (t === 'stop') hasStop = true;
  }
  return { hasStart, hasStop };
}

function chooseTargetPart(doc: Document): Element {
  const parts = Array.from(doc.getElementsByTagName('part'));
  if (parts.length === 0) {
    throw new Error('El archivo MusicXML no contiene ningún elemento <part>.');
  }
  if (parts.length === 1) return parts[0];

  // Prefer a 2-staff (Grand Staff piano) part when multiple parts exist
  for (const part of parts) {
    const stavesText = childText(part, 'staves');
    if (stavesText && Number(stavesText) >= 2) {
      return part;
    }
  }
  return parts[0];
}

/**
 * Parses an uncompressed MusicXML 3.x/4.x `<score-partwise>` document into a
 * beat-canonical `LoadedScore`, supporting 2-staff `<backup/>`, `<chord/>`,
 * pickup bars (`implicit="yes"`), and `<tie/>` duration merging.
 */
export function parseMusicXml(
  xmlText: string,
  options: MusicXmlImportOptions = {}
): LoadedScore {
  const cleaned = xmlText.replace(/^\uFEFF/, '').trim();
  const parser = new DOMParser();
  const doc = parser.parseFromString(cleaned, 'text/xml');
  const parserError = doc.getElementsByTagName('parsererror')[0];
  if (parserError) {
    throw new Error('Archivo MusicXML mal formado o inválido.');
  }

  const workTitle =
    options.title?.trim() ||
    childText(doc, 'work-title') ||
    childText(doc, 'movement-title') ||
    'Partitura MusicXML';

  const part = chooseTargetPart(doc);
  const measureEls = directChildrenByTag(part, 'measure');
  if (measureEls.length === 0) {
    throw new Error('La partitura MusicXML no contiene compases.');
  }

  let divisions = 1;
  let beatsNum = 4;
  let beatTypeDen = 4;
  let primaryTimeSignature: string | null = null;
  let keySignature: KeySignatureId = 'none';
  let keyFound = false;
  let suggestedBpm: number | null = null;
  let explicitStavesCount = 1;

  interface PendingNote {
    midi: number;
    onsetBeats: number;
    durationBeats: number;
    velocity: number;
    explicitStaff: 1 | 2 | null;
    voice: string;
    measure: number;
    beatInMeasure: number;
  }

  const emittedNotes: PendingNote[] = [];
  // Active tie starts keyed by `${staffOr0}:${voice}:${midi}` -> index in emittedNotes
  const openTies = new Map<string, number>();
  const measures: ScoreMeasureMeta[] = [];

  let globalMeasureStartBeats = 0;
  let regularMeasureCounter = 1;

  for (let mIdx = 0; mIdx < measureEls.length; mIdx += 1) {
    const measureEl = measureEls[mIdx];
    const isImplicitPickup =
      mIdx === 0 &&
      (measureEl.getAttribute('implicit') === 'yes' ||
        measureEl.getAttribute('number') === '0');

    const measureNumber = isImplicitPickup ? 0 : regularMeasureCounter;
    if (!isImplicitPickup) {
      regularMeasureCounter += 1;
    }

    let cursorDivs = 0;
    let maxCursorDivs = 0;
    let lastChordOnsetDivs = 0;

    for (let cIdx = 0; cIdx < measureEl.children.length; cIdx += 1) {
      const child = measureEl.children[cIdx];
      const tag = child.localName || child.tagName;

      if (tag === 'attributes') {
        const divText = childText(child, 'divisions');
        if (divText && Number(divText) > 0) {
          divisions = Number(divText);
        }
        const stavesText = childText(child, 'staves');
        if (stavesText && Number(stavesText) >= 2) {
          explicitStavesCount = 2;
        }
        const keyEl = child.getElementsByTagName('key')[0];
        if (keyEl && !keyFound) {
          const fifthsText = childText(keyEl, 'fifths');
          if (fifthsText !== null) {
            keySignature = fifthsToKeySignature(Number(fifthsText));
            keyFound = true;
          }
        }
        const timeEl = child.getElementsByTagName('time')[0];
        if (timeEl) {
          const b = Number(childText(timeEl, 'beats'));
          const bt = Number(childText(timeEl, 'beat-type'));
          if (b > 0 && bt > 0) {
            beatsNum = b;
            beatTypeDen = bt;
            if (!primaryTimeSignature) {
              primaryTimeSignature = `${b}/${bt}`;
            }
          }
        }
        continue;
      }

      if (tag === 'direction' || tag === 'sound') {
        if (suggestedBpm === null) {
          const soundEl =
            tag === 'sound' ? child : child.getElementsByTagName('sound')[0];
          const tempoAttr = soundEl?.getAttribute('tempo');
          if (tempoAttr && Number(tempoAttr) > 0) {
            suggestedBpm = Math.round(Number(tempoAttr));
          } else {
            const perMin = childText(child, 'per-minute');
            if (perMin && Number(perMin) > 0) {
              suggestedBpm = Math.round(Number(perMin));
            }
          }
        }
        continue;
      }

      if (tag === 'backup') {
        const dur = Number(childText(child, 'duration') ?? '0');
        if (Number.isFinite(dur) && dur > 0) {
          cursorDivs = Math.max(0, cursorDivs - dur);
        }
        continue;
      }

      if (tag === 'forward') {
        const dur = Number(childText(child, 'duration') ?? '0');
        if (Number.isFinite(dur) && dur > 0) {
          cursorDivs += dur;
          if (cursorDivs > maxCursorDivs) maxCursorDivs = cursorDivs;
        }
        continue;
      }

      if (tag === 'note') {
        // Skip grace notes (0 rhythmic duration in measure timeline)
        if (hasDirectChild(child, 'grace')) {
          continue;
        }

        const isChord = hasDirectChild(child, 'chord');
        const isRest = hasDirectChild(child, 'rest');
        const durDivs = Math.max(0, Number(childText(child, 'duration') ?? '0'));
        const onsetDivs = isChord ? lastChordOnsetDivs : cursorDivs;

        if (!isChord) {
          lastChordOnsetDivs = cursorDivs;
          cursorDivs += durDivs;
          if (cursorDivs > maxCursorDivs) maxCursorDivs = cursorDivs;
        } else if (onsetDivs + durDivs > maxCursorDivs) {
          maxCursorDivs = onsetDivs + durDivs;
        }

        if (isRest) continue;

        const pitchEl = directChildrenByTag(child, 'pitch')[0];
        if (!pitchEl) continue;
        const midi = pitchElementToMidi(pitchEl);
        if (midi === null) continue;

        const staffNum = Number(childText(child, 'staff') ?? '0');
        const explicitStaff: 1 | 2 | null =
          staffNum === 2 ? 2 : staffNum === 1 ? 1 : null;
        if (staffNum === 2) explicitStavesCount = 2;

        const voice = childText(child, 'voice') ?? '1';
        const dynAttr = child.getAttribute('dynamics');
        const velocity =
          dynAttr && Number(dynAttr) > 0
            ? Math.max(1, Math.min(127, Math.round(Number(dynAttr))))
            : 84;

        const localBeats = onsetDivs / divisions;
        const onsetBeats =
          Math.round((globalMeasureStartBeats + localBeats) * 10_000) / 10_000;
        const durationBeats = Math.max(
          0.03125,
          Math.round((durDivs / divisions) * 10_000) / 10_000
        );

        const { hasStart, hasStop } = collectTieTypes(child);
        const tieKey = `${explicitStaff ?? 0}:${voice}:${midi}`;

        if (hasStop && openTies.has(tieKey)) {
          const prevIdx = openTies.get(tieKey)!;
          emittedNotes[prevIdx].durationBeats =
            Math.round(
              (emittedNotes[prevIdx].durationBeats + durationBeats) * 10_000
            ) / 10_000;
          if (!hasStart) {
            openTies.delete(tieKey);
          }
          continue;
        }

        const newIdx = emittedNotes.length;
        emittedNotes.push({
          midi,
          onsetBeats,
          durationBeats,
          velocity,
          explicitStaff,
          voice,
          measure: measureNumber,
          beatInMeasure: Math.round((localBeats + 1) * 1000) / 1000,
        });

        if (hasStart) {
          openTies.set(tieKey, newIdx);
        }
      }
    }

    const nominalMeasureBeats = beatsNum * (4 / beatTypeDen);
    const actualMeasureBeats = maxCursorDivs / divisions;
    const measureDurationBeats = isImplicitPickup
      ? Math.max(0.25, actualMeasureBeats || nominalMeasureBeats)
      : Math.max(nominalMeasureBeats, actualMeasureBeats);

    measures.push({
      number: measureNumber,
      startBeats: Math.round(globalMeasureStartBeats * 10_000) / 10_000,
      durationBeats: Math.round(measureDurationBeats * 10_000) / 10_000,
      ...(isImplicitPickup ? { isPickup: true } : {}),
    });

    globalMeasureStartBeats += measureDurationBeats;
  }

  if (emittedNotes.length === 0) {
    throw new Error('La partitura MusicXML no contiene notas.');
  }

  const handSplitMode = options.handSplitMode ?? 'E4';
  const splitMidi = resolveHandSplitMidi(
    handSplitMode,
    emittedNotes.map((n) => ({ midi: n.midi, velocity: n.velocity, state: 'pressed' }))
  );

  const sorted = [...emittedNotes].sort(
    (a, b) => a.onsetBeats - b.onsetBeats || a.midi - b.midi
  );

  const notes: ScoreNote[] = sorted.map((item, idx) => {
    const staff: 1 | 2 =
      explicitStavesCount >= 2 && item.explicitStaff !== null
        ? item.explicitStaff
        : assignClef(item.midi, 'grand', splitMidi) === 'treble'
          ? 1
          : 2;

    return {
      id: `x-${idx + 1}`,
      midi: item.midi,
      onsetBeats: item.onsetBeats,
      durationBeats: item.durationBeats,
      velocity: item.velocity,
      staff,
      measure: item.measure,
      beatInMeasure: item.beatInMeasure,
    };
  });

  return {
    id: `score-xml-${Date.now()}`,
    title: workTitle,
    sourceFormat: options.sourceFormat ?? 'musicxml',
    suggestedBpm:
      suggestedBpm !== null ? Math.max(20, Math.min(300, suggestedBpm)) : 120,
    timeSignature: primaryTimeSignature ?? `${beatsNum}/${beatTypeDen}`,
    keySignature,
    measures,
    notes,
    totalBeats: Math.round(globalMeasureStartBeats * 10_000) / 10_000,
  };
}

/**
 * Unified importer for plain `.musicxml` / `.xml` strings or binary buffers,
 * as well as compressed `.mxl` ZIP buffers.
 */
export async function importMusicXmlOrMxl(
  input: string | ArrayBuffer | Uint8Array,
  options: Omit<MusicXmlImportOptions, 'sourceFormat'> = {}
): Promise<LoadedScore> {
  if (typeof input === 'string') {
    return parseMusicXml(input, { ...options, sourceFormat: 'musicxml' });
  }
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (isMxlBytes(bytes)) {
    const xmlText = await extractMusicXmlFromMxl(bytes);
    return parseMusicXml(xmlText, { ...options, sourceFormat: 'mxl' });
  }
  const xmlText = new TextDecoder('utf-8').decode(bytes);
  return parseMusicXml(xmlText, { ...options, sourceFormat: 'musicxml' });
}
