import { describe, expect, test } from 'vitest';
import {
  balancePanelDisplayLR,
  buildAmbienceSet,
  buildAppConnectHandshake,
  buildBrillianceSet,
  buildDualBalanceSet,
  buildDualTone1OctaveShiftSet,
  buildDualTone2OctaveShiftSet,
  buildKeyboardModeSet,
  buildKeyTouchSet,
  buildKeyTransposeSet,
  buildMasterCoarseTuningRealtime,
  buildMasterTuningSetHz,
  buildMasterVolumeSet,
  buildMetronomeBeatSet,
  buildMetronomePatternSet,
  buildMetronomeSwitchSet,
  buildMetronomeTempoSet,
  buildMetronomeToneSet,
  buildMetronomeVolumeSet,
  buildPianoSettingsReadRequests,
  buildRolandDt1,
  buildRolandRq1,
  buildSplitBalanceSet,
  buildSplitLeftOctaveShiftSet,
  buildSplitPointSet,
  buildSplitRightOctaveShiftSet,
  buildToneForDualSet,
  buildToneForSingleRead,
  buildToneForSingleSet,
  buildToneForSplitSet,
  buildTwinPianoModeSet,
  decodeRolandDt1Event,
  decodeToneSingleDt1,
  masterTuningHzFromRaw,
  masterTuningRawFromHz,
  parseRolandDt1,
  rolandChecksum,
} from '@/lib/rolandSysex';
import {
  findRolandToneByDt1,
  getRolandToneDt1Encoding,
  ROLAND_FP30X_TONES,
  toneUsesBankProgram,
} from '@/lib/rolandFp30x';

describe('rolandSysex', () => {
  test('computes Roland 7-bit checksum accurately', () => {
    expect(rolandChecksum([0x01, 0x00, 0x03, 0x06, 0x01])).toBe(0x75);
    expect(rolandChecksum([0x00, 0x00, 0x00, 0x00])).toBe(0x00);
  });

  test('builds app_connect_handshake DT1 frame (01 00 03 06 = 01)', () => {
    expect(buildAppConnectHandshake()).toEqual([
      0xf0, 0x41, 0x10, 0x00, 0x00, 0x00, 0x28, 0x12, 0x01, 0x00, 0x03, 0x06, 0x01,
      0x75, 0xf7,
    ]);
  });

  test('builds RQ1 and DT1 for toneForSingle and validates incoming checksum', () => {
    const rq1 = buildToneForSingleRead();
    expect(rq1.slice(0, 8)).toEqual([0xf0, 0x41, 0x10, 0x00, 0x00, 0x00, 0x28, 0x11]);
    expect(parseRolandDt1(rq1)).toBeNull();

    const dt1 = buildToneForSingleSet(1, 0);
    const parsed = parseRolandDt1(dt1);
    expect(parsed).toEqual({
      address: [0x01, 0x00, 0x02, 0x07],
      data: [1, 0, 0],
    });
    expect(decodeToneSingleDt1(parsed!.address, parsed!.data)).toEqual({
      categoryIndex: 1,
      toneIndex: 0,
    });

    const corrupted = [...dt1];
    corrupted[corrupted.length - 2] = (corrupted[corrupted.length - 2] + 1) & 0x7f;
    expect(parseRolandDt1(corrupted)).toBeNull();

    const malformed = buildRolandDt1([0x01, 0x00, 0x02, 0x13], [64]);
    malformed[0] = 0x90;
    expect(parseRolandDt1(malformed)).toBeNull();
    expect(buildRolandRq1([0x01, 0x00, 0x02, 0x13], [0x00, 0x00, 0x00, 0x01])[7]).toBe(0x11);
  });

  test('builds and decodes Piano Settings DT1/RQ1 frames and tuning conversion', () => {
    expect(masterTuningRawFromHz(440.0)).toBe(256);
    expect(masterTuningHzFromRaw(256)).toBe(440.0);
    expect(masterTuningRawFromHz(442.0)).toBe(276);
    expect(masterTuningHzFromRaw(276)).toBe(442.0);

    expect(buildPianoSettingsReadRequests()).toHaveLength(20);

    const mvParsed = parseRolandDt1(buildMasterVolumeSet(85));
    expect(decodeRolandDt1Event(mvParsed!.address, mvParsed!.data)).toEqual({
      type: 'masterVolume',
      value: 85,
    });

    const ktParsed = parseRolandDt1(buildKeyTouchSet(4));
    expect(decodeRolandDt1Event(ktParsed!.address, ktParsed!.data)).toEqual({
      type: 'keyTouch',
      index: 4,
    });

    const brParsed = parseRolandDt1(buildBrillianceSet(-1));
    expect(decodeRolandDt1Event(brParsed!.address, brParsed!.data)).toEqual({
      type: 'brilliance',
      value: -1,
    });

    const ambParsed = parseRolandDt1(buildAmbienceSet(7));
    expect(decodeRolandDt1Event(ambParsed!.address, ambParsed!.data)).toEqual({
      type: 'ambience',
      value: 7,
    });

    const mtParsed = parseRolandDt1(buildMasterTuningSetHz(442.0));
    expect(decodeRolandDt1Event(mtParsed!.address, mtParsed!.data)).toEqual({
      type: 'masterTuning',
      raw: 276,
      hz: 442.0,
    });

    const trFrame = buildKeyTransposeSet(2);
    expect(trFrame.slice(8, 13)).toEqual([0x01, 0x00, 0x03, 0x07, 66]);
    const trReadReply = buildRolandDt1([0x01, 0x00, 0x01, 0x01], [62]);
    const trParsed = parseRolandDt1(trReadReply);
    expect(decodeRolandDt1Event(trParsed!.address, trParsed!.data)).toEqual({
      type: 'keyTranspose',
      semitones: -2,
    });

    expect(buildMasterCoarseTuningRealtime(-3)).toEqual([
      0xf0, 0x7f, 0x7f, 0x04, 0x04, 0x00, 61, 0xf7,
    ]);
  });

  test('builds and decodes Single/Split/Dual/Twin keyboard mode DT1 frames', () => {
    expect(balancePanelDisplayLR(9)).toEqual([9, 9]);
    expect(balancePanelDisplayLR(0)).toEqual([9, 1]);
    expect(balancePanelDisplayLR(18)).toEqual([1, 9]);

    const km = parseRolandDt1(buildKeyboardModeSet(2));
    expect(decodeRolandDt1Event(km!.address, km!.data)).toEqual({
      type: 'keyboardMode',
      mode: 2,
    });

    const sp = parseRolandDt1(buildSplitPointSet(54));
    expect(decodeRolandDt1Event(sp!.address, sp!.data)).toEqual({
      type: 'splitPoint',
      value: 54,
    });

    const sb = parseRolandDt1(buildSplitBalanceSet(12));
    expect(decodeRolandDt1Event(sb!.address, sb!.data)).toEqual({
      type: 'splitBalance',
      panelValue: 12,
    });

    const db = parseRolandDt1(buildDualBalanceSet(6));
    expect(decodeRolandDt1Event(db!.address, db!.data)).toEqual({
      type: 'dualBalance',
      panelValue: 6,
    });

    const sl = parseRolandDt1(buildSplitLeftOctaveShiftSet(-1));
    expect(decodeRolandDt1Event(sl!.address, sl!.data)).toEqual({
      type: 'splitLeftOctaveShift',
      value: -1,
    });

    const sr = parseRolandDt1(buildSplitRightOctaveShiftSet(2));
    expect(decodeRolandDt1Event(sr!.address, sr!.data)).toEqual({
      type: 'splitRightOctaveShift',
      value: 2,
    });

    const dt1Oct = parseRolandDt1(buildDualTone1OctaveShiftSet(1));
    expect(decodeRolandDt1Event(dt1Oct!.address, dt1Oct!.data)).toEqual({
      type: 'dualTone1OctaveShift',
      value: 1,
    });

    const dt2Oct = parseRolandDt1(buildDualTone2OctaveShiftSet(-2));
    expect(decodeRolandDt1Event(dt2Oct!.address, dt2Oct!.data)).toEqual({
      type: 'dualTone2OctaveShift',
      value: -2,
    });

    const tw = parseRolandDt1(buildTwinPianoModeSet(1));
    expect(decodeRolandDt1Event(tw!.address, tw!.data)).toEqual({
      type: 'twinPianoMode',
      mode: 1,
    });

    const ts = parseRolandDt1(buildToneForSplitSet(6, 5));
    expect(decodeRolandDt1Event(ts!.address, ts!.data)).toEqual({
      type: 'toneSplitLeft',
      categoryIndex: 6,
      toneIndex: 5,
    });

    const td = parseRolandDt1(buildToneForDualSet(3, 1));
    expect(decodeRolandDt1Event(td!.address, td!.data)).toEqual({
      type: 'toneDualLayer',
      categoryIndex: 3,
      toneIndex: 1,
    });
  });

  test('builds and decodes FP-30X internal metronome DT1 frames', () => {
    expect(buildMetronomeSwitchSet(true).slice(8, 13)).toEqual([
      0x01, 0x00, 0x03, 0x1a, 1,
    ]);
    const statusReply = parseRolandDt1(
      buildRolandDt1([0x01, 0x00, 0x01, 0x0f], [1])
    );
    expect(decodeRolandDt1Event(statusReply!.address, statusReply!.data)).toEqual({
      type: 'metronomeStatus',
      on: true,
    });

    expect(buildMetronomeTempoSet(140).slice(8, 14)).toEqual([
      0x01, 0x00, 0x03, 0x09, 1, 12,
    ]);
    const tempoReply = parseRolandDt1(
      buildRolandDt1([0x01, 0x00, 0x01, 0x08], [1, 12])
    );
    expect(decodeRolandDt1Event(tempoReply!.address, tempoReply!.data)).toEqual({
      type: 'sequencerTempo',
      bpm: 140,
    });

    const vol = parseRolandDt1(buildMetronomeVolumeSet(8));
    expect(decodeRolandDt1Event(vol!.address, vol!.data)).toEqual({
      type: 'metronomeVolume',
      value: 8,
    });

    const tone = parseRolandDt1(buildMetronomeToneSet(3));
    expect(decodeRolandDt1Event(tone!.address, tone!.data)).toEqual({
      type: 'metronomeTone',
      index: 3,
    });

    const beat = parseRolandDt1(buildMetronomeBeatSet(3));
    expect(decodeRolandDt1Event(beat!.address, beat!.data)).toEqual({
      type: 'metronomeBeat',
      value: 3,
    });

    const pattern = parseRolandDt1(buildMetronomePatternSet(4));
    expect(decodeRolandDt1Event(pattern!.address, pattern!.data)).toEqual({
      type: 'metronomePattern',
      index: 4,
    });
  });

  test('round-trips DT1 encoding for every panel category tone in the 153-tone catalog', () => {
    const dt1Tones = ROLAND_FP30X_TONES.filter((t) => !toneUsesBankProgram(t));
    expect(dt1Tones).toHaveLength(52);

    for (const tone of dt1Tones) {
      const { categoryIndex, toneIndex } = getRolandToneDt1Encoding(tone);
      const frame = buildToneForSingleSet(categoryIndex, toneIndex);
      const parsed = parseRolandDt1(frame);
      expect(parsed).not.toBeNull();
      const decoded = decodeToneSingleDt1(parsed!.address, parsed!.data);
      expect(decoded).toEqual({ categoryIndex, toneIndex });
      expect(findRolandToneByDt1(decoded!.categoryIndex, decoded!.toneIndex)?.id).toBe(
        tone.id
      );
    }
  });
});
