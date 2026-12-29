import type { ReactNode } from 'react';
import { CardSurface } from '@/components/CardSurface';
import {
  getPianoDockReserveHeight,
  PianoDock,
  type PianoDockProps,
} from '@/components/PianoDock';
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
            isFocusLayout && 'max-w-7xl',
            isReadingPair && 'max-w-6xl',
            count === 2 && !isFocusLayout && !isReadingPair && 'max-w-4xl',
            count === 3 && 'max-w-[1440px]',
            count === 4 && 'max-w-[1680px]',
            count >= 5 && 'max-w-[1800px]'
          )}
        >
          <div
            className={cn(
              'grid min-h-0 flex-1 divide-y divide-stone-800/80 md:divide-y-0 md:divide-x',
              count === 1 && 'grid-cols-1',
              isFocusLayout && 'grid-cols-1 md:grid-cols-[240px_1fr]',
              isReadingPair &&
                'grid-cols-1 md:grid-cols-2 xl:grid-cols-[minmax(370px,0.9fr)_minmax(440px,1.35fr)]',
              count === 2 && !isFocusLayout && !isReadingPair && 'grid-cols-1 md:grid-cols-2',
              count === 3 &&
                'grid-cols-1 md:grid-cols-2 xl:grid-cols-[minmax(360px,1.2fr)_minmax(290px,1fr)_minmax(310px,1.05fr)]',
              count === 4 && 'grid-cols-1 md:grid-cols-2 xl:grid-cols-4',
              count >= 5 && 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5'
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
