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
    const onChangeDockSize = vi.fn();
    const onToggleCollapsed = vi.fn();
    const onToggleFullscreen = vi.fn();
    const viewport = createMockViewport();

    render(
      <StudioWorkspace
        activePanels={['metronome', 'sync']}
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
});
