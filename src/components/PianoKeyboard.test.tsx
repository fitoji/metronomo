import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import { PianoKeyboard } from '@/components/PianoKeyboard';
import { MidiPracticeCard } from '@/components/MidiPracticeCard';
import { createEmptyMidiKeyboardState } from '@/lib/midi';
import { summarizeRhythmSession } from '@/lib/rhythmEval';
import type { UseMidiInputResult } from '@/hooks/useMidiInput';

function createMockMidi(
  overrides: Partial<UseMidiInputResult> = {}
): UseMidiInputResult {
  return {
    isSupported: true,
    status: 'connected',
    errorMessage: null,
    inputs: [{ id: 'in-1', name: 'FP-30X MIDI', manufacturer: 'Roland', state: 'connected' }],
    outputs: [{ id: 'out-1', name: 'FP-30X MIDI', manufacturer: 'Roland', state: 'connected' }],
    selectedInputId: 'in-1',
    selectedOutputId: 'out-1',
    keyboard: createEmptyMidiKeyboardState(),
    activeToneId: null,
    connect: vi.fn().mockResolvedValue(undefined),
    disconnect: vi.fn(),
    selectInput: vi.fn(),
    selectOutput: vi.fn(),
    sendTone: vi.fn().mockReturnValue(true),
    sendControlChange: vi.fn().mockReturnValue(true),
    sendRpn: vi.fn().mockReturnValue(true),
    resetControllers: vi.fn().mockReturnValue(true),
    panic: vi.fn(),
    ...overrides,
  };
}

describe('PianoKeyboard', () => {
  test('renders minimap slider in 37-key mode and supports keyboard navigation', async () => {
    const user = userEvent.setup();
    const onChangeStart = vi.fn();

    render(
      <PianoKeyboard
        pressedNotes={{ 60: 100 }}
        sustainedNotes={[]}
        startNote={48}
        endNote={84}
        span={37}
        onChangeWindowStart={onChangeStart}
      />
    );

    const slider = screen.getByRole('slider', {
      name: 'Posición de la ventana en el minimapa de 88 teclas',
    });
    slider.focus();
    await user.keyboard('{ArrowRight}');
    expect(onChangeStart).toHaveBeenCalledWith(60);
  });

  test('hides minimap and shows only C4 label in 88-key mode', () => {
    const { container } = render(
      <PianoKeyboard
        pressedNotes={{}}
        sustainedNotes={[]}
        startNote={21}
        endNote={108}
        span={88}
        onChangeWindowStart={vi.fn()}
      />
    );

    expect(
      screen.queryByRole('slider', {
        name: 'Posición de la ventana en el minimapa de 88 teclas',
      })
    ).toBeNull();
    const visibleLabels = Array.from(container.querySelectorAll('text')).map(
      (node) => node.textContent
    );
    expect(visibleLabels).toEqual(['C4']);
  });

  test('highlights Piano 2 (left of splitPointMidi) in sky blue during Split mode', () => {
    const { container } = render(
      <PianoKeyboard
        pressedNotes={{ 50: 100, 60: 100 }}
        sustainedNotes={[]}
        startNote={48}
        endNote={64}
        span={37}
        splitPointMidi={54}
      />
    );

    const leftKey = container.querySelector('[data-midi-note="50"]');
    const splitEdgeKey = container.querySelector('[data-midi-note="54"]');
    const rightKey = container.querySelector('[data-midi-note="60"]');

    expect(leftKey?.getAttribute('data-zone')).toBe('split-left');
    expect(leftKey?.getAttribute('fill')).toBe('#38bdf8');
    expect(splitEdgeKey?.getAttribute('data-zone')).toBe('split-left');
    expect(rightKey?.getAttribute('data-zone')).toBe('split-right');
    expect(rightKey?.getAttribute('fill')).toBe('#f59e0b');
  });
});

describe('MidiPracticeCard viewport controls', () => {
  test('switches between 25, 37, and 88 keys and toggles Auto switch', async () => {
    const user = userEvent.setup();
    window.localStorage.clear();

    render(
      <MidiPracticeCard
        midi={createMockMidi()}
        isMetronomePlaying={false}
        rhythmStats={summarizeRhythmSession([])}
        lastEvaluation={null}
        gridMode="main"
        onChangeGridMode={vi.fn()}
        calibrationOffsetMs={0}
        onChangeCalibrationOffset={vi.fn()}
        onResetRhythmStats={vi.fn()}
      />
    );

    expect(
      screen.getByRole('img', { name: 'Teclado MIDI en tiempo real (C3 a C6)' })
    ).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Mostrar 25 teclas' }));
    expect(
      screen.getByRole('img', { name: 'Teclado MIDI en tiempo real (C3 a C5)' })
    ).toBeTruthy();

    const autoSwitch = screen.getByRole('switch', {
      name: 'Seguir notas automáticamente',
    });
    expect(autoSwitch.getAttribute('aria-checked')).toBe('true');
    await user.click(autoSwitch);
    expect(autoSwitch.getAttribute('aria-checked')).toBe('false');

    await user.click(screen.getByRole('button', { name: 'Mostrar 88 teclas' }));
    expect(
      screen.getByRole('img', { name: 'Teclado MIDI en tiempo real (A0 a C8)' })
    ).toBeTruthy();
    expect(
      screen.queryByRole('switch', { name: 'Seguir notas automáticamente' })
    ).toBeNull();
  });
});
