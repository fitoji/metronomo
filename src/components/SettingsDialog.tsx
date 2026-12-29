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
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from '@ui-sdk/react/slider';
import { Switch, SwitchThumb } from '@ui-sdk/react/switch';
import { Toggle, ToggleGroup } from '@ui-sdk/react/toggle';
import { Bell, Check, LayoutGrid, Music, Settings, Sparkles, User, Volume2, X } from 'lucide-react';
import Magnet from '@/components/Magnet';
import { CARD_GAP_PX, MAX_CARD_GAP_PX, MIN_CARD_GAP_PX } from '@/lib/layout';
import {
  DEFAULT_METRONOME_SOUND,
  DEFAULT_METRONOME_VOLUME,
  METRONOME_SOUNDS,
  type MetronomeSound,
} from '@/lib/metronomeAudio';
import { PARTICLES_MODE_OPTIONS, type ParticlesMode } from '@/lib/visualEffects';
import { cn } from '@/lib/utils';

export interface SettingsDialogProps {
  activeUser: string;
  users: string[];
  onSelectUser: (name: string) => void | Promise<void>;
  pomodoroSoundEnabled?: boolean;
  onTogglePomodoroSound?: (enabled: boolean) => void;
  metronomeSound?: MetronomeSound;
  onChangeMetronomeSound?: (sound: MetronomeSound) => void;
  metronomeVolume?: number;
  onChangeMetronomeVolume?: (volume: number) => void;
  cardGap?: number;
  onChangeCardGap?: (gap: number) => void;
  particlesMode?: ParticlesMode;
  onChangeParticlesMode?: (mode: ParticlesMode) => void;
  borderGlowEnabled?: boolean;
  onToggleBorderGlow?: (enabled: boolean) => void;
}

export function SettingsDialog({
  activeUser,
  users,
  onSelectUser,
  pomodoroSoundEnabled = true,
  onTogglePomodoroSound,
  metronomeSound = DEFAULT_METRONOME_SOUND,
  onChangeMetronomeSound,
  metronomeVolume = DEFAULT_METRONOME_VOLUME,
  onChangeMetronomeVolume,
  cardGap = CARD_GAP_PX,
  onChangeCardGap,
  particlesMode = 'normal',
  onChangeParticlesMode,
  borderGlowEnabled = true,
  onToggleBorderGlow,
}: SettingsDialogProps) {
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

      <DialogContent className="fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-amber-200/15 bg-[#191613] p-6 text-stone-100 shadow-2xl">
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

          {onChangeMetronomeSound && (
            <div className="space-y-2 border-t border-stone-800/80 pt-4">
              <div className="flex items-center gap-2">
                <Music className="h-4 w-4 text-amber-300" aria-hidden="true" />
                <p className="text-xs font-medium text-stone-200">Timbre del metrónomo</p>
              </div>
              <ToggleGroup
                aria-label="Timbre del metrónomo"
                value={[metronomeSound]}
                onValueChange={(values) => {
                  const next = values[0] as MetronomeSound | undefined;
                  if (next) onChangeMetronomeSound(next);
                }}
                deselectable={false}
                className="grid grid-cols-3 gap-2"
              >
                {METRONOME_SOUNDS.map((item) => (
                  <Toggle
                    key={item.id}
                    value={item.id}
                    className={cn(
                      'rounded-xl border px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                      'border-stone-800 bg-stone-900/60 text-stone-300 hover:border-amber-400/30 hover:text-stone-100',
                      'data-[pressed]:border-amber-400/50 data-[pressed]:bg-amber-400/15 data-[pressed]:text-amber-200'
                    )}
                  >
                    {item.label}
                  </Toggle>
                ))}
              </ToggleGroup>
            </div>
          )}

          {onChangeMetronomeVolume && (
            <div className="space-y-2 border-t border-stone-800/80 pt-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Volume2 className="h-4 w-4 text-amber-300" aria-hidden="true" />
                  <p className="text-xs font-medium text-stone-200">Volumen del metrónomo</p>
                </div>
                <span
                  data-testid="metronome-volume-value"
                  className="text-xs font-semibold tabular-nums text-amber-300"
                >
                  {Math.round(metronomeVolume * 100)}%
                </span>
              </div>
              <Slider
                min={0}
                max={100}
                step={5}
                value={Math.round(metronomeVolume * 100)}
                onValueChange={(next) => {
                  const pct = Array.isArray(next) ? next[0] : next;
                  onChangeMetronomeVolume(Math.min(1, Math.max(0, pct / 100)));
                }}
              >
                <SliderControl className="relative flex h-7 w-full touch-none items-center select-none">
                  <SliderTrack className="relative h-2 w-full rounded-full bg-stone-800">
                    <SliderIndicator className="h-full rounded-full bg-amber-400" />
                    <SliderThumb
                      aria-label="Volumen del metrónomo"
                      className="block h-5 w-5 -translate-x-1/2 rounded-full border-2 border-amber-300 bg-stone-950 shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                    />
                  </SliderTrack>
                </SliderControl>
              </Slider>
            </div>
          )}

          {onChangeCardGap && (
            <div className="space-y-2 border-t border-stone-800/80 pt-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <LayoutGrid className="h-4 w-4 text-amber-300" aria-hidden="true" />
                  <p className="text-xs font-medium text-stone-200">
                    Separación mínima entre cards
                  </p>
                </div>
                <span
                  data-testid="card-gap-value"
                  className="text-xs font-semibold tabular-nums text-amber-300"
                >
                  {cardGap} px
                </span>
              </div>
              <Slider
                min={MIN_CARD_GAP_PX}
                max={MAX_CARD_GAP_PX}
                step={2}
                value={cardGap}
                onValueChange={(next) => {
                  const val = Array.isArray(next) ? next[0] : next;
                  onChangeCardGap(val);
                }}
              >
                <SliderControl className="relative flex h-7 w-full touch-none items-center select-none">
                  <SliderTrack className="relative h-2 w-full rounded-full bg-stone-800">
                    <SliderIndicator className="h-full rounded-full bg-amber-400" />
                    <SliderThumb
                      aria-label="Separación mínima entre cards"
                      className="block h-5 w-5 -translate-x-1/2 rounded-full border-2 border-amber-300 bg-stone-950 shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                    />
                  </SliderTrack>
                </SliderControl>
              </Slider>
            </div>
          )}

          {onTogglePomodoroSound && (
            <div className="flex items-center justify-between gap-4 border-t border-stone-800/80 pt-4">
              <div className="flex items-center gap-2.5">
                <Bell className="h-4 w-4 text-amber-300" aria-hidden="true" />
                <div>
                  <p className="text-xs font-medium text-stone-200">
                    Sonido al finalizar pomodoro
                  </p>
                  <p className="text-[11px] text-stone-400">
                    Tono suave al completar el bloque
                  </p>
                </div>
              </div>
              <Switch
                aria-label="Sonido al finalizar pomodoro"
                checked={pomodoroSoundEnabled}
                onCheckedChange={(checked) => onTogglePomodoroSound(checked)}
                className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-stone-700 bg-stone-800 p-0.5 transition-colors data-[checked]:border-amber-400/50 data-[checked]:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              >
                <SwitchThumb className="block h-4.5 w-4.5 rounded-full bg-stone-200 shadow transition-transform data-[checked]:translate-x-5 data-[checked]:bg-stone-950" />
              </Switch>
            </div>
          )}

          {(onChangeParticlesMode || onToggleBorderGlow) && (
            <div className="space-y-3 border-t border-stone-800/80 pt-4">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-amber-300" aria-hidden="true" />
                <p className="text-xs font-medium text-stone-200">Efectos visuales</p>
              </div>

              {onChangeParticlesMode && (
                <div className="space-y-1.5">
                  <p className="text-[11px] text-stone-400">Partículas de fondo</p>
                  <ToggleGroup
                    aria-label="Densidad de partículas de fondo"
                    value={[particlesMode]}
                    onValueChange={(values) => {
                      const next = values[0] as ParticlesMode | undefined;
                      if (next) onChangeParticlesMode(next);
                    }}
                    deselectable={false}
                    className="grid grid-cols-3 gap-2"
                  >
                    {PARTICLES_MODE_OPTIONS.map((item) => (
                      <Toggle
                        key={item.id}
                        value={item.id}
                        className={cn(
                          'rounded-xl border px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                          'border-stone-800 bg-stone-900/60 text-stone-300 hover:border-amber-400/30 hover:text-stone-100',
                          'data-[pressed]:border-amber-400/50 data-[pressed]:bg-amber-400/15 data-[pressed]:text-amber-200'
                        )}
                      >
                        {item.label}
                      </Toggle>
                    ))}
                  </ToggleGroup>
                </div>
              )}

              {onToggleBorderGlow && (
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium text-stone-200">
                      Resplandor de bordes
                    </p>
                    <p className="text-[11px] text-stone-400">
                      Borde luminoso reactivo en tarjetas
                    </p>
                  </div>
                  <Switch
                    aria-label="Resplandor de bordes"
                    checked={borderGlowEnabled}
                    onCheckedChange={(checked) => onToggleBorderGlow(checked)}
                    className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-stone-700 bg-stone-800 p-0.5 transition-colors data-[checked]:border-amber-400/50 data-[checked]:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                  >
                    <SwitchThumb className="block h-4.5 w-4.5 rounded-full bg-stone-200 shadow transition-transform data-[checked]:translate-x-5 data-[checked]:bg-stone-950" />
                  </Switch>
                </div>
              )}
            </div>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}
