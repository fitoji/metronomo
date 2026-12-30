export function clampMidiChannel0(channel1Based: number): number {
  const safe = Number.isFinite(channel1Based) ? Math.round(channel1Based) : 1;
  const clamped = Math.max(1, Math.min(16, safe));
  return clamped - 1;
}

export function clampMidiData(value: number): number {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  return Math.max(0, Math.min(127, safe));
}

export function buildBankSelectAndProgramChange(
  channel1Based: number,
  msb: number,
  lsb: number,
  program1Based: number
): [number[], number[], number[]] {
  const ch = clampMidiChannel0(channel1Based);
  return [
    [0xb0 | ch, 0, clampMidiData(msb)],
    [0xb0 | ch, 32, clampMidiData(lsb)],
    [0xc0 | ch, clampMidiData(program1Based - 1)],
  ];
}

export function buildControlChange(
  channel1Based: number,
  cc: number,
  value: number
): number[] {
  const ch = clampMidiChannel0(channel1Based);
  return [0xb0 | ch, clampMidiData(cc), clampMidiData(value)];
}

export function buildResetAllControllers(channel1Based: number): number[] {
  return buildControlChange(channel1Based, 121, 0);
}

export function buildAllSoundsOff(channel1Based: number): number[] {
  return buildControlChange(channel1Based, 120, 0);
}

export function buildRpnFrames(
  channel1Based: number,
  rpnMsb: number,
  rpnLsb: number,
  dataMsb: number,
  dataLsb?: number
): number[][] {
  const ch = clampMidiChannel0(channel1Based);
  const frames: number[][] = [
    [0xb0 | ch, 101, clampMidiData(rpnMsb)],
    [0xb0 | ch, 100, clampMidiData(rpnLsb)],
    [0xb0 | ch, 6, clampMidiData(dataMsb)],
  ];
  if (dataLsb !== undefined) {
    frames.push([0xb0 | ch, 38, clampMidiData(dataLsb)]);
  }
  frames.push([0xb0 | ch, 101, 0x7f], [0xb0 | ch, 100, 0x7f]);
  return frames;
}

export function buildCoarseTransposeFrames(
  channel1Based: number,
  semitones: number
): number[][] {
  const clampedSemitones = Math.max(-24, Math.min(24, Math.round(semitones)));
  return buildRpnFrames(channel1Based, 0x00, 0x02, 64 + clampedSemitones);
}

export const DEFAULT_BANK_PROGRAM_GAP_MS = 20;
export const POST_PROGRAM_CHANGE_LATCH_DELAY_MS = 80;

export function buildNoteOn(
  channel1Based: number,
  note: number,
  velocity: number
): number[] {
  const ch = clampMidiChannel0(channel1Based);
  return [0x90 | ch, clampMidiData(note), clampMidiData(velocity)];
}

export function buildNoteOff(channel1Based: number, note: number): number[] {
  const ch = clampMidiChannel0(channel1Based);
  return [0x80 | ch, clampMidiData(note), 0];
}

export function buildProgramChangeLatchFrames(
  channel1Based: number,
  latchNote = 60,
  latchVelocity = 1
): [number[], number[]] {
  return [
    buildNoteOn(channel1Based, latchNote, Math.max(1, latchVelocity)),
    buildNoteOff(channel1Based, latchNote),
  ];
}
