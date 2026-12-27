import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@ui-sdk/react/button';
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@ui-sdk/react/dialog';
import { Check, Settings, User, X } from 'lucide-react';
import Magnet from '@/components/Magnet';
import { cn } from '@/lib/utils';

export interface SettingsDialogProps {
  activeUser: string;
  users: string[];
  onSelectUser: (name: string) => void | Promise<void>;
}

export function SettingsDialog({ activeUser, users, onSelectUser }: SettingsDialogProps) {
  const [open, setOpen] = useState(false);
  const [draftName, setDraftName] = useState(activeUser);

  useEffect(() => {
    if (open) {
      setDraftName(activeUser);
    }
  }, [activeUser, open]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    await onSelectUser(draftName);
    setOpen(false);
  };

  const handlePickUser = async (user: string) => {
    setDraftName(user);
    await onSelectUser(user);
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => setOpen(nextOpen)}>
      <Magnet
        padding={56}
        magnetStrength={3}
        tilt={11}
        scale={1.06}
      >
        <DialogTrigger
          aria-label="Configuración"
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-amber-200/15 bg-stone-900/80 px-4 py-2 text-xs font-medium text-stone-200 shadow-lg backdrop-blur-md transition-colors hover:border-amber-400/35 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
        >
          <Settings className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
          <span data-testid="active-user-label" className="max-w-[120px] truncate">
            {activeUser}
          </span>
        </DialogTrigger>
      </Magnet>

      <DialogBackdrop className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm" />

      <DialogContent className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-amber-200/15 bg-[#191613] p-6 text-stone-100 shadow-2xl">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <DialogTitle className="text-base font-semibold text-stone-100">
              Configuración
            </DialogTitle>
            <DialogDescription className="mt-1 text-xs text-stone-400">
              Elige o crea un nombre de usuario para guardar tu historial de práctica por separado.
            </DialogDescription>
          </div>
          <DialogClose
            aria-label="Cerrar configuración"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-stone-400 transition-colors hover:bg-stone-800 hover:text-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </DialogClose>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label
              htmlFor="settings-username"
              className="block text-xs font-medium text-stone-300 mb-1.5"
            >
              Nombre de usuario
            </label>
            <div className="flex items-center gap-2">
              <input
                id="settings-username"
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="Ej. Fito"
                autoComplete="off"
                className="h-11 flex-1 rounded-xl border border-stone-700 bg-stone-900/90 px-3 text-sm text-stone-100 placeholder:text-stone-500 focus:border-amber-400/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/40"
              />
              <Button
                type="submit"
                className="h-11 rounded-xl bg-amber-400 px-4 text-xs font-semibold text-stone-950 transition-colors hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              >
                Guardar
              </Button>
            </div>
          </div>

          {users.length > 0 && (
            <div>
              <p className="text-xs font-medium text-stone-400 mb-2">
                Usuarios guardados
              </p>
              <div className="flex flex-wrap gap-2">
                {users.map((user) => {
                  const isActive = user === activeUser;
                  return (
                    <Button
                      key={user}
                      type="button"
                      onClick={() => void handlePickUser(user)}
                      className={cn(
                        'inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                        isActive
                          ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                          : 'border-stone-700 bg-stone-900/70 text-stone-300 hover:border-amber-400/30 hover:text-stone-100'
                      )}
                    >
                      {isActive ? (
                        <Check className="h-3 w-3 text-amber-300" aria-hidden="true" />
                      ) : (
                        <User className="h-3 w-3 text-stone-400" aria-hidden="true" />
                      )}
                      {user}
                    </Button>
                  );
                })}
              </div>
            </div>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}
