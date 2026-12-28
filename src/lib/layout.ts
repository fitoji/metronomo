export type CardId = 'metronome' | 'pomodoro' | 'repertoire' | 'midi';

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
export const CARD_WIDTHS_STORAGE_KEY = 'metronomo:card-widths:v1';
export const LAYOUT_STORAGE_VERSION = 1;
export const DESKTOP_BREAKPOINT_PX = 960;
export const CARD_GAP_PX = 12;
export const MIN_CARD_GAP_PX = 0;
export const MAX_CARD_GAP_PX = 48;
export const SNAP_THRESHOLD_PX = 18;
export const MIN_CARD_WIDTH_PX = 280;
export const MAX_CARD_WIDTH_PX = 640;

export function clampCardGap(gap: number): number {
  const safe = Number.isFinite(gap) ? gap : CARD_GAP_PX;
  return Math.round(Math.min(Math.max(MIN_CARD_GAP_PX, safe), MAX_CARD_GAP_PX));
}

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

export function clampCardWidth(width: number, containerWidth?: number): number {
  const safeMax =
    containerWidth && containerWidth > MIN_CARD_WIDTH_PX
      ? Math.min(MAX_CARD_WIDTH_PX, containerWidth)
      : MAX_CARD_WIDTH_PX;
  const safe = Number.isFinite(width) ? width : MIN_CARD_WIDTH_PX;
  return Math.round(Math.min(Math.max(MIN_CARD_WIDTH_PX, safe), safeMax));
}

function rectsOverlap(
  a: Point & Size,
  b: Point & Size,
  padding = 0
): boolean {
  return (
    a.x < b.x + b.width + padding &&
    a.x + a.width + padding > b.x &&
    a.y < b.y + b.height + padding &&
    a.y + a.height + padding > b.y
  );
}

/**
 * Applies magnetic edge snapping near other cards and resolves overlaps so
 * dragged cards settle cleanly beside each other instead of stacking on top.
 */
export function snapAndAvoidOverlap(
  id: CardId,
  rawPoint: Point,
  positions: CardLayoutMap,
  cardSizes: Record<CardId, Size>,
  containerSize: Size,
  gap: number = CARD_GAP_PX
): Point {
  const size = cardSizes[id];
  let candidate = clampPoint(rawPoint, size, containerSize);

  const others = (Object.keys(positions) as CardId[])
    .filter((otherId) => otherId !== id)
    .map((otherId) => ({
      id: otherId,
      x: positions[otherId].x,
      y: positions[otherId].y,
      width: cardSizes[otherId].width,
      height: cardSizes[otherId].height,
    }))
    .filter((other) => other.width > 0 && other.height > 0);

  if (size.width <= 0 || size.height <= 0 || others.length === 0) {
    return candidate;
  }

  // Magnetic snap to nearby card edges and alignments
  let snappedX = candidate.x;
  let bestDx = SNAP_THRESHOLD_PX + 1;
  let snappedY = candidate.y;
  let bestDy = SNAP_THRESHOLD_PX + 1;

  for (const other of others) {
    const xTargets = [
      other.x + other.width + gap,
      other.x - size.width - gap,
      other.x,
    ];
    for (const targetX of xTargets) {
      const dist = Math.abs(candidate.x - targetX);
      if (dist <= SNAP_THRESHOLD_PX && dist < bestDx) {
        bestDx = dist;
        snappedX = targetX;
      }
    }

    const yTargets = [
      other.y + other.height + gap,
      other.y - size.height - gap,
      other.y,
    ];
    for (const targetY of yTargets) {
      const dist = Math.abs(candidate.y - targetY);
      if (dist <= SNAP_THRESHOLD_PX && dist < bestDy) {
        bestDy = dist;
        snappedY = targetY;
      }
    }
  }

  candidate = clampPoint({ x: snappedX, y: snappedY }, size, containerSize);

  // If still overlapping any other card, push to the nearest non-overlapping side
  const overlapping = others.find((other) =>
    rectsOverlap({ ...candidate, ...size }, other, 0)
  );
  if (!overlapping) {
    return candidate;
  }

  const pushCandidates: Point[] = [
    { x: overlapping.x - size.width - gap, y: candidate.y },
    { x: overlapping.x + overlapping.width + gap, y: candidate.y },
    { x: candidate.x, y: overlapping.y - size.height - gap },
    { x: candidate.x, y: overlapping.y + overlapping.height + gap },
  ].map((pt) => clampPoint(pt, size, containerSize));

  const nonOverlapping = pushCandidates.filter((pt) =>
    others.every((other) => !rectsOverlap({ ...pt, ...size }, other, 0))
  );
  const pool = nonOverlapping.length > 0 ? nonOverlapping : pushCandidates;

  let best = candidate;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const pt of pool) {
    const dist = Math.hypot(pt.x - candidate.x, pt.y - candidate.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = pt;
    }
  }

  return best;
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
  const hasMidi = Boolean(cardSizes.midi && cardSizes.midi.width > 0);
  const midiSize = hasMidi ? cardSizes.midi! : { width: 380, height: 260 };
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
    const midiRaw: Point = {
      x: pomodoroRaw.x,
      y: pomodoroRaw.y + cardSizes.pomodoro.height + gap,
    };

    return {
      metronome: clampPoint(metronomeRaw, cardSizes.metronome, containerSize),
      pomodoro: clampPoint(pomodoroRaw, cardSizes.pomodoro, containerSize),
      repertoire: clampPoint(repertoireRaw, repertoireSize, containerSize),
      midi: clampPoint(midiRaw, midiSize, containerSize),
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
    const midiRaw: Point = {
      x: metronomeRaw.x,
      y: metronomeRaw.y + cardSizes.metronome.height + gap,
    };

    return {
      metronome: clampPoint(metronomeRaw, cardSizes.metronome, containerSize),
      pomodoro: clampPoint(pomodoroRaw, cardSizes.pomodoro, containerSize),
      repertoire: clampPoint(repertoireRaw, repertoireSize, containerSize),
      midi: clampPoint(midiRaw, midiSize, containerSize),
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
  const midiRaw: Point = {
    x: Math.round((containerSize.width - midiSize.width) / 2),
    y: repertoireRaw.y + repertoireSize.height + gap,
  };

  return {
    metronome: clampPoint(metronomeRaw, cardSizes.metronome, containerSize),
    pomodoro: clampPoint(pomodoroRaw, cardSizes.pomodoro, containerSize),
    repertoire: clampPoint(repertoireRaw, repertoireSize, containerSize),
    midi: clampPoint(midiRaw, midiSize, containerSize),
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
      midi: isValidPoint(cards.midi)
        ? { x: cards.midi.x, y: cards.midi.y }
        : { x: cards.metronome.x, y: cards.metronome.y + 24 },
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

export type CardWidthsMap = Partial<Record<CardId, number>>;

export function readStoredCardWidths(
  storage: Pick<Storage, 'getItem'> | null = getSafeStorage()
): CardWidthsMap {
  if (!storage) return {};
  try {
    const raw = storage.getItem(CARD_WIDTHS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (typeof parsed !== 'object' || parsed === null) return {};
    const next: CardWidthsMap = {};
    for (const id of ['metronome', 'pomodoro', 'repertoire', 'midi'] as const) {
      if (typeof parsed[id] === 'number' && Number.isFinite(parsed[id])) {
        next[id] = clampCardWidth(parsed[id] as number);
      }
    }
    return next;
  } catch {
    return {};
  }
}

export function writeStoredCardWidths(
  widths: CardWidthsMap,
  storage: Pick<Storage, 'setItem'> | null = getSafeStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(CARD_WIDTHS_STORAGE_KEY, JSON.stringify(widths));
  } catch {
    // Ignore storage errors.
  }
}

export function clearStoredCardWidths(
  storage: Pick<Storage, 'removeItem'> | null = getSafeStorage()
): void {
  if (!storage) return;
  try {
    storage.removeItem(CARD_WIDTHS_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}
