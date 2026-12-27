import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createAgent } from '@ui-sdk/react/agent';
import { beforeEach, expect, test, vi } from 'vitest';
import App from '@/App';

const workerMock = vi.hoisted(() => {
  const instances: FakeWorker[] = [];
  class FakeWorker {
    onmessage: ((event: { data: unknown }) => void) | null = null;
    posted: unknown[] = [];
    terminated = false;

    constructor() {
      instances.push(this);
    }

    postMessage(message: { type: string }) {
      this.posted.push(message);
      if (message.type === 'start') {
        this.onmessage?.({ data: { type: 'started' } });
      } else if (message.type === 'stop') {
        this.onmessage?.({ data: { type: 'stopped' } });
      }
    }

    terminate() {
      this.terminated = true;
    }
  }
  return { FakeWorker, instances };
});

vi.mock('@/worker/metronome.worker?worker', () => ({
  default: workerMock.FakeWorker,
}));

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: vi.fn(() => ({
      insert: vi.fn(async () => ({ error: null })),
    })),
  },
}));

class FakeAudioContext {
  currentTime = 0;
  destination = {};

  createOscillator() {
    const node = {
      frequency: { value: 0 },
      connect: () => node,
      start: () => {},
      stop: () => {},
      onended: null as (() => void) | null,
    };
    return node;
  }

  createGain() {
    const node = {
      gain: {
        setValueAtTime: () => {},
        exponentialRampToValueAtTime: () => {},
      },
      connect: () => node,
      disconnect: () => {},
    };
    return node;
  }

  resume() {
    return Promise.resolve();
  }

  close() {
    return Promise.resolve();
  }
}

let approveReset = false;
const agent = createAgent({
  allow: (step) => !step.confirm || approveReset,
});

beforeEach(() => {
  approveReset = false;
  workerMock.instances.length = 0;
  globalThis.AudioContext = FakeAudioContext as unknown as typeof AudioContext;
});

test('an agent can find and use every control', async () => {
  render(<App />);

  const components = agent
    .snapshot()
    .filter(
      (entry) =>
        !entry.offPage && entry.component !== 'more' && entry.component !== 'closed'
    );
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy();
  }
  const labels = components.map((entry) => entry.label);
  for (const label of [
    'Bajar tempo',
    'Tempo en BPM',
    'Subir tempo',
    'Iniciar metrónomo',
    'Iniciar tiempo de práctica',
    'Tempos de práctica',
    'Largo 50 BPM',
    'Adagio 76 BPM',
    'Andante 100 BPM',
    'Moderato 120 BPM',
    'Allegro 156 BPM',
    'Presto 190 BPM',
  ]) {
    expect(labels, `${label} is missing from the snapshot`).toContain(label);
  }

  const slider = agent.act({
    steps: [{ ref: 'Tempo en BPM', action: 'setValue', args: [5] }],
  });
  const sliderResult = await slider;
  expect(sliderResult.ok, sliderResult.error?.message).toBe(true);
  await waitFor(() =>
    expect(
      screen.getByRole('slider', { name: 'Tempo en BPM' }).getAttribute('aria-valuetext')
    ).toBe('50 BPM')
  );

  for (const [label, bpm] of [
    ['Largo 50 BPM', '50 BPM'],
    ['Adagio 76 BPM', '76 BPM'],
    ['Andante 100 BPM', '100 BPM'],
    ['Moderato 120 BPM', '120 BPM'],
    ['Allegro 156 BPM', '152 BPM'],
    ['Presto 190 BPM', '192 BPM'],
  ] as const) {
    const result = await agent.act({
      steps: [{ ref: label, action: 'setPressed', args: [true] }],
    });
    expect(result.ok, result.error?.message).toBe(true);
    await waitFor(() =>
      expect(
        screen.getByRole('slider', { name: 'Tempo en BPM' }).getAttribute('aria-valuetext')
      ).toBe(bpm)
    );
  }

  const moderatoResult = await agent.act({
    steps: [{ ref: 'Moderato 120 BPM', action: 'setPressed', args: [true] }],
  });
  expect(moderatoResult.ok, moderatoResult.error?.message).toBe(true);
  await waitFor(() =>
    expect(
      screen.getByRole('slider', { name: 'Tempo en BPM' }).getAttribute('aria-valuetext')
    ).toBe('120 BPM')
  );

  const upResult = await agent.act({ steps: [{ ref: 'Subir tempo', action: 'press' }] });
  expect(upResult.ok, upResult.error?.message).toBe(true);
  await waitFor(() =>
    expect(
      screen.getByRole('slider', { name: 'Tempo en BPM' }).getAttribute('aria-valuetext')
    ).toBe('126 BPM')
  );
  const downResult = await agent.act({
    steps: [{ ref: 'Bajar tempo', action: 'press' }],
  });
  expect(downResult.ok, downResult.error?.message).toBe(true);
  await waitFor(() =>
    expect(
      screen.getByRole('slider', { name: 'Tempo en BPM' }).getAttribute('aria-valuetext')
    ).toBe('120 BPM')
  );

  const playResult = await agent.act({
    steps: [{ ref: 'Iniciar metrónomo', action: 'press' }],
  });
  expect(playResult.ok, playResult.error?.message).toBe(true);
  const stopButton = await screen.findByRole('button', { name: 'Detener metrónomo' });
  expect(stopButton).toBeTruthy();
  expect(
    (screen.getByRole('button', { name: 'Subir tempo' }) as HTMLButtonElement).disabled
  ).toBe(true);
  expect(
    screen.getByRole('button', { name: 'Moderato 120 BPM' }).getAttribute('aria-disabled')
  ).toBe('true');

  const stopResult = await agent.act({
    steps: [{ ref: 'Detener metrónomo', action: 'press' }],
  });
  expect(stopResult.ok, stopResult.error?.message).toBe(true);
  await screen.findByRole('button', { name: 'Iniciar metrónomo' });

  const startTimer = await agent.act({
    steps: [{ ref: 'Iniciar tiempo de práctica', action: 'press' }],
  });
  expect(startTimer.ok, startTimer.error?.message).toBe(true);
  await screen.findByRole('button', { name: 'Pausar' });

  const pauseTimer = await agent.act({
    steps: [{ ref: 'Pausar', action: 'press' }],
  });
  expect(pauseTimer.ok, pauseTimer.error?.message).toBe(true);
  await screen.findByRole('button', { name: 'Continuar' });

  const refusedReset = await agent.act({
    steps: [{ ref: 'Reiniciar temporizador', action: 'press' }],
  });
  expect(refusedReset.ok).toBe(false);

  approveReset = true;
  const resetTimer = await agent.act({
    steps: [{ ref: 'Reiniciar temporizador', action: 'press' }],
  });
  expect(resetTimer.ok, resetTimer.error?.message).toBe(true);
  await screen.findByRole('button', { name: 'Iniciar tiempo de práctica' });
});

test('slider, presets and metronome controls stay wired to keyboard and pointer input', async () => {
  const user = userEvent.setup();
  render(<App />);

  const slider = screen.getByRole('slider', { name: 'Tempo en BPM' });
  expect(slider.getAttribute('aria-valuetext')).toBe('120 BPM');
  expect(slider.hasAttribute('aria-disabled')).toBe(false);
  slider.focus();
  await user.keyboard('{ArrowRight}');
  expect(slider.getAttribute('aria-valuetext')).toBe('126 BPM');
  await user.keyboard('{ArrowLeft}');
  expect(slider.getAttribute('aria-valuetext')).toBe('120 BPM');

  const largo = screen.getByRole('button', { name: 'Largo 50 BPM' });
  expect(largo.getAttribute('aria-pressed')).toBe('false');
  await user.click(largo);
  expect(largo.getAttribute('aria-pressed')).toBe('true');
  expect(slider.getAttribute('aria-valuetext')).toBe('50 BPM');
  await user.click(largo);
  expect(largo.getAttribute('aria-pressed')).toBe('true');

  const up = screen.getByRole('button', { name: 'Subir tempo' });
  expect(up.hasAttribute('aria-disabled')).toBe(false);
  await user.click(up);
  expect(slider.getAttribute('aria-valuetext')).toBe('52 BPM');

  await user.click(screen.getByRole('button', { name: 'Iniciar metrónomo' }));
  const stop = await screen.findByRole('button', { name: 'Detener metrónomo' });
  expect((up as HTMLButtonElement).disabled).toBe(true);
  expect(slider.hasAttribute('disabled') || slider.closest('[data-slot="slider"]')?.hasAttribute('data-disabled')).toBe(true);
  expect(largo.getAttribute('aria-disabled')).toBe('true');
  await user.click(largo);
  expect(slider.getAttribute('aria-valuetext')).toBe('52 BPM');
  await user.click(stop);
  await screen.findByRole('button', { name: 'Iniciar metrónomo' });
  expect((up as HTMLButtonElement).disabled).toBe(false);
  expect(largo.getAttribute('aria-disabled')).toBeNull();
});

test('the BPM counter counts up to the selected tempo', async () => {
  const user = userEvent.setup();
  render(<App />);

  const bpmValue = () => screen.getByTestId('bpm-value').textContent;
  await waitFor(() => expect(bpmValue()).toBe('120'));
  await user.click(screen.getByRole('button', { name: 'Largo 50 BPM' }));
  await waitFor(() => expect(bpmValue()).toBe('50'), { timeout: 2000 });
});

test('practice timer buttons switch between start, pause, continue and reset', async () => {
  const user = userEvent.setup();
  render(<App />);

  const start = screen.getByRole('button', { name: 'Iniciar tiempo de práctica' });
  await user.click(start);
  const pause = await screen.findByRole('button', { name: 'Pausar' });
  expect(screen.getByRole('timer', { name: 'Tiempo restante: 25:00' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Reiniciar temporizador' }).hasAttribute('data-agent-confirm')).toBe(true);

  await user.click(pause);
  const resume = await screen.findByRole('button', { name: 'Continuar' });
  await user.click(resume);
  await screen.findByRole('button', { name: 'Pausar' });

  await user.click(screen.getByRole('button', { name: 'Reiniciar temporizador' }));
  await screen.findByRole('button', { name: 'Iniciar tiempo de práctica' });
  expect(screen.getByRole('timer', { name: 'Tiempo restante: 25:00' })).toBeTruthy();
});
