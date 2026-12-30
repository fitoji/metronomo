export const ROLAND_ID = 0x41;
export const ROLAND_DEVICE_ID = 0x10;
export const FP30X_MODEL_ID = [0x00, 0x00, 0x00, 0x28] as const;
export const ROLAND_CMD_RQ1 = 0x11;
export const ROLAND_CMD_DT1 = 0x12;

export const MASTER_VOLUME_DT1_MAX = 100;
export const MASTER_TUNING_REF_HZ = 440.0;
export const MASTER_TUNING_MIN_HZ = 415.3;
export const MASTER_TUNING_MAX_HZ = 466.2;
export const MASTER_TUNING_MIN_RAW = 9;
export const MASTER_TUNING_MAX_RAW = 518;

export const KEY_TOUCH_OPTIONS = [
  { value: 0, label: 'Fija (Fix)' },
  { value: 1, label: 'Muy ligera (Super Light)' },
  { value: 2, label: 'Ligera (Light)' },
  { value: 3, label: 'Media (Medium)' },
  { value: 4, label: 'Fuerte (Heavy)' },
  { value: 5, label: 'Muy fuerte (Super Heavy)' },
] as const;

export const BRILLIANCE_OPTIONS = [
  { value: -1, label: 'Suave (-1)' },
  { value: 0, label: 'Normal (0)' },
  { value: 1, label: 'Brillante (+1)' },
] as const;

export const KEYBOARD_MODE_OPTIONS = [
  { value: 0, label: 'Single' },
  { value: 1, label: 'Split' },
  { value: 2, label: 'Dual' },
  { value: 3, label: 'Twin' },
] as const;

export const TWIN_PIANO_MODE_OPTIONS = [
  { value: 0, label: 'Pair (Idénticos)' },
  { value: 1, label: 'Individual' },
] as const;

export const METRONOME_TONE_OPTIONS = [
  { value: 0, label: 'Click' },
  { value: 1, label: 'Electronic' },
  { value: 2, label: 'Voz (JP)' },
  { value: 3, label: 'Voz (EN)' },
] as const;

export const METRONOME_BEAT_OPTIONS = [
  { value: 0, label: '0/4' },
  { value: 1, label: '2/4' },
  { value: 2, label: '3/4' },
  { value: 3, label: '4/4' },
  { value: 4, label: '5/4' },
  { value: 5, label: '6/4' },
] as const;

export const METRONOME_PATTERN_OPTIONS = [
  { value: 0, label: 'Off' },
  { value: 1, label: '♫ (Corcheas)' },
  { value: 2, label: '♪♪♪₃ (Tresillo)' },
  { value: 3, label: '♫₂ (Tresillo 2)' },
  { value: 4, label: '♬ (Semicorcheas)' },
  { value: 5, label: '♬₃ (Tresillo 16)' },
  { value: 6, label: '♩ (Negra)' },
  { value: 7, label: '♪ (Corchea)' },
] as const;

export const DEFAULT_SPLIT_POINT_MIDI = 54;
export const DEFAULT_BALANCE_PANEL = 9;
export const MIDI_DUAL_MAIN_VOLUME_CH = 4;
export const MIDI_DUAL_LAYER_VOLUME_CH = 2;

export type RolandAddress4 = readonly [number, number, number, number];

export interface ParsedRolandDt1 {
  address: [number, number, number, number];
  data: number[];
}

export interface RolandPianoSettings {
  masterVolume: number;
  keyTouch: number;
  brilliance: number;
  ambience: number;
  masterTuningHz: number;
  keyTranspose: number | null;
}

export const DEFAULT_ROLAND_PIANO_SETTINGS: RolandPianoSettings = {
  masterVolume: MASTER_VOLUME_DT1_MAX,
  keyTouch: 3,
  brilliance: 0,
  ambience: 1,
  masterTuningHz: MASTER_TUNING_REF_HZ,
  keyTranspose: 0,
};

export interface RolandKeyboardModeState {
  mode: 0 | 1 | 2 | 3;
  splitPoint: number;
  splitBalance: number;
  splitLeftOctaveShift: number;
  splitRightOctaveShift: number;
  dualBalance: number;
  dualTone1OctaveShift: number;
  dualTone2OctaveShift: number;
  twinMode: 0 | 1;
  splitLeftToneDt1: { categoryIndex: number; toneIndex: number } | null;
  dualLayerToneDt1: { categoryIndex: number; toneIndex: number } | null;
}

export const DEFAULT_ROLAND_KEYBOARD_MODE_STATE: RolandKeyboardModeState = {
  mode: 0,
  splitPoint: DEFAULT_SPLIT_POINT_MIDI,
  splitBalance: DEFAULT_BALANCE_PANEL,
  splitLeftOctaveShift: 0,
  splitRightOctaveShift: 0,
  dualBalance: DEFAULT_BALANCE_PANEL,
  dualTone1OctaveShift: 0,
  dualTone2OctaveShift: 0,
  twinMode: 0,
  splitLeftToneDt1: null,
  dualLayerToneDt1: null,
};

export interface RolandMetronomeState {
  on: boolean;
  bpm: number;
  volume: number;
  tone: number;
  beat: number;
  pattern: number;
}

export const DEFAULT_ROLAND_METRONOME_STATE: RolandMetronomeState = {
  on: false,
  bpm: 120,
  volume: 5,
  tone: 0,
  beat: 3,
  pattern: 0,
};

export type RolandDt1Event =
  | { type: 'masterVolume'; value: number }
  | { type: 'keyTouch'; index: number }
  | { type: 'brilliance'; value: number }
  | { type: 'ambience'; value: number }
  | { type: 'masterTuning'; raw: number; hz: number }
  | { type: 'keyTranspose'; semitones: number }
  | { type: 'toneSingle'; categoryIndex: number; toneIndex: number }
  | { type: 'toneSplitLeft'; categoryIndex: number; toneIndex: number }
  | { type: 'toneDualLayer'; categoryIndex: number; toneIndex: number }
  | { type: 'keyboardMode'; mode: 0 | 1 | 2 | 3 }
  | { type: 'splitPoint'; value: number }
  | { type: 'splitBalance'; panelValue: number }
  | { type: 'splitLeftOctaveShift'; value: number }
  | { type: 'splitRightOctaveShift'; value: number }
  | { type: 'dualBalance'; panelValue: number }
  | { type: 'dualTone1OctaveShift'; value: number }
  | { type: 'dualTone2OctaveShift'; value: number }
  | { type: 'twinPianoMode'; mode: 0 | 1 }
  | { type: 'metronomeStatus'; on: boolean }
  | { type: 'sequencerTempo'; bpm: number }
  | { type: 'metronomeVolume'; value: number }
  | { type: 'metronomeTone'; index: number }
  | { type: 'metronomeBeat'; value: number }
  | { type: 'metronomePattern'; index: number };

export function rolandChecksum(values: readonly number[]): number {
  let sum = 0;
  for (const value of values) {
    sum += value & 0x7f;
  }
  return (128 - (sum % 128)) % 128;
}

export function buildRolandDt1(
  address: RolandAddress4,
  data: readonly number[]
): number[] {
  const sanitizedAddress = address.map((b) => b & 0x7f);
  const sanitizedData = data.map((b) => b & 0x7f);
  const payload = [...sanitizedAddress, ...sanitizedData];
  return [
    0xf0,
    ROLAND_ID,
    ROLAND_DEVICE_ID,
    ...FP30X_MODEL_ID,
    ROLAND_CMD_DT1,
    ...payload,
    rolandChecksum(payload),
    0xf7,
  ];
}

export function buildRolandRq1(
  address: RolandAddress4,
  size: RolandAddress4
): number[] {
  const sanitizedAddress = address.map((b) => b & 0x7f);
  const sanitizedSize = size.map((b) => b & 0x7f);
  const payload = [...sanitizedAddress, ...sanitizedSize];
  return [
    0xf0,
    ROLAND_ID,
    ROLAND_DEVICE_ID,
    ...FP30X_MODEL_ID,
    ROLAND_CMD_RQ1,
    ...payload,
    rolandChecksum(payload),
    0xf7,
  ];
}

export function buildAppConnectHandshake(): number[] {
  return buildRolandDt1([0x01, 0x00, 0x03, 0x06], [0x01]);
}

export function buildToneForSingleSet(
  categoryIndex: number,
  toneIndex: number
): number[] {
  const safeCat = Math.max(0, Math.min(127, Math.round(categoryIndex)));
  const safeNum = Math.max(0, Math.round(toneIndex));
  return buildRolandDt1(
    [0x01, 0x00, 0x02, 0x07],
    [safeCat, Math.floor(safeNum / 128) & 0x7f, safeNum % 128]
  );
}

export function buildToneForSingleRead(): number[] {
  return buildRolandRq1([0x01, 0x00, 0x02, 0x07], [0x00, 0x00, 0x00, 0x03]);
}

export function masterTuningRawFromHz(hz: number): number {
  const clamped = Math.max(MASTER_TUNING_MIN_HZ, Math.min(MASTER_TUNING_MAX_HZ, hz));
  const raw = Math.round(clamped * 10 - 4144);
  return Math.max(MASTER_TUNING_MIN_RAW, Math.min(MASTER_TUNING_MAX_RAW, raw));
}

export function masterTuningHzFromRaw(raw: number): number {
  const clamped = Math.max(
    MASTER_TUNING_MIN_RAW,
    Math.min(MASTER_TUNING_MAX_RAW, Math.round(raw))
  );
  return (4144 + clamped) / 10;
}

export function buildMasterVolumeSet(value0To100: number): number[] {
  const clamped = Math.max(0, Math.min(MASTER_VOLUME_DT1_MAX, Math.round(value0To100)));
  return buildRolandDt1([0x01, 0x00, 0x02, 0x13], [clamped]);
}

export function buildMasterVolumeRead(): number[] {
  return buildRolandRq1([0x01, 0x00, 0x02, 0x13], [0x00, 0x00, 0x00, 0x01]);
}

export function buildKeyTouchSet(value0To5: number): number[] {
  const clamped = Math.max(0, Math.min(5, Math.round(value0To5)));
  return buildRolandDt1([0x01, 0x00, 0x02, 0x1d], [clamped]);
}

export function buildKeyTouchRead(): number[] {
  return buildRolandRq1([0x01, 0x00, 0x02, 0x1d], [0x00, 0x00, 0x00, 0x01]);
}

export function buildBrillianceSet(valueNeg1To1: number): number[] {
  const clamped = Math.max(-1, Math.min(1, Math.round(valueNeg1To1)));
  return buildRolandDt1([0x01, 0x00, 0x02, 0x1c], [64 + clamped]);
}

export function buildBrillianceRead(): number[] {
  return buildRolandRq1([0x01, 0x00, 0x02, 0x1c], [0x00, 0x00, 0x00, 0x01]);
}

export function buildAmbienceSet(value0To10: number): number[] {
  const clamped = Math.max(0, Math.min(10, Math.round(value0To10)));
  return buildRolandDt1([0x01, 0x00, 0x02, 0x1a], [clamped]);
}

export function buildAmbienceRead(): number[] {
  return buildRolandRq1([0x01, 0x00, 0x02, 0x1a], [0x00, 0x00, 0x00, 0x01]);
}

export function buildMasterTuningSetHz(hz: number): number[] {
  const raw = masterTuningRawFromHz(hz);
  return buildRolandDt1([0x01, 0x00, 0x02, 0x18], [Math.floor(raw / 128) & 0x7f, raw % 128]);
}

export function buildMasterTuningRead(): number[] {
  return buildRolandRq1([0x01, 0x00, 0x02, 0x18], [0x00, 0x00, 0x00, 0x02]);
}

export function buildKeyTransposeSet(semitones: number): number[] {
  const clamped = Math.max(-6, Math.min(5, Math.round(semitones)));
  return buildRolandDt1([0x01, 0x00, 0x03, 0x07], [64 + clamped]);
}

export function buildKeyTransposeRead(): number[] {
  return buildRolandRq1([0x01, 0x00, 0x01, 0x01], [0x00, 0x00, 0x00, 0x01]);
}

export function buildMasterCoarseTuningRealtime(semitones: number): number[] {
  const clamped = Math.max(-24, Math.min(24, Math.round(semitones)));
  return [0xf0, 0x7f, 0x7f, 0x04, 0x04, 0x00, (0x40 + clamped) & 0x7f, 0xf7];
}

export function buildKeyboardModeSet(mode: number): number[] {
  const clamped = Math.max(0, Math.min(3, Math.round(mode)));
  return buildRolandDt1([0x01, 0x00, 0x02, 0x00], [clamped]);
}

export function buildKeyboardModeRead(): number[] {
  return buildRolandRq1([0x01, 0x00, 0x02, 0x00], [0x00, 0x00, 0x00, 0x01]);
}

export function buildSplitPointSet(noteMidi: number): number[] {
  const clamped = Math.max(0, Math.min(127, Math.round(noteMidi)));
  return buildRolandDt1([0x01, 0x00, 0x02, 0x01], [clamped]);
}

export function buildSplitPointRead(): number[] {
  return buildRolandRq1([0x01, 0x00, 0x02, 0x01], [0x00, 0x00, 0x00, 0x01]);
}

export function balancePanelDisplayLR(panelValue: number): [number, number] {
  const v = Math.max(0, Math.min(18, Math.round(panelValue)));
  if (v <= 9) {
    return [9, 1 + Math.floor((8 * v) / 9)];
  }
  return [1 + Math.floor((8 * (18 - v)) / 9), 9];
}

export function splitBalanceSysexByte(panelValue: number): number {
  const v = Math.max(0, Math.min(18, Math.round(panelValue)));
  return Math.max(0, Math.min(127, 64 + (v - 9)));
}

export function splitBalancePanelFromSysexByte(raw: number): number {
  if (raw >= 0 && raw <= 18) return Math.round(raw);
  return Math.max(0, Math.min(18, Math.round(raw - 64 + 9)));
}

export function buildSplitBalanceSet(panelValue: number): number[] {
  return buildRolandDt1([0x01, 0x00, 0x02, 0x03], [splitBalanceSysexByte(panelValue)]);
}

export function buildSplitBalanceRead(): number[] {
  return buildRolandRq1([0x01, 0x00, 0x02, 0x03], [0x00, 0x00, 0x00, 0x01]);
}

export function dualBalanceSysexByte(panelValue: number): number {
  const v = Math.max(0, Math.min(18, Math.round(panelValue)));
  return Math.max(0, Math.min(127, 64 + (v - 9) * 3));
}

export function dualBalancePanelFromSysexByte(raw: number): number {
  if (raw >= 0 && raw <= 18) return Math.round(raw);
  return Math.max(0, Math.min(18, Math.round((raw - 64) / 3 + 9)));
}

export function buildDualBalanceSet(panelValue: number): number[] {
  return buildRolandDt1([0x01, 0x00, 0x02, 0x05], [dualBalanceSysexByte(panelValue)]);
}

export function buildDualBalanceRead(): number[] {
  return buildRolandRq1([0x01, 0x00, 0x02, 0x05], [0x00, 0x00, 0x00, 0x01]);
}

export function buildSplitLeftOctaveShiftSet(octave: number): number[] {
  const clamped = Math.max(-3, Math.min(3, Math.round(octave)));
  return buildRolandDt1([0x01, 0x00, 0x02, 0x02], [64 + clamped]);
}

export function buildSplitLeftOctaveShiftRead(): number[] {
  return buildRolandRq1([0x01, 0x00, 0x02, 0x02], [0x00, 0x00, 0x00, 0x01]);
}

export function buildSplitRightOctaveShiftSet(octave: number): number[] {
  const clamped = Math.max(-3, Math.min(3, Math.round(octave)));
  return buildRolandDt1([0x01, 0x00, 0x02, 0x16], [64 + clamped]);
}

export function buildSplitRightOctaveShiftRead(): number[] {
  return buildRolandRq1([0x01, 0x00, 0x02, 0x16], [0x00, 0x00, 0x00, 0x01]);
}

export function buildDualTone1OctaveShiftSet(octave: number): number[] {
  const clamped = Math.max(-3, Math.min(3, Math.round(octave)));
  return buildRolandDt1([0x01, 0x00, 0x02, 0x17], [64 + clamped]);
}

export function buildDualTone1OctaveShiftRead(): number[] {
  return buildRolandRq1([0x01, 0x00, 0x02, 0x17], [0x00, 0x00, 0x00, 0x01]);
}

export function buildDualTone2OctaveShiftSet(octave: number): number[] {
  const clamped = Math.max(-3, Math.min(3, Math.round(octave)));
  return buildRolandDt1([0x01, 0x00, 0x02, 0x04], [64 + clamped]);
}

export function buildDualTone2OctaveShiftRead(): number[] {
  return buildRolandRq1([0x01, 0x00, 0x02, 0x04], [0x00, 0x00, 0x00, 0x01]);
}

export function buildTwinPianoModeSet(mode: number): number[] {
  const clamped = Math.max(0, Math.min(1, Math.round(mode)));
  return buildRolandDt1([0x01, 0x00, 0x02, 0x06], [clamped]);
}

export function buildTwinPianoModeRead(): number[] {
  return buildRolandRq1([0x01, 0x00, 0x02, 0x06], [0x00, 0x00, 0x00, 0x01]);
}

export function buildToneForSplitSet(
  categoryIndex: number,
  toneIndex: number
): number[] {
  const safeCat = Math.max(0, Math.min(127, Math.round(categoryIndex)));
  const safeNum = Math.max(0, Math.round(toneIndex));
  return buildRolandDt1(
    [0x01, 0x00, 0x02, 0x0a],
    [safeCat, Math.floor(safeNum / 128) & 0x7f, safeNum % 128]
  );
}

export function buildToneForDualSet(
  categoryIndex: number,
  toneIndex: number
): number[] {
  const safeCat = Math.max(0, Math.min(127, Math.round(categoryIndex)));
  const safeNum = Math.max(0, Math.round(toneIndex));
  return buildRolandDt1(
    [0x01, 0x00, 0x02, 0x0d],
    [safeCat, Math.floor(safeNum / 128) & 0x7f, safeNum % 128]
  );
}

export function buildToneForSplitRead(): number[] {
  return buildRolandRq1([0x01, 0x00, 0x02, 0x0a], [0x00, 0x00, 0x00, 0x03]);
}

export function buildToneForDualRead(): number[] {
  return buildRolandRq1([0x01, 0x00, 0x02, 0x0d], [0x00, 0x00, 0x00, 0x03]);
}

export function buildMetronomeSwitchSet(on: boolean): number[] {
  return buildRolandDt1([0x01, 0x00, 0x03, 0x1a], [on ? 0x01 : 0x00]);
}

export function buildMetronomeStatusRead(): number[] {
  return buildRolandRq1([0x01, 0x00, 0x01, 0x0f], [0x00, 0x00, 0x00, 0x01]);
}

export function buildMetronomeTempoSet(bpm: number): number[] {
  const clamped = Math.max(10, Math.min(500, Math.round(bpm)));
  return buildRolandDt1(
    [0x01, 0x00, 0x03, 0x09],
    [Math.floor(clamped / 128) & 0x7f, clamped % 128]
  );
}

export function buildMetronomeTempoRead(): number[] {
  return buildRolandRq1([0x01, 0x00, 0x01, 0x08], [0x00, 0x00, 0x00, 0x02]);
}

export function buildMetronomeVolumeSet(value0To10: number): number[] {
  const clamped = Math.max(0, Math.min(10, Math.round(value0To10)));
  return buildRolandDt1([0x01, 0x00, 0x02, 0x21], [clamped]);
}

export function buildMetronomeVolumeRead(): number[] {
  return buildRolandRq1([0x01, 0x00, 0x02, 0x21], [0x00, 0x00, 0x00, 0x01]);
}

export function buildMetronomeToneSet(value0To3: number): number[] {
  const clamped = Math.max(0, Math.min(3, Math.round(value0To3)));
  return buildRolandDt1([0x01, 0x00, 0x02, 0x22], [clamped]);
}

export function buildMetronomeToneRead(): number[] {
  return buildRolandRq1([0x01, 0x00, 0x02, 0x22], [0x00, 0x00, 0x00, 0x01]);
}

export function buildMetronomeBeatSet(value0To5: number): number[] {
  const clamped = Math.max(0, Math.min(5, Math.round(value0To5)));
  return buildRolandDt1([0x01, 0x00, 0x02, 0x1f], [clamped]);
}

export function buildMetronomeBeatRead(): number[] {
  return buildRolandRq1([0x01, 0x00, 0x02, 0x1f], [0x00, 0x00, 0x00, 0x01]);
}

export function buildMetronomePatternSet(value0To7: number): number[] {
  const clamped = Math.max(0, Math.min(7, Math.round(value0To7)));
  return buildRolandDt1([0x01, 0x00, 0x02, 0x20], [clamped]);
}

export function buildMetronomePatternRead(): number[] {
  return buildRolandRq1([0x01, 0x00, 0x02, 0x20], [0x00, 0x00, 0x00, 0x01]);
}

export function buildModeTonesReadRequests(): number[][] {
  return [
    buildToneForSingleRead(),
    buildToneForSplitRead(),
    buildToneForDualRead(),
    buildSplitPointRead(),
    buildSplitBalanceRead(),
    buildSplitLeftOctaveShiftRead(),
    buildSplitRightOctaveShiftRead(),
    buildDualBalanceRead(),
    buildDualTone1OctaveShiftRead(),
    buildDualTone2OctaveShiftRead(),
  ];
}

export function buildPianoSettingsReadRequests(): number[][] {
  return [
    buildMasterVolumeRead(),
    buildKeyTouchRead(),
    buildBrillianceRead(),
    buildAmbienceRead(),
    buildMasterTuningRead(),
    buildKeyTransposeRead(),
    buildKeyboardModeRead(),
    buildSplitPointRead(),
    buildSplitBalanceRead(),
    buildSplitLeftOctaveShiftRead(),
    buildSplitRightOctaveShiftRead(),
    buildDualBalanceRead(),
    buildDualTone1OctaveShiftRead(),
    buildDualTone2OctaveShiftRead(),
    buildTwinPianoModeRead(),
    buildToneForSingleRead(),
    buildToneForSplitRead(),
    buildToneForDualRead(),
    buildMetronomeStatusRead(),
    buildMetronomeTempoRead(),
    buildMetronomeVolumeRead(),
    buildMetronomeToneRead(),
    buildMetronomeBeatRead(),
    buildMetronomePatternRead(),
  ];
}

export function parseRolandDt1(
  raw: Uint8Array | readonly number[] | null | undefined
): ParsedRolandDt1 | null {
  if (!raw || raw.length < 15) return null;
  if (raw[0] !== 0xf0 || raw[raw.length - 1] !== 0xf7) return null;
  if (raw[1] !== ROLAND_ID) return null;
  if (raw[2] !== ROLAND_DEVICE_ID && raw[2] !== 0x7f) return null;
  if (
    raw[3] !== FP30X_MODEL_ID[0] ||
    raw[4] !== FP30X_MODEL_ID[1] ||
    raw[5] !== FP30X_MODEL_ID[2] ||
    raw[6] !== FP30X_MODEL_ID[3]
  ) {
    return null;
  }
  if (raw[7] !== ROLAND_CMD_DT1) return null;

  const checksum = raw[raw.length - 2];
  if (checksum < 0 || checksum > 0x7f) return null;

  const payload: number[] = [];
  for (let i = 8; i < raw.length - 2; i += 1) {
    const byte = raw[i];
    if (byte < 0 || byte > 0x7f) return null;
    payload.push(byte);
  }
  if (payload.length < 5) return null;
  if (rolandChecksum(payload) !== checksum) return null;

  return {
    address: [payload[0], payload[1], payload[2], payload[3]],
    data: payload.slice(4),
  };
}

export function decodeToneSingleDt1(
  address: RolandAddress4,
  data: readonly number[]
): { categoryIndex: number; toneIndex: number } | null {
  if (
    address[0] !== 0x01 ||
    address[1] !== 0x00 ||
    address[2] !== 0x02 ||
    address[3] !== 0x07 ||
    data.length < 3
  ) {
    return null;
  }
  return {
    categoryIndex: data[0],
    toneIndex: data[1] * 128 + data[2],
  };
}

export function decodeRolandDt1Event(
  address: RolandAddress4,
  data: readonly number[]
): RolandDt1Event | null {
  if (address[0] !== 0x01 || address[1] !== 0x00 || data.length < 1) {
    return null;
  }
  const block = address[2];
  const reg = address[3];

  if (block === 0x01 && reg === 0x01) {
    return {
      type: 'keyTranspose',
      semitones: Math.max(-6, Math.min(5, data[0] - 64)),
    };
  }
  if (block === 0x01 && reg === 0x08 && data.length >= 2) {
    const bpm = data[0] * 128 + data[1];
    if (bpm < 10 || bpm > 500) return null;
    return { type: 'sequencerTempo', bpm };
  }
  if (block === 0x01 && reg === 0x0f) {
    return { type: 'metronomeStatus', on: Boolean(data[0]) };
  }
  if (block === 0x02) {
    if (reg === 0x13) {
      return {
        type: 'masterVolume',
        value: Math.max(0, Math.min(MASTER_VOLUME_DT1_MAX, data[0])),
      };
    }
    if (reg === 0x1d) {
      return {
        type: 'keyTouch',
        index: Math.max(0, Math.min(5, data[0])),
      };
    }
    if (reg === 0x1c) {
      return {
        type: 'brilliance',
        value: Math.max(-1, Math.min(1, data[0] - 64)),
      };
    }
    if (reg === 0x1a) {
      return {
        type: 'ambience',
        value: Math.max(0, Math.min(10, data[0])),
      };
    }
    if (reg === 0x18 && data.length >= 2) {
      const raw = data[0] * 128 + data[1];
      return {
        type: 'masterTuning',
        raw,
        hz: masterTuningHzFromRaw(raw),
      };
    }
    if (reg === 0x07 && data.length >= 3) {
      return {
        type: 'toneSingle',
        categoryIndex: data[0],
        toneIndex: data[1] * 128 + data[2],
      };
    }
    if (reg === 0x0a && data.length >= 3) {
      return {
        type: 'toneSplitLeft',
        categoryIndex: data[0],
        toneIndex: data[1] * 128 + data[2],
      };
    }
    if (reg === 0x0d && data.length >= 3) {
      return {
        type: 'toneDualLayer',
        categoryIndex: data[0],
        toneIndex: data[1] * 128 + data[2],
      };
    }
    if (reg === 0x00) {
      return {
        type: 'keyboardMode',
        mode: Math.max(0, Math.min(3, data[0])) as 0 | 1 | 2 | 3,
      };
    }
    if (reg === 0x01) {
      return {
        type: 'splitPoint',
        value: Math.max(0, Math.min(127, data[0])),
      };
    }
    if (reg === 0x02) {
      return {
        type: 'splitLeftOctaveShift',
        value: Math.max(-3, Math.min(3, data[0] - 64)),
      };
    }
    if (reg === 0x16) {
      return {
        type: 'splitRightOctaveShift',
        value: Math.max(-3, Math.min(3, data[0] - 64)),
      };
    }
    if (reg === 0x03) {
      return {
        type: 'splitBalance',
        panelValue: splitBalancePanelFromSysexByte(data[0]),
      };
    }
    if (reg === 0x04) {
      return {
        type: 'dualTone2OctaveShift',
        value: Math.max(-3, Math.min(3, data[0] - 64)),
      };
    }
    if (reg === 0x17) {
      return {
        type: 'dualTone1OctaveShift',
        value: Math.max(-3, Math.min(3, data[0] - 64)),
      };
    }
    if (reg === 0x05) {
      return {
        type: 'dualBalance',
        panelValue: dualBalancePanelFromSysexByte(data[0]),
      };
    }
    if (reg === 0x06) {
      return {
        type: 'twinPianoMode',
        mode: Math.max(0, Math.min(1, data[0])) as 0 | 1,
      };
    }
    if (reg === 0x1f) {
      return {
        type: 'metronomeBeat',
        value: Math.max(0, Math.min(5, data[0])),
      };
    }
    if (reg === 0x20) {
      return {
        type: 'metronomePattern',
        index: Math.max(0, Math.min(7, data[0])),
      };
    }
    if (reg === 0x21) {
      return {
        type: 'metronomeVolume',
        value: Math.max(0, Math.min(10, data[0])),
      };
    }
    if (reg === 0x22) {
      return {
        type: 'metronomeTone',
        index: Math.max(0, Math.min(3, data[0])),
      };
    }
  }
  return null;
}
