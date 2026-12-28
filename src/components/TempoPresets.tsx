import { Button } from '@ui-sdk/react/button';
import { Toggle, ToggleGroup } from '@ui-sdk/react/toggle';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { PRESETS, type TempoPreset } from '@/lib/tempo';
import { cn } from '@/lib/utils';

type TempoPresetsProps = {
  activeLabel: string | null;
  onSelect: (preset: TempoPreset) => void;
  disabled?: boolean;
  minimized?: boolean;
  onToggleMinimize?: () => void;
};

function TempoPresets({
  activeLabel,
  onSelect,
  disabled = false,
  minimized = false,
  onToggleMinimize,
}: TempoPresetsProps) {
  return (
    <div data-testid="tempo-presets-section" data-minimized={minimized ? 'true' : undefined} className="mt-4">
      {onToggleMinimize && (
        <div className="flex items-center justify-between px-1 mb-2">
          <span className="text-[11px] font-medium text-stone-400">
            Tempos{minimized && activeLabel ? ` · ${activeLabel}` : ''}
          </span>
          <Button
            type="button"
            onClick={onToggleMinimize}
            aria-label={minimized ? 'Expandir tempos' : 'Minimizar tempos'}
            aria-pressed={minimized}
            data-testid="minimize-tempo-presets"
            className="inline-flex h-6 items-center gap-1 rounded-lg px-2 text-[11px] text-stone-400 transition-colors hover:bg-stone-800/80 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
          >
            {minimized ? (
              <>
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                Mostrar
              </>
            ) : (
              <>
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                Ocultar
              </>
            )}
          </Button>
        </div>
      )}

      {!minimized && (
        <ToggleGroup
          aria-label="Tempos de práctica"
          value={activeLabel ? [activeLabel] : []}
          onValueChange={(values) => {
            const preset = PRESETS.find((item) => item.label === values[0]);
            if (preset) onSelect(preset);
          }}
          deselectable={false}
          disabled={disabled}
          className="grid grid-cols-3 gap-2"
        >
          {PRESETS.map((preset) => (
            <Toggle
              key={preset.label}
              value={preset.label}
              className={cn(
                'py-3 px-2 rounded-xl border text-center transition-colors data-[disabled]:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                'border-stone-800 bg-stone-900/40 hover:border-amber-400/30 hover:bg-stone-900/80',
                'data-[pressed]:border-amber-400/50 data-[pressed]:bg-amber-400/15',
                'data-[disabled]:opacity-40'
              )}
            >
              <span className="block text-xs text-stone-400">{preset.label}</span>{' '}
              <span className="block text-sm font-medium text-stone-100">{preset.bpm} BPM</span>
            </Toggle>
          ))}
        </ToggleGroup>
      )}
    </div>
  );
}

export { TempoPresets };
