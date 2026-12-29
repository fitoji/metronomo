import { Button } from '@ui-sdk/react/button';
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from '@ui-sdk/react/slider';
import { Mic, Piano, Radio, X } from 'lucide-react';
import type { MidiLatencyCalibrationState } from '@/hooks/useMidiLatencyCalibration';
import {
  MIDI_CALIBRATION_MAX_MS,
  MIDI_CALIBRATION_MIN_MS,
} from '@/lib/midiCalibration';
import { cn } from '@/lib/utils';

interface MidiCalibrationControlsProps {
  calibrationOffsetMs: number;
  onChangeCalibrationOffset: (offsetMs: number) => void;
  calibration?: MidiLatencyCalibrationState;
}

function formatSignedMs(ms: number): string {
  return `${ms > 0 ? `+${ms}` : ms} ms`;
}

export function MidiCalibrationControls({
  calibrationOffsetMs,
  onChangeCalibrationOffset,
  calibration,
}: MidiCalibrationControlsProps) {
  const micDetected = calibration?.micDetected ?? false;

  return (
    <div className="space-y-2 pt-0.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-400">
        <div className="flex shrink-0 items-center gap-1.5">
          {calibration && (
            <span
              data-testid="mic-status-indicator"
              role="img"
              aria-label={
                micDetected ? 'Micrófono detectado' : 'No se detecta micrófono'
              }
              title={
                micDetected
                  ? 'Micrófono detectado para Auto-sync'
                  : 'No se detecta micrófono'
              }
              className={cn(
                'inline-flex h-5 w-5 items-center justify-center rounded-md border transition-colors',
                micDetected
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                  : 'border-rose-500/40 bg-rose-500/15 text-rose-400'
              )}
            >
              <Mic className="h-3 w-3" aria-hidden="true" />
            </span>
          )}
          <span>
            Calibración:{' '}
            <span className="text-stone-200 tabular-nums">
              {formatSignedMs(calibrationOffsetMs)}
            </span>
          </span>
        </div>

        <div className="flex items-center gap-1.5">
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

          {calibration &&
            (calibration.isCalibrating ? (
              <Button
                onClick={calibration.cancelCalibration}
                aria-label="Cancelar auto-sincronización"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-400/60 bg-amber-400/20 px-2 py-1 text-[11px] font-medium text-amber-200 transition-colors hover:bg-amber-400/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              >
                <X className="h-3 w-3" aria-hidden="true" />
                Cancelar
              </Button>
            ) : (
              <>
                <Button
                  onClick={calibration.startAcousticCalibration}
                  aria-label="Auto-sincronizar automáticamente con ping de audio y micrófono"
                  title={
                    micDetected
                      ? 'Automático (sin tocar teclas): envía pings de audio/MIDI y mide el lag con el micrófono'
                      : 'No se detecta micrófono — pulsa para verificar'
                  }
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-400/15 px-2 py-1 text-[11px] font-medium text-amber-200 transition-colors hover:bg-amber-400/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                >
                  <Radio className="h-3 w-3 text-amber-300" aria-hidden="true" />
                  Auto-sync
                </Button>
                <Button
                  onClick={calibration.startTapCalibration}
                  aria-label="Calibrar latencia tocando una tecla en cada ping"
                  title="Con audífonos: escucha los pings y toca una tecla del piano en cada pulso"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-stone-700/80 bg-stone-900/80 px-2 py-1 text-[11px] font-medium text-stone-300 transition-colors hover:border-amber-400/45 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                >
                  <Piano className="h-3 w-3 text-amber-300" aria-hidden="true" />
                  Tecla
                </Button>
              </>
            ))}
        </div>
      </div>

      {calibration?.isCalibrating && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between gap-2 rounded-xl border border-amber-400/35 bg-amber-400/10 px-2.5 py-1.5 text-[11px] text-amber-100"
        >
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={cn(
                'h-2 w-2 shrink-0 rounded-full transition-transform duration-100',
                calibration.pulseActive
                  ? 'scale-125 bg-amber-300'
                  : 'bg-amber-400/45'
              )}
              aria-hidden="true"
            />
            <span className="truncate">{calibration.statusText ?? 'Calibrando...'}</span>
          </div>
          <span className="shrink-0 tabular-nums text-amber-300/90">
            {calibration.capturedCount}/{calibration.totalMeasurePings}
            {calibration.lastLiveDeltaMs !== null
              ? ` · ${formatSignedMs(calibration.lastLiveDeltaMs)}`
              : ''}
          </span>
        </div>
      )}

      {calibration?.status === 'done' && calibration.resultOffsetMs !== null && (
        <p
          role="status"
          aria-live="polite"
          className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-200 tabular-nums"
        >
          Ajustado a {formatSignedMs(calibration.resultOffsetMs)}
          {calibration.resultSpreadMs !== null ? ` (±${calibration.resultSpreadMs} ms)` : ''}
          {calibration.resultDetail ? ` · ${calibration.resultDetail}` : ''}
        </p>
      )}

      {calibration?.status === 'error' && calibration.errorMessage && (
        <p
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-200"
        >
          {calibration.errorMessage}
        </p>
      )}
    </div>
  );
}
