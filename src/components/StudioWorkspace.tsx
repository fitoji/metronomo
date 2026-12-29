import { Fragment, type ReactNode } from 'react';
import {
  Resizable,
  ResizableHandle,
  ResizablePanel,
} from '@ui-sdk/react/resizable';
import { CardSurface } from '@/components/CardSurface';
import {
  getPianoDockReserveHeight,
  PianoDock,
  type PianoDockProps,
} from '@/components/PianoDock';
import { StudioTopBar, type StudioTopBarProps } from '@/components/StudioTopBar';
import {
  STUDIO_PANEL_LABELS,
  STUDIO_PANEL_ORDER,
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

function getDefaultPanelSizes(
  orderedActive: readonly StudioPanelId[],
  isFocusLayout: boolean,
  isReadingPair: boolean
): number[] {
  const count = orderedActive.length;
  if (count <= 1) return [100];
  if (isFocusLayout) return [22, 78];
  if (isReadingPair) return [38, 62];
  if (count === 3 && orderedActive[0] === 'metronome') {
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

export interface StudioWorkspaceProps {
  topBar: StudioTopBarProps;
  pianoDock: PianoDockProps;
  activePanels: readonly StudioPanelId[];
  borderGlowEnabled: boolean;
  panels: Record<StudioPanelId, ReactNode>;
}

export function StudioWorkspace({
  topBar,
  pianoDock,
  activePanels,
  borderGlowEnabled,
  panels,
}: StudioWorkspaceProps) {
  const orderedActive = STUDIO_PANEL_ORDER.filter((id) => activePanels.includes(id));
  const count = orderedActive.length;
  const isOnlyScore = count === 1 && orderedActive[0] === 'score';
  const isFocusLayout =
    topBar.activePreset === 'focus' &&
    count === 2 &&
    orderedActive.includes('metronome') &&
    orderedActive.includes('score');
  const isReadingPair =
    !isFocusLayout &&
    count === 2 &&
    orderedActive.includes('metronome') &&
    orderedActive.includes('score');

  const reserveBottomPx = getPianoDockReserveHeight(
    pianoDock.collapsed,
    pianoDock.dockSize
  );

  const panelKey = `${topBar.activePreset ?? 'custom'}:${orderedActive.join(',')}`;
  const defaultSizes =
    readStoredPanelSizes(panelKey, count) ??
    getDefaultPanelSizes(orderedActive, isFocusLayout, isReadingPair);

  return (
    <div
      data-testid="studio-workspace"
      className="relative z-10 flex h-dvh w-full flex-col overflow-hidden"
    >
      <StudioTopBar {...topBar} />

      <div
        style={{ paddingBottom: reserveBottomPx + 12 }}
        className="min-h-0 flex-1 overflow-y-auto p-2 lg:flex lg:items-stretch lg:justify-center lg:overflow-hidden lg:p-3"
      >
        <CardSurface
          borderGlowEnabled={borderGlowEnabled}
          borderRadius={20}
          glowRadius={28}
          glowIntensity={0.5}
          className={cn(
            'mx-auto flex min-h-0 w-full flex-col overflow-hidden bg-[#191613]/92 backdrop-blur-md lg:h-full',
            isOnlyScore && 'max-w-3xl',
            count === 1 && !isOnlyScore && 'max-w-md',
            count >= 2 && 'max-w-[1800px]'
          )}
        >
          {count <= 1 ? (
            <section
              data-testid={`studio-panel-${orderedActive[0]}`}
              className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto"
            >
              {panels[orderedActive[0]]}
            </section>
          ) : (
            <Resizable
              key={panelKey}
              orientation="horizontal"
              defaultLayout={defaultSizes}
              onLayoutChange={(next) => writeStoredPanelSizes(panelKey, next)}
              className="flex min-h-0 w-full flex-1 items-stretch"
            >
              {orderedActive.map((panelId, idx) => (
                <Fragment key={panelId}>
                  {idx > 0 && (
                    <ResizableHandle
                      aria-label={`Ajustar tamaño entre ${STUDIO_PANEL_LABELS[orderedActive[idx - 1]]} y ${STUDIO_PANEL_LABELS[panelId]}`}
                      className="relative z-10 w-px shrink-0 cursor-col-resize bg-stone-800/80 transition-colors hover:bg-amber-400/70 focus-visible:bg-amber-400 focus-visible:outline-none data-[dragging]:bg-amber-400 before:absolute before:inset-y-0 before:-left-1.5 before:-right-1.5 before:content-['']"
                    />
                  )}
                  <ResizablePanel
                    id={panelId}
                    minSize={PANEL_MIN_SIZE[panelId]}
                    className="flex min-h-0 min-w-0 flex-col overflow-y-auto"
                  >
                    <section
                      data-testid={`studio-panel-${panelId}`}
                      className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto"
                    >
                      {panels[panelId]}
                    </section>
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
