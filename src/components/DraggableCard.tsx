import { useCallback, useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { KeyboardCode, useDraggable, type KeyboardCoordinateGetter } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { Button } from '@ui-sdk/react/button';
import { GripVertical, Maximize2, Minimize2 } from 'lucide-react';
import type { CardId, Point } from '@/lib/layout';
import { cn } from '@/lib/utils';

const KEYBOARD_STEP_PX = 8;
const KEYBOARD_FAST_STEP_PX = 32;

export const freePositionCoordinates: KeyboardCoordinateGetter = (
  event,
  { currentCoordinates }
) => {
  const step = event.shiftKey ? KEYBOARD_FAST_STEP_PX : KEYBOARD_STEP_PX;

  switch (event.code) {
    case KeyboardCode.Right:
      return { x: currentCoordinates.x + step, y: currentCoordinates.y };
    case KeyboardCode.Left:
      return { x: currentCoordinates.x - step, y: currentCoordinates.y };
    case KeyboardCode.Down:
      return { x: currentCoordinates.x, y: currentCoordinates.y + step };
    case KeyboardCode.Up:
      return { x: currentCoordinates.x, y: currentCoordinates.y - step };
    default:
      return undefined;
  }
};

interface DraggableCardProps {
  id: CardId;
  label: string;
  position: Point;
  isDesktop: boolean;
  isReady: boolean;
  registerRef: (node: HTMLElement | null) => void;
  onResetCard: () => void;
  minimized?: boolean;
  onToggleMinimize?: () => void;
  minimizedContent?: ReactNode;
  customWidth?: number;
  onResizeWidth?: (width: number) => void;
  onResetWidth?: () => void;
  className?: string;
  children: ReactNode;
}

export function DraggableCard({
  id,
  label,
  position,
  isDesktop,
  isReady,
  registerRef,
  onResetCard,
  minimized = false,
  onToggleMinimize,
  minimizedContent,
  customWidth,
  onResizeWidth,
  onResetWidth,
  className,
  children,
}: DraggableCardProps) {
  const cardElRef = useRef<HTMLDivElement | null>(null);
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id,
    disabled: !isDesktop,
  });

  const combinedRef = useCallback(
    (node: HTMLDivElement | null) => {
      cardElRef.current = node;
      setNodeRef(node);
      registerRef(node);
    },
    [registerRef, setNodeRef]
  );

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Home') {
      event.preventDefault();
      onResetCard();
      return;
    }
    listeners?.onKeyDown?.(event);
  };

  const handleResizePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (!onResizeWidth) return;
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const currentWidth =
      customWidth ??
      (cardElRef.current?.getBoundingClientRect().width || cardElRef.current?.offsetWidth || 448);

    const onMove = (moveEvent: globalThis.PointerEvent) => {
      onResizeWidth(currentWidth + (moveEvent.clientX - startX));
    };
    const onUp = () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
    };

    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
  };

  const handleResizeKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!onResizeWidth) return;
    if (event.key === 'Home') {
      event.preventDefault();
      onResetWidth?.();
      return;
    }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const base =
        customWidth ??
        (cardElRef.current?.getBoundingClientRect().width || cardElRef.current?.offsetWidth || 448);
      onResizeWidth(base + (event.key === 'ArrowRight' ? 16 : -16));
    }
  };

  const style = isDesktop
    ? {
        position: 'absolute' as const,
        left: position.x,
        top: position.y,
        width: !minimized && customWidth ? `${customWidth}px` : undefined,
        maxWidth: !minimized && customWidth ? 'none' : undefined,
        transform: CSS.Translate.toString(transform),
        zIndex: isDragging ? 30 : 10,
        visibility: (isReady ? 'visible' : 'hidden') as 'visible' | 'hidden',
      }
    : undefined;

  return (
    <div
      ref={combinedRef}
      style={style}
      data-testid={`draggable-card-${id}`}
      data-minimized={minimized ? 'true' : undefined}
      className={cn(
        'relative w-full',
        minimized ? 'max-w-xs' : 'max-w-md',
        className
      )}
    >
      <div className="absolute right-3 top-3 z-20 flex items-center gap-1">
        {onToggleMinimize && (
          <Button
            type="button"
            onClick={onToggleMinimize}
            aria-label={minimized ? `Expandir ${label}` : `Minimizar ${label}`}
            aria-pressed={minimized}
            data-testid={`minimize-card-${id}`}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-stone-500 transition-colors hover:bg-amber-400/10 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
          >
            {minimized ? (
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </Button>
        )}
        {isDesktop && (
          <div
            {...listeners}
            {...attributes}
            onKeyDown={handleKeyDown}
            aria-label={`Mover ${label}`}
            aria-roledescription="tarjeta arrastrable"
            className="flex h-8 w-8 cursor-grab items-center justify-center rounded-lg text-stone-500 transition-colors hover:bg-amber-400/10 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 active:cursor-grabbing touch-none"
          >
            <GripVertical className="h-4 w-4" aria-hidden="true" />
          </div>
        )}
      </div>
      {minimized && minimizedContent ? minimizedContent : children}
      {isDesktop && !minimized && onResizeWidth && (
        <Button
          type="button"
          onPointerDown={handleResizePointerDown}
          onKeyDown={handleResizeKeyDown}
          aria-label={`Cambiar tamaño de ${label}`}
          data-testid={`resize-card-${id}`}
          className="absolute bottom-1.5 right-1.5 z-20 flex h-5 w-5 cursor-nwse-resize items-end justify-end rounded p-1 text-stone-600 transition-colors hover:text-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 touch-none"
        >
          <svg viewBox="0 0 12 12" className="h-3 w-3" aria-hidden="true">
            <path
              d="M11 3L3 11M11 7L7 11"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </Button>
      )}
    </div>
  );
}
