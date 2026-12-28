/// <reference lib="webworker" />
import type { WorkerRequest, WorkerResponse } from './protocol';

let intervalId: ReturnType<typeof setInterval> | null = null;
let bpm = 120;
let beatsPerBar = 4;
let subdivisions = 1;
let nextNoteTime = 0;
let currentBeat = 0;
let currentBar = 0;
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
    const bar = currentBar;
    const leadMs = Math.max(0, (nextNoteTime - now) * 1000);
    const targetEpochMs = performance.timeOrigin + nextNoteTime * 1000;
    const secondsPerBeat = 60 / bpm / subdivisions;
    nextNoteTime += secondsPerBeat;
    currentBeat = (currentBeat + 1) % beatsPerBar;
    if (currentBeat === 0) {
      currentBar += 1;
    }

    post({ type: 'tick', beat, bar, leadMs, targetEpochMs, subdivisions });
  }
}

function start(newBpm: number, newBeatsPerBar = beatsPerBar, newSubdivisions = subdivisions) {
  if (started) stop();
  bpm = Number.isFinite(newBpm) && newBpm > 0 ? newBpm : 120;
  beatsPerBar = Number.isFinite(newBeatsPerBar) && newBeatsPerBar > 0 ? newBeatsPerBar : 4;
  subdivisions = Number.isFinite(newSubdivisions) && newSubdivisions > 0 ? newSubdivisions : 1;
  currentBeat = 0;
  currentBar = 0;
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
    start(data.bpm, data.beatsPerBar, data.subdivisions);
  } else if (data.type === 'stop') {
    stop();
  } else if (data.type === 'setBpm') {
    if (Number.isFinite(data.bpm) && data.bpm > 0) bpm = data.bpm;
  } else if (data.type === 'setTimeSignature') {
    if (Number.isFinite(data.beatsPerBar) && data.beatsPerBar > 0) {
      beatsPerBar = data.beatsPerBar;
      currentBeat = currentBeat % beatsPerBar;
    }
    if (data.subdivisions !== undefined && Number.isFinite(data.subdivisions) && data.subdivisions > 0) {
      subdivisions = data.subdivisions;
    }
  }
};
