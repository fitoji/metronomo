import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import { MetronomePanel } from '@/components/MetronomePanel';

function renderMinimized(overrides: Partial<React.ComponentProps<typeof MetronomePanel>> = {}) {
  const props: React.ComponentProps<typeof MetronomePanel> = {
    bpm: 120,
    timeSignature: '4/4',
    activeBeat: 1,
    beatAccents: ['accent', 'normal', 'normal', 'normal'],
    gapPattern: 0,
    isGapActive: false,
    isPlaying: false,
    isMuted: false,
    onPlayStop: vi.fn(),
    onCycleTimeSignature: vi.fn(),
    onCycleBeatAccent: vi.fn(),
    onCycleGapPattern: vi.fn(),
    onTapTempo: vi.fn(),
    onToggleMute: vi.fn(),
    onStepScale: vi.fn(),
    onChangeBpm: vi.fn(),
    minimized: true,
    ...overrides,
  };
  return { ...render(<MetronomePanel {...props} />), props };
}

describe('MetronomePanel minimized widget', () => {
  test('renders a thin vertical rail with tempo, beat and icon-only play', async () => {
    const user = userEvent.setup();
    const { props } = renderMinimized();

    expect(screen.getByTestId('metronome-rail')).toBeTruthy();
    expect(screen.getByTestId('bpm-value').textContent).toBe('120');
    expect(screen.getByTestId('metronome-rail-beat').textContent).toBe('2');

    expect(screen.queryByTestId('beat-indicators')).toBeNull();
    expect(screen.queryByTestId('gap-trainer-button')).toBeNull();
    expect(screen.queryByTestId('time-signature-button')).toBeNull();
    expect(screen.queryByTestId('tap-tempo-button')).toBeNull();
    expect(screen.queryByTestId('mute-button')).toBeNull();

    const play = screen.getByRole('button', { name: 'Iniciar metrónomo' });
    expect(play.textContent).toBe('');
    await user.click(play);
    expect(props.onPlayStop).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Subir tempo' }));
    expect(props.onStepScale).toHaveBeenCalledWith(1);
    await user.click(screen.getByRole('button', { name: 'Bajar tempo' }));
    expect(props.onStepScale).toHaveBeenCalledWith(-1);
  });

  test('shows the stop icon-only button while playing and hides beat before start', () => {
    renderMinimized({ isPlaying: true, activeBeat: -1 });
    expect(screen.getByRole('button', { name: 'Detener metrónomo' }).textContent).toBe('');
    expect(screen.getByTestId('metronome-rail-beat').textContent).toBe('–');
  });
});
