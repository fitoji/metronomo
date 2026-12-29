import type { ReactNode } from 'react';
import { CardSurface } from '@/components/CardSurface';
import { PianoDock, type PianoDockProps } from '@/components/PianoDock';
import { StudioTopBar, type StudioTopBarProps } from '@/components/StudioTopBar';
import { STUDIO_PANEL_ORDER, type StudioPanelId } from '@/lib/workspace';
import { cn } from '@/lib/utils';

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

  return (
    <div
      data-testid="studio-workspace"
      className="relative z-10 flex h-dvh w-full flex-col overflow-hidden"
    >
      <StudioTopBar {...topBar} />

      <div className="min-h-0 flex-1 overflow-y-auto p-4 lg:overflow-hidden lg:p-5">
        <div
          className={cn(
            'mx-auto grid h-full min-h-0 w-full gap-4',
            count === 1 && 'max-w-lg grid-cols-1 place-items-center',
            count === 2 && 'max-w-5xl grid-cols-1 md:grid-cols-2 items-stretch',
            count === 3 && 'max-w-[1440px] grid-cols-1 md:grid-cols-2 xl:grid-cols-3 items-stretch',
            count >= 4 && 'max-w-[1680px] grid-cols-1 md:grid-cols-2 xl:grid-cols-4 items-stretch'
          )}
        >
          {orderedActive.map((panelId) => (
            <div
              key={panelId}
              data-testid={`studio-panel-${panelId}`}
              className="flex min-h-0 w-full flex-col"
            >
              <CardSurface
                borderGlowEnabled={borderGlowEnabled}
                borderRadius={24}
                glowRadius={30}
                glowIntensity={0.65}
                className="flex min-h-0 max-h-full w-full flex-col"
              >
                <div className="min-h-0 flex-1 overflow-y-auto">{panels[panelId]}</div>
              </CardSurface>
            </div>
          ))}
        </div>
      </div>

      <PianoDock {...pianoDock} />
    </div>
  );
}
