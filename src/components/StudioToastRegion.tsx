import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastRegion,
  ToastTitle,
} from '@ui-sdk/react/toast';
import {
  CircleCheck,
  Info,
  LoaderCircle,
  OctagonX,
  TriangleAlert,
  X,
} from 'lucide-react';

export function StudioToastRegion() {
  return (
    <ToastRegion
      side="bottom"
      align="end"
      maxVisible={3}
      className="pointer-events-none fixed bottom-20 right-4 left-auto top-auto z-[80] flex w-[min(24rem,calc(100vw-2rem))] flex-col items-end gap-2"
    >
      {() => (
        <Toast className="pointer-events-auto flex w-full items-start gap-3 rounded-2xl border border-stone-700/80 bg-[#191613]/95 px-4 py-3 text-stone-100 shadow-2xl backdrop-blur-md transition-all data-[type=warning]:border-amber-400/40 data-[type=error]:border-red-400/40 data-[type=success]:border-emerald-400/40">
          <span className="mt-0.5 shrink-0">
            <CircleCheck
              data-show="success"
              className="h-4 w-4 text-emerald-300"
              aria-hidden="true"
            />
            <Info
              data-show="info"
              className="h-4 w-4 text-sky-300"
              aria-hidden="true"
            />
            <TriangleAlert
              data-show="warning"
              className="h-4 w-4 text-amber-300"
              aria-hidden="true"
            />
            <OctagonX
              data-show="error"
              className="h-4 w-4 text-red-300"
              aria-hidden="true"
            />
            <LoaderCircle
              data-show="loading"
              className="h-4 w-4 animate-spin text-amber-300"
              aria-hidden="true"
            />
          </span>
          <div className="min-w-0 flex-1">
            <ToastTitle className="text-xs font-semibold text-stone-100" />
            <ToastDescription className="mt-0.5 text-[11px] leading-relaxed text-stone-300" />
          </div>
          <ToastClose
            aria-label="Cerrar notificación"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-stone-400 transition-colors hover:bg-stone-800 hover:text-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </ToastClose>
        </Toast>
      )}
    </ToastRegion>
  );
}
