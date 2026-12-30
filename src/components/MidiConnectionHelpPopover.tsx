import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from '@ui-sdk/react/popover';
import { HelpCircle, X } from 'lucide-react';

const FP30X_CONNECTION_TIPS = [
  {
    title: 'Usa FP-30X MIDI, no FP-30X Audio',
    detail:
      'El Bluetooth "FP-30X Audio" solo recibe audio hacia los altavoces del piano; no envía notas MIDI al ordenador.',
  },
  {
    title: 'Empareja BLE MIDI desde Estudio MIDI',
    detail:
      'En macOS no aparece en Ajustes del Sistema: abre Configuración de Audio MIDI → Ventana → Mostrar Estudio MIDI → icono Bluetooth → FP-30X MIDI.',
  },
  {
    title: 'Cable USB: puerto cuadrado USB-B',
    detail:
      'Conecta siempre al puerto "COMPUTER" (USB-B). El puerto USB-A rectangular solo sirve para memorias USB.',
  },
  {
    title: 'No necesitas drivers de Roland',
    detail:
      'CoreMIDI en macOS y Web MIDI ya reconocen el piano de forma nativa.',
  },
] as const;

export interface MidiConnectionHelpPopoverProps {
  side?: 'top' | 'bottom';
  compact?: boolean;
}

export function MidiConnectionHelpPopover({
  side = 'bottom',
  compact = false,
}: MidiConnectionHelpPopoverProps = {}) {
  return (
    <Popover>
      <PopoverTrigger
        aria-label="Ayuda para conectar el Roland FP-30X"
        title="Ayuda para conectar el Roland FP-30X"
        className={
          compact
            ? 'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-stone-800 bg-stone-900/80 text-stone-400 transition-colors hover:border-amber-400/40 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60'
            : 'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-stone-700/80 bg-stone-900/80 text-stone-400 transition-colors hover:border-amber-400/40 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60'
        }
      >
        <HelpCircle className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} aria-hidden="true" />
      </PopoverTrigger>

      <PopoverContent
        side={side}
        align={compact ? 'start' : 'end'}
        sideOffset={8}
        className="z-50 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-amber-200/15 bg-[#191613] p-5 text-stone-100 shadow-2xl focus-visible:outline-none"
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <PopoverTitle className="text-sm font-semibold text-stone-100">
              Conectar Roland FP-30X
            </PopoverTitle>
            <PopoverDescription className="mt-0.5 text-[11px] text-stone-400">
              Soluciones rápidas en macOS (Bluetooth o USB)
            </PopoverDescription>
          </div>
          <PopoverClose
            aria-label="Cerrar ayuda de conexión MIDI"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-stone-400 transition-colors hover:bg-stone-800 hover:text-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </PopoverClose>
        </div>

        <ul className="space-y-3">
          {FP30X_CONNECTION_TIPS.map((tip) => (
            <li key={tip.title} className="space-y-0.5 text-xs">
              <p className="font-medium text-amber-200">{tip.title}</p>
              <p className="leading-relaxed text-stone-300">{tip.detail}</p>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
