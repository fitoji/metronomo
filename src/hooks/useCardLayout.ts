import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import {
  clampPoint,
  clearStoredLayout,
  computeDefaultLayout,
  DESKTOP_BREAKPOINT_PX,
  readStoredLayout,
  writeStoredLayout,
  type CardId,
  type CardLayoutMap,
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
  setCardElement: (id: CardId) => (node: HTMLElement | null) => void;
  moveBy: (id: CardId, delta: Point) => void;
  resetCard: (id: CardId) => void;
  reset: () => void;
}

const ZERO_LAYOUT: CardLayoutMap = {
  metronome: { x: 0, y: 0 },
  pomodoro: { x: 0, y: 0 },
  repertoire: { x: 0, y: 0 },
};

export function useCardLayout(containerRef: RefObject<HTMLDivElement | null>): UseCardLayoutResult {
  const cardElementsRef = useRef<Record<CardId, HTMLElement | null>>({
    metronome: null,
    pomodoro: null,
    repertoire: null,
  });
  const persistTimerRef = useRef<number | null>(null);

  const [isDesktop, setIsDesktop] = useState<boolean>(getIsDesktop);
  const [positions, setPositions] = useState<CardLayoutMap>(() => readStoredLayout() ?? ZERO_LAYOUT);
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
        }
      : computeDefaultLayout(containerSize, cardSizes);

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
      }));
    };

    window.addEventListener('resize', handleResize);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      observer = new ResizeObserver(handleResize);
      observer.observe(containerRef.current);
    }

    return () => {
      window.removeEventListener('resize', handleResize);
      observer?.disconnect();
    };
  }, [containerRef, measureSizes]);

  const setCardElement = useCallback(
    (id: CardId) => (node: HTMLElement | null) => {
      cardElementsRef.current[id] = node;
    },
    []
  );

  const moveBy = useCallback(
    (id: CardId, delta: Point) => {
      const { containerSize, cardSizes } = measureSizes();
      setPositions((prev) => {
        const clamped = clampPoint(
          { x: prev[id].x + delta.x, y: prev[id].y + delta.y },
          cardSizes[id],
          containerSize
        );
        const next = { ...prev, [id]: clamped };
        schedulePersist(next);
        return next;
      });
    },
    [measureSizes, schedulePersist]
  );

  const resetCard = useCallback(
    (id: CardId) => {
      const { containerSize, cardSizes } = measureSizes();
      const defaults = computeDefaultLayout(containerSize, cardSizes);
      setPositions((prev) => {
        const next = { ...prev, [id]: defaults[id] };
        schedulePersist(next);
        return next;
      });
    },
    [measureSizes, schedulePersist]
  );

  const reset = useCallback(() => {
    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    clearStoredLayout();
    const { containerSize, cardSizes } = measureSizes();
    setPositions(computeDefaultLayout(containerSize, cardSizes));
  }, [measureSizes]);

  return {
    isDesktop,
    isReady,
    positions,
    setCardElement,
    moveBy,
    resetCard,
    reset,
  };
}
