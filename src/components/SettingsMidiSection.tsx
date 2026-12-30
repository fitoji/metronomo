import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from '@ui-sdk/react/slider';
import { Activity, History, Waves } from 'lucide-react';

export const REPLAY_SECONDS_MIN = 15;
export const REPLAY_SECONDS_MAX = 600;
export const REPLAY_SECONDS_STEP = 15;
export const DEFAULT_REPLAY_SECONDS = 60;

export const CV_THRESHOLD_MIN = 5;
export const CV_THRESHOLD_MAX = 40;
export const DEFAULT_CV_THRESHOLD_PCT = 20;

export const LEGATO_TARGET_MIN_MS = -200;
export const LEGATO_TARGET_MAX_MS = 100;
export const LEGATO_TARGET_STEP_MS = 10;
export const DEFAULT_LEGATO_TARGET_MS = 0;

export interface SettingsMidiSectionProps {
  replaySeconds?: number;
  onChangeReplaySeconds?: (seconds: number) => void;
  cvThresholdPct?: number;
  onChangeCvThresholdPct?: (pct: number) => void;
  legatoTargetMs?: number;
  onChangeLegatoTargetMs?: (ms: number) => void;
}

export function SettingsMidiSection({
  replaySeconds = DEFAULT_REPLAY_SECONDS,
  onChangeReplaySeconds,
  cvThresholdPct = DEFAULT_CV_THRESHOLD_PCT,
  onChangeCvThresholdPct,
  legatoTargetMs = DEFAULT_LEGATO_TARGET_MS,
  onChangeLegatoTargetMs,
}: SettingsMidiSectionProps) {
  if (!onChangeReplaySeconds && !onChangeCvThresholdPct && !onChangeLegatoTargetMs) {
    return null;
  }

  return (
    <div className="space-y-4 border-t border-stone-800/80 pt-4">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-300/80">
        MIDI y práctica
      </p>

      {onChangeReplaySeconds && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-amber-300" aria-hidden="true" />
              <p className="text-xs font-medium text-stone-200">Duración del Replay</p>
            </div>
            <span className="text-xs font-semibold tabular-nums text-amber-300">
              {replaySeconds} s
            </span>
          </div>
          <Slider
            min={REPLAY_SECONDS_MIN}
            max={REPLAY_SECONDS_MAX}
            step={REPLAY_SECONDS_STEP}
            value={replaySeconds}
            onValueChange={(next) => {
              const val = Array.isArray(next) ? next[0] : next;
              onChangeReplaySeconds(
                Math.max(REPLAY_SECONDS_MIN, Math.min(REPLAY_SECONDS_MAX, Math.round(val)))
              );
            }}
          >
            <SliderControl className="relative flex h-7 w-full touch-none items-center select-none">
              <SliderTrack className="relative h-2 w-full rounded-full bg-stone-800">
                <SliderIndicator className="h-full rounded-full bg-amber-400" />
                <SliderThumb
                  aria-label="Duración del Replay en segundos"
                  className="block h-5 w-5 -translate-x-1/2 rounded-full border-2 border-amber-300 bg-stone-950 shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                />
              </SliderTrack>
            </SliderControl>
          </Slider>
          <p className="text-[11px] text-stone-500">
            Hasta 600 s (10 min) para escuchar temas completos en el FP-30X.
          </p>
        </div>
      )}

      {onChangeCvThresholdPct && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-amber-300" aria-hidden="true" />
              <p className="text-xs font-medium text-stone-200">Umbral CV dinámica</p>
            </div>
            <span className="text-xs font-semibold tabular-nums text-amber-300">
              ≤ {cvThresholdPct}%
            </span>
          </div>
          <Slider
            min={CV_THRESHOLD_MIN}
            max={CV_THRESHOLD_MAX}
            step={1}
            value={cvThresholdPct}
            onValueChange={(next) => {
              const val = Array.isArray(next) ? next[0] : next;
              onChangeCvThresholdPct(
                Math.max(CV_THRESHOLD_MIN, Math.min(CV_THRESHOLD_MAX, Math.round(val)))
              );
            }}
          >
            <SliderControl className="relative flex h-7 w-full touch-none items-center select-none">
              <SliderTrack className="relative h-2 w-full rounded-full bg-stone-800">
                <SliderIndicator className="h-full rounded-full bg-amber-400" />
                <SliderThumb
                  aria-label="Umbral CV de velocidad en porcentaje"
                  className="block h-5 w-5 -translate-x-1/2 rounded-full border-2 border-amber-300 bg-stone-950 shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                />
              </SliderTrack>
            </SliderControl>
          </Slider>
        </div>
      )}

      {onChangeLegatoTargetMs && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Waves className="h-4 w-4 text-amber-300" aria-hidden="true" />
              <p className="text-xs font-medium text-stone-200">Objetivo de legato</p>
            </div>
            <span className="text-xs font-semibold tabular-nums text-amber-300">
              {legatoTargetMs > 0 ? `+${legatoTargetMs}` : legatoTargetMs} ms
            </span>
          </div>
          <Slider
            min={LEGATO_TARGET_MIN_MS}
            max={LEGATO_TARGET_MAX_MS}
            step={LEGATO_TARGET_STEP_MS}
            value={legatoTargetMs}
            onValueChange={(next) => {
              const val = Array.isArray(next) ? next[0] : next;
              onChangeLegatoTargetMs(
                Math.max(
                  LEGATO_TARGET_MIN_MS,
                  Math.min(LEGATO_TARGET_MAX_MS, Math.round(val))
                )
              );
            }}
          >
            <SliderControl className="relative flex h-7 w-full touch-none items-center select-none">
              <SliderTrack className="relative h-2 w-full rounded-full bg-stone-800">
                <SliderIndicator className="h-full rounded-full bg-amber-400" />
                <SliderThumb
                  aria-label="Objetivo de legato en milisegundos"
                  className="block h-5 w-5 -translate-x-1/2 rounded-full border-2 border-amber-300 bg-stone-950 shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                />
              </SliderTrack>
            </SliderControl>
          </Slider>
          <p className="text-[11px] text-stone-500">
            Positivo = ligado (solapamiento); negativo = staccato (hueco).
          </p>
        </div>
      )}
    </div>
  );
}
