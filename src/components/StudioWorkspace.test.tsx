import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import { StudioWorkspace } from '@/components/StudioWorkspace';
import type { UseMidiInputResult } from '@/hooks/useMidiInput';
import type { UsePianoViewportResult } from '@/hooks/usePianoViewport';

function createMockMidi(): UseMidiInputResult {
  return {
    isSupported: true,
    status: 'connected',
    errorMessage: null,
    inputs: [{ id: 'in-1', name: 'Roland FP-30X', manufacturer: 'Roland', state: 'connected' }],
    selectedInputId: 'in-1',
    outputs: [],
    selectedOutputId: null,
    activeToneId: null,
    keyboard: {
      pressedNotes: { 60: 90 },
      sustainedNotes: [],
      sustainPedal: true,
      lastNote: { note: 60, velocity: 90 },
    },
    connect: vi.fn().mockResolvedValue(undefined),
    disconnect: vi.fn(),
    selectInput: vi.fn(),
    selectOutput: vi.fn(),
    panic: vi.fn(),
    sendTone: vi.fn(),
    sendControlChange: vi.fn(),
    sendRpn: vi.fn(),
    resetControllers: vi.fn(),
  };
}

function createMockViewport(overrides: Partial<UsePianoViewportResult> = {}): UsePianoViewportResult {
  return {
    keySpan: 88,
    autoFollow: true,
    windowStart: 21,
    endNote: 108,
    setKeySpan: vi.fn(),
    setAutoFollow: vi.fn(),
    setManualWindowStart: vi.fn(),
    ...overrides,
  };
}

describe('StudioWorkspace', () => {
  test('renders active panels, presets, and panoramic piano dock controls', async () => {
    const user = userEvent.setup();
    const onSelectPreset = vi.fn();
    const onTogglePanel = vi.fn();
    const onToggleMinimizePanel = vi.fn();
    const onChangeDockSize = vi.fn();
    const onToggleCollapsed = vi.fn();
    const onToggleFullscreen = vi.fn();
    const viewport = createMockViewport();

    render(
      <StudioWorkspace
        activePanels={['metronome', 'sync']}
        onToggleMinimizePanel={onToggleMinimizePanel}
        borderGlowEnabled={false}
        topBar={{
          workspaceMode: 'studio',
          onChangeWorkspaceMode: vi.fn(),
          activePreset: 'piano',
          onSelectPreset,
          activePanels: ['metronome', 'sync'],
          onTogglePanel,
          isOffline: false,
          needRefresh: false,
          onUpdateApp: vi.fn(),
          canInstall: false,
          onInstallApp: vi.fn(),
          fullscreenSupported: true,
          isFullscreen: false,
          onToggleFullscreen,
          shortcutsSlot: null,
          settingsSlot: null,
        }}
        pianoDock={{
          midi: createMockMidi(),
          viewport,
          lastEvaluation: { deltaMs: 4, verdict: 'perfect', targetTimeMs: 1000 },
          dockSize: 'md',
          onChangeDockSize,
          collapsed: false,
          onToggleCollapsed,
          soundDrawerOpen: false,
          onToggleSoundDrawer: vi.fn(),
        }}
        panels={{
          metronome: <div>Metrónomo mock</div>,
          score: <div>Atril mock</div>,
          pomodoro: <div>Pomodoro mock</div>,
          repertoire: <div>Repertorio mock</div>,
          sync: <div>Sync mock</div>,
        }}
      />
    );

    expect(screen.getByTestId('studio-panel-metronome')).toBeTruthy();
    expect(screen.getByTestId('studio-panel-sync')).toBeTruthy();
    expect(screen.queryByTestId('studio-panel-pomodoro')).toBeNull();
    expect(screen.getByText('+4 ms · Perfecto')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Minimizar Sync' }));
    expect(onToggleMinimizePanel).toHaveBeenCalledWith('sync');

    await user.click(screen.getByRole('button', { name: 'Enfoque' }));
    expect(onSelectPreset).toHaveBeenCalledWith('focus');

    await user.click(screen.getByRole('button', { name: 'Opciones del teclado' }));
    await user.click(screen.getByRole('button', { name: 'Mostrar 61 teclas' }));
    expect(viewport.setKeySpan).toHaveBeenCalledWith(61);

    await user.click(screen.getByRole('button', { name: 'Altura de teclado L' }));
    expect(onChangeDockSize).toHaveBeenCalledWith('lg');

    await user.click(screen.getByRole('button', { name: 'Colapsar teclado' }));
    expect(onToggleCollapsed).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Pantalla completa' }));
    expect(onToggleFullscreen).toHaveBeenCalledTimes(1);
  });

  test('renders minimized cards in a draggable dock below main panels and allows expanding', async () => {
    const user = userEvent.setup();
    const onToggleMinimizePanel = vi.fn();

    render(
      <StudioWorkspace
        activePanels={['metronome', 'pomodoro', 'repertoire', 'sync']}
        minimizedPanels={['repertoire', 'pomodoro']}
        onToggleMinimizePanel={onToggleMinimizePanel}
        onReorderMinimizedPanels={vi.fn()}
        minimizedContent={{
          pomodoro: <div>Pomodoro mini</div>,
          repertoire: <div>Repertorio mini</div>,
        }}
        borderGlowEnabled={false}
        topBar={{
          workspaceMode: 'studio',
          onChangeWorkspaceMode: vi.fn(),
          activePreset: null,
          onSelectPreset: vi.fn(),
          activePanels: ['metronome', 'pomodoro', 'repertoire', 'sync'],
          onTogglePanel: vi.fn(),
          isOffline: false,
          needRefresh: false,
          onUpdateApp: vi.fn(),
          canInstall: false,
          onInstallApp: vi.fn(),
          fullscreenSupported: false,
          isFullscreen: false,
          onToggleFullscreen: vi.fn(),
          shortcutsSlot: null,
          settingsSlot: null,
        }}
        pianoDock={{
          midi: createMockMidi(),
          viewport: createMockViewport(),
          lastEvaluation: null,
          dockSize: 'md',
          onChangeDockSize: vi.fn(),
          collapsed: false,
          onToggleCollapsed: vi.fn(),
          soundDrawerOpen: false,
          onToggleSoundDrawer: vi.fn(),
        }}
        panels={{
          metronome: <div>Metrónomo mock</div>,
          score: <div>Atril mock</div>,
          pomodoro: <div>Pomodoro mock</div>,
          repertoire: <div>Repertorio mock</div>,
          sync: <div>Sync mock</div>,
        }}
      />
    );

    expect(screen.getByTestId('studio-panel-metronome')).toBeTruthy();
    expect(screen.getByTestId('studio-panel-sync')).toBeTruthy();
    expect(screen.queryByTestId('studio-panel-pomodoro')).toBeNull();
    expect(screen.queryByTestId('studio-panel-repertoire')).toBeNull();

    const dock = screen.getByTestId('studio-minimized-dock');
    const items = dock.querySelectorAll('[data-testid^="studio-minimized-"]');
    expect(items[0].getAttribute('data-testid')).toBe('studio-minimized-repertoire');
    expect(items[1].getAttribute('data-testid')).toBe('studio-minimized-pomodoro');
    expect(screen.getByText('Pomodoro mini')).toBeTruthy();
    expect(screen.getByText('Repertorio mini')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mover Repertorio' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mover Pomodoro' })).toBeTruthy();
    expect(screen.getByTestId('studio-side-area')).toBeTruthy();
    expect(
      screen.getByRole('separator', {
        name: 'Ajustar tamaño entre Metrónomo y panel lateral',
      })
    ).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Expandir Pomodoro' }));
    expect(onToggleMinimizePanel).toHaveBeenCalledWith('pomodoro');
  });

  test('minimized metronome renders as a narrow rail beside the remaining panels', async () => {
    const user = userEvent.setup();
    const onToggleMetronomeMinimize = vi.fn();

    render(
      <StudioWorkspace
        activePanels={['metronome', 'score']}
        metronomeMinimized
        onToggleMetronomeMinimize={onToggleMetronomeMinimize}
        borderGlowEnabled={false}
        topBar={{
          workspaceMode: 'studio',
          onChangeWorkspaceMode: vi.fn(),
          activePreset: 'focus',
          onSelectPreset: vi.fn(),
          activePanels: ['metronome', 'score'],
          onTogglePanel: vi.fn(),
          isOffline: false,
          needRefresh: false,
          onUpdateApp: vi.fn(),
          canInstall: false,
          onInstallApp: vi.fn(),
          fullscreenSupported: false,
          isFullscreen: false,
          onToggleFullscreen: vi.fn(),
          shortcutsSlot: null,
          settingsSlot: null,
        }}
        pianoDock={{
          midi: createMockMidi(),
          viewport: createMockViewport(),
          lastEvaluation: null,
          dockSize: 'md',
          onChangeDockSize: vi.fn(),
          collapsed: false,
          onToggleCollapsed: vi.fn(),
          soundDrawerOpen: false,
          onToggleSoundDrawer: vi.fn(),
        }}
        panels={{
          metronome: <div>Metrónomo mock</div>,
          score: <div>Atril mock</div>,
          pomodoro: <div>Pomodoro mock</div>,
          repertoire: <div>Repertorio mock</div>,
          sync: <div>Sync mock</div>,
        }}
      />
    );

    expect(screen.getByTestId('studio-metronome-rail')).toBeTruthy();
    expect(screen.getByTestId('studio-panel-metronome')).toBeTruthy();
    expect(screen.getByTestId('studio-panel-score')).toBeTruthy();
    expect(screen.queryByRole('separator')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Expandir Metrónomo' }));
    expect(onToggleMetronomeMinimize).toHaveBeenCalledTimes(1);
  });
});
