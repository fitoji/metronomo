import { useCallback, type CSSProperties, type ReactNode } from 'react';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { cn } from '@/lib/utils';

export const DEFAULT_TOOLBAR_ORDER = ['install', 'reorder', 'shortcuts', 'settings'] as const;
export type ToolbarButtonId = (typeof DEFAULT_TOOLBAR_ORDER)[number];

interface DraggableToolbarItemProps {
  id: ToolbarButtonId;
  children: ReactNode;
}

export function DraggableToolbarItem({ id, children }: DraggableToolbarItemProps) {
  const { listeners, setNodeRef: setDragRef, transform, isDragging } = useDraggable({
    id,
  });
  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id,
  });

  const setRefs = useCallback(
    (node: HTMLDivElement | null) => {
      setDragRef(node);
      setDropRef(node);
    },
    [setDragRef, setDropRef]
  );

  const style: CSSProperties = {
    transform: CSS.Translate.toString(transform),
    zIndex: isDragging ? 40 : undefined,
  };

  return (
    <div
      ref={setRefs}
      style={style}
      data-testid={`toolbar-item-${id}`}
      data-dragging={isDragging ? 'true' : undefined}
      data-over={isOver && !isDragging ? 'true' : undefined}
      className={cn(
        'touch-none rounded-full transition-shadow',
        isDragging && 'cursor-grabbing opacity-85',
        isOver && !isDragging && 'ring-2 ring-amber-400/50'
      )}
      {...listeners}
    >
      {children}
    </div>
  );
}
