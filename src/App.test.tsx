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
    getUserSettings: vi.fn(async () => ({})),
    importPracticeData: vi.fn(async () => 0),
    listPracticeSessions: vi.fn(async () => []),
    listPracticeUsers: vi.fn(async () => actual.getStoredPracticeUsers()),
    savePracticeSession: vi.fn(async () => 1),
    setUserSetting: vi.fn(async () => undefined),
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
    'Pulso 1: acento',
    'Minimizar metrónomo',
    'Cambiar tamaño de metrónomo',
    'Minimizar pomodoro',
    'Minimizar repertorio',
    'Pulso 2: normal',
    'Pulso 3: normal',
    'Pulso 4: normal',
    'Gap trainer: desactivado',
    'Bajar tempo',
    'Subir tempo',
    'Cambiar ritmo: 4/4',
    'Tap tempo',
    'Silenciar metrónomo',
    'Iniciar metrónomo',
    'Minimizar tempos',
    'Iniciar tiempo de práctica',
    'Cuenta previa y metrónomo al iniciar',
    'Progreso de meta diaria',
    'Meta de 30 minutos',
    'Meta de 2 horas',
    'Meta diaria personalizada',
    'Guardar preset en repertorio',
    'Atajos de teclado',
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
    expect(metronomeCard.style.left).toBe('306px');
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

test('rhythm button defaults to 4/4 and cycles through 3/4, 2/4, 12/8 and back to 4/4', async () => {
  const user = userEvent.setup();
  render(<App />);

  const getBeatCount = () =>
    screen.getByTestId('beat-indicators').querySelectorAll('[data-beat]').length;

  expect(screen.getByRole('button', { name: 'Cambiar ritmo: 4/4' })).toBeTruthy();
  expect(getBeatCount()).toBe(4);

  await user.click(screen.getByRole('button', { name: 'Cambiar ritmo: 4/4' }));
  expect(screen.getByRole('button', { name: 'Cambiar ritmo: 3/4' })).toBeTruthy();
  expect(getBeatCount()).toBe(3);

  await user.click(screen.getByRole('button', { name: 'Cambiar ritmo: 3/4' }));
  expect(screen.getByRole('button', { name: 'Cambiar ritmo: 2/4' })).toBeTruthy();
  expect(getBeatCount()).toBe(2);

  await user.click(screen.getByRole('button', { name: 'Cambiar ritmo: 2/4' }));
  expect(screen.getByRole('button', { name: 'Cambiar ritmo: 12/8' })).toBeTruthy();
  expect(getBeatCount()).toBe(12);

  await user.click(screen.getByRole('button', { name: 'Cambiar ritmo: 12/8' }));
  expect(screen.getByRole('button', { name: 'Cambiar ritmo: 4/4' })).toBeTruthy();
  expect(getBeatCount()).toBe(4);

  const worker = workerMock.instances[0];
  expect(worker.posted).toEqual([
    { type: 'setTimeSignature', beatsPerBar: 3, subdivisions: 1 },
    { type: 'setTimeSignature', beatsPerBar: 2, subdivisions: 1 },
    { type: 'setTimeSignature', beatsPerBar: 12, subdivisions: 3 },
    { type: 'setTimeSignature', beatsPerBar: 4, subdivisions: 1 },
  ]);
});

test('tap tempo calculates BPM from taps and resets after pause', async () => {
  const user = userEvent.setup();
  let now = 10_000;
  const nowSpy = vi.spyOn(Date, 'now').mockImplementation(() => now);

  try {
    render(<App />);
    const tapBtn = screen.getByRole('button', { name: 'Tap tempo' });
    const dial = screen.getByRole('slider', { name: 'Tempo en BPM' });
    expect(dial.getAttribute('aria-valuetext')).toBe('120 BPM');

    await user.click(tapBtn);
    now += 600;
    await user.click(tapBtn);
    now += 600;
    await user.click(tapBtn);

    await waitFor(() => expect(dial.getAttribute('aria-valuetext')).toBe('100 BPM'));

    // Pause > 2s resets tap sequence; single tap should not change BPM
    now += 2500;
    await user.click(tapBtn);
    expect(dial.getAttribute('aria-valuetext')).toBe('100 BPM');

    now += 500;
    await user.click(tapBtn);
    await waitFor(() => expect(dial.getAttribute('aria-valuetext')).toBe('120 BPM'));
  } finally {
    nowSpy.mockRestore();
  }
});

test('global keyboard shortcuts control play/stop, tempo, mute, and ignore text inputs', async () => {
  const user = userEvent.setup();
  render(<App />);

  const dial = screen.getByRole('slider', { name: 'Tempo en BPM' });
  expect(dial.getAttribute('aria-valuetext')).toBe('120 BPM');

  fireEvent.keyDown(window, { key: 'ArrowLeft' });
  await waitFor(() => expect(dial.getAttribute('aria-valuetext')).toBe('116 BPM'));

  fireEvent.keyDown(window, { key: 'ArrowRight' });
  await waitFor(() => expect(dial.getAttribute('aria-valuetext')).toBe('120 BPM'));

  fireEvent.keyDown(window, { key: 'm' });
  expect(screen.getByRole('button', { name: 'Activar sonido' })).toBeTruthy();

  fireEvent.keyDown(window, { key: 'm' });
  expect(screen.getByRole('button', { name: 'Silenciar metrónomo' })).toBeTruthy();

  fireEvent.keyDown(window, { key: ' ' });
  expect(screen.getByRole('button', { name: 'Detener metrónomo' })).toBeTruthy();

  fireEvent.keyDown(window, { key: ' ' });
  expect(screen.getByRole('button', { name: 'Iniciar metrónomo' })).toBeTruthy();

  // Shortcuts inside study topic input should not trigger metronome actions
  const topicInput = screen.getByLabelText('¿Qué estás estudiando?');
  await user.click(topicInput);
  fireEvent.keyDown(topicInput, { key: ' ' });
  expect(screen.getByRole('button', { name: 'Iniciar metrónomo' })).toBeTruthy();
});

test('pomodoro completion sound preference can be toggled in settings', async () => {
  const user = userEvent.setup();
  render(<App />);

  await user.click(await screen.findByRole('button', { name: 'Configuración' }));
  const soundSwitch = await screen.findByRole('switch', {
    name: 'Sonido al finalizar pomodoro',
  });
  expect(soundSwitch.getAttribute('aria-checked')).toBe('true');

  await user.click(soundSwitch);
  expect(soundSwitch.getAttribute('aria-checked')).toBe('false');
  expect(window.localStorage.getItem('metronomo:pomodoro-sound:v1')).toBe('0');
});

test('shortcuts button opens card with keyboard shortcut info', async () => {
  const user = userEvent.setup();
  render(<App />);

  const trigger = screen.getByRole('button', { name: 'Atajos de teclado' });
  await user.click(trigger);

  expect(await screen.findByText('Iniciar / detener metrónomo')).toBeTruthy();
  expect(screen.getByText('Espacio')).toBeTruthy();
  expect(screen.getByText('Tap tempo')).toBeTruthy();
  expect(screen.getByText('Silenciar / activar sonido')).toBeTruthy();

  await user.click(screen.getByRole('button', { name: 'Cerrar atajos' }));
  await waitFor(() => {
    expect(screen.queryByText('Iniciar / detener metrónomo')).toBeNull();
  });
});

test('metronome timbre and volume can be configured in settings and persist', async () => {
  const user = userEvent.setup();
  render(<App />);

  await user.click(await screen.findByRole('button', { name: 'Configuración' }));

  const woodToggle = await screen.findByRole('button', { name: 'Madera' });
  const hihatToggle = screen.getByRole('button', { name: 'Hi-Hat' });
  const classicToggle = screen.getByRole('button', { name: 'Clásico' });

  expect(classicToggle.getAttribute('aria-pressed')).toBe('true');
  await user.click(woodToggle);
  expect(woodToggle.getAttribute('aria-pressed')).toBe('true');
  expect(window.localStorage.getItem('metronomo:sound:v1')).toBe('woodblock');

  await user.click(hihatToggle);
  expect(hihatToggle.getAttribute('aria-pressed')).toBe('true');
  expect(window.localStorage.getItem('metronomo:sound:v1')).toBe('hihat');

  const volumeSlider = screen.getByRole('slider', { name: 'Volumen del metrónomo' });
  expect(screen.getByTestId('metronome-volume-value').textContent).toBe('80%');

  volumeSlider.focus();
  await user.keyboard('{ArrowLeft}');
  await waitFor(() => {
    expect(screen.getByTestId('metronome-volume-value').textContent).toBe('75%');
  });
  expect(window.localStorage.getItem('metronomo:volume:v1')).toBe('0.75');

  const gapSlider = screen.getByRole('slider', { name: 'Separación mínima entre cards' });
  expect(screen.getByTestId('card-gap-value').textContent).toBe('12 px');
  gapSlider.focus();
  await user.keyboard('{ArrowRight}');
  await waitFor(() => {
    expect(screen.getByTestId('card-gap-value').textContent).toBe('14 px');
  });
  expect(window.localStorage.getItem('metronomo:card-gap:v1')).toBe('14');
});

test('beat indicators cycle accents and Gap Trainer mutes silent bars visually', async () => {
  const user = userEvent.setup();
  render(<App />);

  const beat1 = screen.getByRole('button', { name: 'Pulso 1: acento' });
  expect(beat1.getAttribute('data-accent')).toBe('accent');

  await user.click(beat1);
  expect(screen.getByRole('button', { name: 'Pulso 1: normal' }).getAttribute('data-accent')).toBe(
    'normal'
  );

  await user.click(screen.getByRole('button', { name: 'Pulso 1: normal' }));
  expect(
    screen.getByRole('button', { name: 'Pulso 1: silencio' }).getAttribute('data-accent')
  ).toBe('mute');

  await user.click(screen.getByRole('button', { name: 'Pulso 1: silencio' }));
  expect(screen.getByRole('button', { name: 'Pulso 1: acento' }).getAttribute('data-accent')).toBe(
    'accent'
  );

  const gapBtn = screen.getByTestId('gap-trainer-button');
  expect(gapBtn.getAttribute('aria-label')).toBe('Gap trainer: desactivado');

  await user.click(gapBtn);
  expect(gapBtn.getAttribute('aria-label')).toBe('Gap trainer: 3+1');
  await user.click(gapBtn);
  expect(gapBtn.getAttribute('aria-label')).toBe('Gap trainer: 2+1');
  await user.click(gapBtn);
  expect(gapBtn.getAttribute('aria-label')).toBe('Gap trainer: 1+1');

  await user.click(screen.getByRole('button', { name: 'Iniciar metrónomo' }));
  const worker = workerMock.instances[0];
  worker.onmessage?.({ data: { type: 'tick', beat: 0, bar: 1, leadMs: 0 } });

  await waitFor(() => {
    expect(gapBtn.textContent).toContain('Silencio');
  });

  await user.click(screen.getByRole('button', { name: 'Detener metrónomo' }));
});

test('count-in runs one bar on metronome before starting practice timer', async () => {
  const user = userEvent.setup();
  render(<App />);

  const countInSwitch = screen.getByRole('switch', {
    name: 'Cuenta previa y metrónomo al iniciar',
  });
  expect(countInSwitch.getAttribute('aria-checked')).toBe('false');

  await user.click(screen.getByText('Cuenta previa + metrónomo'));
  expect(countInSwitch.getAttribute('aria-checked')).toBe('true');
  expect(window.localStorage.getItem('metronomo:count-in:v1')).toBe('1');

  await user.click(screen.getByRole('button', { name: 'Iniciar tiempo de práctica' }));
  expect(screen.getByRole('button', { name: 'Cancelar cuenta previa' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Detener metrónomo' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Pausar' })).toBeNull();

  // Cancel count-in before bar 1 arrives
  await user.click(screen.getByRole('button', { name: 'Cancelar cuenta previa' }));
  expect(screen.getByRole('button', { name: 'Iniciar tiempo de práctica' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Iniciar metrónomo' })).toBeTruthy();

  // Start again and let bar 1 arrive
  await user.click(screen.getByRole('button', { name: 'Iniciar tiempo de práctica' }));
  const worker = workerMock.instances[0];
  worker.onmessage?.({ data: { type: 'tick', beat: 0, bar: 0, leadMs: 0 } });
  worker.onmessage?.({ data: { type: 'tick', beat: 0, bar: 1, leadMs: 0 } });

  await waitFor(() => {
    expect(screen.getByRole('button', { name: 'Pausar' })).toBeTruthy();
  });
  expect(screen.getByRole('button', { name: 'Detener metrónomo' })).toBeTruthy();

  await user.click(screen.getByRole('button', { name: 'Pausar' }));
  await user.click(screen.getByRole('button', { name: 'Detener metrónomo' }));
});

test('repertoire card tracks daily goal and saves, loads, and deletes presets', async () => {
  const user = userEvent.setup();
  render(<App />);

  expect(screen.getByTestId('daily-goal-summary').textContent).toBe('0 / 30 min');
  await user.click(screen.getByRole('button', { name: 'Meta de 2 horas' }));
  expect(screen.getByTestId('daily-goal-summary').textContent).toBe('0 / 120 min');
  expect(window.localStorage.getItem('metronomo:daily-goal:v1:invitado')).toBe('120');

  await user.click(screen.getByRole('button', { name: 'Opciones de meta diaria' }));
  await user.click(screen.getByRole('button', { name: 'Meta diaria personalizada' }));
  const customInput = screen.getByLabelText('Minutos de meta personalizada');
  await user.clear(customInput);
  await user.type(customInput, '90');
  await user.click(screen.getByRole('button', { name: 'Guardar meta personalizada' }));
  expect(screen.getByTestId('daily-goal-summary').textContent).toBe('0 / 90 min');
  expect(window.localStorage.getItem('metronomo:daily-goal:v1:invitado')).toBe('90');

  await user.click(screen.getByRole('button', { name: 'Opciones de meta diaria' }));
  await user.click(screen.getByRole('button', { name: 'Meta de 60 minutos' }));
  expect(screen.getByTestId('daily-goal-summary').textContent).toBe('0 / 60 min');
  expect(window.localStorage.getItem('metronomo:daily-goal:v1:invitado')).toBe('60');

  await user.click(screen.getByRole('button', { name: 'Andante 100 BPM' }));
  await user.click(screen.getByRole('button', { name: 'Cambiar ritmo: 4/4' }));

  const presetInput = screen.getByLabelText('Nombre del preset de repertorio');
  await user.type(presetInput, 'Vals en La');
  await user.click(screen.getByRole('button', { name: 'Guardar preset en repertorio' }));

  expect(screen.getByRole('button', { name: 'Cargar Vals en La' })).toBeTruthy();

  // Change BPM and rhythm away, then load preset
  await user.click(screen.getByRole('button', { name: 'Moderato 120 BPM' }));
  await user.click(screen.getByRole('button', { name: 'Cambiar ritmo: 3/4' }));
  expect(screen.getByRole('button', { name: 'Cambiar ritmo: 2/4' })).toBeTruthy();

  await user.click(screen.getByRole('button', { name: 'Cargar Vals en La' }));
  const dial = screen.getByRole('slider', { name: 'Tempo en BPM' });
  await waitFor(() => expect(dial.getAttribute('aria-valuetext')).toBe('100 BPM'));
  expect(screen.getByRole('button', { name: 'Cambiar ritmo: 3/4' })).toBeTruthy();
  expect((screen.getByLabelText('¿Qué estás estudiando?') as HTMLInputElement).value).toBe(
    'Vals en La'
  );

  // Check off as completed (to-do) and verify counter
  await user.click(screen.getByRole('button', { name: 'Marcar Vals en La como completado' }));
  expect(screen.getByTestId('repertoire-done-count').textContent).toBe('1/1');
  expect(screen.getByRole('button', { name: 'Marcar Vals en La como pendiente' })).toBeTruthy();

  await user.click(screen.getByRole('button', { name: 'Desmarcar todos los ejercicios' }));
  expect(screen.getByTestId('repertoire-done-count').textContent).toBe('0/1');

  // Edit item inline
  await user.click(screen.getByRole('button', { name: 'Editar Vals en La' }));
  const editNameInput = screen.getByLabelText('Editar nombre de Vals en La');
  await user.clear(editNameInput);
  await user.type(editNameInput, 'Vals en Re');
  await user.click(screen.getByRole('button', { name: 'Guardar cambios de Vals en La' }));
  expect(screen.getByRole('button', { name: 'Cargar Vals en Re' })).toBeTruthy();

  // Create a second list, switch back to General, rename and delete second list
  await user.click(screen.getByRole('button', { name: 'Nueva lista de repertorio' }));
  await user.type(screen.getByLabelText('Nombre de nueva lista'), 'Técnica');
  await user.click(screen.getByRole('button', { name: 'Crear lista' }));
  expect(screen.getByRole('button', { name: 'Lista Técnica' }).getAttribute('aria-pressed')).toBe(
    'true'
  );
  expect(screen.queryByRole('button', { name: 'Cargar Vals en Re' })).toBeNull();

  await user.click(screen.getByRole('button', { name: 'Lista General' }));
  expect(screen.getByRole('button', { name: 'Cargar Vals en Re' })).toBeTruthy();

  await user.click(screen.getByRole('button', { name: 'Lista Técnica' }));
  await user.click(screen.getByRole('button', { name: 'Renombrar lista actual' }));
  const renameInput = screen.getByLabelText('Nuevo nombre de la lista');
  await user.clear(renameInput);
  await user.type(renameInput, 'Escalas');
  await user.click(screen.getByRole('button', { name: 'Guardar nombre de lista' }));
  expect(screen.getByRole('button', { name: 'Lista Escalas' })).toBeTruthy();

  await user.click(screen.getByRole('button', { name: 'Eliminar lista actual' }));
  expect(screen.queryByRole('button', { name: 'Lista Escalas' })).toBeNull();

  await user.click(screen.getByRole('button', { name: 'Eliminar Vals en Re' }));
  expect(screen.queryByRole('button', { name: 'Cargar Vals en Re' })).toBeNull();
});

test('cards can be minimized into compact widgets and expanded back', async () => {
  const user = userEvent.setup();
  const { unmount } = render(<App />);

  // Minimize metronome card
  await user.click(screen.getByRole('button', { name: 'Minimizar metrónomo' }));
  expect(screen.getByTestId('draggable-card-metronome').getAttribute('data-minimized')).toBe('true');
  expect(screen.queryByTestId('beat-indicators')).toBeNull();
  expect(screen.getByRole('button', { name: 'Iniciar metrónomo' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Expandir metrónomo' })).toBeTruthy();

  // Minimize pomodoro card
  await user.click(screen.getByRole('button', { name: 'Minimizar pomodoro' }));
  expect(screen.getByTestId('draggable-card-pomodoro').getAttribute('data-minimized')).toBe('true');
  expect(screen.queryByLabelText('¿Qué estás estudiando?')).toBeNull();
  expect(screen.getByRole('button', { name: 'Iniciar tiempo de práctica' })).toBeTruthy();
  expect(screen.getByRole('progressbar', { name: 'Progreso del pomodoro' })).toBeTruthy();

  // Minimize repertoire card
  await user.click(screen.getByRole('button', { name: 'Minimizar repertorio' }));
  expect(screen.getByTestId('draggable-card-repertoire').getAttribute('data-minimized')).toBe(
    'true'
  );
  expect(screen.queryByLabelText('Nombre del preset de repertorio')).toBeNull();

  // Persists across remount
  unmount();
  render(<App />);
  expect(screen.getByTestId('draggable-card-metronome').getAttribute('data-minimized')).toBe('true');
  expect(screen.getByTestId('draggable-card-pomodoro').getAttribute('data-minimized')).toBe('true');
  expect(screen.getByTestId('draggable-card-repertoire').getAttribute('data-minimized')).toBe(
    'true'
  );

  // Expand metronome back
  await user.click(screen.getByRole('button', { name: 'Expandir metrónomo' }));
  expect(screen.getByTestId('draggable-card-metronome').getAttribute('data-minimized')).toBeNull();
  expect(screen.getByTestId('beat-indicators')).toBeTruthy();

  // Resize metronome card width with keyboard and reset with Home
  const resizeHandle = screen.getByRole('button', { name: 'Cambiar tamaño de metrónomo' });
  resizeHandle.focus();
  await user.keyboard('{ArrowRight}');
  expect(screen.getByTestId('draggable-card-metronome').style.width).toBe('464px');
  await user.keyboard('{Home}');
  expect(screen.getByTestId('draggable-card-metronome').style.width).toBe('');

  // Minimize and expand tempo presets
  await user.click(screen.getByRole('button', { name: 'Minimizar tempos' }));
  expect(screen.getByTestId('tempo-presets-section').getAttribute('data-minimized')).toBe('true');
  expect(screen.queryByRole('button', { name: 'Largo 50 BPM' })).toBeNull();

  await user.click(screen.getByRole('button', { name: 'Expandir tempos' }));
  expect(screen.getByTestId('tempo-presets-section').getAttribute('data-minimized')).toBeNull();
  expect(screen.getByRole('button', { name: 'Largo 50 BPM' })).toBeTruthy();
});

test('metronome can be minimized into a vertical widget in studio mode', async () => {
  window.localStorage.setItem('metronomo:workspace-mode:v1', 'studio');
  const user = userEvent.setup();
  render(<App />);

  const minimize = await screen.findByRole('button', { name: 'Minimizar Metrónomo' });
  await user.click(minimize);

  expect(await screen.findByTestId('metronome-rail')).toBeTruthy();
  expect(screen.getByTestId('studio-metronome-rail')).toBeTruthy();
  expect(screen.queryByTestId('beat-indicators')).toBeNull();
  expect(screen.queryByTestId('gap-trainer-button')).toBeNull();
  expect(screen.queryByTestId('time-signature-button')).toBeNull();
  expect(screen.queryByTestId('tap-tempo-button')).toBeNull();
  expect(screen.queryByTestId('tempo-presets-section')).toBeNull();
  expect(screen.getByRole('button', { name: 'Iniciar metrónomo' })).toBeTruthy();
  expect(window.localStorage.getItem('metronomo:studio-metronome-minimized:v1')).toBe('1');

  await user.click(screen.getByRole('button', { name: 'Expandir Metrónomo' }));
  expect(await screen.findByTestId('beat-indicators')).toBeTruthy();
  expect(screen.queryByTestId('metronome-rail')).toBeNull();
  expect(window.localStorage.getItem('metronomo:studio-metronome-minimized:v1')).toBe('0');
});

test('bottom toolbar buttons can be dragged to reorder and persist order', async () => {
  const OriginalPointerEvent = globalThis.PointerEvent;
  if (!OriginalPointerEvent) {
    globalThis.PointerEvent = class PointerEvent extends MouseEvent {
      pointerId: number;
      isPrimary: boolean;
      constructor(type: string, params: PointerEventInit = {}) {
        super(type, params);
        this.pointerId = params.pointerId ?? 1;
        this.isPrimary = params.isPrimary ?? true;
      }
    } as unknown as typeof PointerEvent;
  }

  try {
    const { unmount } = render(<App />);

    const getOrder = () =>
      Array.from(screen.getByTestId('bottom-toolbar').querySelectorAll('[data-testid^="toolbar-item-"]')).map((el) =>
        el.getAttribute('data-testid')
      );

    expect(getOrder()).toEqual([
      'toolbar-item-reorder',
      'toolbar-item-shortcuts',
      'toolbar-item-settings',
    ]);

    const reorderItem = screen.getByTestId('toolbar-item-reorder');
    const settingsItem = screen.getByTestId('toolbar-item-settings');

    vi.spyOn(reorderItem, 'getBoundingClientRect').mockReturnValue({
      width: 100,
      height: 44,
      top: 700,
      left: 600,
      right: 700,
      bottom: 744,
      x: 600,
      y: 700,
      toJSON: () => {},
    });
    vi.spyOn(settingsItem, 'getBoundingClientRect').mockReturnValue({
      width: 100,
      height: 44,
      top: 700,
      left: 820,
      right: 920,
      bottom: 744,
      x: 820,
      y: 700,
      toJSON: () => {},
    });

    fireEvent(
      reorderItem,
      new PointerEvent('pointerdown', {
        bubbles: true,
        cancelable: true,
        button: 0,
        clientX: 650,
        clientY: 722,
        isPrimary: true,
      })
    );
    fireEvent(
      document,
      new PointerEvent('pointermove', {
        bubbles: true,
        cancelable: true,
        clientX: 660,
        clientY: 722,
        isPrimary: true,
      })
    );
    fireEvent(
      document,
      new PointerEvent('pointermove', {
        bubbles: true,
        cancelable: true,
        clientX: 870,
        clientY: 722,
        isPrimary: true,
      })
    );
    fireEvent(
      document,
      new PointerEvent('pointerup', {
        bubbles: true,
        cancelable: true,
        clientX: 870,
        clientY: 722,
        isPrimary: true,
      })
    );

    await waitFor(() => {
      expect(getOrder()).toEqual([
        'toolbar-item-shortcuts',
        'toolbar-item-settings',
        'toolbar-item-reorder',
      ]);
    });

    expect(window.localStorage.getItem('metronomo:toolbar-order:v1')).toBe(
      JSON.stringify(['install', 'shortcuts', 'settings', 'reorder'])
    );

    unmount();
    render(<App />);
    expect(getOrder()).toEqual([
      'toolbar-item-shortcuts',
      'toolbar-item-settings',
      'toolbar-item-reorder',
    ]);
  } finally {
    if (!OriginalPointerEvent) {
      delete (globalThis as { PointerEvent?: typeof PointerEvent }).PointerEvent;
    }
  }
});
