import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import {
  CARD_GAP_PX,
  clampCardGap,
  clampCardWidth,
  clampPoint,
  clearStoredCardWidths,
  clearStoredLayout,
  computeDefaultLayout,
  DESKTOP_BREAKPOINT_PX,
  readStoredCardWidths,
  readStoredLayout,
  snapAndAvoidOverlap,
  writeStoredCardWidths,
  writeStoredLayout,
  type CardId,
  type CardLayoutMap,
  type CardWidthsMap,
  type Point,
  type Size,
} from '@/lib/layout';

const PERSIST_DEBOUNCE_MS = 200;

function readElementSize(el: HTMLElement | null): Size {
  if (!el) return { width: 0, height: 0 };
  return {
    width: el.offsetWidth || el.getBoundingClientRect().width,
    height: el.offsetHeight || el.getBoundingClientRect().height,
  };
}

function getIsDesktop(): boolean {
  if (typeof window === 'undefined') return true;
  return window.innerWidth >= DESKTOP_BREAKPOINT_PX;
}

export interface UseCardLayoutResult {
  isDesktop: boolean;
  isReady: boolean;
  positions: CardLayoutMap;
  widths: CardWidthsMap;
  setCardElement: (id: CardId) => (node: HTMLElement | null) => void;
  moveBy: (id: CardId, delta: Point) => void;
  setCardWidth: (id: CardId, width: number) => void;
  resetCardWidth: (id: CardId) => void;
  resetCard: (id: CardId) => void;
  reset: () => void;
}

const ZERO_LAYOUT: CardLayoutMap = {
  metronome: { x: 0, y: 0 },
  pomodoro: { x: 0, y: 0 },
  repertoire: { x: 0, y: 0 },
  midi: { x: 0, y: 0 },
};

export function useCardLayout(
  containerRef: RefObject<HTMLDivElement | null>,
  cardGap: number = CARD_GAP_PX
): UseCardLayoutResult {
  const safeGap = clampCardGap(cardGap);
  const safeGapRef = useRef(safeGap);

  useEffect(() => {
    safeGapRef.current = safeGap;
  }, [safeGap]);

  const cardElementsRef = useRef<Record<CardId, HTMLElement | null>>({
    metronome: null,
    pomodoro: null,
    repertoire: null,
    midi: null,
  });
  const persistTimerRef = useRef<number | null>(null);

  const [isDesktop, setIsDesktop] = useState<boolean>(getIsDesktop);
  const [positions, setPositions] = useState<CardLayoutMap>(() => readStoredLayout() ?? ZERO_LAYOUT);
  const [widths, setWidths] = useState<CardWidthsMap>(() => readStoredCardWidths());
  const [isReady, setIsReady] = useState<boolean>(false);

  const measureSizes = useCallback((): {
    containerSize: Size;
    cardSizes: Record<CardId, Size>;
  } => {
    const container = containerRef.current;
    const measuredContainer = readElementSize(container);
    const containerSize =
      measuredContainer.width > 0 && measuredContainer.height > 0
        ? measuredContainer
        : {
            width: typeof window !== 'undefined' ? window.innerWidth : 1024,
            height: typeof window !== 'undefined' ? window.innerHeight : 768,
          };

    return {
      containerSize,
      cardSizes: {
        metronome: readElementSize(cardElementsRef.current.metronome),
        pomodoro: readElementSize(cardElementsRef.current.pomodoro),
        repertoire: readElementSize(cardElementsRef.current.repertoire),
        midi: readElementSize(cardElementsRef.current.midi),
      },
    };
  }, [containerRef]);

  const schedulePersist = useCallback((next: CardLayoutMap) => {
    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current);
    }
    persistTimerRef.current = window.setTimeout(() => {
      persistTimerRef.current = null;
      writeStoredLayout(next);
    }, PERSIST_DEBOUNCE_MS);
  }, []);

  useEffect(() => {
    return () => {
      if (persistTimerRef.current !== null) {
        window.clearTimeout(persistTimerRef.current);
      }
    };
  }, []);

  useLayoutEffect(() => {
    const desktop = getIsDesktop();
    setIsDesktop(desktop);

    const { containerSize, cardSizes } = measureSizes();
    const stored = readStoredLayout();
    const initial = stored
      ? {
          metronome: clampPoint(stored.metronome, cardSizes.metronome, containerSize),
          pomodoro: clampPoint(stored.pomodoro, cardSizes.pomodoro, containerSize),
          repertoire: clampPoint(stored.repertoire, cardSizes.repertoire, containerSize),
          midi: clampPoint(stored.midi, cardSizes.midi, containerSize),
        }
      : computeDefaultLayout(containerSize, cardSizes, safeGapRef.current);

    setPositions(initial);
    setIsReady(true);
  }, [measureSizes]);

  useEffect(() => {
    const handleResize = () => {
      const desktop = getIsDesktop();
      setIsDesktop(desktop);

      if (!desktop) return;
      const { containerSize, cardSizes } = measureSizes();
      setPositions((prev) => ({
        metronome: clampPoint(prev.metronome, cardSizes.metronome, containerSize),
        pomodoro: clampPoint(prev.pomodoro, cardSizes.pomodoro, containerSize),
        repertoire: clampPoint(prev.repertoire, cardSizes.repertoire, containerSize),
        midi: clampPoint(prev.midi, cardSizes.midi, containerSize),
      }));
    };

    window.addEventListener('resize', handleResize);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(handleResize);
      if (containerRef.current) {
        observer.observe(containerRef.current);
      }
      for (const el of Object.values(cardElementsRef.current)) {
        if (el) observer.observe(el);
      }
    }

    return () => {
      window.removeEventListener('resize', handleResize);
      observer?.disconnect();
    };
  }, [containerRef, measureSizes]);

  const cardResizeObserverRef = useRef<ResizeObserver | null>(null);
  const setCardElement = useCallback(
    (id: CardId) => (node: HTMLElement | null) => {
      const prev = cardElementsRef.current[id];
      if (prev && cardResizeObserverRef.current) {
        cardResizeObserverRef.current.unobserve(prev);
      }
      cardElementsRef.current[id] = node;
      if (node && typeof ResizeObserver !== 'undefined') {
        if (!cardResizeObserverRef.current) {
          cardResizeObserverRef.current = new ResizeObserver(() => {
            if (!getIsDesktop()) return;
            const { containerSize, cardSizes } = measureSizes();
            setPositions((current) => {
              const next = {
                metronome: clampPoint(current.metronome, cardSizes.metronome, containerSize),
                pomodoro: clampPoint(current.pomodoro, cardSizes.pomodoro, containerSize),
                repertoire: clampPoint(current.repertoire, cardSizes.repertoire, containerSize),
                midi: clampPoint(current.midi, cardSizes.midi, containerSize),
              };
              const changed = (['metronome', 'pomodoro', 'repertoire', 'midi'] as const).some(
                (key) => next[key].x !== current[key].x || next[key].y !== current[key].y
              );
              return changed ? next : current;
            });
          });
        }
        cardResizeObserverRef.current.observe(node);
      }
    },
    [measureSizes]
  );

  useEffect(() => {
    return () => {
      cardResizeObserverRef.current?.disconnect();
      cardResizeObserverRef.current = null;
    };
  }, []);

  const moveBy = useCallback(
    (id: CardId, delta: Point) => {
      const { containerSize, cardSizes } = measureSizes();
      setPositions((prev) => {
        const resolved = snapAndAvoidOverlap(
          id,
          { x: prev[id].x + delta.x, y: prev[id].y + delta.y },
          prev,
          cardSizes,
          containerSize,
          safeGapRef.current
        );
        const next = { ...prev, [id]: resolved };
        schedulePersist(next);
        return next;
      });
    },
    [measureSizes, schedulePersist]
  );

  const setCardWidth = useCallback(
    (id: CardId, width: number) => {
      const { containerSize } = measureSizes();
      const nextWidth = clampCardWidth(width, containerSize.width);
      setWidths((prev) => {
        const next = { ...prev, [id]: nextWidth };
        writeStoredCardWidths(next);
        return next;
      });
    },
    [measureSizes]
  );

  const resetCardWidth = useCallback((id: CardId) => {
    setWidths((prev) => {
      if (prev[id] === undefined) return prev;
      const next = { ...prev };
      delete next[id];
      writeStoredCardWidths(next);
      return next;
    });
  }, []);

  const resetCard = useCallback(
    (id: CardId) => {
      resetCardWidth(id);
      const { containerSize, cardSizes } = measureSizes();
      const defaults = computeDefaultLayout(containerSize, cardSizes, safeGapRef.current);
      setPositions((prev) => {
        const next = { ...prev, [id]: defaults[id] };
        schedulePersist(next);
        return next;
      });
    },
    [measureSizes, resetCardWidth, schedulePersist]
  );

  const reset = useCallback(() => {
    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    clearStoredLayout();
    clearStoredCardWidths();
    setWidths({});
    const { containerSize, cardSizes } = measureSizes();
    setPositions(computeDefaultLayout(containerSize, cardSizes, safeGapRef.current));
  }, [measureSizes]);

  return {
    isDesktop,
    isReady,
    positions,
    widths,
    setCardElement,
    moveBy,
    setCardWidth,
    resetCardWidth,
    resetCard,
    reset,
  };
}
