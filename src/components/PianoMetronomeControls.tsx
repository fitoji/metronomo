import { Button } from '@ui-sdk/react/button';
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@ui-sdk/react/dialog';
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from '@ui-sdk/react/slider';
import { Switch, SwitchThumb } from '@ui-sdk/react/switch';
import { AlertCircle, Play, Settings2, Square, X } from 'lucide-react';
import { StudioSelect } from '@/components/StudioSelect';
import {
  METRONOME_BEAT_OPTIONS,
  METRONOME_PATTERN_OPTIONS,
  METRONOME_TONE_OPTIONS,
  type RolandMetronomeState,
} from '@/lib/rolandSysex';
import type { TimeSignature } from '@/lib/tempo';
import { cn } from '@/lib/utils';

export type MetronomeEngine = 'app' | 'piano';

export interface PianoMetronomeBinding {
  available: boolean;
  engine: MetronomeEngine;
  onChangeEngine: (engine: MetronomeEngine) => void;
  shadowClockEnabled: boolean;
  onToggleShadowClock: (enabled: boolean) => void;
  appTimeSignature: TimeSignature;
  state: RolandMetronomeState;
  onSetOn: (on: boolean) => void;
  onSetTempo: (bpm: number) => void;
  onSetVolume: (volume: number) => void;
  onSetTone: (toneIndex: number) => void;
  onSetBeat: (beatIndex: number) => void;
  onSetPattern: (patternIndex: number) => void;
}

const ENGINE_OPTIONS = [
  { value: 'app', label: 'Motor: App' },
  { value: 'piano', label: 'Motor: Piano (FP-30X)' },
] as const;

export function PianoMetronomeControls({
  binding,
  className,
}: {
  binding: PianoMetronomeBinding;
  className?: string;
}) {
  if (!binding.available) return null;

  const { state } = binding;
  const isUnsupportedEighthMeter = binding.appTimeSignature.endsWith('/8');

  return (
    <div
      data-testid="piano-metronome-controls"
      className={cn('flex items-center justify-center gap-1.5', className)}
    >
      <div className="w-44 shrink-0">
        <StudioSelect
          ariaLabel="Motor de metrónomo"
          value={binding.engine}
          onValueChange={(val) =>
            binding.onChangeEngine(val === 'piano' ? 'piano' : 'app')
          }
          options={ENGINE_OPTIONS}
          className="h-8 rounded-full border-stone-800 bg-stone-900/75 text-[11px]"
        />
      </div>

      <Dialog>
        <DialogTrigger
          aria-label="Configurar metrónomo del piano"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-stone-800 bg-stone-900/75 text-stone-300 transition-colors hover:border-amber-400/40 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
        >
          <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
        </DialogTrigger>
        <DialogBackdrop className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs" />
        <DialogContent
          data-testid="piano-metronome-dialog"
          className="fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 space-y-4 overflow-y-auto rounded-2xl border border-amber-200/20 bg-[#191613] p-5 text-stone-100 shadow-2xl shadow-black/70 focus-visible:outline-none"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <DialogTitle className="text-sm font-semibold text-stone-100">
                Metrónomo del FP-30X
              </DialogTitle>
              <DialogDescription className="text-[11px] text-stone-400">
                Configura el metrónomo interno del piano por SysEx.
              </DialogDescription>
            </div>
            <DialogClose
              aria-label="Cerrar configuración de metrónomo del piano"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-stone-400 transition-colors hover:bg-stone-800 hover:text-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </DialogClose>
          </div>

          <div className="space-y-3.5">
            <div className="flex items-center justify-between rounded-xl border border-stone-800/80 bg-stone-900/60 px-3 py-2">
              <span className="text-xs text-stone-300">
                Estado: {state.on ? 'Activo' : 'Detenido'}
              </span>
              <Button
                onClick={() => binding.onSetOn(!state.on)}
                aria-pressed={state.on}
                aria-label={
                  state.on
                    ? 'Detener metrónomo del piano'
                    : 'Iniciar metrónomo del piano'
                }
                className={cn(
                  'inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                  state.on
                    ? 'border-red-500/40 bg-red-500/15 text-red-300 hover:bg-red-500/25'
                    : 'border-amber-400/40 bg-amber-400/15 text-amber-200 hover:bg-amber-400/25'
                )}
              >
                {state.on ? (
                  <>
                    <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                    <span>Detener</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                    <span>Iniciar</span>
                  </>
                )}
              </Button>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-stone-800/80 bg-stone-900/40 px-3 py-2">
              <div className="min-w-0">
                <p className="text-xs font-medium text-stone-200">
                  Sincronizar luces (reloj visual)
                </p>
                <p className="text-[10px] text-stone-400">
                  Mantiene pulsos y glow activos en silencio.
                </p>
              </div>
              <Switch
                checked={binding.shadowClockEnabled}
                onCheckedChange={(checked) => binding.onToggleShadowClock(checked)}
                aria-label="Sincronizar luces de pulso con el metrónomo del piano"
                className="relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border border-stone-700 bg-stone-800 transition-colors data-checked:border-amber-400/60 data-checked:bg-amber-400/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              >
                <SwitchThumb className="block h-3.5 w-3.5 translate-x-0.5 rounded-full bg-stone-300 transition-transform data-checked:translate-x-4 data-checked:bg-amber-300" />
              </Switch>
            </div>

            {isUnsupportedEighthMeter && (
              <div
                data-testid="piano-metronome-meter-warning"
                className="flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-[10px] text-amber-200"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                <span>
                  El control SysEx del FP-30X solo expone compases{' '}
                  <strong>0/4 a 6/4</strong>. El reloj visual seguirá en{' '}
                  <strong>{binding.appTimeSignature}</strong>.
                </span>
              </div>
            )}

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-stone-400">
                <span>Tempo del piano</span>
                <span className="font-medium tabular-nums text-stone-200">
                  {state.bpm} BPM
                </span>
              </div>
              <Slider
                min={10}
                max={500}
                step={1}
                value={state.bpm}
                onValueChange={(next) => {
                  const val = Array.isArray(next) ? next[0] : next;
                  binding.onSetTempo(val);
                }}
              >
                <SliderControl className="relative flex h-5 w-full touch-none items-center select-none">
                  <SliderTrack className="relative h-1.5 w-full rounded-full bg-stone-800">
                    <SliderIndicator className="h-full rounded-full bg-amber-400" />
                    <SliderThumb
                      aria-label="Tempo del metrónomo del piano"
                      className="block h-3.5 w-3.5 -translate-x-1/2 rounded-full border-2 border-amber-300 bg-stone-950 shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                    />
                  </SliderTrack>
                </SliderControl>
              </Slider>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-stone-400">
                <span>Volumen click</span>
                <span className="font-medium tabular-nums text-stone-200">
                  {state.volume}
                </span>
              </div>
              <Slider
                min={0}
                max={10}
                step={1}
                value={state.volume}
                onValueChange={(next) => {
                  const val = Array.isArray(next) ? next[0] : next;
                  binding.onSetVolume(val);
                }}
              >
                <SliderControl className="relative flex h-5 w-full touch-none items-center select-none">
                  <SliderTrack className="relative h-1.5 w-full rounded-full bg-stone-800">
                    <SliderIndicator className="h-full rounded-full bg-amber-400" />
                    <SliderThumb
                      aria-label="Volumen del metrónomo del piano"
                      className="block h-3.5 w-3.5 -translate-x-1/2 rounded-full border-2 border-amber-300 bg-stone-950 shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                    />
                  </SliderTrack>
                </SliderControl>
              </Slider>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1 text-[10px] text-stone-400">
                <span>Sonido</span>
                <StudioSelect
                  ariaLabel="Sonido del metrónomo del piano"
                  value={String(state.tone)}
                  onValueChange={(val) => binding.onSetTone(Number(val))}
                  options={METRONOME_TONE_OPTIONS.map((opt) => ({
                    value: String(opt.value),
                    label: opt.label,
                  }))}
                />
              </div>
              <div className="space-y-1 text-[10px] text-stone-400">
                <span>Compás</span>
                <StudioSelect
                  ariaLabel="Compás del metrónomo del piano"
                  value={String(state.beat)}
                  onValueChange={(val) => binding.onSetBeat(Number(val))}
                  options={METRONOME_BEAT_OPTIONS.map((opt) => ({
                    value: String(opt.value),
                    label: opt.label,
                  }))}
                />
              </div>
            </div>

            <div className="space-y-1 text-[10px] text-stone-400">
              <span>Patrón rítmico</span>
              <StudioSelect
                ariaLabel="Patrón del metrónomo del piano"
                value={String(state.pattern)}
                onValueChange={(val) => binding.onSetPattern(Number(val))}
                options={METRONOME_PATTERN_OPTIONS.map((opt) => ({
                  value: String(opt.value),
                  label: opt.label,
                }))}
              />
            </div>

            <p className="text-[10px] text-stone-500">
              Nota: el FP-30X no envía MIDI Clock por beat; tras varios minutos puede haber una leve deriva entre las luces y el click físico.
            </p>
          </div>

          <div className="flex justify-end pt-1">
            <DialogClose className="inline-flex h-8 items-center rounded-xl border border-amber-400/35 bg-amber-400/15 px-3 text-xs font-medium text-amber-200 transition-colors hover:bg-amber-400/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60">
              Listo
            </DialogClose>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
