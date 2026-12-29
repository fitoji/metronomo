import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from '@ui-sdk/react/popover';
import { Keyboard, X } from 'lucide-react';
import Magnet from '@/components/Magnet';

const SHORTCUTS = [
  { keys: ['Espacio'], action: 'Iniciar / detener metrónomo' },
  { keys: ['←', '→'], action: 'Bajar / subir tempo (detenido)' },
  { keys: ['T'], action: 'Tap tempo' },
  { keys: ['M'], action: 'Silenciar / activar sonido' },
  { keys: ['L'], action: 'Alternar Modo Estudio / Libre' },
  { keys: ['F'], action: 'Pantalla completa (desktop)' },
  { keys: ['Esc'], action: 'Cerrar sonido FP-30X / salir de fullscreen' },
] as const;

export interface ShortcutsPopoverProps {
  side?: 'top' | 'bottom';
}

export function ShortcutsPopover({ side = 'top' }: ShortcutsPopoverProps) {
  return (
    <Popover>
      <Magnet padding={56} magnetStrength={3} tilt={11} scale={1.06}>
        <PopoverTrigger
          aria-label="Atajos de teclado"
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-amber-200/15 bg-stone-900/80 px-4 py-2 text-xs font-medium text-stone-200 shadow-lg backdrop-blur-md transition-colors hover:border-amber-400/35 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
        >
          <Keyboard className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
          Atajos
        </PopoverTrigger>
      </Magnet>

      <PopoverContent
        side={side}
        align="end"
        sideOffset={10}
        className="z-50 w-80 rounded-2xl border border-amber-200/15 bg-[#191613] p-5 text-stone-100 shadow-2xl focus-visible:outline-none"
      >
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <PopoverTitle className="text-sm font-semibold text-stone-100">
              Atajos de teclado
            </PopoverTitle>
            <PopoverDescription className="mt-0.5 text-[11px] text-stone-400">
              Disponibles fuera de campos de texto
            </PopoverDescription>
          </div>
          <PopoverClose
            aria-label="Cerrar atajos"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-stone-400 transition-colors hover:bg-stone-800 hover:text-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </PopoverClose>
        </div>

        <ul className="space-y-2.5">
          {SHORTCUTS.map((item) => (
            <li
              key={item.action}
              className="flex items-center justify-between gap-3 text-xs"
            >
              <span className="text-stone-300">{item.action}</span>
              <span className="flex shrink-0 items-center gap-1">
                {item.keys.map((key) => (
                  <kbd
                    key={key}
                    className="rounded-md border border-stone-700 bg-stone-900 px-1.5 py-0.5 font-mono text-[11px] font-medium text-amber-300"
                  >
                    {key}
                  </kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
