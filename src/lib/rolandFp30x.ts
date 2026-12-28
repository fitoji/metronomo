export type RolandToneCategory = 'Piano' | 'E. Piano' | 'Otros';

export interface RolandTonePreset {
  id: string;
  name: string;
  category: RolandToneCategory;
  msb: number;
  lsb: number;
  pc: number;
}

export const ROLAND_FP30X_DEFAULT_OUTPUT_CHANNEL = 4;

export const ROLAND_FP30X_TONES: readonly RolandTonePreset[] = [
  {
    id: 'fp30x-grand-piano-1',
    name: 'Grand Piano 1',
    category: 'Piano',
    msb: 0,
    lsb: 68,
    pc: 1,
  },
  {
    id: 'fp30x-e-piano-1',
    name: 'E. Piano 1',
    category: 'E. Piano',
    msb: 0,
    lsb: 71,
    pc: 5,
  },
  {
    id: 'fp30x-other-1',
    name: 'Other 1',
    category: 'Otros',
    msb: 0,
    lsb: 0,
    pc: 5,
  },
];

export function findMatchingRolandTone(
  lsb: number,
  pc: number,
  msb = 0
): RolandTonePreset | undefined {
  return ROLAND_FP30X_TONES.find(
    (tone) => tone.msb === msb && tone.lsb === lsb && tone.pc === pc
  );
}
