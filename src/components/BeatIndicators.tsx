import { Button } from '@ui-sdk/react/button';
import { VolumeX } from 'lucide-react';
import type { BeatAccent } from '@/lib/metronomeAudio';
import { TIME_SIGNATURE_CONFIG, type TimeSignature } from '@/lib/tempo';
import { cn } from '@/lib/utils';

export const GAP_PATTERNS = [0, 3, 2, 1] as const;
export type GapPattern = (typeof GAP_PATTERNS)[number];

export function nextBeatAccent(current: BeatAccent): BeatAccent {
  if (current === 'accent') return 'normal';
  if (current === 'normal') return 'mute';
  return 'accent';
}

export function nextGapPattern(current: GapPattern): GapPattern {
  const index = GAP_PATTERNS.indexOf(current);
  return GAP_PATTERNS[(index + 1) % GAP_PATTERNS.length];
}

export function defaultAccentsForSignature(signature: TimeSignature): BeatAccent[] {
  const { beatsPerBar } = TIME_SIGNATURE_CONFIG[signature];
  return Array.from({ length: beatsPerBar }, (_, i) => (i === 0 ? 'accent' : 'normal'));
}

const ACCENT_LABEL: Record<BeatAccent, string> = {
  accent: 'acento',
  normal: 'normal',
  mute: 'silencio',
};

const GAP_LABEL: Record<GapPattern, string> = {
  0: 'desactivado',
  3: '3+1',
  2: '2+1',
  1: '1+1',
};

interface BeatIndicatorsProps {
  timeSignature: TimeSignature;
  activeBeat: number;
  accents: BeatAccent[];
  onCycleAccent: (index: number) => void;
  gapPattern: GapPattern;
  onCycleGapPattern: () => void;
  isGapActive: boolean;
}

export function BeatIndicators({
  timeSignature,
  activeBeat,
  accents,
  onCycleAccent,
  gapPattern,
  onCycleGapPattern,
  isGapActive,
}: BeatIndicatorsProps) {
  const renderPad = (index: number, compact = false, isMainBeat = true) => {
    const accent = accents[index] ?? (index === 0 ? 'accent' : 'normal');
    const isActive = activeBeat === index;
    const isSilent = accent === 'mute' || isGapActive;

    return (
      <Button
        key={index}
        data-beat={index}
        data-accent={accent}
        onClick={() => onCycleAccent(index)}
        aria-label={`Pulso ${index + 1}: ${ACCENT_LABEL[accent]}`}
        className={cn(
          'relative flex flex-col items-center justify-center border transition-all duration-100 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
          compact
            ? isMainBeat
              ? 'h-9 w-5 rounded-lg'
              : 'h-7 w-4 rounded-md'
            : 'h-10 w-11 rounded-xl',
          accent === 'accent' &&
            !isActive &&
            'border-amber-400/45 bg-amber-400/12 text-amber-300 hover:border-amber-400/70',
          accent === 'normal' &&
            !isActive &&
            'border-stone-800 bg-stone-900/80 text-stone-400 hover:border-stone-600 hover:text-stone-200',
          accent === 'mute' &&
            !isActive &&
            'border-dashed border-stone-800/80 bg-stone-950/60 text-stone-600 hover:border-stone-700 hover:text-stone-400',
          isActive &&
            !isSilent &&
            accent === 'accent' &&
            'scale-105 border-amber-300 bg-amber-400 text-stone-950 shadow-[0_0_22px_rgba(251,191,36,0.65)]',
          isActive &&
            !isSilent &&
            accent === 'normal' &&
            'scale-105 border-stone-200 bg-stone-200 text-stone-950 shadow-[0_0_14px_rgba(255,255,255,0.35)]',
          isActive &&
            isSilent &&
            'scale-105 border-stone-500 bg-stone-900/90 text-stone-200 shadow-[0_0_10px_rgba(255,255,255,0.12)]'
        )}
      >
        {!compact && (
          <span
            aria-hidden="true"
            className={cn(
              'mb-1 h-1 w-4 rounded-full transition-colors',
              accent === 'accent'
                ? isActive && !isSilent
                  ? 'bg-stone-950/60'
                  : 'bg-amber-400'
                : accent === 'normal'
                  ? isActive && !isSilent
                    ? 'bg-stone-950/50'
                    : 'bg-stone-600'
                  : 'bg-transparent'
            )}
          />
        )}
        {accent === 'mute' ? (
          <VolumeX className={cn(compact ? 'h-2.5 w-2.5' : 'h-3 w-3')} aria-hidden="true" />
        ) : (
          <span
            className={cn(
              'font-semibold tabular-nums leading-none',
              compact ? 'text-[10px]' : 'text-xs'
            )}
          >
            {compact ? (isMainBeat ? Math.floor(index / 3) + 1 : '·') : index + 1}
          </span>
        )}
      </Button>
    );
  };

  return (
    <div className="mb-7 space-y-3">
      <div
        data-testid="beat-indicators"
        className={cn(
          'flex items-center justify-center min-h-10',
          timeSignature === '12/8' ? 'gap-3' : 'gap-2.5'
        )}
      >
        {timeSignature === '12/8'
          ? [0, 1, 2, 3].map((group) => (
              <div key={group} className="flex items-center gap-1">
                {[0, 1, 2].map((sub) => renderPad(group * 3 + sub, true, sub === 0))}
              </div>
            ))
          : Array.from(
              { length: TIME_SIGNATURE_CONFIG[timeSignature].beatsPerBar },
              (_, i) => renderPad(i, false, true)
            )}
      </div>

      <div className="flex justify-center">
        <Button
          onClick={onCycleGapPattern}
          aria-label={`Gap trainer: ${GAP_LABEL[gapPattern]}`}
          data-testid="gap-trainer-button"
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
            gapPattern === 0
              ? 'border-stone-800/80 bg-stone-900/50 text-stone-400 hover:border-amber-400/35 hover:text-stone-200'
              : isGapActive
                ? 'border-amber-400/60 bg-amber-400/20 text-amber-200'
                : 'border-amber-400/35 bg-amber-400/10 text-amber-300 hover:border-amber-400/55'
          )}
        >
          <span>Gap</span>
          <span className="font-semibold tabular-nums">
            {gapPattern === 0 ? 'Off' : isGapActive ? `${GAP_LABEL[gapPattern]} · Silencio` : GAP_LABEL[gapPattern]}
          </span>
        </Button>
      </div>
    </div>
  );
}
