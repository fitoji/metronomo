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

      <div className="min-h-0 flex-1 overflow-y-auto p-2 lg:flex lg:items-stretch lg:justify-center lg:overflow-hidden lg:p-3">
        <CardSurface
          borderGlowEnabled={borderGlowEnabled}
          borderRadius={20}
          glowRadius={28}
          glowIntensity={0.5}
          className={cn(
            'mx-auto flex min-h-0 w-full flex-col overflow-hidden bg-[#191613]/92 backdrop-blur-md lg:h-full',
            count === 1 && 'max-w-md',
            count === 2 && 'max-w-4xl',
            count === 3 && 'max-w-[1440px]',
            count >= 4 && 'max-w-[1680px]'
          )}
        >
          <div
            className={cn(
              'grid min-h-0 flex-1 divide-y divide-stone-800/80 md:divide-y-0 md:divide-x',
              count === 1 && 'grid-cols-1',
              count === 2 && 'grid-cols-1 md:grid-cols-2',
              count === 3 && 'grid-cols-1 md:grid-cols-2 xl:grid-cols-[minmax(360px,1.2fr)_minmax(290px,1fr)_minmax(310px,1.05fr)]',
              count >= 4 && 'grid-cols-1 md:grid-cols-2 xl:grid-cols-4'
            )}
          >
            {orderedActive.map((panelId) => (
              <section
                key={panelId}
                data-testid={`studio-panel-${panelId}`}
                className="flex min-h-0 min-w-0 flex-col overflow-y-auto"
              >
                {panels[panelId]}
              </section>
            ))}
          </div>
        </CardSurface>
      </div>

      <PianoDock {...pianoDock} />
    </div>
  );
}
