import { Button } from '@ui-sdk/react/button';
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from '@ui-sdk/react/slider';
import { Gauge, Radio } from 'lucide-react';
import type { MidiLatencyCalibrationState } from '@/hooks/useMidiLatencyCalibration';
import {
  MIDI_CALIBRATION_MAX_MS,
  MIDI_CALIBRATION_MIN_MS,
} from '@/lib/midiCalibration';
import {
  RHYTHM_VERDICT_LABEL,
  type RhythmEvaluation,
  type RhythmGridMode,
  type RhythmSessionStats,
} from '@/lib/rhythmEval';
import { cn } from '@/lib/utils';

interface MidiRhythmPanelProps {
  isMetronomePlaying: boolean;
  rhythmStats: RhythmSessionStats;
  lastEvaluation: RhythmEvaluation | null;
  gridMode: RhythmGridMode;
  onChangeGridMode: (mode: RhythmGridMode) => void;
  calibrationOffsetMs: number;
  onChangeCalibrationOffset: (offsetMs: number) => void;
  onResetRhythmStats: () => void;
  calibration?: MidiLatencyCalibrationState;
  className?: string;
}

export function MidiRhythmPanel({
  isMetronomePlaying,
  rhythmStats,
  lastEvaluation,
  gridMode,
  onChangeGridMode,
  calibrationOffsetMs,
  onChangeCalibrationOffset,
  onResetRhythmStats,
  calibration,
  className,
}: MidiRhythmPanelProps) {
  const clampedDelta =
    lastEvaluation?.deltaMs !== null && lastEvaluation?.deltaMs !== undefined
      ? Math.max(-60, Math.min(60, lastEvaluation.deltaMs))
      : 0;
  const markerPercent = 50 + (clampedDelta / 60) * 45;

  return (
    <div
      className={cn(
        'rounded-2xl border border-stone-800/80 bg-stone-950/60 p-3.5 space-y-3',
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium text-stone-200">
          <Gauge className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
          <span>Sincronización con metrónomo</span>
        </div>

        <div className="flex items-center gap-1">
          <Button
            onClick={() => onChangeGridMode(gridMode === 'main' ? 'all' : 'main')}
            aria-label="Cambiar rejilla de evaluación rítmica"
            className="rounded-lg border border-stone-700/80 bg-stone-900/80 px-2 py-1 text-[11px] text-stone-300 hover:border-amber-400/35 hover:text-amber-200"
          >
            {gridMode === 'main' ? 'Pulsos' : 'Subdivisión'}
          </Button>
          {rhythmStats.evaluatedCount > 0 && (
            <Button
              onClick={onResetRhythmStats}
              aria-label="Reiniciar métricas rítmicas"
              className="rounded-lg border border-stone-700/80 bg-stone-900/80 px-2 py-1 text-[11px] text-stone-400 hover:text-stone-200"
            >
              Reiniciar
            </Button>
          )}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="relative h-2.5 w-full rounded-full bg-stone-900 border border-stone-800 overflow-hidden">
          <div
            className="absolute inset-y-0 left-1/2 w-12 -translate-x-1/2 bg-emerald-500/20"
            aria-hidden="true"
          />
          <div
            className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-stone-500/60"
            aria-hidden="true"
          />
          {lastEvaluation && lastEvaluation.deltaMs !== null && (
            <div
              style={{ left: `${markerPercent}%` }}
              className={cn(
                'absolute top-0.5 bottom-0.5 w-2 -translate-x-1/2 rounded-full transition-[left] duration-100',
                lastEvaluation.verdict === 'perfect'
                  ? 'bg-emerald-400'
                  : lastEvaluation.verdict === 'ontime'
                    ? 'bg-amber-300'
                    : 'bg-rose-400'
              )}
            />
          )}
        </div>

        <div className="flex items-center justify-between text-[11px] text-stone-400 tabular-nums">
          <span>Temprano</span>
          <span className="font-medium text-stone-200">
            {!isMetronomePlaying && rhythmStats.evaluatedCount === 0
              ? 'Inicia el metrónomo para evaluar'
              : lastEvaluation
                ? lastEvaluation.deltaMs !== null
                  ? `${RHYTHM_VERDICT_LABEL[lastEvaluation.verdict]} (${lastEvaluation.deltaMs > 0 ? `+${lastEvaluation.deltaMs}` : lastEvaluation.deltaMs} ms)`
                  : RHYTHM_VERDICT_LABEL.unmatched
                : 'Esperando ataques...'}
          </span>
          <span>Tarde</span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl border border-stone-800/80 bg-stone-900/50 py-1.5 px-2">
          <p className="text-[10px] text-stone-400">Precisión</p>
          <p className="text-sm font-bold tabular-nums text-amber-300">
            {rhythmStats.evaluatedCount > 0 ? `${rhythmStats.accuracyPct}%` : '--'}
          </p>
        </div>
        <div className="rounded-xl border border-stone-800/80 bg-stone-900/50 py-1.5 px-2">
          <p className="text-[10px] text-stone-400">Media</p>
          <p className="text-sm font-bold tabular-nums text-stone-100">
            {rhythmStats.evaluatedCount > 0
              ? `${rhythmStats.avgOffsetMs > 0 ? `+${rhythmStats.avgOffsetMs}` : rhythmStats.avgOffsetMs} ms`
              : '--'}
          </p>
        </div>
        <div className="rounded-xl border border-stone-800/80 bg-stone-900/50 py-1.5 px-2">
          <p className="text-[10px] text-stone-400">Ataques</p>
          <p className="text-sm font-bold tabular-nums text-stone-100">
            {rhythmStats.evaluatedCount}
          </p>
        </div>
      </div>

      <div className="space-y-2 pt-0.5">
        <div className="flex items-center justify-between gap-2 text-[11px] text-stone-400">
          <span className="shrink-0">
            Calibración:{' '}
            <span className="text-stone-200 tabular-nums">
              {calibrationOffsetMs > 0 ? `+${calibrationOffsetMs}` : calibrationOffsetMs} ms
            </span>
          </span>
          <div className="flex items-center gap-2">
            <div className="w-24">
              <Slider
                min={MIDI_CALIBRATION_MIN_MS}
                max={MIDI_CALIBRATION_MAX_MS}
                step={5}
                value={calibrationOffsetMs}
                onValueChange={(next) => {
                  const val = Array.isArray(next) ? next[0] : next;
                  calibration?.clearFeedback();
                  onChangeCalibrationOffset(val);
                }}
              >
                <SliderControl className="relative flex h-5 w-full touch-none items-center select-none">
                  <SliderTrack className="relative h-1.5 w-full rounded-full bg-stone-800">
                    <SliderIndicator className="h-full rounded-full bg-amber-400" />
                    <SliderThumb
                      aria-label="Calibración de latencia MIDI en milisegundos"
                      className="block h-3.5 w-3.5 -translate-x-1/2 rounded-full border-2 border-amber-300 bg-stone-950 shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                    />
                  </SliderTrack>
                </SliderControl>
              </Slider>
            </div>
            {calibration && (
              <Button
                onClick={
                  calibration.isCalibrating
                    ? calibration.cancelCalibration
                    : calibration.startCalibration
                }
                aria-label={
                  calibration.isCalibrating
                    ? 'Cancelar auto-sincronización'
                    : 'Auto-sincronizar latencia con ping de audio'
                }
                title="Envía una serie de pings de audio para medir y compensar el lag de tu piano"
                className={cn(
                  'inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                  calibration.isCalibrating
                    ? 'border-amber-400/60 bg-amber-400/20 text-amber-200 hover:bg-amber-400/30'
                    : 'border-stone-700/80 bg-stone-900/80 text-stone-200 hover:border-amber-400/45 hover:text-amber-200'
                )}
              >
                <Radio
                  className={cn(
                    'h-3 w-3',
                    calibration.isCalibrating && calibration.pulseActive
                      ? 'text-amber-200 scale-110'
                      : 'text-amber-300'
                  )}
                  aria-hidden="true"
                />
                {calibration.isCalibrating ? 'Cancelar' : 'Auto-sync'}
              </Button>
            )}
          </div>
        </div>

        {calibration && calibration.isCalibrating && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-between gap-2 rounded-xl border border-amber-400/35 bg-amber-400/10 px-2.5 py-1.5 text-[11px] text-amber-100"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={cn(
                  'h-2 w-2 shrink-0 rounded-full transition-transform duration-100',
                  calibration.pulseActive
                    ? 'scale-125 bg-amber-300'
                    : 'bg-amber-400/45'
                )}
                aria-hidden="true"
              />
              <span className="truncate">
                {calibration.status === 'count_in'
                  ? `Prepárate... (${calibration.currentPing}/${calibration.countInPings})`
                  : `Toca una tecla en cada ping (${calibration.capturedCount}/${calibration.requiredCount})`}
              </span>
            </div>
            <span className="shrink-0 tabular-nums text-amber-300/90">
              {calibration.status === 'listening'
                ? `${calibration.currentPing}/${calibration.requiredCount}`
                : 'Ping'}
            </span>
          </div>
        )}

        {calibration && calibration.status === 'done' && calibration.resultOffsetMs !== null && (
          <p
            role="status"
            aria-live="polite"
            className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-200 tabular-nums"
          >
            Ajustado a{' '}
            {calibration.resultOffsetMs > 0
              ? `+${calibration.resultOffsetMs}`
              : calibration.resultOffsetMs}{' '}
            ms
            {calibration.resultSpreadMs !== null ? ` (±${calibration.resultSpreadMs} ms)` : ''}
          </p>
        )}

        {calibration && calibration.status === 'error' && calibration.errorMessage && (
          <p
            role="alert"
            className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-200"
          >
            {calibration.errorMessage}
          </p>
        )}
      </div>
    </div>
  );
}
