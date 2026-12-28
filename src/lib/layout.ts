export type CardId = 'metronome' | 'pomodoro' | 'repertoire';

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export type CardLayoutMap = Record<CardId, Point>;

interface StoredLayout {
  v: 1;
  cards: CardLayoutMap;
}

export const LAYOUT_STORAGE_KEY = 'metronomo:card-layout:v1';
export const LAYOUT_STORAGE_VERSION = 1;
export const DESKTOP_BREAKPOINT_PX = 960;
export const CARD_GAP_PX = 24;

function isValidPoint(value: unknown): value is Point {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.x === 'number' &&
    Number.isFinite(candidate.x) &&
    typeof candidate.y === 'number' &&
    Number.isFinite(candidate.y)
  );
}

/**
 * Clamps a card's top-left coordinate so it stays within the container bounds.
 * Anchors to 0 if the card is larger than the container on either axis.
 */
export function clampPoint(point: Point, cardSize: Size, containerSize: Size): Point {
  const maxX = Math.max(0, containerSize.width - cardSize.width);
  const maxY = Math.max(0, containerSize.height - cardSize.height);
  const safeX = Number.isFinite(point.x) ? point.x : 0;
  const safeY = Number.isFinite(point.y) ? point.y : 0;

  return {
    x: Math.round(Math.min(Math.max(0, safeX), maxX)),
    y: Math.round(Math.min(Math.max(0, safeY), maxY)),
  };
}

/**
 * Computes the default two-column centered layout for desktop viewports,
 * falling back to a centered vertical stack if both cards do not fit side by side.
 */
export function computeDefaultLayout(
  containerSize: Size,
  cardSizes: Partial<Record<CardId, Size>> & Pick<Record<CardId, Size>, 'metronome' | 'pomodoro'>,
  gap: number = CARD_GAP_PX
): CardLayoutMap {
  const hasRepertoire = Boolean(cardSizes.repertoire && cardSizes.repertoire.width > 0);
  const repertoireSize = hasRepertoire ? cardSizes.repertoire! : { width: 340, height: 360 };
  const threeColWidth =
    cardSizes.metronome.width + gap + cardSizes.pomodoro.width + gap + repertoireSize.width;

  if (hasRepertoire && threeColWidth <= containerSize.width) {
    const startX = Math.round((containerSize.width - threeColWidth) / 2);
    const metronomeRaw: Point = {
      x: startX,
      y: Math.round((containerSize.height - cardSizes.metronome.height) / 2),
    };
    const pomodoroRaw: Point = {
      x: startX + cardSizes.metronome.width + gap,
      y: Math.round((containerSize.height - cardSizes.pomodoro.height) / 2),
    };
    const repertoireRaw: Point = {
      x: pomodoroRaw.x + cardSizes.pomodoro.width + gap,
      y: Math.round((containerSize.height - repertoireSize.height) / 2),
    };

    return {
      metronome: clampPoint(metronomeRaw, cardSizes.metronome, containerSize),
      pomodoro: clampPoint(pomodoroRaw, cardSizes.pomodoro, containerSize),
      repertoire: clampPoint(repertoireRaw, repertoireSize, containerSize),
    };
  }

  const totalWidth = cardSizes.metronome.width + gap + cardSizes.pomodoro.width;

  if (totalWidth <= containerSize.width) {
    const startX = Math.round((containerSize.width - totalWidth) / 2);
    const metronomeRaw: Point = {
      x: startX,
      y: Math.round((containerSize.height - cardSizes.metronome.height) / 2),
    };
    const pomodoroRaw: Point = {
      x: startX + cardSizes.metronome.width + gap,
      y: Math.round((containerSize.height - cardSizes.pomodoro.height) / 2),
    };
    const repertoireRaw: Point = {
      x: pomodoroRaw.x,
      y: pomodoroRaw.y + cardSizes.pomodoro.height + gap,
    };

    return {
      metronome: clampPoint(metronomeRaw, cardSizes.metronome, containerSize),
      pomodoro: clampPoint(pomodoroRaw, cardSizes.pomodoro, containerSize),
      repertoire: clampPoint(repertoireRaw, repertoireSize, containerSize),
    };
  }

  const metronomeRaw: Point = {
    x: Math.round((containerSize.width - cardSizes.metronome.width) / 2),
    y: gap,
  };
  const pomodoroRaw: Point = {
    x: Math.round((containerSize.width - cardSizes.pomodoro.width) / 2),
    y: gap + cardSizes.metronome.height + gap,
  };
  const repertoireRaw: Point = {
    x: Math.round((containerSize.width - repertoireSize.width) / 2),
    y: pomodoroRaw.y + cardSizes.pomodoro.height + gap,
  };

  return {
    metronome: clampPoint(metronomeRaw, cardSizes.metronome, containerSize),
    pomodoro: clampPoint(pomodoroRaw, cardSizes.pomodoro, containerSize),
    repertoire: clampPoint(repertoireRaw, repertoireSize, containerSize),
  };
}

export function parseStoredLayout(raw: string | null): CardLayoutMap | null {
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null) return null;
    const record = parsed as Record<string, unknown>;
    if (record.v !== LAYOUT_STORAGE_VERSION) return null;
    if (typeof record.cards !== 'object' || record.cards === null) return null;

    const cards = record.cards as Record<string, unknown>;
    if (!isValidPoint(cards.metronome) || !isValidPoint(cards.pomodoro)) {
      return null;
    }

    return {
      metronome: { x: cards.metronome.x, y: cards.metronome.y },
      pomodoro: { x: cards.pomodoro.x, y: cards.pomodoro.y },
      repertoire: isValidPoint(cards.repertoire)
        ? { x: cards.repertoire.x, y: cards.repertoire.y }
        : { x: cards.pomodoro.x, y: cards.pomodoro.y + 24 },
    };
  } catch {
    return null;
  }
}

export function serializeLayout(cards: CardLayoutMap): string {
  const payload: StoredLayout = {
    v: LAYOUT_STORAGE_VERSION,
    cards,
  };
  return JSON.stringify(payload);
}

function getSafeStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function readStoredLayout(storage: Pick<Storage, 'getItem'> | null = getSafeStorage()): CardLayoutMap | null {
  if (!storage) return null;
  try {
    return parseStoredLayout(storage.getItem(LAYOUT_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function writeStoredLayout(
  cards: CardLayoutMap,
  storage: Pick<Storage, 'setItem'> | null = getSafeStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(LAYOUT_STORAGE_KEY, serializeLayout(cards));
  } catch {
    // Ignore storage errors (e.g. private browsing quota or blocked access).
  }
}

export function clearStoredLayout(
  storage: Pick<Storage, 'removeItem'> | null = getSafeStorage()
): void {
  if (!storage) return;
  try {
    storage.removeItem(LAYOUT_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}
