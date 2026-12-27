import { Toggle, ToggleGroup } from '@ui-sdk/react/toggle';
import { PRESETS, type TempoPreset } from '@/lib/tempo';
import { cn } from '@/lib/utils';

type TempoPresetsProps = {
  activeLabel: string | null;
  onSelect: (preset: TempoPreset) => void;
  disabled?: boolean;
};

function TempoPresets({ activeLabel, onSelect, disabled = false }: TempoPresetsProps) {
  return (
    <ToggleGroup
      aria-label="Tempos de práctica"
      value={activeLabel ? [activeLabel] : []}
      onValueChange={(values) => {
        const preset = PRESETS.find((item) => item.label === values[0]);
        if (preset) onSelect(preset);
      }}
      deselectable={false}
      disabled={disabled}
      className="grid grid-cols-3 gap-2 mt-6"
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
  );
}

export { TempoPresets };
