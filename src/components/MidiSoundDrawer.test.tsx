import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import { MidiSoundDrawer } from '@/components/MidiSoundDrawer';
import type { UseMidiInputResult } from '@/hooks/useMidiInput';
import type { UseMidiSoundStateResult } from '@/hooks/useMidiSoundState';

function createMockMidi(): UseMidiInputResult {
  return {
    isSupported: true,
    status: 'connected',
    errorMessage: null,
    inputs: [{ id: 'in-1', name: 'Roland FP-30X', manufacturer: 'Roland', state: 'connected' }],
    selectedInputId: 'in-1',
    outputs: [{ id: 'out-1', name: 'Roland FP-30X', manufacturer: 'Roland', state: 'connected' }],
    selectedOutputId: 'out-1',
    activeToneId: 'piano-01',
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
    sendTone: vi.fn(),
    sendControlChange: vi.fn(),
    sendRpn: vi.fn(),
    resetControllers: vi.fn(),
  };
}

function createMockSoundState(): UseMidiSoundStateResult {
  return {
    favoriteToneIds: ['piano-01'],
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

  test('renders as non-modal ui-sdk Drawer and closes on Escape', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const soundState = createMockSoundState();

    render(
      <MidiSoundDrawer
        open
        onClose={onClose}
        midi={createMockMidi()}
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

    await user.click(screen.getByRole('button', { name: 'Restaurar controladores MIDI' }));
    expect(soundState.resetSoundControllers).toHaveBeenCalledTimes(1);

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
