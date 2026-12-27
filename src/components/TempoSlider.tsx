import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from '@ui-sdk/react/slider';
import { MÄLZEL_SCALE } from '@/lib/tempo';

const formatScaleValue = (index: number) => `${MÄLZEL_SCALE[index] ?? index} BPM`;

type TempoSliderProps = {
  index: number;
  onIndexChange: (index: number) => void;
  disabled?: boolean;
};

function TempoSlider({ index, onIndexChange, disabled = false }: TempoSliderProps) {
  return (
    <Slider
      value={index}
      onValueChange={(next) => onIndexChange(next)}
      min={0}
      max={MÄLZEL_SCALE.length - 1}
      step={1}
      format={formatScaleValue}
      disabled={disabled}
      className="flex-1 min-w-0"
    >
      <SliderControl className="flex h-11 items-center cursor-pointer data-[disabled]:cursor-not-allowed">
        <SliderTrack className="relative h-1.5 w-full rounded-full bg-neutral-800 data-[disabled]:opacity-30">
          <SliderIndicator className="rounded-full bg-amber-400" />
          <SliderThumb
            aria-label="Tempo en BPM"
            className="h-5 w-5 rounded-full border-2 border-amber-400 bg-neutral-900 shadow-[0_0_12px_rgba(251,191,36,0.35)] cursor-grab transition-transform data-[dragging]:scale-110 data-[dragging]:cursor-grabbing data-[disabled]:opacity-30 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-amber-400/60 has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-neutral-900"
          />
        </SliderTrack>
      </SliderControl>
    </Slider>
  );
}

export { TempoSlider };
