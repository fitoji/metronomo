import { Button } from '@ui-sdk/react/button';
import { Minus, Play, Plus, Square, Volume2, VolumeX } from 'lucide-react';
import { BeatIndicators } from '@/components/BeatIndicators';
import type { GapPattern } from '@/lib/beatPatterns';
import CometDial from '@/components/CometDial';
import CountUp from '@/components/CountUp';
import Magnet from '@/components/Magnet';
import {
  PianoMetronomeControls,
  type PianoMetronomeBinding,
} from '@/components/PianoMetronomeControls';
import type { BeatAccent } from '@/lib/metronomeAudio';
import {
  MAX_BPM,
  MIN_BPM,
  MÄLZEL_SCALE,
  nearestScaleIndex,
  type TimeSignature,
} from '@/lib/tempo';
import { cn } from '@/lib/utils';

export interface MetronomePanelProps {
  bpm: number;
  timeSignature: TimeSignature;
  activeBeat: number;
  beatAccents: BeatAccent[];
  gapPattern: GapPattern;
  isGapActive: boolean;
  isPlaying: boolean;
  isMuted: boolean;
  onPlayStop: () => void;
  onCycleTimeSignature: () => void;
  onCycleBeatAccent: (index: number) => void;
  onCycleGapPattern: () => void;
  onTapTempo: () => void;
  onToggleMute: () => void;
  onStepScale: (direction: 1 | -1) => void;
  onChangeBpm: (bpm: number) => void;
  compact?: boolean;
  minimal?: boolean;
  minimized?: boolean;
  pianoMetronome?: PianoMetronomeBinding;
  className?: string;
}

export function MetronomePanel({
  bpm,
  timeSignature,
  activeBeat,
  beatAccents,
  gapPattern,
  isGapActive,
  isPlaying,
  isMuted,
  onPlayStop,
  onCycleTimeSignature,
  onCycleBeatAccent,
  onCycleGapPattern,
  onTapTempo,
  onToggleMute,
  onStepScale,
  onChangeBpm,
  compact = false,
  minimal = false,
  minimized = false,
  pianoMetronome,
  className,
}: MetronomePanelProps) {
  const canDecrement = bpm > MIN_BPM;
  const canIncrement = bpm < MAX_BPM;
  const scaleIndex = MÄLZEL_SCALE.indexOf(bpm);
  const beatLabel = activeBeat >= 0 ? activeBeat + 1 : '–';

  if (minimized) {
    return (
      <div
        data-testid="metronome-rail"
        className={cn(
          'flex h-full min-h-0 flex-col items-center justify-between gap-4 px-1.5 pb-3 pt-1',
          className
        )}
      >
        <div className="flex flex-col items-center gap-2">
          <Button
            onClick={() => onStepScale(1)}
            disabled={isPlaying || !canIncrement}
            aria-label="Subir tempo"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-stone-300 transition-colors hover:text-amber-200 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
          >
            <Plus className="h-3.5 w-3.5" />
          </Button>
          <div className="text-center">
            <span
              data-testid="bpm-value"
              className="block text-2xl font-bold leading-none tabular-nums tracking-tighter text-amber-400"
            >
              {bpm}
            </span>
            <span className="text-[10px] font-medium text-stone-500">BPM</span>
          </div>
          <Button
            onClick={() => onStepScale(-1)}
            disabled={isPlaying || !canDecrement}
            aria-label="Bajar tempo"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-stone-300 transition-colors hover:text-amber-200 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
          >
            <Minus className="h-3.5 w-3.5" />
          </Button>

          <div className="mb-6 mt-1 flex flex-col items-center">
            <span
              data-testid="metronome-rail-beat"
              className="text-lg font-semibold leading-none tabular-nums text-stone-200"
            >
              {beatLabel}
            </span>
          </div>
        </div>

        <Button
          onClick={onPlayStop}
          aria-label={isPlaying ? 'Detener metrónomo' : 'Iniciar metrónomo'}
          className={cn(
            'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300',
            isPlaying
              ? 'border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20'
              : 'bg-amber-400 text-stone-950 shadow-lg shadow-amber-400/20 hover:bg-amber-300'
          )}
        >
          {isPlaying ? (
            <Square className="h-4 w-4 fill-current" />
          ) : (
            <Play className="h-4 w-4 fill-current" />
          )}
        </Button>
      </div>
    );
  }

  if (minimal) {
    return (
      <div
        data-testid="metronome-minimal"
        className={cn('flex h-full flex-col justify-between gap-4 p-4', className)}
      >
        <div className="space-y-4">
          <BeatIndicators
            timeSignature={timeSignature}
            activeBeat={activeBeat}
            accents={beatAccents}
            onCycleAccent={onCycleBeatAccent}
            gapPattern={gapPattern}
            onCycleGapPattern={onCycleGapPattern}
            isGapActive={isGapActive}
          />

          <div className="flex flex-col items-center gap-3">
            <div className="flex items-center justify-center gap-2.5">
              <Button
                onClick={() => onStepScale(-1)}
                disabled={isPlaying || !canDecrement}
                aria-label="Bajar tempo"
                className="tempo-step-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-stone-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              >
                <Minus className="h-4 w-4" />
              </Button>
              <div className="text-center">
                <span
                  data-testid="bpm-value"
                  className="block text-5xl font-bold leading-none tabular-nums tracking-tighter text-amber-400"
                >
                  <CountUp to={bpm} from={0} duration={0.45} easing="easeOut" trigger="load" />
                </span>
                <span className="text-[11px] font-medium text-stone-500">BPM</span>
              </div>
              <Button
                onClick={() => onStepScale(1)}
                disabled={isPlaying || !canIncrement}
                aria-label="Subir tempo"
                className="tempo-step-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-stone-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <Button
                onClick={onCycleTimeSignature}
                aria-label={`Cambiar ritmo: ${timeSignature}`}
                data-testid="time-signature-button"
                className="inline-flex items-center gap-1.5 rounded-full border border-stone-800 bg-stone-900/70 px-3 py-1 text-xs font-medium text-stone-400 transition-colors hover:border-amber-400/40 hover:text-stone-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              >
                <span className="font-semibold tabular-nums text-amber-400">{timeSignature}</span>
              </Button>
              <Button
                onClick={onTapTempo}
                disabled={isPlaying}
                aria-label="Tap tempo"
                data-testid="tap-tempo-button"
                className="inline-flex items-center rounded-full border border-stone-800 bg-stone-900/70 px-3 py-1 text-xs font-medium text-stone-300 transition-colors hover:border-amber-400/40 hover:text-amber-300 disabled:opacity-40 data-[disabled]:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              >
                Tap
              </Button>
              <Button
                onClick={onToggleMute}
                aria-label={isMuted ? 'Activar sonido' : 'Silenciar metrónomo'}
                aria-pressed={isMuted}
                data-testid="mute-button"
                className={cn(
                  'inline-flex h-7 w-7 items-center justify-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                  isMuted
                    ? 'border-red-500/40 bg-red-500/15 text-red-400 hover:bg-red-500/25'
                    : 'border-stone-800 bg-stone-900/70 text-stone-400 hover:border-amber-400/40 hover:text-stone-200'
                )}
              >
                {isMuted ? (
                  <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </Button>
            </div>
            {pianoMetronome?.available && (
              <PianoMetronomeControls binding={pianoMetronome} />
            )}
          </div>
        </div>

        <div className="flex justify-center">
          <Button
            onClick={onPlayStop}
            aria-label={isPlaying ? 'Detener metrónomo' : 'Iniciar metrónomo'}
            className={cn(
              'inline-flex h-10 items-center justify-center gap-2 rounded-xl px-6 text-sm font-semibold transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300',
              isPlaying
                ? 'border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20'
                : 'bg-amber-400 text-stone-950 shadow-lg shadow-amber-400/20 hover:bg-amber-300'
            )}
          >
            {isPlaying ? (
              <>
                <Square className="h-4 w-4 fill-current" />
                Detener
              </>
            ) : (
              <>
                <Play className="h-4 w-4 fill-current" />
                Iniciar
              </>
            )}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={cn(compact ? 'px-5 pt-4 pb-2' : 'p-8', className)}>
      <BeatIndicators
        timeSignature={timeSignature}
        activeBeat={activeBeat}
        accents={beatAccents}
        onCycleAccent={onCycleBeatAccent}
        gapPattern={gapPattern}
        onCycleGapPattern={onCycleGapPattern}
        isGapActive={isGapActive}
      />

      <div className={cn('text-center', compact ? 'mb-3' : 'mb-8')}>
        <div className="flex items-baseline justify-center gap-2">
          <span
            data-testid="bpm-value"
            className={cn(
              'font-bold tabular-nums tracking-tighter text-amber-400',
              compact ? 'text-5xl' : 'text-7xl'
            )}
          >
            <CountUp to={bpm} from={0} duration={0.45} easing="easeOut" trigger="load" />
          </span>
          <span className={cn('text-stone-500 font-medium', compact ? 'text-base' : 'text-xl')}>
            BPM
          </span>
        </div>
        <div className={cn('flex flex-wrap items-center justify-center gap-2', compact ? 'mt-2' : 'mt-3')}>
          <Button
            onClick={onCycleTimeSignature}
            aria-label={`Cambiar ritmo: ${timeSignature}`}
            data-testid="time-signature-button"
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-stone-800 bg-stone-900/70 text-xs font-medium text-stone-400 hover:border-amber-400/40 hover:text-stone-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
          >
            <span>Ritmo</span>
            <span className="text-amber-400 font-semibold tabular-nums">{timeSignature}</span>
          </Button>
          <Button
            onClick={onTapTempo}
            disabled={isPlaying}
            aria-label="Tap tempo"
            data-testid="tap-tempo-button"
            className="inline-flex items-center px-3.5 py-1.5 rounded-full border border-stone-800 bg-stone-900/70 text-xs font-medium text-stone-300 hover:border-amber-400/40 hover:text-amber-300 transition-colors disabled:opacity-40 data-[disabled]:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
          >
            Tap
          </Button>
          <Button
            onClick={onToggleMute}
            aria-label={isMuted ? 'Activar sonido' : 'Silenciar metrónomo'}
            aria-pressed={isMuted}
            data-testid="mute-button"
            className={cn(
              'inline-flex items-center justify-center w-8 h-8 rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
              isMuted
                ? 'border-red-500/40 bg-red-500/15 text-red-400 hover:bg-red-500/25'
                : 'border-stone-800 bg-stone-900/70 text-stone-400 hover:border-amber-400/40 hover:text-stone-200'
            )}
          >
            {isMuted ? (
              <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </Button>
        </div>
        {pianoMetronome?.available && (
          <PianoMetronomeControls binding={pianoMetronome} className="mt-2.5" />
        )}
      </div>

      <div className={cn('flex items-center justify-center', compact ? 'gap-3 mb-4' : 'gap-4 mb-8')}>
        <Magnet
          padding={56}
          magnetStrength={3}
          tilt={11}
          scale={1.06}
          disabled={isPlaying || !canDecrement}
        >
          <Button
            onClick={() => onStepScale(-1)}
            disabled={isPlaying || !canDecrement}
            aria-label="Bajar tempo"
            className={cn(
              'tempo-step-btn rounded-full text-stone-300 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
              compact ? 'w-10 h-10' : 'w-12 h-12'
            )}
          >
            <Minus className={compact ? 'w-4 h-4' : 'w-5 h-5'} />
          </Button>
        </Magnet>
        <CometDial
          value={bpm}
          min={MIN_BPM}
          max={MAX_BPM}
          step={1}
          unit=" BPM"
          label="Tempo en BPM"
          accent="#fbbf24"
          ink="#fde68a"
          size={compact ? 132 : 220}
          thickness={compact ? 7 : 8}
          disabled={isPlaying}
          onChange={(v) => {
            const index = nearestScaleIndex(v);
            if (index !== scaleIndex) onChangeBpm(MÄLZEL_SCALE[index]);
          }}
        />
        <Magnet
          padding={56}
          magnetStrength={3}
          tilt={11}
          scale={1.06}
          disabled={isPlaying || !canIncrement}
        >
          <Button
            onClick={() => onStepScale(1)}
            disabled={isPlaying || !canIncrement}
            aria-label="Subir tempo"
            className={cn(
              'tempo-step-btn rounded-full text-stone-300 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
              compact ? 'w-10 h-10' : 'w-12 h-12'
            )}
          >
            <Plus className={compact ? 'w-4 h-4' : 'w-5 h-5'} />
          </Button>
        </Magnet>
      </div>

      <div className="flex justify-center">
        <Magnet
          padding={56}
          magnetStrength={3}
          tilt={11}
          scale={1.06}
        >
          <Button
            onClick={onPlayStop}
            aria-label={isPlaying ? 'Detener metrónomo' : 'Iniciar metrónomo'}
            className={cn(
              'inline-flex items-center justify-center gap-2 rounded-2xl font-semibold transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300',
              compact ? 'h-10 px-6 text-sm rounded-xl' : 'h-12 px-8 text-base',
              isPlaying
                ? 'bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500/20'
                : 'bg-amber-400 text-stone-950 hover:bg-amber-300 shadow-lg shadow-amber-400/20'
            )}
          >
            {isPlaying ? (
              <>
                <Square className="w-4 h-4 fill-current" />
                Detener
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" />
                Iniciar
              </>
            )}
          </Button>
        </Magnet>
      </div>
    </div>
  );
}
