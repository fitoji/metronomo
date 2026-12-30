import { TIME_SIGNATURES, type TimeSignature } from '@/lib/tempo';

export interface RepertoirePreset {
  id: string;
  name: string;
  topic: string;
  bpm: number;
  timeSignature: TimeSignature;
  done: boolean;
  midiToneId?: string;
  midiSoundPresetId?: string;
  keySignature?: string;
  handSplit?: 'C4' | 'E4' | 'auto';
}

export interface RepertoireList {
  id: string;
  name: string;
  items: RepertoirePreset[];
}

export const DAILY_GOAL_OPTIONS = [30, 60, 120] as const;
export const DEFAULT_DAILY_GOAL_MINUTES = 30;
export const DEFAULT_LIST_NAME = 'General';

const LEGACY_REPERTOIRE_KEY_PREFIX = 'metronomo:repertoire:v1:';
const REPERTOIRE_LISTS_KEY_PREFIX = 'metronomo:repertoire-lists:v1:';
const ACTIVE_LIST_KEY_PREFIX = 'metronomo:repertoire-active-list:v1:';
const DAILY_GOAL_KEY_PREFIX = 'metronomo:daily-goal:v1:';

function normalizeUserKey(user: string): string {
  return encodeURIComponent(user.trim().toLowerCase() || 'invitado');
}

function parsePreset(item: unknown): RepertoirePreset | null {
  if (typeof item !== 'object' || item === null) return null;
  const r = item as Record<string, unknown>;
  if (
    typeof r.id !== 'string' ||
    typeof r.name !== 'string' ||
    typeof r.topic !== 'string' ||
    typeof r.bpm !== 'number' ||
    !Number.isFinite(r.bpm) ||
    !(TIME_SIGNATURES as readonly string[]).includes(String(r.timeSignature))
  ) {
    return null;
  }
  return {
    id: r.id,
    name: r.name,
    topic: r.topic,
    bpm: r.bpm,
    timeSignature: r.timeSignature as TimeSignature,
    done: Boolean(r.done),
    ...(typeof r.midiToneId === 'string' ? { midiToneId: r.midiToneId } : {}),
    ...(typeof r.midiSoundPresetId === 'string'
      ? { midiSoundPresetId: r.midiSoundPresetId }
      : {}),
    ...(typeof r.keySignature === 'string' ? { keySignature: r.keySignature } : {}),
    ...(r.handSplit === 'C4' || r.handSplit === 'E4' || r.handSplit === 'auto'
      ? { handSplit: r.handSplit }
      : {}),
  };
}

export function createDefaultRepertoireList(items: RepertoirePreset[] = []): RepertoireList {
  return {
    id: 'default',
    name: DEFAULT_LIST_NAME,
    items,
  };
}

export function parseRepertoireLists(raw: unknown): RepertoireList[] | null {
  if (!Array.isArray(raw)) return null;
  const valid = raw
    .map((entry) => {
      if (typeof entry !== 'object' || entry === null) return null;
      const l = entry as Record<string, unknown>;
      if (typeof l.id !== 'string' || typeof l.name !== 'string' || !Array.isArray(l.items)) {
        return null;
      }
      return {
        id: l.id,
        name: l.name,
        items: l.items.map(parsePreset).filter((p): p is RepertoirePreset => p !== null),
      };
    })
    .filter((l): l is RepertoireList => l !== null);
  return valid.length > 0 ? valid : null;
}

export function readRepertoireLists(user: string): RepertoireList[] {
  const userKey = normalizeUserKey(user);
  try {
    const raw = window.localStorage.getItem(`${REPERTOIRE_LISTS_KEY_PREFIX}${userKey}`);
    if (raw) {
      const valid = parseRepertoireLists(JSON.parse(raw) as unknown);
      if (valid) return valid;
    }

    const legacyRaw = window.localStorage.getItem(`${LEGACY_REPERTOIRE_KEY_PREFIX}${userKey}`);
    if (legacyRaw) {
      const legacyParsed: unknown = JSON.parse(legacyRaw);
      if (Array.isArray(legacyParsed)) {
        const legacyItems = legacyParsed
          .map(parsePreset)
          .filter((p): p is RepertoirePreset => p !== null);
        return [createDefaultRepertoireList(legacyItems)];
      }
    }
  } catch {
    // Ignore malformed storage and fall back to default list.
  }

  return [createDefaultRepertoireList()];
}

export function writeRepertoireLists(user: string, lists: RepertoireList[]): void {
  try {
    window.localStorage.setItem(
      `${REPERTOIRE_LISTS_KEY_PREFIX}${normalizeUserKey(user)}`,
      JSON.stringify(lists)
    );
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}

export function readActiveRepertoireListId(user: string, lists: RepertoireList[]): string {
  try {
    const stored = window.localStorage.getItem(`${ACTIVE_LIST_KEY_PREFIX}${normalizeUserKey(user)}`);
    if (stored && lists.some((l) => l.id === stored)) {
      return stored;
    }
  } catch {
    // Ignore storage errors.
  }
  return lists[0]?.id ?? 'default';
}

export function writeActiveRepertoireListId(user: string, listId: string): void {
  try {
    window.localStorage.setItem(`${ACTIVE_LIST_KEY_PREFIX}${normalizeUserKey(user)}`, listId);
  } catch {
    // Ignore storage errors.
  }
}

export function readDailyGoalMinutes(user: string): number {
  try {
    const raw = window.localStorage.getItem(`${DAILY_GOAL_KEY_PREFIX}${normalizeUserKey(user)}`);
    if (!raw) return DEFAULT_DAILY_GOAL_MINUTES;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 5 || parsed > 480) {
      return DEFAULT_DAILY_GOAL_MINUTES;
    }
    return Math.round(parsed);
  } catch {
    return DEFAULT_DAILY_GOAL_MINUTES;
  }
}

export function writeDailyGoalMinutes(user: string, minutes: number): void {
  try {
    window.localStorage.setItem(
      `${DAILY_GOAL_KEY_PREFIX}${normalizeUserKey(user)}`,
      String(Math.round(minutes))
    );
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}
