import type { ReactElement } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@ui-sdk/react/tooltip';

export interface StudioTooltipProps {
  label: string;
  side?: 'top' | 'bottom' | 'left' | 'right';
  children: ReactElement;
}

export function StudioTooltip({
  label,
  side = 'top',
  children,
}: StudioTooltipProps) {
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent
        side={side}
        sideOffset={6}
        className="z-50 rounded-lg border border-stone-700/90 bg-stone-950/95 px-2.5 py-1 text-[11px] font-medium text-stone-100 shadow-xl backdrop-blur-md"
      >
        {label}
      </TooltipContent>
    </Tooltip>
  );
}
