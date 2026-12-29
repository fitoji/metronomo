import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface StudioSelectOption {
  value: string;
  label: string;
}

export interface StudioSelectProps {
  value: string;
  onValueChange: (value: string) => void;
  options: readonly StudioSelectOption[];
  ariaLabel: string;
  placeholder?: string;
  className?: string;
}

export function StudioSelect({
  value,
  onValueChange,
  options,
  ariaLabel,
  placeholder = 'Seleccionar...',
  className,
}: StudioSelectProps) {
  return (
    <Select
      value={value || null}
      items={options.map((opt) => ({ value: opt.value, label: opt.label }))}
      placeholder={placeholder}
      onValueChange={(next) => {
        if (typeof next === 'string') onValueChange(next);
      }}
    >
      <SelectTrigger
        aria-label={ariaLabel}
        className={cn(
          'inline-flex min-h-8 w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-stone-700/80 bg-stone-900/90 px-2.5 py-1 text-[11px] text-stone-100 transition-colors hover:border-amber-400/35 focus:border-amber-400/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/40',
          className
        )}
      >
        <SelectValue className="truncate" />
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-stone-400" aria-hidden="true" />
      </SelectTrigger>

      <SelectContent
        sideOffset={6}
        className="z-50 max-h-60 min-w-[var(--anchor-width)] overflow-y-auto rounded-xl border border-stone-700/90 bg-[#191613] p-1 text-stone-100 shadow-2xl shadow-black/70"
      >
        {options.map((opt) => (
          <SelectItem
            key={opt.value}
            value={opt.value}
            className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[11px] text-stone-200 outline-none data-[highlighted]:bg-amber-400/15 data-[highlighted]:text-amber-200 data-[selected]:font-semibold"
          >
            <span className="truncate">{opt.label}</span>
            <SelectItemIndicator>
              <Check className="h-3 w-3 shrink-0 text-amber-300" aria-hidden="true" />
            </SelectItemIndicator>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
