import { Button } from '@ui-sdk/react/button';
import { Toggle, ToggleGroup } from '@ui-sdk/react/toggle';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PRESETS, type TempoPreset } from '@/lib/tempo';
import { cn } from '@/lib/utils';

type TempoPresetsProps = {
  activeLabel: string | null;
  onSelect: (preset: TempoPreset) => void;
  disabled?: boolean;
  minimized?: boolean;
  onToggleMinimize?: () => void;
  variant?: 'studio' | 'floating';
};

function TempoPresets({
  activeLabel,
  onSelect,
  disabled = false,
  minimized = false,
  onToggleMinimize,
  variant = 'floating',
}: TempoPresetsProps) {
  const isStudio = variant === 'studio';

  return (
    <div
      data-testid="tempo-presets-section"
      data-minimized={minimized ? 'true' : undefined}
      className={cn(
        'flex items-stretch',
        isStudio
          ? 'h-full shrink-0 border-l border-stone-800/70 bg-stone-950/30'
          : 'mt-3 justify-end lg:mt-0 lg:absolute lg:left-[calc(100%+8px)] lg:top-0 lg:z-20'
      )}
    >
      {onToggleMinimize && (
        <Button
          type="button"
          onClick={onToggleMinimize}
          aria-label={minimized ? 'Expandir tempos' : 'Minimizar tempos'}
          aria-pressed={minimized}
          data-testid="minimize-tempo-presets"
          title={minimized ? 'Mostrar tempos predeterminados' : 'Ocultar tempos predeterminados'}
          className={cn(
            'flex shrink-0 flex-col items-center justify-center gap-1.5 transition-colors hover:bg-stone-800/70 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
            isStudio
              ? 'w-7 px-1 py-2 text-stone-400'
              : cn(
                  'min-h-10 rounded-xl border border-stone-800/90 bg-[#191613]/95 px-1.5 py-3 text-stone-400 shadow-lg backdrop-blur-md',
                  !minimized && 'lg:rounded-r-none lg:border-r-0'
                )
          )}
        >
          {minimized ? (
            <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <ChevronLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          <span
            style={{ writingMode: 'vertical-rl' }}
            className="rotate-180 text-[10px] font-medium tracking-wide select-none"
          >
            {minimized && activeLabel ? activeLabel : 'Tempos'}
          </span>
        </Button>
      )}

      {!minimized && (
        <div
          className={cn(
            'flex flex-col justify-center',
            isStudio
              ? 'w-28 p-2'
              : 'w-32 rounded-2xl border border-stone-800/90 bg-[#191613]/95 p-2 shadow-2xl backdrop-blur-md lg:rounded-l-none'
          )}
        >
          <ToggleGroup
            aria-label="Tempos de práctica"
            value={activeLabel ? [activeLabel] : []}
            onValueChange={(values) => {
              const preset = PRESETS.find((item) => item.label === values[0]);
              if (preset) onSelect(preset);
            }}
            deselectable={false}
            disabled={disabled}
            className="flex flex-col gap-1.5"
          >
            {PRESETS.map((preset) => (
              <Toggle
                key={preset.label}
                value={preset.label}
                className={cn(
                  'rounded-xl border px-2 py-1.5 text-left transition-colors data-[disabled]:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                  'border-stone-800/80 bg-stone-900/50 hover:border-amber-400/35 hover:bg-stone-900/90',
                  'data-[pressed]:border-amber-400/50 data-[pressed]:bg-amber-400/15',
                  'data-[disabled]:opacity-40'
                )}
              >
                <span className="block text-[10px] leading-tight text-stone-400">
                  {preset.label}
                </span>{' '}
                <span className="block text-xs font-semibold leading-tight text-stone-100 tabular-nums">
                  {preset.bpm} BPM
                </span>
              </Toggle>
            ))}
          </ToggleGroup>
        </div>
      )}
    </div>
  );
}

export { TempoPresets };
