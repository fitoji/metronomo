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
