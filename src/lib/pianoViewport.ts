import { isBlackKey } from '@/lib/midi';

export type PianoKeySpan = 25 | 37 | 61 | 88;
export const PIANO_KEY_SPANS: readonly PianoKeySpan[] = [25, 37, 61, 88];

export const PIANO_MIN_MIDI = 21;
export const PIANO_MAX_MIDI = 108;
export const DEFAULT_PIANO_KEY_SPAN: PianoKeySpan = 37;
export const DEFAULT_PIANO_WINDOW_START = 48;
export const DEFAULT_AUTO_FOLLOW_COOLDOWN_MS = 300;

export const PIANO_KEY_SPAN_STORAGE_KEY = 'metronomo:piano-key-span:v1';
export const PIANO_AUTO_FOLLOW_STORAGE_KEY = 'metronomo:piano-auto-follow:v1';
export const PIANO_WINDOW_START_STORAGE_KEY = 'metronomo:piano-window-start:v1';

const OCTAVE_STARTS = [21, 24, 36, 48, 60, 72, 84, 96] as const;

export function getValidWindowStarts(span: PianoKeySpan): number[] {
  if (span === 88) return [PIANO_MIN_MIDI];
  return OCTAVE_STARTS.filter((start) => {
    const end = start + span - 1;
    return end <= PIANO_MAX_MIDI && !isBlackKey(start) && !isBlackKey(end);
  });
}

export function clampPianoWindowStart(startNote: number, span: PianoKeySpan): number {
  const validStarts = getValidWindowStarts(span);
  if (validStarts.length === 1) return validStarts[0];

  const safe = Number.isFinite(startNote) ? startNote : DEFAULT_PIANO_WINDOW_START;
  let best = validStarts[0];
  let bestDist = Math.abs(safe - best);
  for (let i = 1; i < validStarts.length; i += 1) {
    const dist = Math.abs(safe - validStarts[i]);
    if (dist < bestDist) {
      best = validStarts[i];
      bestDist = dist;
    }
  }
  return best;
}

export interface AutoFollowInput {
  currentStart: number;
  span: PianoKeySpan;
  pressedNotes: readonly number[];
  lastNoteOn: number | null;
  nowMs: number;
  lastJumpMs: number | null;
  cooldownMs?: number;
}

export function computeAutoFollowWindowStart({
  currentStart,
  span,
  pressedNotes,
  lastNoteOn,
  nowMs,
  lastJumpMs,
  cooldownMs = DEFAULT_AUTO_FOLLOW_COOLDOWN_MS,
}: AutoFollowInput): { start: number; jumped: boolean } {
  if (span === 88) {
    return { start: PIANO_MIN_MIDI, jumped: false };
  }

  const normalizedStart = clampPianoWindowStart(currentStart, span);
  if (pressedNotes.length === 0) {
    return { start: normalizedStart, jumped: false };
  }

  const currentEnd = normalizedStart + span - 1;
  const allInside = pressedNotes.every(
    (note) => note >= normalizedStart && note <= currentEnd
  );
  if (allInside) {
    return { start: normalizedStart, jumped: false };
  }

  if (lastJumpMs !== null && nowMs - lastJumpMs < cooldownMs) {
    return { start: normalizedStart, jumped: false };
  }

  const validStarts = getValidWindowStarts(span);
  const minNote = Math.min(...pressedNotes);
  const maxNote = Math.max(...pressedNotes);
  const fitsTogether = maxNote - minNote + 1 <= span;

  if (fitsTogether) {
    const center = (minNote + maxNote) / 2;
    const containing = validStarts.filter(
      (s) => minNote >= s && maxNote <= s + span - 1
    );
    const pool = containing.length > 0 ? containing : validStarts;
    let best = pool[0];
    let bestScore = Math.abs(best + (span - 1) / 2 - center);
    for (let i = 1; i < pool.length; i += 1) {
      const score = Math.abs(pool[i] + (span - 1) / 2 - center);
      if (score < bestScore) {
        best = pool[i];
        bestScore = score;
      }
    }
    return { start: best, jumped: best !== normalizedStart };
  }

  const anchor = lastNoteOn ?? maxNote;
  const containingAnchor = validStarts.filter(
    (s) => anchor >= s && anchor <= s + span - 1
  );
  const pool = containingAnchor.length > 0 ? containingAnchor : validStarts;
  let best = pool[0];
  let bestScore = Math.abs(best + (span - 1) / 2 - anchor);
  for (let i = 1; i < pool.length; i += 1) {
    const score = Math.abs(pool[i] + (span - 1) / 2 - anchor);
    if (score < bestScore) {
      best = pool[i];
      bestScore = score;
    }
  }
  return { start: best, jumped: best !== normalizedStart };
}

function getSafeStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function readStoredPianoKeySpan(
  storage: Pick<Storage, 'getItem'> | null = getSafeStorage()
): PianoKeySpan {
  if (!storage) return DEFAULT_PIANO_KEY_SPAN;
  try {
    const raw = Number(storage.getItem(PIANO_KEY_SPAN_STORAGE_KEY));
    if (raw === 25 || raw === 37 || raw === 61 || raw === 88) return raw;
    return DEFAULT_PIANO_KEY_SPAN;
  } catch {
    return DEFAULT_PIANO_KEY_SPAN;
  }
}

export function writeStoredPianoKeySpan(
  span: PianoKeySpan,
  storage: Pick<Storage, 'setItem'> | null = getSafeStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(PIANO_KEY_SPAN_STORAGE_KEY, String(span));
  } catch {
    // Ignore storage errors.
  }
}

export function readStoredPianoAutoFollow(
  storage: Pick<Storage, 'getItem'> | null = getSafeStorage()
): boolean {
  if (!storage) return true;
  try {
    return storage.getItem(PIANO_AUTO_FOLLOW_STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

export function writeStoredPianoAutoFollow(
  enabled: boolean,
  storage: Pick<Storage, 'setItem'> | null = getSafeStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(PIANO_AUTO_FOLLOW_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage errors.
  }
}

export function readStoredPianoWindowStart(
  span: PianoKeySpan,
  storage: Pick<Storage, 'getItem'> | null = getSafeStorage()
): number {
  if (!storage) return clampPianoWindowStart(DEFAULT_PIANO_WINDOW_START, span);
  try {
    const raw = storage.getItem(PIANO_WINDOW_START_STORAGE_KEY);
    if (!raw) return clampPianoWindowStart(DEFAULT_PIANO_WINDOW_START, span);
    return clampPianoWindowStart(Number(raw), span);
  } catch {
    return clampPianoWindowStart(DEFAULT_PIANO_WINDOW_START, span);
  }
}

export function writeStoredPianoWindowStart(
  start: number,
  storage: Pick<Storage, 'setItem'> | null = getSafeStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(PIANO_WINDOW_START_STORAGE_KEY, String(Math.round(start)));
  } catch {
    // Ignore storage errors.
  }
}
