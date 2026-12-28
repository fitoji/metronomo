import { useCallback, type KeyboardEvent, type ReactNode } from 'react';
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
  className,
  children,
}: DraggableCardProps) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id,
    disabled: !isDesktop,
  });

  const combinedRef = useCallback(
    (node: HTMLDivElement | null) => {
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

  const style = isDesktop
    ? {
        position: 'absolute' as const,
        left: position.x,
        top: position.y,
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
    </div>
  );
}
