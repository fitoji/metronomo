import { useId, type ReactNode } from 'react';
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from '@ui-sdk/react/slider';
import { Switch, SwitchThumb } from '@ui-sdk/react/switch';
import { cn } from '@/lib/utils';

export const settingsHeadingClass =
  'text-[11px] font-semibold uppercase tracking-wider text-amber-300/80';

export const settingsIconClass = 'h-4 w-4 shrink-0 text-amber-300/80';

export const settingsTileClass =
  'group flex min-h-10 items-center justify-center rounded-xl border px-2.5 py-2 text-xs font-medium transition-colors border-stone-800 bg-stone-900/60 text-stone-300 hover:border-amber-400/30 hover:text-stone-100 data-[pressed]:border-amber-400/50 data-[pressed]:bg-amber-400/15 data-[pressed]:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60';

const switchClass =
  'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-stone-700 bg-stone-800 p-0.5 transition-colors data-[checked]:border-amber-400/50 data-[checked]:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60';

const switchThumbClass =
  'block h-4.5 w-4.5 rounded-full bg-stone-200 shadow transition-transform data-[checked]:translate-x-5 data-[checked]:bg-stone-950';

const sliderThumbClass =
  'block h-5 w-5 -translate-x-1/2 rounded-full border-2 border-amber-300 bg-stone-950 shadow has-[:focus-visible]:outline-none has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-amber-400/60';

const labelClass = 'block text-[13px] font-medium leading-5 text-stone-200';

interface SettingsSectionProps {
  title: string;
  children: ReactNode;
  className?: string;
}

export function SettingsSection({ title, children, className }: SettingsSectionProps) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className={cn('space-y-4', className)}>
      <h3 id={headingId} className={settingsHeadingClass}>
        {title}
      </h3>
      {children}
    </section>
  );
}

interface SettingsFieldProps {
  label: string;
  icon?: ReactNode;
  description?: ReactNode;
  value?: ReactNode;
  hint?: ReactNode;
  htmlFor?: string;
  children?: ReactNode;
  className?: string;
}

export function SettingsField({
  label,
  icon,
  description,
  value,
  hint,
  htmlFor,
  children,
  className,
}: SettingsFieldProps) {
  return (
    <div className={cn('space-y-2', className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          {icon ? <span className="mt-0.5 inline-flex">{icon}</span> : null}
          <div className="min-w-0">
            {htmlFor ? (
              <label htmlFor={htmlFor} className={labelClass}>
                {label}
              </label>
            ) : (
              <p className={labelClass}>{label}</p>
            )}
            {description ? (
              <p className="mt-0.5 text-[11px] leading-4 text-stone-400">{description}</p>
            ) : null}
          </div>
        </div>
        {value !== undefined ? (
          <span className="shrink-0 text-xs font-semibold leading-5 tabular-nums text-amber-300">
            {value}
          </span>
        ) : null}
      </div>
      {children}
      {hint ? <p className="text-[11px] leading-4 text-stone-400">{hint}</p> : null}
    </div>
  );
}

interface SettingsSwitchRowProps {
  label: string;
  description?: ReactNode;
  icon?: ReactNode;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  ariaLabel?: string;
}

export function SettingsSwitchRow({
  label,
  description,
  icon,
  checked,
  onCheckedChange,
  ariaLabel,
}: SettingsSwitchRowProps) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-2.5">
        {icon ? <span className="mt-0.5 inline-flex">{icon}</span> : null}
        <div className="min-w-0">
          <p className={labelClass}>{label}</p>
          {description ? (
            <p className="mt-0.5 text-[11px] leading-4 text-stone-400">{description}</p>
          ) : null}
        </div>
      </div>
      <Switch
        aria-label={ariaLabel ?? label}
        checked={checked}
        onCheckedChange={onCheckedChange}
        className={switchClass}
      >
        <SwitchThumb className={switchThumbClass} />
      </Switch>
    </div>
  );
}

interface SettingsSliderProps {
  ariaLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
}

export function SettingsSlider({
  ariaLabel,
  min,
  max,
  step,
  value,
  onChange,
}: SettingsSliderProps) {
  return (
    <Slider
      min={min}
      max={max}
      step={step}
      value={value}
      onValueChange={(next) => {
        const current = Array.isArray(next) ? next[0] : next;
        if (typeof current === 'number') onChange(current);
      }}
    >
      <SliderControl className="relative flex h-7 w-full touch-none items-center select-none">
        <SliderTrack className="relative h-2 w-full rounded-full bg-stone-800">
          <SliderIndicator className="h-full rounded-full bg-amber-400" />
          <SliderThumb aria-label={ariaLabel} className={sliderThumbClass} />
        </SliderTrack>
      </SliderControl>
    </Slider>
  );
}
