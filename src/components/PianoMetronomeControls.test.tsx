import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createAgent } from '@ui-sdk/react/agent';
import { describe, expect, test, vi } from 'vitest';
import {
  PianoMetronomeControls,
  type MetronomeEngine,
  type PianoMetronomeBinding,
} from '@/components/PianoMetronomeControls';
import { DEFAULT_ROLAND_METRONOME_STATE } from '@/lib/rolandSysex';

const agent = createAgent();

function createBinding(
  overrides: Partial<PianoMetronomeBinding> = {}
): PianoMetronomeBinding {
  return {
    available: true,
    engine: 'app',
    onChangeEngine: vi.fn(),
    shadowClockEnabled: true,
    onToggleShadowClock: vi.fn(),
    appTimeSignature: '4/4',
    state: DEFAULT_ROLAND_METRONOME_STATE,
    onSetOn: vi.fn(),
    onSetTempo: vi.fn(),
    onSetVolume: vi.fn(),
    onSetTone: vi.fn(),
    onSetBeat: vi.fn(),
    onSetPattern: vi.fn(),
    ...overrides,
  };
}

describe('PianoMetronomeControls', () => {
  test('renders nothing when FP-30X SysEx metronome is unavailable', () => {
    const { container } = render(
      <PianoMetronomeControls binding={createBinding({ available: false })} />
    );
    expect(container.firstChild).toBeNull();
  });

  test('opens config dialog, toggles shadow clock, starts piano metronome, and warns on /8 meters', async () => {
    const user = userEvent.setup();
    const binding = createBinding({
      engine: 'piano',
      appTimeSignature: '12/8',
    });

    render(<PianoMetronomeControls binding={binding} />);

    await user.click(
      screen.getByRole('button', { name: 'Configurar metrónomo del piano' })
    );

    expect(screen.getByTestId('piano-metronome-dialog')).toBeTruthy();
    expect(screen.getByTestId('piano-metronome-meter-warning')).toBeTruthy();

    await user.click(
      screen.getByRole('button', { name: 'Iniciar metrónomo del piano' })
    );
    expect(binding.onSetOn).toHaveBeenCalledWith(true);

    await user.click(
      screen.getByRole('switch', {
        name: 'Sincronizar luces de pulso con el metrónomo del piano',
      })
    );
    expect(binding.onToggleShadowClock).toHaveBeenCalledWith(false);
  });

  test('is agent-ready inside dialog and engine selector', async () => {
    const onChangeEngine = vi.fn();

    function ControlledHarness() {
      const [engine, setEngine] = useState<MetronomeEngine>('app');
      return (
        <PianoMetronomeControls
          binding={createBinding({
            engine,
            onChangeEngine: (next) => {
              onChangeEngine(next);
              setEngine(next);
            },
          })}
        />
      );
    }

    render(<ControlledHarness />);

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

    const queried = await agent.query({
      within: 'Motor de metrónomo',
      text: 'Piano',
    });
    expect('error' in queried).toBe(false);
    if (!('error' in queried)) {
      const pianoOption = queried[0]?.items?.find((i) =>
        i.label.includes('Piano')
      );
      expect(pianoOption).toBeTruthy();
      const result = await agent.act({
        steps: [
          {
            ref: 'Motor de metrónomo',
            action: 'setValue',
            args: [pianoOption!.label],
          },
        ],
      });
      expect(result.ok, result.error?.message).toBe(true);
      expect(onChangeEngine).toHaveBeenCalledWith('piano');
    }
  });
});
