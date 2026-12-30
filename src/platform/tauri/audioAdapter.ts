import { TIME_SIGNATURE_CONFIG, type TimeSignature } from '@/lib/tempo';
import { calibrateNativeClockOffset, nativeMsToPerfMs } from '@/platform/clock';
import {
  createTauriChannel,
  tauriInvoke,
  type TauriStreamChannel,
} from '@/platform/tauri/ipc';
import type {
  AudioEngineAdapter,
  AudioSoundConfig,
  AudioTickEvent,
  CalibrationPingOptions,
} from '@/platform/types';

interface NativeAudioTick {
  beat: number;
  bar: number;
  leadMs: number;
  targetNativeMs: number;
  outputLatencyMs: number;
  isSubdivision: boolean;
}

interface NativeAudioLatencies {
  outputLatencyMs: number;
  baseLatencyMs: number;
}

export function createTauriAudioEngineAdapter(): AudioEngineAdapter {
  const tickListeners = new Set<(event: AudioTickEvent) => void>();
  const stateListeners = new Set<(isPlaying: boolean) => void>();

  let tickChannel: TauriStreamChannel | null = null;
  let isPlaying = false;
  let outputLatencyMs = 0;
  let baseLatencyMs = 0;
  let clockReady = false;

  const setPlaying = (next: boolean) => {
    if (isPlaying === next) return;
    isPlaying = next;
    for (const listener of stateListeners) listener(next);
  };

  const syncClock = async () => {
    const sent = performance.now();
    const nativeNowMs = await tauriInvoke<number>('clock_now_ms');
    const received = performance.now();
    calibrateNativeClockOffset(sent, received, nativeNowMs);
    clockReady = true;
  };

  const ensureChannel = () => {
    if (tickChannel) return tickChannel;
    tickChannel = createTauriChannel<NativeAudioTick>((payload) => {
      outputLatencyMs = payload.outputLatencyMs;
      const tick: AudioTickEvent = {
        beat: payload.beat,
        bar: payload.bar,
        leadMs: payload.leadMs,
        targetTimeMs: nativeMsToPerfMs(payload.targetNativeMs),
        outputLatencyMs: payload.outputLatencyMs,
        isSubdivision: payload.isSubdivision,
      };
      for (const listener of tickListeners) listener(tick);
    });
    return tickChannel;
  };

  return {
    async prepare() {
      if (!clockReady) {
        await syncClock().catch(() => undefined);
      }
      const latencies = await tauriInvoke<NativeAudioLatencies>('audio_prepare').catch(
        () => ({ outputLatencyMs: 0, baseLatencyMs: 0 })
      );
      outputLatencyMs = latencies.outputLatencyMs;
      baseLatencyMs = latencies.baseLatencyMs;
    },

    start(bpm: number, timeSignature: TimeSignature) {
      const { beatsPerBar, subdivisions } = TIME_SIGNATURE_CONFIG[timeSignature];
      const channel = ensureChannel();
      setPlaying(true);
      void (async () => {
        if (!clockReady) {
          await syncClock().catch(() => undefined);
        }
        await tauriInvoke<void>('audio_start', {
          bpm,
          beatsPerBar,
          subdivisions,
          onTick: channel,
        });
      })().catch(() => {
        setPlaying(false);
      });
    },

    stop() {
      setPlaying(false);
      void tauriInvoke<void>('audio_stop').catch(() => undefined);
    },

    setBpm(bpm: number) {
      void tauriInvoke<void>('audio_set_bpm', { bpm }).catch(() => undefined);
    },

    setTimeSignature(timeSignature: TimeSignature) {
      const { beatsPerBar, subdivisions } = TIME_SIGNATURE_CONFIG[timeSignature];
      void tauriInvoke<void>('audio_set_time_signature', {
        beatsPerBar,
        subdivisions,
      }).catch(() => undefined);
    },

    updateSoundConfig(config: AudioSoundConfig) {
      void tauriInvoke<void>('audio_update_sound_config', { config }).catch(
        () => undefined
      );
    },

    clearScheduled() {
      void tauriInvoke<void>('audio_clear_scheduled').catch(() => undefined);
    },

    playChime(enabled: boolean) {
      if (!enabled) return;
      void tauriInvoke<void>('audio_play_chime').catch(() => undefined);
    },

    scheduleCalibrationPing(options: CalibrationPingOptions) {
      void tauriInvoke<void>('audio_schedule_calibration_ping', { options }).catch(
        () => undefined
      );
    },

    getOutputLatencyMs: () => outputLatencyMs,
    getBaseLatencyMs: () => baseLatencyMs,

    dispose() {
      setPlaying(false);
      tickChannel?.close();
      tickChannel = null;
      void tauriInvoke<void>('audio_stop').catch(() => undefined);
    },

    onTick(listener) {
      tickListeners.add(listener);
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
