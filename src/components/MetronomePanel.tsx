import { Button } from '@ui-sdk/react/button';
import { Minus, Play, Plus, Square, Volume2, VolumeX } from 'lucide-react';
import { BeatIndicators, type GapPattern } from '@/components/BeatIndicators';
import CometDial from '@/components/CometDial';
import CountUp from '@/components/CountUp';
import Magnet from '@/components/Magnet';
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
  className,
}: MetronomePanelProps) {
  const canDecrement = bpm > MIN_BPM;
  const canIncrement = bpm < MAX_BPM;
  const scaleIndex = MÄLZEL_SCALE.indexOf(bpm);

  return (
    <div className={cn('p-8', className)}>
      <BeatIndicators
        timeSignature={timeSignature}
        activeBeat={activeBeat}
        accents={beatAccents}
        onCycleAccent={onCycleBeatAccent}
        gapPattern={gapPattern}
        onCycleGapPattern={onCycleGapPattern}
        isGapActive={isGapActive}
      />

      <div className="text-center mb-8">
        <div className="flex items-baseline justify-center gap-2">
          <span
            data-testid="bpm-value"
            className="text-7xl font-bold tabular-nums tracking-tighter text-amber-400"
          >
            <CountUp to={bpm} from={0} duration={0.45} easing="easeOut" trigger="load" />
          </span>
          <span className="text-xl text-stone-500 font-medium">BPM</span>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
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
      </div>

      <div className="flex items-center justify-center gap-4 mb-8">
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
            className="tempo-step-btn w-12 h-12 rounded-full text-stone-300 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
          >
            <Minus className="w-5 h-5" />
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
          size={220}
          thickness={8}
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
            className="tempo-step-btn w-12 h-12 rounded-full text-stone-300 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
          >
            <Plus className="w-5 h-5" />
          </Button>
        </Magnet>
      </div>

      <Magnet
        padding={56}
        magnetStrength={3}
        tilt={11}
        scale={1.06}
        wrapperClassName="w-full"
        innerClassName="w-full"
        style={{ display: 'block' }}
      >
        <Button
          onClick={onPlayStop}
          aria-label={isPlaying ? 'Detener metrónomo' : 'Iniciar metrónomo'}
          className={cn(
            'w-full h-16 rounded-2xl font-semibold text-lg flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300',
            isPlaying
              ? 'bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500/20'
              : 'bg-amber-400 text-stone-950 hover:bg-amber-300 shadow-lg shadow-amber-400/20'
          )}
        >
          {isPlaying ? (
            <>
              <Square className="w-5 h-5 fill-current" />
              Detener
            </>
          ) : (
            <>
              <Play className="w-5 h-5 fill-current" />
              Iniciar
            </>
          )}
        </Button>
      </Magnet>
    </div>
  );
}
