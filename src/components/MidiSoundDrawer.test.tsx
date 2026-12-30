import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createAgent } from '@ui-sdk/react/agent';
import { describe, expect, test, vi } from 'vitest';
import { MidiSoundDrawer } from '@/components/MidiSoundDrawer';
import type { UseMidiInputResult } from '@/hooks/useMidiInput';
import type { UseMidiSoundStateResult } from '@/hooks/useMidiSoundState';

const agent = createAgent();

function createMockMidi(
  overrides: Partial<UseMidiInputResult> = {}
): UseMidiInputResult {
  return {
    isSupported: true,
    status: 'connected',
    errorMessage: null,
    inputs: [
      {
        id: 'in-1',
        name: 'Roland FP-30X',
        manufacturer: 'Roland',
        state: 'connected',
      },
    ],
    selectedInputId: 'in-1',
    outputs: [
      {
        id: 'out-1',
        name: 'Roland FP-30X',
        manufacturer: 'Roland',
        state: 'connected',
      },
    ],
    selectedOutputId: 'out-1',
    activeToneId: 'fp30x-concert-piano',
    keyboard: {
      pressedNotes: {},
      sustainedNotes: [],
      sustainPedal: false,
      lastNote: null,
    },
    connect: vi.fn().mockResolvedValue(undefined),
    disconnect: vi.fn(),
    selectInput: vi.fn(),
    selectOutput: vi.fn(),
    panic: vi.fn(),
    sendTone: vi.fn().mockReturnValue(true),
    sendControlChange: vi.fn().mockReturnValue(true),
    sendRpn: vi.fn().mockReturnValue(true),
    resetControllers: vi.fn().mockReturnValue(true),
    sendNotePing: vi.fn().mockReturnValue(true),
    sysexEnabled: true,
    syncPianoSettings: vi.fn().mockReturnValue(true),
    setMasterVolume: vi.fn().mockReturnValue(true),
    setKeyTouch: vi.fn().mockReturnValue(true),
    setBrilliance: vi.fn().mockReturnValue(true),
    setAmbience: vi.fn().mockReturnValue(true),
    setMasterTuningHz: vi.fn().mockReturnValue(true),
    setKeyTranspose: vi.fn().mockReturnValue(true),
    ...overrides,
  };
}

function createMockSoundState(): UseMidiSoundStateResult {
  return {
    favoriteToneIds: ['fp30x-concert-piano'],
    ccValues: { 7: 100, 91: 40, 93: 0, 74: 64, 71: 64, 73: 64, 72: 64 },
    tuningHz: 440,
    transposeSemitones: 0,
    toggleFavoriteTone: vi.fn(),
    setCcValue: vi.fn(),
    resetSoundControllers: vi.fn(),
    setTuning: vi.fn(),
    setTranspose: vi.fn(),
    syncFromPreset: vi.fn(),
  };
}

describe('MidiSoundDrawer', () => {
  test('renders nothing when closed', () => {
    const { container } = render(
      <MidiSoundDrawer
        open={false}
        onClose={vi.fn()}
        midi={createMockMidi()}
        soundState={createMockSoundState()}
        outputChannel={1}
        onChangeOutputChannel={vi.fn()}
        soundPresets={[]}
        activeSoundPresetId={null}
        onSaveSoundPreset={vi.fn()}
        onApplySoundPreset={vi.fn()}
        onDeleteSoundPreset={vi.fn()}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  test('renders as non-modal ui-sdk Drawer, steps through 153 tones, auditions note, and closes on Escape', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const midi = createMockMidi();
    const soundState = createMockSoundState();

    render(
      <MidiSoundDrawer
        open
        onClose={onClose}
        midi={midi}
        soundState={soundState}
        outputChannel={4}
        onChangeOutputChannel={vi.fn()}
        soundPresets={[]}
        activeSoundPresetId={null}
        onSaveSoundPreset={vi.fn()}
        onApplySoundPreset={vi.fn()}
        onDeleteSoundPreset={vi.fn()}
      />
    );

    const drawer = screen.getByTestId('midi-sound-drawer');
    expect(drawer).toBeTruthy();
    expect(drawer.getAttribute('aria-modal')).not.toBe('true');

    await user.click(screen.getByRole('button', { name: 'Siguiente sonido' }));
    expect(midi.sendTone).toHaveBeenLastCalledWith(16, 67, 1, 4);

    await user.click(screen.getByRole('button', { name: 'Sonido anterior' }));
    expect(midi.sendTone).toHaveBeenLastCalledWith(0, 68, 1, 4);

    await user.click(screen.getByRole('button', { name: 'Sonido anterior' }));
    expect(midi.sendTone).toHaveBeenLastCalledWith(121, 0, 45, 4);

    await user.click(
      screen.getByRole('button', { name: 'Probar nota en el piano' })
    );
    expect(midi.sendNotePing).toHaveBeenCalledWith(60, 96, 320, 4);

    await user.click(
      screen.getByRole('button', { name: 'Restaurar controladores MIDI' })
    );
    expect(soundState.resetSoundControllers).toHaveBeenCalledTimes(1);

    await user.click(
      screen.getByRole('button', { name: 'Sincronizar ajustes desde el piano' })
    );
    expect(midi.syncPianoSettings).toHaveBeenCalledTimes(1);

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('auditions snare note (38) when active tone belongs to Drums category', async () => {
    const user = userEvent.setup();
    const midi = createMockMidi({ activeToneId: 'fp30x-drum-standard-set' });

    render(
      <MidiSoundDrawer
        open
        onClose={vi.fn()}
        midi={midi}
        soundState={createMockSoundState()}
        outputChannel={4}
        onChangeOutputChannel={vi.fn()}
        soundPresets={[]}
        activeSoundPresetId={null}
        onSaveSoundPreset={vi.fn()}
        onApplySoundPreset={vi.fn()}
        onDeleteSoundPreset={vi.fn()}
      />
    );

    await user.click(
      screen.getByRole('button', { name: 'Probar nota en el piano' })
    );
    expect(midi.sendNotePing).toHaveBeenCalledWith(38, 96, 320, 4);
  });

  test('is agent-ready: every control is named and operable via createAgent', async () => {
    const midi = createMockMidi();
    const onSaveSoundPreset = vi.fn();

    render(
      <MidiSoundDrawer
        open
        onClose={vi.fn()}
        midi={midi}
        soundState={createMockSoundState()}
        outputChannel={4}
        onChangeOutputChannel={vi.fn()}
        soundPresets={[]}
        activeSoundPresetId={null}
        onSaveSoundPreset={onSaveSoundPreset}
        onApplySoundPreset={vi.fn()}
        onDeleteSoundPreset={vi.fn()}
      />
    );

    const components = agent
      .snapshot()
      .filter(
        (entry) =>
          !entry.offPage &&
          entry.component !== 'more' &&
          entry.component !== 'closed'
      );

    for (const entry of components) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no name`
      ).toBeTruthy();
    }

    const labels = components.map((entry) => entry.label);
    for (const expectedLabel of [
      'Categoría de sonido',
      'Buscar o seleccionar tono Roland FP-30X',
      'Sonido anterior',
      'Siguiente sonido',
      'Probar nota en el piano',
      'Sincronizar ajustes desde el piano',
      'Volumen maestro del piano',
      'Ambience del piano',
      'Afinación maestra en Hz',
      'Sensibilidad del teclado',
      'Brillo del piano',
      'Transposición del teclado físico',
      'Nombre del preset de sonido',
      'Guardar preset de sonido',
    ]) {
      expect(labels, `${expectedLabel} missing from agent snapshot`).toContain(
        expectedLabel
      );
    }

    const queriedCategory = await agent.query({
      within: 'Categoría de sonido',
      text: 'Órgano',
    });
    expect('error' in queriedCategory).toBe(false);
    if ('error' in queriedCategory) return;

    const organChoice = queriedCategory[0]?.items?.find((item) =>
      item.label.startsWith('Órgano')
    );
    expect(organChoice?.label).toBeTruthy();

    const queriedTone = await agent.query({
      within: 'Buscar o seleccionar tono Roland FP-30X',
      text: 'Marimba',
    });
    expect('error' in queriedTone).toBe(false);
    if ('error' in queriedTone) return;

    const marimbaChoice = queriedTone[0]?.items?.find(
      (item) => item.label === 'Marimba'
    );
    expect(marimbaChoice?.label).toBe('Marimba');

    const actResult = await agent.act({
      steps: [
        {
          ref: 'Buscar o seleccionar tono Roland FP-30X',
          action: 'setValue',
          args: [marimbaChoice!.label],
        },
        {
          ref: 'Categoría de sonido',
          action: 'setValue',
          args: [organChoice!.label],
        },
        {
          ref: 'Nombre del preset de sonido',
          action: 'setValue',
          args: ['Órgano Gospel'],
        },
        {
          ref: 'Guardar preset de sonido',
          action: 'press',
        },
      ],
    });
    expect(actResult.ok, actResult.error?.message).toBe(true);

    expect(midi.sendTone).toHaveBeenNthCalledWith(1, 121, 0, 13, 4);
    expect(midi.sendTone).toHaveBeenNthCalledWith(2, 1, 65, 19, 4);
    expect(onSaveSoundPreset).toHaveBeenCalledTimes(1);
  });

  test('expands to two columns in Split and Dual modes', () => {
    const baseKeyboardModeState = {
      mode: 0 as 0 | 1 | 2 | 3,
      splitPoint: 54,
      splitBalance: 9,
      splitLeftOctaveShift: 0,
      splitRightOctaveShift: 0,
      dualBalance: 9,
      dualTone1OctaveShift: 0,
      dualTone2OctaveShift: 0,
      twinMode: 0 as 0 | 1,
      splitLeftToneDt1: null,
      dualLayerToneDt1: null,
    };

    const { rerender } = render(
      <MidiSoundDrawer
        open
        onClose={vi.fn()}
        midi={createMockMidi({
          keyboardModeState: { ...baseKeyboardModeState, mode: 0 },
        })}
        soundState={createMockSoundState()}
        outputChannel={4}
        onChangeOutputChannel={vi.fn()}
        soundPresets={[]}
        activeSoundPresetId={null}
        onSaveSoundPreset={vi.fn()}
        onApplySoundPreset={vi.fn()}
        onDeleteSoundPreset={vi.fn()}
      />
    );

    expect(screen.getByTestId('midi-sound-drawer').className).toContain(
      'max-w-[380px]'
    );

    rerender(
      <MidiSoundDrawer
        open
        onClose={vi.fn()}
        midi={createMockMidi({
          keyboardModeState: { ...baseKeyboardModeState, mode: 1 },
        })}
        soundState={createMockSoundState()}
        outputChannel={4}
        onChangeOutputChannel={vi.fn()}
        soundPresets={[]}
        activeSoundPresetId={null}
        onSaveSoundPreset={vi.fn()}
        onApplySoundPreset={vi.fn()}
        onDeleteSoundPreset={vi.fn()}
      />
    );

    expect(screen.getByTestId('midi-sound-drawer').className).toContain(
      'max-w-[680px]'
    );
    expect(screen.getByTestId('midi-split-columns')).toBeTruthy();

    rerender(
      <MidiSoundDrawer
        open
        onClose={vi.fn()}
        midi={createMockMidi({
          keyboardModeState: { ...baseKeyboardModeState, mode: 2 },
        })}
        soundState={createMockSoundState()}
        outputChannel={4}
        onChangeOutputChannel={vi.fn()}
        soundPresets={[]}
        activeSoundPresetId={null}
        onSaveSoundPreset={vi.fn()}
        onApplySoundPreset={vi.fn()}
        onDeleteSoundPreset={vi.fn()}
      />
    );

    expect(screen.getByTestId('midi-sound-drawer').className).toContain(
      'max-w-[680px]'
    );
    expect(screen.getByTestId('midi-dual-columns')).toBeTruthy();
  });
});
