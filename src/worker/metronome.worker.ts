/// <reference lib="webworker" />
import type { WorkerRequest, WorkerResponse } from './protocol';

let intervalId: ReturnType<typeof setInterval> | null = null;
let bpm = 120;
let nextNoteTime = 0;
let currentBeat = 0;
let started = false;

const LOOKAHEAD = 0.1;
const TIMER_INTERVAL = 25;

const post = (message: WorkerResponse) => {
  (self as unknown as Worker).postMessage(message);
};

function tick() {
  for (;;) {
    const now = performance.now() / 1000;
    if (nextNoteTime >= now + LOOKAHEAD) return;

    // Send each beat ahead of its scheduled time so the main thread can
    // schedule the click on the AudioContext clock instead of a timer.
    const beat = currentBeat;
    const leadMs = Math.max(0, (nextNoteTime - now) * 1000);
    const secondsPerBeat = 60 / bpm;
    nextNoteTime += secondsPerBeat;
    currentBeat = (currentBeat + 1) % 4;

    post({ type: 'tick', beat, leadMs });
  }
}

function start(newBpm: number) {
  if (started) stop();
  bpm = Number.isFinite(newBpm) && newBpm > 0 ? newBpm : 120;
  currentBeat = 0;
  nextNoteTime = performance.now() / 1000;
  started = true;
  tick();
  intervalId = setInterval(tick, TIMER_INTERVAL);
  post({ type: 'started' });
}

function stop() {
  if (intervalId !== null) clearInterval(intervalId);
  intervalId = null;
  started = false;
  post({ type: 'stopped' });
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const data = event.data;
  if (data.type === 'start') {
    start(data.bpm);
  } else if (data.type === 'stop') {
    stop();
  } else if (data.type === 'setBpm') {
    if (Number.isFinite(data.bpm) && data.bpm > 0) bpm = data.bpm;
  }
};
