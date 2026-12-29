import { Fragment, type ReactNode } from 'react';
import { Button } from '@ui-sdk/react/button';
import {
  Resizable,
  ResizableHandle,
  ResizablePanel,
} from '@ui-sdk/react/resizable';
import { Minimize2 } from 'lucide-react';
import { CardSurface } from '@/components/CardSurface';
import { PianoDock, type PianoDockProps } from '@/components/PianoDock';
import { StudioMinimizedDock } from '@/components/StudioMinimizedDock';
import { StudioTopBar, type StudioTopBarProps } from '@/components/StudioTopBar';
import {
  getPianoDockReserveHeight,
  STUDIO_MINIMIZABLE_PANELS,
  STUDIO_PANEL_LABELS,
  STUDIO_PANEL_ORDER,
  type StudioMinimizablePanelId,
  type StudioPanelId,
} from '@/lib/workspace';
import { cn } from '@/lib/utils';

const PANEL_MIN_SIZE: Record<StudioPanelId, number> = {
  metronome: 16,
  score: 22,
  pomodoro: 18,
  repertoire: 18,
  sync: 16,
};

const HANDLE_CLASS =
  "relative z-10 w-px shrink-0 cursor-col-resize bg-stone-800/80 transition-colors hover:bg-amber-400/70 focus-visible:bg-amber-400 focus-visible:outline-none data-[dragging]:bg-amber-400 before:absolute before:inset-y-0 before:-left-1.5 before:-right-1.5 before:content-['']";

function isMinimizable(panelId: StudioPanelId): panelId is StudioMinimizablePanelId {
  return (STUDIO_MINIMIZABLE_PANELS as readonly string[]).includes(panelId);
}

function getDefaultPanelSizes(
  slotIds: readonly string[],
  isFocusLayout: boolean,
  isReadingPair: boolean
): number[] {
  const count = slotIds.length;
  if (count <= 1) return [100];
  if (isFocusLayout) return [22, 78];
  if (isReadingPair) return [38, 62];
  if (count === 3 && slotIds[0] === 'metronome') {
    return [36, 31, 33];
  }
  const even = Math.floor((100 / count) * 10) / 10;
  const sizes = Array.from({ length: count }, () => even);
  const diff = 100 - sizes.reduce((acc, v) => acc + v, 0);
  sizes[sizes.length - 1] = Number((sizes[sizes.length - 1] + diff).toFixed(1));
  return sizes;
}

function getStorageKey(panelKey: string): string {
  return `metronomo:studio-resizable:${panelKey}:v1`;
}

function readStoredPanelSizes(
  panelKey: string,
  expectedCount: number
): number[] | null {
  try {
    const raw = window.localStorage.getItem(getStorageKey(panelKey));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length !== expectedCount) return null;
    if (!parsed.every((v) => typeof v === 'number' && Number.isFinite(v) && v >= 5)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeStoredPanelSizes(panelKey: string, sizes: readonly number[]): void {
  try {
    window.localStorage.setItem(getStorageKey(panelKey), JSON.stringify(sizes));
  } catch {
    // Ignore storage errors.
  }
}

function getSlotLabel(slotId: string): string {
  if (slotId === 'side-area') return 'panel lateral';
  return STUDIO_PANEL_LABELS[slotId as StudioPanelId];
}

export interface StudioWorkspaceProps {
  topBar: StudioTopBarProps;
  pianoDock: PianoDockProps;
  activePanels: readonly StudioPanelId[];
  minimizedPanels?: readonly StudioMinimizablePanelId[];
  onToggleMinimizePanel?: (panelId: StudioMinimizablePanelId) => void;
  onReorderMinimizedPanels?: (
    activeId: StudioMinimizablePanelId,
    overId: StudioMinimizablePanelId
  ) => void;
  minimizedContent?: Partial<Record<StudioMinimizablePanelId, ReactNode>>;
  borderGlowEnabled: boolean;
  panels: Record<StudioPanelId, ReactNode>;
}

export function StudioWorkspace({
  topBar,
  pianoDock,
  activePanels,
  minimizedPanels = [],
  onToggleMinimizePanel,
  onReorderMinimizedPanels,
  minimizedContent,
  borderGlowEnabled,
  panels,
}: StudioWorkspaceProps) {
  const activeSet = new Set(activePanels);
  const orderedActive = STUDIO_PANEL_ORDER.filter((id) => activeSet.has(id));
  const orderedSet = new Set(orderedActive);
  const activeMinimized = minimizedPanels.filter((id) => orderedSet.has(id));
  const minimizedSet = new Set(activeMinimized);

  const mainActive = orderedActive.filter((id) => !isMinimizable(id));
  const sideExpanded = orderedActive.filter(
    (id): id is StudioMinimizablePanelId => isMinimizable(id) && !minimizedSet.has(id)
  );
  const hasMinimizedDock =
    activeMinimized.length > 0 && Boolean(onToggleMinimizePanel) && Boolean(onReorderMinimizedPanels);

  // When any sidebar card is minimized, group the minimized stack together with
  // the remaining expanded sidebar cards in one shared right column so minimized
  // cards stack directly above the other sidebar panel(s) instead of opening an extra column.
  const useGroupedSideColumn = hasMinimizedDock;
  const slotIds: string[] = useGroupedSideColumn
    ? [...mainActive, 'side-area']
    : [...orderedActive];
  const slotCount = slotIds.length;

  const isOnlyScore = slotCount === 1 && slotIds[0] === 'score';
  const isFocusLayout =
    topBar.activePreset === 'focus' &&
    slotCount === 2 &&
    slotIds[0] === 'metronome' &&
    slotIds[1] === 'score';
  const isReadingPair =
    !isFocusLayout &&
    slotCount === 2 &&
    slotIds[0] === 'metronome' &&
    slotIds[1] === 'score';

  const reserveBottomPx = getPianoDockReserveHeight(
    pianoDock.collapsed,
    pianoDock.dockSize
  );

  const panelKey = `${topBar.activePreset ?? 'custom'}:${slotIds.join(',')}`;
  const defaultSizes =
    readStoredPanelSizes(panelKey, slotCount) ??
    getDefaultPanelSizes(slotIds, isFocusLayout, isReadingPair);

  const renderPanelSection = (panelId: StudioPanelId) => (
    <section
      data-testid={`studio-panel-${panelId}`}
      className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto"
    >
      {isMinimizable(panelId) && onToggleMinimizePanel && (
        <Button
          type="button"
          onClick={() => onToggleMinimizePanel(panelId)}
          aria-label={`Minimizar ${STUDIO_PANEL_LABELS[panelId]}`}
          title={`Minimizar ${STUDIO_PANEL_LABELS[panelId]}`}
          className="absolute right-2 top-2 z-20 flex h-7 w-7 items-center justify-center rounded-lg border border-stone-800/80 bg-stone-950/85 text-stone-400 backdrop-blur-sm transition-colors hover:border-amber-400/40 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
        >
          <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      )}
      {panels[panelId]}
    </section>
  );

  const renderSideArea = () => (
    <div
      data-testid="studio-side-area"
      className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
    >
      {hasMinimizedDock && onToggleMinimizePanel && onReorderMinimizedPanels && (
        <div
          className={cn(
            'shrink-0',
            sideExpanded.length > 0 && 'border-b border-stone-800/80'
          )}
        >
          <StudioMinimizedDock
            panelIds={activeMinimized}
            onExpand={onToggleMinimizePanel}
            onReorder={onReorderMinimizedPanels}
            renderContent={(id) =>
              minimizedContent?.[id] ?? (
                <div className="text-xs font-medium text-stone-200">
                  {STUDIO_PANEL_LABELS[id]}
                </div>
              )
            }
          />
        </div>
      )}
      {sideExpanded.length > 0 && (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col divide-y divide-stone-800/80 overflow-y-auto">
          {sideExpanded.map((panelId) => (
            <div key={panelId} className="flex min-h-0 flex-1 flex-col overflow-y-auto">
              {renderPanelSection(panelId)}
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const renderSlot = (slotId: string) => {
    if (slotId === 'side-area') {
      return renderSideArea();
    }
    return renderPanelSection(slotId as StudioPanelId);
  };

  return (
    <div
      data-testid="studio-workspace"
      className="relative z-10 flex h-dvh w-full flex-col overflow-hidden"
    >
      <StudioTopBar {...topBar} />

      <div
        style={{ paddingBottom: reserveBottomPx + 12 }}
        className="flex min-h-0 flex-1 flex-col overflow-y-auto p-2 lg:overflow-hidden lg:p-3"
      >
        <CardSurface
          borderGlowEnabled={borderGlowEnabled}
          borderRadius={20}
          glowRadius={28}
          glowIntensity={0.5}
          className={cn(
            'mx-auto flex min-h-0 w-full flex-1 flex-col overflow-hidden bg-[#191613]/92 backdrop-blur-md lg:h-full',
            isOnlyScore && 'max-w-3xl',
            slotCount === 1 && !isOnlyScore && 'max-w-md',
            slotCount >= 2 && 'max-w-[1800px]'
          )}
        >
          {slotCount <= 1 ? (
            renderSlot(slotIds[0])
          ) : (
            <Resizable
              key={panelKey}
              orientation="horizontal"
              defaultLayout={defaultSizes}
              onLayoutChange={(next) => writeStoredPanelSizes(panelKey, next)}
              className="flex min-h-0 w-full flex-1 items-stretch"
            >
              {slotIds.map((slotId, idx) => (
                <Fragment key={slotId}>
                  {idx > 0 && (
                    <ResizableHandle
                      aria-label={`Ajustar tamaño entre ${getSlotLabel(slotIds[idx - 1])} y ${getSlotLabel(slotId)}`}
                      className={HANDLE_CLASS}
                    />
                  )}
                  <ResizablePanel
                    id={slotId}
                    minSize={slotId === 'side-area' ? 20 : PANEL_MIN_SIZE[slotId as StudioPanelId]}
                    className="flex min-h-0 min-w-0 flex-col overflow-hidden"
                  >
                    {renderSlot(slotId)}
                  </ResizablePanel>
                </Fragment>
              ))}
            </Resizable>
          )}
        </CardSurface>
      </div>

      <PianoDock {...pianoDock} />
    </div>
  );
}
