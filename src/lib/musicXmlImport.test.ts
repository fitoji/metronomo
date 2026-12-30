import { describe, expect, test } from 'vitest';
import { buildMusicXml } from '@/lib/midiExport';
import { importMusicXmlOrMxl, parseMusicXml } from '@/lib/musicXmlImport';
import { buildScoreColumns } from '@/lib/scoreTypes';

function writeUint16Le(arr: number[], val: number) {
  arr.push(val & 0xff, (val >>> 8) & 0xff);
}

function writeUint32Le(arr: number[], val: number) {
  arr.push(
    val & 0xff,
    (val >>> 8) & 0xff,
    (val >>> 16) & 0xff,
    (val >>> 24) & 0xff
  );
}

async function deflateRawBytes(data: Uint8Array): Promise<Uint8Array> {
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  const source = new ReadableStream<BufferSource>({
    start(controller) {
      controller.enqueue(copy);
      controller.close();
    },
  });
  const compressed = source.pipeThrough(new CompressionStream('deflate-raw'));
  const reader = compressed.getReader();
  const chunks: Uint8Array[] = [];
  let totalLen = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    totalLen += value.byteLength;
  }
  const merged = new Uint8Array(totalLen);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

async function buildTestMxlZip(files: { name: string; content: string; deflate?: boolean }[]): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const localChunks: number[] = [];
  const centralChunks: number[] = [];

  for (const file of files) {
    const nameBytes = Array.from(enc.encode(file.name));
    const raw = enc.encode(file.content);
    const compressed = file.deflate ? await deflateRawBytes(raw) : raw;
    const method = file.deflate ? 8 : 0;
    const localOffset = localChunks.length;

    // Local file header (0x04034b50)
    writeUint32Le(localChunks, 0x04034b50);
    writeUint16Le(localChunks, 20); // version needed
    writeUint16Le(localChunks, 0); // flags
    writeUint16Le(localChunks, method);
    writeUint16Le(localChunks, 0); // time
    writeUint16Le(localChunks, 0); // date
    writeUint32Le(localChunks, 0); // crc32 (not required by extractor)
    writeUint32Le(localChunks, compressed.length);
    writeUint32Le(localChunks, raw.length);
    writeUint16Le(localChunks, nameBytes.length);
    writeUint16Le(localChunks, 0); // extra len
    localChunks.push(...nameBytes, ...Array.from(compressed));

    // Central directory header (0x02014b50)
    writeUint32Le(centralChunks, 0x02014b50);
    writeUint16Le(centralChunks, 20); // version made by
    writeUint16Le(centralChunks, 20); // version needed
    writeUint16Le(centralChunks, 0); // flags
    writeUint16Le(centralChunks, method);
    writeUint16Le(centralChunks, 0);
    writeUint16Le(centralChunks, 0);
    writeUint32Le(centralChunks, 0);
    writeUint32Le(centralChunks, compressed.length);
    writeUint32Le(centralChunks, raw.length);
    writeUint16Le(centralChunks, nameBytes.length);
    writeUint16Le(centralChunks, 0); // extra
    writeUint16Le(centralChunks, 0); // comment
    writeUint16Le(centralChunks, 0); // disk
    writeUint16Le(centralChunks, 0); // internal attr
    writeUint32Le(centralChunks, 0); // external attr
    writeUint32Le(centralChunks, localOffset);
    centralChunks.push(...nameBytes);
  }

  const cdOffset = localChunks.length;
  const cdSize = centralChunks.length;
  const eocd: number[] = [];
  writeUint32Le(eocd, 0x06054b50);
  writeUint16Le(eocd, 0);
  writeUint16Le(eocd, 0);
  writeUint16Le(eocd, files.length);
  writeUint16Le(eocd, files.length);
  writeUint32Le(eocd, cdSize);
  writeUint32Le(eocd, cdOffset);
  writeUint16Le(eocd, 0);

  return new Uint8Array([...localChunks, ...centralChunks, ...eocd]);
}

describe('musicXmlImport & mxlUnzip', () => {
  test('round-trips buildMusicXml preserving title, key signature, grand staff and chords', () => {
    const xml = buildMusicXml(
      [
        { onsetMs: 0, durationMs: 500, midi: 48, velocity: 85 }, // C3 (staff 2)
        { onsetMs: 10, durationMs: 500, midi: 66, velocity: 90 }, // F#4 (staff 1)
        { onsetMs: 500, durationMs: 500, midi: 67, velocity: 88 }, // G4 (staff 1)
      ],
      {
        title: 'Preludio Sol Mayor',
        bpm: 120,
        keySignature: 'G',
        handSplitMode: 'E4',
      }
    );

    const score = parseMusicXml(xml);
    expect(score.title).toBe('Preludio Sol Mayor');
    expect(score.keySignature).toBe('G');
    expect(score.suggestedBpm).toBe(120);
    expect(score.notes).toHaveLength(3);

    expect(score.notes[0]).toMatchObject({ midi: 48, staff: 2, onsetBeats: 0 });
    expect(score.notes[1]).toMatchObject({ midi: 66, staff: 1, onsetBeats: 0 });
    expect(score.notes[2]).toMatchObject({ midi: 67, staff: 1, onsetBeats: 1 });
  });

  test('handles implicit pickup measure, 2-staff <backup/>, and merges <tie/> notes', () => {
    const polyXml = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="3.1">
  <work><work-title>Vals con Anacrusa</work-title></work>
  <part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
  <part id="P1">
    <measure number="0" implicit="yes">
      <attributes>
        <divisions>2</divisions>
        <key><fifths>-1</fifths></key>
        <time><beats>3</beats><beat-type>4</beat-type></time>
        <staves>2</staves>
      </attributes>
      <direction><sound tempo="108"/></direction>
      <note>
        <pitch><step>C</step><octave>5</octave></pitch>
        <duration>2</duration>
        <voice>1</voice>
        <staff>1</staff>
      </note>
    </measure>
    <measure number="1">
      <note>
        <pitch><step>F</step><octave>5</octave></pitch>
        <duration>4</duration>
        <tie type="start"/>
        <voice>1</voice>
        <staff>1</staff>
      </note>
      <note>
        <pitch><step>F</step><octave>5</octave></pitch>
        <duration>2</duration>
        <tie type="stop"/>
        <voice>1</voice>
        <staff>1</staff>
      </note>
      <backup><duration>6</duration></backup>
      <note>
        <pitch><step>F</step><octave>3</octave></pitch>
        <duration>6</duration>
        <voice>5</voice>
        <staff>2</staff>
      </note>
    </measure>
  </part>
</score-partwise>`;

    const score = parseMusicXml(polyXml);
    expect(score.title).toBe('Vals con Anacrusa');
    expect(score.keySignature).toBe('F');
    expect(score.timeSignature).toBe('3/4');
    expect(score.suggestedBpm).toBe(108);
    expect(score.measures).toHaveLength(2);
    expect(score.measures[0]).toEqual({
      number: 0,
      startBeats: 0,
      durationBeats: 1,
      isPickup: true,
    });
    expect(score.measures[1]).toEqual({
      number: 1,
      startBeats: 1,
      durationBeats: 3,
    });

    // Tied F5 (2 beats + 1 beat) must merge into a single 3-beat ScoreNote!
    expect(score.notes).toHaveLength(3);
    const pickupC5 = score.notes[0];
    const bassF3 = score.notes.find((n) => n.midi === 53)!;
    const tiedF5 = score.notes.find((n) => n.midi === 77)!;

    expect(pickupC5).toMatchObject({ midi: 72, measure: 0, onsetBeats: 0, durationBeats: 1 });
    expect(bassF3).toMatchObject({ midi: 53, staff: 2, measure: 1, onsetBeats: 1, durationBeats: 3 });
    expect(tiedF5).toMatchObject({ midi: 77, staff: 1, measure: 1, onsetBeats: 1, durationBeats: 3 });

    const cols = buildScoreColumns(score.notes, 'both');
    expect(cols).toHaveLength(2);
  });

  test('extracts and parses a deflate-compressed .mxl archive via META-INF/container.xml', async () => {
    const xml = buildMusicXml(
      [{ onsetMs: 0, durationMs: 500, midi: 60, velocity: 90 }],
      { title: 'Comprimido MXL', bpm: 100, keySignature: 'D' }
    );
    const containerXml = `<?xml version="1.0" encoding="UTF-8"?>
<container>
  <rootfiles>
    <rootfile full-path="scores/pieza.musicxml"/>
  </rootfiles>
</container>`;

    const mxlBytes = await buildTestMxlZip([
      { name: 'META-INF/container.xml', content: containerXml, deflate: false },
      { name: 'scores/pieza.musicxml', content: xml, deflate: true },
    ]);

    const score = await importMusicXmlOrMxl(mxlBytes);
    expect(score.sourceFormat).toBe('mxl');
    expect(score.title).toBe('Comprimido MXL');
    expect(score.keySignature).toBe('D');
    expect(score.suggestedBpm).toBe(100);
    expect(score.notes).toHaveLength(1);
    expect(score.notes[0].midi).toBe(60);
  });
});
