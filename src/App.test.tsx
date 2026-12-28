import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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

vi.mock('@tursodatabase/database-wasm/vite', () => ({
  connect: vi.fn(),
}));

vi.mock('@/lib/practiceDb', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/practiceDb')>();
  return {
    ...actual,
    exportPracticeData: vi.fn(async () => ({
      v: 1,
      exportedAt: '2026-12-27T19:00:00.000Z',
      sessions: [],
    })),
    getPracticeSummary: vi.fn(async () => ({ totalSeconds: 0, totalPomodoros: 0 })),
    importPracticeData: vi.fn(async () => 0),
    listPracticeSessions: vi.fn(async () => []),
    listPracticeUsers: vi.fn(async () => actual.getStoredPracticeUsers()),
    savePracticeSession: vi.fn(async () => 1),
  };
});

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
  window.localStorage.clear();
  Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 1024 });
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
  console.log('SNAPSHOT_COMPONENTS', JSON.stringify(components));
  for (const label of [
    'Bajar tempo',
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

  const dial = screen.getByRole('slider', { name: 'Tempo en BPM' });
  expect(dial.getAttribute('aria-valuetext')).toBe('120 BPM');

  for (const [label, bpm] of [
    ['Largo 50 BPM', '50 BPM'],
    ['Adagio 76 BPM', '76 BPM'],
    ['Andante 100 BPM', '100 BPM'],
    ['Moderato 120 BPM', '120 BPM'],
    ['Allegro 156 BPM', '156 BPM'],
    ['Presto 190 BPM', '190 BPM'],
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
  const downResult = await agent.act({ steps: [{ ref: 'Bajar tempo', action: 'press' }] });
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
  expect(screen.getByRole('button', { name: 'Moderato 120 BPM' }).getAttribute('aria-disabled')).toBe('true');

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

  const dial = screen.getByRole('slider', { name: 'Tempo en BPM' });
  expect(dial.getAttribute('aria-valuetext')).toBe('120 BPM');
  expect(dial.hasAttribute('aria-disabled')).toBe(false);
  dial.focus();
  await user.keyboard('{ArrowRight}');
  await waitFor(() => expect(dial.getAttribute('aria-valuetext')).toBe('121 BPM'));
  await user.keyboard('{ArrowLeft}');
  await waitFor(() => expect(dial.getAttribute('aria-valuetext')).toBe('120 BPM'));

  const largo = screen.getByRole('button', { name: 'Largo 50 BPM' });
  expect(largo.getAttribute('aria-pressed')).toBe('false');
  await user.click(largo);
  expect(largo.getAttribute('aria-pressed')).toBe('true');
  await waitFor(() => expect(dial.getAttribute('aria-valuetext')).toBe('50 BPM'));
  await user.click(largo);
  expect(largo.getAttribute('aria-pressed')).toBe('true');

  const up = screen.getByRole('button', { name: 'Subir tempo' });
  await user.click(up);
  await waitFor(() => expect(dial.getAttribute('aria-valuetext')).toBe('52 BPM'));

  await user.click(screen.getByRole('button', { name: 'Iniciar metrónomo' }));
  const stop = await screen.findByRole('button', { name: 'Detener metrónomo' });
  expect((up as HTMLButtonElement).disabled).toBe(true);
  expect(dial.closest('.comet-dial')?.hasAttribute('data-disabled')).toBe(true);
  expect(largo.getAttribute('aria-disabled')).toBe('true');
  await user.click(largo);
  expect(dial.getAttribute('aria-valuetext')).toBe('52 BPM');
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

  const topicInput = screen.getByLabelText('¿Qué estás estudiando?') as HTMLInputElement;
  await user.type(topicInput, 'Escalas menores');
  expect(topicInput.value).toBe('Escalas menores');

  const durationSwitch = screen.getByRole('switch', { name: 'Pomodoro de 50 minutos' });
  expect(screen.getByRole('progressbar', { name: 'Progreso del pomodoro' }).getAttribute('aria-valuenow')).toBe('0');
  expect(durationSwitch.getAttribute('aria-checked')).toBe('false');
  await user.click(durationSwitch);
  expect(durationSwitch.getAttribute('aria-checked')).toBe('true');
  expect(screen.getByRole('timer', { name: 'Tiempo restante: 50:00' })).toBeTruthy();

  await user.click(durationSwitch);
  expect(durationSwitch.getAttribute('aria-checked')).toBe('false');
  expect(screen.getByRole('timer', { name: 'Tiempo restante: 25:00' })).toBeTruthy();

  const start = screen.getByRole('button', { name: 'Iniciar tiempo de práctica' });
  await user.click(start);
  const pause = await screen.findByRole('button', { name: 'Pausar' });
  expect(screen.getByRole('timer', { name: 'Tiempo restante: 25:00' })).toBeTruthy();
  expect(durationSwitch.getAttribute('aria-disabled') ?? (durationSwitch as HTMLButtonElement).disabled).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Reiniciar temporizador' }).hasAttribute('data-agent-confirm')).toBe(true);

  await user.click(pause);
  const resume = await screen.findByRole('button', { name: 'Continuar' });
  await user.click(resume);
  await screen.findByRole('button', { name: 'Pausar' });

  await user.click(screen.getByRole('button', { name: 'Reiniciar temporizador' }));
  await screen.findByRole('button', { name: 'Iniciar tiempo de práctica' });
  expect(screen.getByRole('timer', { name: 'Tiempo restante: 25:00' })).toBeTruthy();

  expect(screen.queryByTestId('practice-stats-card')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Ver estadísticas' }));
  expect(await screen.findByTestId('practice-stats-card')).toBeTruthy();
  expect(screen.getByText(/Metrónomo v\d+\.\d+\.\d+/)).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Ocultar estadísticas' }));
  await waitFor(() => expect(screen.queryByTestId('practice-stats-card')).toBeNull());
});

test('settings dialog switches active user profile', async () => {
  const user = userEvent.setup();
  render(<App />);

  expect(screen.getByTestId('active-user-label').textContent).toBe('Invitado');

  await user.click(await screen.findByRole('button', { name: 'Configuración' }));
  const input = await screen.findByLabelText('Nombre de usuario');
  await user.clear(input);
  await user.type(input, 'Fito');
  await user.click(screen.getByRole('button', { name: 'Guardar' }));

  await waitFor(() =>
    expect(screen.getByTestId('active-user-label').textContent).toBe('Fito')
  );

  // Reopen dialog and switch back to Invitado via saved user pill
  await user.click(await screen.findByRole('button', { name: 'Configuración' }));
  await user.click(await screen.findByRole('button', { name: 'Invitado' }));

  await waitFor(() =>
    expect(screen.getByTestId('active-user-label').textContent).toBe('Invitado')
  );
});

test('draggable cards move with keyboard, reset with Home/Reordenar, and hide handles on mobile', async () => {
  const user = userEvent.setup();
  render(<App />);

  const metronomeHandle = screen.getByRole('button', { name: 'Mover metrónomo' });
  const pomodoroHandle = screen.getByRole('button', { name: 'Mover pomodoro' });
  expect(metronomeHandle).toBeTruthy();
  expect(pomodoroHandle).toBeTruthy();

  const metronomeCard = screen.getByTestId('draggable-card-metronome');
  const containerEl = metronomeCard.parentElement as HTMLElement;
  vi.spyOn(containerEl, 'getBoundingClientRect').mockReturnValue({
    width: 1024,
    height: 768,
    top: 0,
    left: 0,
    right: 1024,
    bottom: 768,
    x: 0,
    y: 0,
    toJSON: () => {},
  });
  vi.spyOn(metronomeCard, 'getBoundingClientRect').mockReturnValue({
    width: 400,
    height: 500,
    top: 134,
    left: 100,
    right: 500,
    bottom: 634,
    x: 100,
    y: 134,
    toJSON: () => {},
  });
  const initialLeft = metronomeCard.style.left;

  metronomeHandle.focus();
  await user.keyboard(' ');
  await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
  await user.keyboard(' ');

  await waitFor(() => {
    expect(metronomeCard.style.left).not.toBe(initialLeft);
  });

  await user.keyboard(' ');
  await user.keyboard('{Shift>}{ArrowLeft}{/Shift}');
  await user.keyboard(' ');

  await waitFor(() => {
    expect(metronomeCard.style.left).toBe(initialLeft);
  });

  await waitFor(() => {
    const stored = window.localStorage.getItem('metronomo:card-layout:v1');
    expect(stored).toBeTruthy();
  });

  fireEvent.keyDown(metronomeHandle, { code: 'Home', key: 'Home' });
  await waitFor(() => {
    expect(metronomeCard.style.left).toBe('300px');
    expect(metronomeCard.style.top).toBe('134px');
  });

  await user.click(screen.getByRole('button', { name: 'Reordenar tarjetas' }));
  expect(window.localStorage.getItem('metronomo:card-layout:v1')).toBeNull();

  Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 390 });
  fireEvent(window, new Event('resize'));

  await waitFor(() => {
    expect(screen.queryByRole('button', { name: 'Mover metrónomo' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reordenar tarjetas' })).toBeNull();
  });
});
