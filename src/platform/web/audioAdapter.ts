import {
  DEFAULT_METRONOME_SOUND,
  DEFAULT_METRONOME_VOLUME,
  scheduleMetronomeClick,
} from '@/lib/metronomeAudio';
import {
  DEFAULT_TIME_SIGNATURE,
  TIME_SIGNATURE_CONFIG,
  type TimeSignature,
} from '@/lib/tempo';
import MetronomeWorker from '@/worker/metronome.worker?worker';
import type { WorkerRequest, WorkerResponse } from '@/worker/protocol';
import type {
  AudioEngineAdapter,
  AudioSoundConfig,
  AudioTickEvent,
  CalibrationPingOptions,
} from '@/platform/types';

export function createWebAudioEngineAdapter(): AudioEngineAdapter {
  let audioCtx: AudioContext | null = null;
  let worker: Worker | null = null;
  let isPlaying = false;
  let currentTimeSignature: TimeSignature = DEFAULT_TIME_SIGNATURE;
  let soundConfig: AudioSoundConfig = {
    sound: DEFAULT_METRONOME_SOUND,
    volume: DEFAULT_METRONOME_VOLUME,
    accents: ['accent', 'normal', 'normal', 'normal'],
    gapPattern: 0,
    muted: false,
  };

  const scheduledNodes = new Set<AudioScheduledSourceNode>();
  const tickListeners = new Set<(event: AudioTickEvent) => void>();
  const stateListeners = new Set<(playing: boolean) => void>();

  const ensureAudioContext = (): AudioContext | null => {
    if (typeof AudioContext === 'undefined') return null;
    if (!audioCtx) {
      audioCtx = new AudioContext();
    }
    return audioCtx;
  };

  const setPlaying = (next: boolean) => {
    if (isPlaying === next) return;
    isPlaying = next;
    for (const listener of stateListeners) listener(next);
  };

  const clearScheduled = () => {
    for (const node of scheduledNodes) {
      try {
        node.stop();
      } catch {
        // Node already ended.
      }
    }
    scheduledNodes.clear();
  };

  const getOutputLatencyMs = (): number => {
    if (!audioCtx) return 0;
    return typeof audioCtx.outputLatency === 'number' &&
      Number.isFinite(audioCtx.outputLatency)
      ? audioCtx.outputLatency * 1000
      : 0;
  };

  const getBaseLatencyMs = (): number => {
    if (!audioCtx) return 0;
    return typeof audioCtx.baseLatency === 'number' &&
      Number.isFinite(audioCtx.baseLatency) &&
      audioCtx.baseLatency > 0
      ? audioCtx.baseLatency * 1000
      : 0;
  };

  const ensureWorker = (): Worker => {
    if (worker) return worker;
    const nextWorker = new MetronomeWorker();
    nextWorker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const data = event.data;
      if (data.type === 'started') {
        setPlaying(true);
        return;
      }
      if (data.type === 'stopped') {
        setPlaying(false);
        return;
      }
      if (data.type === 'tick') {
        const ctx = ensureAudioContext();
        const receivedAtMs = performance.now();
        const targetTimeMs =
          typeof data.targetEpochMs === 'number' && Number.isFinite(data.targetEpochMs)
            ? data.targetEpochMs - performance.timeOrigin
            : receivedAtMs + Math.max(0, data.leadMs);
        // Recompute the remaining lead on the main thread so worker→main message
        // transit does not shift the scheduled click away from its grid target.
        const leadMs = Math.max(0, targetTimeMs - receivedAtMs);
        const leadSeconds = leadMs / 1000;
        const outputLatencyMs = getOutputLatencyMs();
        const isSubdivision =
          typeof data.subdivisions === 'number' && data.subdivisions > 1
            ? data.beat % data.subdivisions !== 0
            : false;

        const gapBars = soundConfig.gapPattern;
        const isGapBar = gapBars > 0 && data.bar % (gapBars + 1) === gapBars;
        const accent =
          soundConfig.accents[data.beat] ?? (data.beat === 0 ? 'accent' : 'normal');

        if (ctx && isPlaying && !soundConfig.muted && !isGapBar && accent !== 'mute') {
          const isTripletSub = currentTimeSignature === '12/8' && data.beat % 3 !== 0;
          scheduleMetronomeClick(ctx, {
            when: ctx.currentTime + leadSeconds,
            beat: data.beat,
            isSubdivision: isTripletSub,
            accent,
            sound: soundConfig.sound,
            volume: soundConfig.volume,
            onNodeCreated: (node, gain) => {
              scheduledNodes.add(node);
              node.onended = () => {
                scheduledNodes.delete(node);
                gain.disconnect();
              };
            },
          });
        }

        const tickEvent: AudioTickEvent = {
          beat: data.beat,
          bar: data.bar ?? 0,
          leadMs,
          targetTimeMs,
          outputLatencyMs,
          isSubdivision,
        };
        for (const listener of tickListeners) {
          listener(tickEvent);
        }
      }
    };
    worker = nextWorker;
    return nextWorker;
  };

  const post = (message: WorkerRequest) => {
    ensureWorker().postMessage(message);
  };

  return {
    async prepare() {
      const ctx = ensureAudioContext();
      if (ctx && ctx.state === 'suspended') {
        await ctx.resume().catch(() => undefined);
      }
      ensureWorker();
    },

    start(bpm: number, timeSignature: TimeSignature) {
      currentTimeSignature = timeSignature;
      const ctx = ensureAudioContext();
      if (ctx) {
        void ctx.resume().catch(() => undefined);
      }
      setPlaying(true);
      const { beatsPerBar, subdivisions } = TIME_SIGNATURE_CONFIG[timeSignature];
      post({ type: 'start', bpm, beatsPerBar, subdivisions });
    },

    stop() {
      setPlaying(false);
      post({ type: 'stop' });
      clearScheduled();
    },

    setBpm(bpm: number) {
      post({ type: 'setBpm', bpm });
    },

    setTimeSignature(timeSignature: TimeSignature) {
      currentTimeSignature = timeSignature;
      const { beatsPerBar, subdivisions } = TIME_SIGNATURE_CONFIG[timeSignature];
      post({ type: 'setTimeSignature', beatsPerBar, subdivisions });
    },

    updateSoundConfig(config: AudioSoundConfig) {
      const becameMuted = config.muted && !soundConfig.muted;
      soundConfig = config;
      if (becameMuted) {
        clearScheduled();
      }
    },

    clearScheduled,

    playChime(enabled: boolean) {
      if (!enabled) return;
      try {
        const ctx = ensureAudioContext();
        if (!ctx) return;
        void ctx.resume().catch(() => undefined);
        const now = ctx.currentTime;
        const notes = [523.25, 659.25];
        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const startAt = now + idx * 0.16;
          osc.type = 'sine';
          osc.frequency.value = freq;
          gain.gain.setValueAtTime(0.001, startAt);
          gain.gain.exponentialRampToValueAtTime(0.18, startAt + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.45);
          osc.connect(gain).connect(ctx.destination);
          osc.start(startAt);
          osc.stop(startAt + 0.48);
          osc.onended = () => gain.disconnect();
        });
      } catch {
        // Ignore audio errors when AudioContext cannot start without user gesture.
      }
    },

    scheduleCalibrationPing(options: CalibrationPingOptions) {
      try {
        const ctx = ensureAudioContext();
        if (!ctx) return;
        void ctx.resume().catch(() => undefined);
        const when = ctx.currentTime + Math.max(0, options.delayMs) / 1000;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = options.waveform;
        osc.frequency.value = options.frequency;
        gain.gain.setValueAtTime(Math.max(0.001, options.peak), when);
        gain.gain.exponentialRampToValueAtTime(0.001, when + options.durationSeconds);
        osc.connect(gain).connect(ctx.destination);
        osc.start(when);
        osc.stop(when + options.durationSeconds + 0.02);
        scheduledNodes.add(osc);
        osc.onended = () => {
          scheduledNodes.delete(osc);
          gain.disconnect();
        };
      } catch {
        // Ignore audio errors when AudioContext cannot start.
      }
    },

    getOutputLatencyMs,
    getBaseLatencyMs,

    dispose() {
      clearScheduled();
      if (worker) {
        worker.terminate();
        worker = null;
      }
      if (audioCtx) {
        void audioCtx.close().catch(() => undefined);
        audioCtx = null;
      }
      setPlaying(false);
    },

    onTick(listener) {
      tickListeners.add(listener);
      ensureWorker();
      return () => {
        tickListeners.delete(listener);
      };
    },

    onStateChange(listener) {
      stateListeners.add(listener);
      return () => {
        stateListeners.delete(listener);
      };
    },
  };
}
