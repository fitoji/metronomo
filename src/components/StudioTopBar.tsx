import { Suspense, type ReactNode } from 'react';
import { Button } from '@ui-sdk/react/button';
import { Toggle, ToggleGroup } from '@ui-sdk/react/toggle';
import {
  Download,
  LayoutGrid,
  Maximize,
  Minimize,
  PanelTop,
  RefreshCw,
  WifiOff,
} from 'lucide-react';
import {
  STUDIO_PANEL_LABELS,
  STUDIO_PANEL_ORDER,
  STUDIO_PRESETS,
  type StudioPanelId,
  type StudioPresetId,
  type WorkspaceMode,
} from '@/lib/workspace';
import { cn } from '@/lib/utils';

export interface StudioTopBarProps {
  workspaceMode: WorkspaceMode;
  onChangeWorkspaceMode: (mode: WorkspaceMode) => void;
  activePreset: StudioPresetId | null;
  onSelectPreset: (preset: StudioPresetId) => void;
  activePanels: readonly StudioPanelId[];
  onTogglePanel: (panel: StudioPanelId) => void;
  isOffline: boolean;
  needRefresh: boolean;
  onUpdateApp: () => void;
  canInstall: boolean;
  onInstallApp: () => void;
  fullscreenSupported: boolean;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  shortcutsSlot: ReactNode;
  settingsSlot: ReactNode;
}

export function StudioTopBar({
  workspaceMode,
  onChangeWorkspaceMode,
  activePreset,
  onSelectPreset,
  activePanels,
  onTogglePanel,
  isOffline,
  needRefresh,
  onUpdateApp,
  canInstall,
  onInstallApp,
  fullscreenSupported,
  isFullscreen,
  onToggleFullscreen,
  shortcutsSlot,
  settingsSlot,
}: StudioTopBarProps) {
  return (
    <header
      data-testid="studio-top-bar"
      className="z-20 flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-stone-800/90 bg-[#14110f]/95 px-4 py-1.5 backdrop-blur-md"
    >
      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup
          value={[workspaceMode]}
          onValueChange={(vals) => {
            const next = vals[0] as WorkspaceMode | undefined;
            if (next === 'studio' || next === 'free') {
              onChangeWorkspaceMode(next);
            }
          }}
          deselectable={false}
          aria-label="Modo de espacio de trabajo"
          className="inline-flex items-center rounded-xl border border-stone-800 bg-stone-950/80 p-0.5"
        >
          <Toggle
            value="studio"
            aria-label="Modo Estudio"
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-stone-400 transition-colors hover:text-stone-200 data-[pressed]:bg-amber-400/20 data-[pressed]:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
          >
            <PanelTop className="h-3.5 w-3.5" aria-hidden="true" />
            Estudio
          </Toggle>
          <Toggle
            value="free"
            aria-label="Modo Libre"
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-stone-400 transition-colors hover:text-stone-200 data-[pressed]:bg-amber-400/20 data-[pressed]:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
          >
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            Libre
          </Toggle>
        </ToggleGroup>

        <div className="hidden h-5 w-px bg-stone-800 sm:block" aria-hidden="true" />

        <div className="flex items-center gap-1" role="group" aria-label="Presets de vista">
          {STUDIO_PRESETS.map((preset) => {
            const isActive = activePreset === preset.id;
            return (
              <Button
                key={preset.id}
                onClick={() => onSelectPreset(preset.id)}
                aria-pressed={isActive}
                className={cn(
                  'rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                  isActive
                    ? 'border-amber-400/45 bg-amber-400/15 text-amber-200'
                    : 'border-transparent text-stone-400 hover:border-stone-800 hover:bg-stone-900/70 hover:text-stone-200'
                )}
              >
                {preset.label}
              </Button>
            );
          })}
        </div>

        <div className="hidden h-5 w-px bg-stone-800 lg:block" aria-hidden="true" />

        <div className="hidden items-center gap-1 lg:flex" role="group" aria-label="Paneles visibles">
          {STUDIO_PANEL_ORDER.map((panelId) => {
            const active = activePanels.includes(panelId);
            return (
              <Button
                key={panelId}
                onClick={() => onTogglePanel(panelId)}
                aria-pressed={active}
                aria-label={`Mostrar u ocultar panel ${STUDIO_PANEL_LABELS[panelId]}`}
                className={cn(
                  'rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                  active
                    ? 'border-stone-700 bg-stone-800/90 text-stone-100'
                    : 'border-stone-800/70 bg-transparent text-stone-500 hover:text-stone-300'
                )}
              >
                {STUDIO_PANEL_LABELS[panelId]}
              </Button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center gap-2">
        {isOffline && (
          <span
            role="status"
            aria-live="polite"
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-stone-700/80 bg-stone-900/85 px-2.5 text-[11px] font-medium text-stone-300"
          >
            <WifiOff className="h-3 w-3 text-amber-300" aria-hidden="true" />
            Offline
          </span>
        )}

        {needRefresh && (
          <Button
            onClick={onUpdateApp}
            aria-label="Actualizar aplicación"
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-400/15 px-3 text-[11px] font-medium text-amber-200 transition-colors hover:bg-amber-400/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            Actualizar
          </Button>
        )}

        {canInstall && (
          <Button
            onClick={onInstallApp}
            aria-label="Instalar aplicación"
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-stone-700/80 bg-stone-900/80 px-3 text-[11px] font-medium text-stone-200 transition-colors hover:border-amber-400/35 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
          >
            <Download className="h-3 w-3 text-amber-300" aria-hidden="true" />
            Instalar
          </Button>
        )}

        {shortcutsSlot}
        <Suspense fallback={null}>{settingsSlot}</Suspense>

        {fullscreenSupported && (
          <Button
            onClick={onToggleFullscreen}
            aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
            aria-pressed={isFullscreen}
            title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa (F)'}
            className={cn(
              'inline-flex h-9 w-9 items-center justify-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
              isFullscreen
                ? 'border-amber-400/45 bg-amber-400/15 text-amber-200'
                : 'border-amber-200/15 bg-stone-900/80 text-stone-300 hover:border-amber-400/35 hover:text-amber-200'
            )}
          >
            {isFullscreen ? (
              <Minimize className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Maximize className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </Button>
        )}
      </div>
    </header>
  );
}
