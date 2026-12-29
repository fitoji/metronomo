import type { ReactNode } from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { restrictToVerticalAxis } from '@dnd-kit/modifiers';
import { CSS } from '@dnd-kit/utilities';
import { Button } from '@ui-sdk/react/button';
import { GripVertical, Maximize2 } from 'lucide-react';
import { STUDIO_PANEL_LABELS, type StudioMinimizablePanelId } from '@/lib/workspace';
import { cn } from '@/lib/utils';

interface MinimizedRowProps {
  id: StudioMinimizablePanelId;
  onExpand: (id: StudioMinimizablePanelId) => void;
  children: ReactNode;
}

function MinimizedStudioRow({ id, onExpand, children }: MinimizedRowProps) {
  const { attributes, listeners, setNodeRef: setDragRef, transform, isDragging } = useDraggable({
    id,
  });
  const { setNodeRef: setDropRef, isOver } = useDroppable({ id });

  const setRefs = (node: HTMLDivElement | null) => {
    setDragRef(node);
    setDropRef(node);
  };

  return (
    <div
      ref={setRefs}
      style={{
        transform: CSS.Translate.toString(transform),
        zIndex: isDragging ? 30 : undefined,
      }}
      data-testid={`studio-minimized-${id}`}
      data-dragging={isDragging ? 'true' : undefined}
      className={cn(
        'flex items-center gap-2 rounded-2xl border border-stone-800/90 bg-[#191613]/95 px-2.5 py-2 backdrop-blur-md transition-shadow',
        isDragging && 'shadow-xl ring-1 ring-amber-400/50 opacity-95',
        isOver && !isDragging && 'ring-2 ring-amber-400/50'
      )}
    >
      <Button
        type="button"
        aria-label={`Mover ${STUDIO_PANEL_LABELS[id]}`}
        className="flex h-8 w-6 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-stone-500 transition-colors hover:bg-stone-800/70 hover:text-stone-200 active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="h-3.5 w-3.5" aria-hidden="true" />
      </Button>

      <div className="min-w-0 flex-1">{children}</div>

      <Button
        type="button"
        onClick={() => onExpand(id)}
        aria-label={`Expandir ${STUDIO_PANEL_LABELS[id]}`}
        title={`Expandir ${STUDIO_PANEL_LABELS[id]}`}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-stone-800/80 bg-stone-900/70 text-stone-400 transition-colors hover:border-amber-400/40 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
      >
        <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
      </Button>
    </div>
  );
}

export interface StudioMinimizedDockProps {
  panelIds: readonly StudioMinimizablePanelId[];
  onExpand: (id: StudioMinimizablePanelId) => void;
  onReorder: (activeId: StudioMinimizablePanelId, overId: StudioMinimizablePanelId) => void;
  renderContent: (id: StudioMinimizablePanelId) => ReactNode;
}

export function StudioMinimizedDock({
  panelIds,
  onExpand,
  onReorder,
  renderContent,
}: StudioMinimizedDockProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 140, tolerance: 6 } }),
    useSensor(KeyboardSensor)
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    onReorder(active.id as StudioMinimizablePanelId, over.id as StudioMinimizablePanelId);
  };

  if (panelIds.length === 0) return null;

  return (
    <DndContext
      sensors={sensors}
      modifiers={[restrictToVerticalAxis]}
      onDragEnd={handleDragEnd}
    >
      <div
        data-testid="studio-minimized-dock"
        className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3"
      >
        {panelIds.map((panelId) => (
          <MinimizedStudioRow key={panelId} id={panelId} onExpand={onExpand}>
            {renderContent(panelId)}
          </MinimizedStudioRow>
        ))}
      </div>
    </DndContext>
  );
}
