export type RolandToneCategory = 'Piano' | 'E.Piano' | 'Other';

export interface RolandTonePreset {
  id: string;
  name: string;
  category: RolandToneCategory;
  msb: number;
  lsb: number;
  pc: number;
}

export const ROLAND_FP30X_DEFAULT_OUTPUT_CHANNEL = 4;

export const ROLAND_FP30X_QUICK_TONE_IDS = [
  'fp30x-concert-piano',
  'fp30x-ballad-piano',
  'fp30x-1976-suitcase',
  'fp30x-rich-strings',
] as const;

export const ROLAND_FP30X_TONES: readonly RolandTonePreset[] = [
  // Piano (12)
  { id: 'fp30x-concert-piano', name: 'Concert Piano', category: 'Piano', msb: 0, lsb: 68, pc: 1 },
  { id: 'fp30x-ballad-piano', name: 'Ballad Piano', category: 'Piano', msb: 16, lsb: 67, pc: 1 },
  { id: 'fp30x-mellow-piano', name: 'Mellow Piano', category: 'Piano', msb: 4, lsb: 64, pc: 1 },
  { id: 'fp30x-bright-piano', name: 'Bright Piano', category: 'Piano', msb: 8, lsb: 66, pc: 2 },
  { id: 'fp30x-upright-piano', name: 'Upright Piano', category: 'Piano', msb: 16, lsb: 64, pc: 1 },
  { id: 'fp30x-mellow-upright', name: 'Mellow Upright', category: 'Piano', msb: 1, lsb: 65, pc: 1 },
  { id: 'fp30x-bright-upright', name: 'Bright Upright', category: 'Piano', msb: 1, lsb: 66, pc: 1 },
  { id: 'fp30x-rock-piano', name: 'Rock Piano', category: 'Piano', msb: 8, lsb: 64, pc: 3 },
  { id: 'fp30x-ragtime-piano', name: 'Ragtime Piano', category: 'Piano', msb: 0, lsb: 64, pc: 4 },
  { id: 'fp30x-magical-piano', name: 'Magical Piano', category: 'Piano', msb: 47, lsb: 65, pc: 3 },
  { id: 'fp30x-harpsichord', name: 'Harpsichord', category: 'Piano', msb: 0, lsb: 67, pc: 7 },
  { id: 'fp30x-harpsi-8-4', name: "Harpsi 8'+4'", category: 'Piano', msb: 8, lsb: 67, pc: 7 },

  // E.Piano (20)
  { id: 'fp30x-1976-suitcase', name: '1976SuitCase', category: 'E.Piano', msb: 8, lsb: 71, pc: 5 },
  { id: 'fp30x-wurly-200', name: 'Wurly 200', category: 'E.Piano', msb: 25, lsb: 64, pc: 5 },
  { id: 'fp30x-phase-ep-mix', name: 'Phase EP Mix', category: 'E.Piano', msb: 8, lsb: 68, pc: 5 },
  { id: 'fp30x-80s-fm-ep', name: "80's FM EP", category: 'E.Piano', msb: 0, lsb: 68, pc: 6 },
  { id: 'fp30x-clav', name: 'Clav.', category: 'E.Piano', msb: 121, lsb: 0, pc: 8 },
  { id: 'fp30x-vibraphone', name: 'Vibraphone', category: 'E.Piano', msb: 121, lsb: 0, pc: 12 },
  { id: 'fp30x-celesta', name: 'Celesta', category: 'E.Piano', msb: 121, lsb: 0, pc: 9 },
  { id: 'fp30x-b-organ-slow', name: 'B.Organ Slow', category: 'E.Piano', msb: 1, lsb: 65, pc: 19 },
  { id: 'fp30x-combo-jz-org', name: 'Combo Jz.Org', category: 'E.Piano', msb: 0, lsb: 70, pc: 19 },
  { id: 'fp30x-ballad-organ', name: 'Ballad Organ', category: 'E.Piano', msb: 0, lsb: 69, pc: 19 },
  { id: 'fp30x-gospel-spin', name: 'Gospel Spin', category: 'E.Piano', msb: 0, lsb: 71, pc: 17 },
  { id: 'fp30x-full-stops', name: 'Full Stops', category: 'E.Piano', msb: 0, lsb: 69, pc: 17 },
  { id: 'fp30x-mellow-bars', name: 'Mellow Bars', category: 'E.Piano', msb: 32, lsb: 68, pc: 17 },
  { id: 'fp30x-lower-organ', name: 'Lower Organ', category: 'E.Piano', msb: 0, lsb: 66, pc: 17 },
  { id: 'fp30x-light-organ', name: 'Light Organ', category: 'E.Piano', msb: 32, lsb: 69, pc: 17 },
  { id: 'fp30x-pipe-organ', name: 'Pipe Organ', category: 'E.Piano', msb: 8, lsb: 70, pc: 20 },
  { id: 'fp30x-nason-flt-8', name: "Nason Flt 8'", category: 'E.Piano', msb: 16, lsb: 66, pc: 20 },
  { id: 'fp30x-church-organ-1', name: 'ChurchOrgan1', category: 'E.Piano', msb: 0, lsb: 66, pc: 20 },
  { id: 'fp30x-church-organ-2', name: 'ChurchOrgan2', category: 'E.Piano', msb: 8, lsb: 69, pc: 20 },
  { id: 'fp30x-accordion', name: 'Accordion', category: 'E.Piano', msb: 121, lsb: 0, pc: 22 },

  // Other (24)
  { id: 'fp30x-epic-strings', name: 'Epic Strings', category: 'Other', msb: 1, lsb: 67, pc: 49 },
  { id: 'fp30x-rich-strings', name: 'Rich Strings', category: 'Other', msb: 0, lsb: 71, pc: 50 },
  { id: 'fp30x-symphonic-str-1', name: 'SymphonicStr1', category: 'Other', msb: 1, lsb: 67, pc: 50 },
  { id: 'fp30x-symphonic-str-2', name: 'SymphonicStr2', category: 'Other', msb: 1, lsb: 65, pc: 50 },
  { id: 'fp30x-orchestra', name: 'Orchestra', category: 'Other', msb: 8, lsb: 66, pc: 49 },
  { id: 'fp30x-string-trio', name: 'String Trio', category: 'Other', msb: 0, lsb: 64, pc: 41 },
  { id: 'fp30x-harpiness', name: 'Harpiness', category: 'Other', msb: 0, lsb: 70, pc: 47 },
  { id: 'fp30x-orchestra-brs', name: 'OrchestraBrs', category: 'Other', msb: 1, lsb: 66, pc: 61 },
  { id: 'fp30x-super-synpad', name: 'Super SynPad', category: 'Other', msb: 1, lsb: 71, pc: 90 },
  { id: 'fp30x-choir-aahs-1', name: 'Choir Aahs 1', category: 'Other', msb: 8, lsb: 71, pc: 53 },
  { id: 'fp30x-choir-aahs-2', name: 'Choir Aahs 2', category: 'Other', msb: 8, lsb: 72, pc: 53 },
  { id: 'fp30x-d50-stackpad', name: 'D50 StackPad', category: 'Other', msb: 1, lsb: 64, pc: 89 },
  { id: 'fp30x-jp8-strings', name: 'JP8 Strings', category: 'Other', msb: 0, lsb: 68, pc: 51 },
  { id: 'fp30x-soft-pad', name: 'Soft Pad', category: 'Other', msb: 0, lsb: 64, pc: 90 },
  { id: 'fp30x-solina', name: 'Solina', category: 'Other', msb: 0, lsb: 66, pc: 51 },
  { id: 'fp30x-super-saw', name: 'Super Saw', category: 'Other', msb: 8, lsb: 67, pc: 82 },
  { id: 'fp30x-trancy-synth', name: 'Trancy Synth', category: 'Other', msb: 1, lsb: 65, pc: 91 },
  { id: 'fp30x-flip-pad', name: 'Flip Pad', category: 'Other', msb: 1, lsb: 64, pc: 91 },
  { id: 'fp30x-jazz-scat', name: 'Jazz Scat', category: 'Other', msb: 0, lsb: 65, pc: 55 },
  { id: 'fp30x-compd-jbass', name: "Comp'd JBass", category: 'Other', msb: 0, lsb: 66, pc: 34 },
  { id: 'fp30x-nylon-str-gt', name: 'Nylon-str.Gt', category: 'Other', msb: 121, lsb: 0, pc: 25 },
  { id: 'fp30x-steel-str-gt', name: 'Steel-str.Gt', category: 'Other', msb: 121, lsb: 0, pc: 26 },
  { id: 'fp30x-acoustic-bass', name: 'AcousticBass', category: 'Other', msb: 121, lsb: 0, pc: 33 },
  { id: 'fp30x-abass-cymbl', name: 'A.Bass+Cymbl', category: 'Other', msb: 0, lsb: 66, pc: 33 },
];

export interface TuningPreset {
  hz: number;
  label: string;
  msb: number;
  lsb: number;
}

export const FP30X_TUNING_PRESETS: readonly TuningPreset[] = [
  { hz: 438, label: '438 Hz', msb: 0x3a, lsb: 0x7a },
  { hz: 439, label: '439 Hz', msb: 0x3d, lsb: 0x3d },
  { hz: 440, label: '440 Hz (Estándar)', msb: 0x40, lsb: 0x00 },
  { hz: 441, label: '441 Hz', msb: 0x42, lsb: 0x42 },
  { hz: 442, label: '442 Hz', msb: 0x45, lsb: 0x03 },
  { hz: 443, label: '443 Hz', msb: 0x47, lsb: 0x44 },
  { hz: 444, label: '444 Hz', msb: 0x4a, lsb: 0x03 },
  { hz: 445, label: '445 Hz', msb: 0x4c, lsb: 0x43 },
];

export function findMatchingRolandTone(
  lsb: number,
  pc: number,
  msb = 0
): RolandTonePreset | undefined {
  return (
    ROLAND_FP30X_TONES.find(
      (tone) => tone.msb === msb && tone.lsb === lsb && tone.pc === pc
    ) ?? ROLAND_FP30X_TONES.find((tone) => tone.lsb === lsb && tone.pc === pc)
  );
}

export interface RolandSoundPreset {
  id: string;
  name: string;
  toneId: string;
  ccValues: Record<number, number>;
  tuningHz: number;
  transposeSemitones: number;
}

export const FAVORITE_TONES_STORAGE_KEY = 'metronomo:midi-favorite-tones:v1';
export const SOUND_PRESETS_STORAGE_KEY = 'metronomo:midi-sound-presets:v1';

function getSafeStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function readStoredFavoriteToneIds(
  storage: Pick<Storage, 'getItem'> | null = getSafeStorage()
): string[] {
  if (!storage) return [...ROLAND_FP30X_QUICK_TONE_IDS];
  try {
    const raw = storage.getItem(FAVORITE_TONES_STORAGE_KEY);
    if (!raw) return [...ROLAND_FP30X_QUICK_TONE_IDS];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [...ROLAND_FP30X_QUICK_TONE_IDS];
    const validIds = new Set(ROLAND_FP30X_TONES.map((t) => t.id));
    return parsed.filter((id): id is string => typeof id === 'string' && validIds.has(id));
  } catch {
    return [...ROLAND_FP30X_QUICK_TONE_IDS];
  }
}

export function writeStoredFavoriteToneIds(
  ids: readonly string[],
  storage: Pick<Storage, 'setItem'> | null = getSafeStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(FAVORITE_TONES_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage errors.
  }
}

export function toggleFavoriteToneId(ids: readonly string[], toneId: string): string[] {
  if (ids.includes(toneId)) {
    return ids.filter((id) => id !== toneId);
  }
  return [...ids, toneId];
}

export function readStoredSoundPresets(
  storage: Pick<Storage, 'getItem'> | null = getSafeStorage()
): RolandSoundPreset[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(SOUND_PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const validToneIds = new Set(ROLAND_FP30X_TONES.map((t) => t.id));
    return parsed.filter((item): item is RolandSoundPreset => {
      if (typeof item !== 'object' || item === null) return false;
      const r = item as Record<string, unknown>;
      return (
        typeof r.id === 'string' &&
        typeof r.name === 'string' &&
        r.name.trim().length > 0 &&
        typeof r.toneId === 'string' &&
        validToneIds.has(r.toneId) &&
        typeof r.ccValues === 'object' &&
        r.ccValues !== null &&
        typeof r.tuningHz === 'number' &&
        typeof r.transposeSemitones === 'number'
      );
    });
  } catch {
    return [];
  }
}

export function writeStoredSoundPresets(
  presets: readonly RolandSoundPreset[],
  storage: Pick<Storage, 'setItem'> | null = getSafeStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(SOUND_PRESETS_STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // Ignore storage errors.
  }
}
