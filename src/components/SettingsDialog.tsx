import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Button } from '@ui-sdk/react/button';
import {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  DrawerTrigger,
} from '@ui-sdk/react/drawer';
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from '@ui-sdk/react/slider';
import { Switch, SwitchThumb } from '@ui-sdk/react/switch';
import { Toggle, ToggleGroup } from '@ui-sdk/react/toggle';
import { Bell, Check, Database, Download, LayoutGrid, Music, Palette, Settings, Sparkles, Type, Upload, User, Volume2, X } from 'lucide-react';
import Magnet from '@/components/Magnet';
import { CARD_GAP_PX, MAX_CARD_GAP_PX, MIN_CARD_GAP_PX } from '@/lib/layout';
import {
  DEFAULT_METRONOME_SOUND,
  DEFAULT_METRONOME_VOLUME,
  METRONOME_SOUNDS,
  type MetronomeSound,
} from '@/lib/metronomeAudio';
import { InvalidPracticeBackupError } from '@/lib/practiceDb';
import {
  DEFAULT_FONT_SCALE,
  MAX_FONT_SCALE,
  MIN_FONT_SCALE,
  PARTICLES_MODE_OPTIONS,
  THEME_OPTIONS,
  type AppTheme,
  type ParticlesMode,
} from '@/lib/visualEffects';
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
  appTheme?: AppTheme;
  onChangeAppTheme?: (theme: AppTheme) => void;
  fontScale?: number;
  onChangeFontScale?: (scale: number) => void;
  onExportDb?: () => Promise<void>;
  onImportDb?: (raw: string) => Promise<number>;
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
  appTheme = 'studio',
  onChangeAppTheme,
  fontScale = DEFAULT_FONT_SCALE,
  onChangeFontScale,
  onExportDb,
  onImportDb,
}: SettingsDialogProps) {
  const [open, setOpen] = useState(false);
  const [draftName, setDraftName] = useState(activeUser);
  const [dbBusy, setDbBusy] = useState(false);
  const [dbNotice, setDbNotice] = useState<{ text: string; isError?: boolean } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleExportDbClick = async () => {
    if (!onExportDb) return;
    setDbBusy(true);
    try {
      await onExportDb();
      setDbNotice({ text: 'Base de datos descargada.' });
    } catch {
      setDbNotice({ text: 'No se pudo descargar la base de datos.', isError: true });
    } finally {
      setDbBusy(false);
    }
  };

  const handleImportFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !onImportDb) return;

    setDbBusy(true);
    try {
      const raw = await file.text();
      const inserted = await onImportDb(raw);
      setDbNotice({
        text:
          inserted === 0
            ? 'Sin sesiones nuevas (ya estaban cargadas).'
            : `Importadas ${inserted} sesión${inserted === 1 ? '' : 'es'} nueva${inserted === 1 ? '' : 's'}.`,
      });
    } catch (error) {
      setDbNotice({
        text:
          error instanceof InvalidPracticeBackupError
            ? 'Archivo inválido. Usa un respaldo exportado aquí.'
            : 'No se pudo guardar en la base de datos local.',
        isError: true,
      });
    } finally {
      setDbBusy(false);
    }
  };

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
    <Drawer side="left" open={open} onOpenChange={(nextOpen) => setOpen(nextOpen)}>
      <Magnet
        padding={56}
        magnetStrength={3}
        tilt={11}
        scale={1.06}
      >
        <DrawerTrigger
          aria-label="Configuración"
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-amber-200/15 bg-stone-900/80 px-4 py-2 text-xs font-medium text-stone-200 shadow-lg backdrop-blur-md transition-colors hover:border-amber-400/35 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
        >
          <Settings className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
          <span data-testid="active-user-label" className="max-w-[120px] truncate">
            {activeUser}
          </span>
        </DrawerTrigger>
      </Magnet>

      <DrawerBackdrop className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs" />

      <DrawerContent className="flex h-dvh w-[calc(100vw-2rem)] max-w-2xl flex-col overflow-hidden border-r border-amber-200/15 bg-[#191613]/95 text-stone-100 shadow-2xl backdrop-blur-md focus-visible:outline-none">
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-stone-800/80 p-5 pb-4">
          <div>
            <DrawerTitle className="text-base font-semibold text-stone-100">
              Configuración
            </DrawerTitle>
            <DrawerDescription className="mt-1 text-xs text-stone-400">
              Elige o crea un nombre de usuario para guardar tu historial de práctica por separado.
            </DrawerDescription>
          </div>
          <DrawerClose
            aria-label="Cerrar configuración"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-stone-400 transition-colors hover:bg-stone-800 hover:text-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </DrawerClose>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="min-h-0 flex-1 overflow-y-auto p-5"
        >
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 sm:gap-5">
            {/* Columna 1: Perfil y Datos */}
            <div className="space-y-5">
              <div className="space-y-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-300/80">
                  Perfil
                </p>
                <div>
                  <label
                    htmlFor="settings-username"
                    className="mb-1.5 block text-xs font-medium text-stone-300"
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
                      className="h-10 flex-1 min-w-0 rounded-xl border border-stone-700 bg-stone-900/90 px-3 text-sm text-stone-100 placeholder:text-stone-500 focus:border-amber-400/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/40"
                    />
                    <Button
                      type="submit"
                      className="h-10 shrink-0 rounded-xl bg-amber-400 px-3.5 text-xs font-semibold text-stone-950 transition-colors hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                    >
                      Guardar
                    </Button>
                  </div>
                </div>

                {users.length > 0 && (
                  <div>
                    <p className="mb-2 text-xs font-medium text-stone-400">
                      Usuarios guardados
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {users.map((user) => {
                        const isActive = user === activeUser;
                        return (
                          <Button
                            key={user}
                            type="button"
                            onClick={() => void handlePickUser(user)}
                            className={cn(
                              'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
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
              </div>

              {(onExportDb || onImportDb) && (
                <div className="space-y-3 border-t border-stone-800/80 pt-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-300/80">
                    Datos y respaldo
                  </p>
                  <div className="flex items-center gap-2">
                    <Database className="h-4 w-4 text-amber-300" aria-hidden="true" />
                    <p className="text-xs font-medium text-stone-200">Base de datos local</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {onExportDb && (
                      <Button
                        type="button"
                        onClick={() => void handleExportDbClick()}
                        disabled={dbBusy}
                        aria-label="Descargar respaldo de base de datos"
                        className="flex h-10 flex-1 min-w-[110px] items-center justify-center gap-1.5 rounded-xl border border-stone-700/80 bg-stone-950/60 px-3 text-xs font-medium text-stone-200 transition-colors hover:border-amber-400/35 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 disabled:opacity-40"
                      >
                        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        Descargar DB
                      </Button>
                    )}
                    {onImportDb && (
                      <>
                        <Button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={dbBusy}
                          aria-label="Cargar respaldo de base de datos"
                          className="flex h-10 flex-1 min-w-[110px] items-center justify-center gap-1.5 rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 text-xs font-medium text-amber-300 transition-colors hover:bg-amber-400/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 disabled:opacity-40"
                        >
                          <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          Cargar DB
                        </Button>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept=".json,application/json"
                          onChange={(e) => void handleImportFileChange(e)}
                          aria-label="Seleccionar archivo de respaldo en configuración"
                          className="hidden"
                        />
                      </>
                    )}
                  </div>
                  {dbNotice && (
                    <p
                      className={cn(
                        'text-[11px]',
                        dbNotice.isError ? 'text-red-400' : 'text-amber-300/90'
                      )}
                    >
                      {dbNotice.text}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Columna 2: Audio y Apariencia */}
            <div className="space-y-5 border-t border-stone-800/80 pt-5 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-5">
              {(onChangeMetronomeSound || onChangeMetronomeVolume || onTogglePomodoroSound) && (
                <div className="space-y-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-300/80">
                    Audio
                  </p>

                  {onChangeMetronomeSound && (
                    <div className="space-y-2">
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
                        className="grid grid-cols-3 gap-1.5"
                      >
                        {METRONOME_SOUNDS.map((item) => (
                          <Toggle
                            key={item.id}
                            value={item.id}
                            className={cn(
                              'rounded-xl border px-2 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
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
                    <div className="space-y-2">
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

                  {onTogglePomodoroSound && (
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Bell className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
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
                </div>
              )}

              {(onChangeAppTheme || onChangeFontScale || onChangeCardGap || onChangeParticlesMode || onToggleBorderGlow) && (
                <div className="space-y-4 border-t border-stone-800/80 pt-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-300/80">
                    Apariencia
                  </p>

                  {onChangeFontScale && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Type className="h-4 w-4 text-amber-300" aria-hidden="true" />
                          <p className="text-xs font-medium text-stone-200">Tamaño de fuente</p>
                        </div>
                        <span
                          data-testid="font-scale-value"
                          className="text-xs font-semibold tabular-nums text-amber-300"
                        >
                          {fontScale}%
                        </span>
                      </div>
                      <Slider
                        min={MIN_FONT_SCALE}
                        max={MAX_FONT_SCALE}
                        step={5}
                        value={fontScale}
                        onValueChange={(next) => {
                          const val = Array.isArray(next) ? next[0] : next;
                          onChangeFontScale(val);
                        }}
                      >
                        <SliderControl className="relative flex h-7 w-full touch-none items-center select-none">
                          <SliderTrack className="relative h-2 w-full rounded-full bg-stone-800">
                            <SliderIndicator className="h-full rounded-full bg-amber-400" />
                            <SliderThumb
                              aria-label="Tamaño de fuente en porcentaje"
                              className="block h-5 w-5 -translate-x-1/2 rounded-full border-2 border-amber-300 bg-stone-950 shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                            />
                          </SliderTrack>
                        </SliderControl>
                      </Slider>
                    </div>
                  )}

                  {onChangeAppTheme && (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <Palette className="h-4 w-4 text-amber-300" aria-hidden="true" />
                        <p className="text-xs font-medium text-stone-200">Tema</p>
                      </div>
                      <ToggleGroup
                        aria-label="Tema visual de la aplicación"
                        value={[appTheme]}
                        onValueChange={(values) => {
                          const next = values[0] as AppTheme | undefined;
                          if (next === 'studio' || next === 'jazz') {
                            onChangeAppTheme(next);
                          }
                        }}
                        deselectable={false}
                        className="grid grid-cols-2 gap-1.5"
                      >
                        {THEME_OPTIONS.map((item) => (
                          <Toggle
                            key={item.id}
                            value={item.id}
                            className={cn(
                              'rounded-xl border px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                              'border-stone-800 bg-stone-900/60 text-stone-300 hover:border-amber-400/30 hover:text-stone-100',
                              'data-[pressed]:border-amber-400/50 data-[pressed]:bg-amber-400/15 data-[pressed]:text-amber-200'
                            )}
                          >
                            <span className="block text-xs font-semibold">{item.label}</span>
                            <span className="block text-[10px] text-stone-400">{item.hint}</span>
                          </Toggle>
                        ))}
                      </ToggleGroup>
                    </div>
                  )}

                  {onChangeCardGap && (
                    <div className="space-y-2">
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

                  {onChangeParticlesMode && (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <Sparkles className="h-4 w-4 text-amber-300" aria-hidden="true" />
                        <p className="text-xs font-medium text-stone-200">Partículas de fondo</p>
                      </div>
                      <ToggleGroup
                        aria-label="Densidad de partículas de fondo"
                        value={[particlesMode]}
                        onValueChange={(values) => {
                          const next = values[0] as ParticlesMode | undefined;
                          if (next) onChangeParticlesMode(next);
                        }}
                        deselectable={false}
                        className="grid grid-cols-3 gap-1.5"
                      >
                        {PARTICLES_MODE_OPTIONS.map((item) => (
                          <Toggle
                            key={item.id}
                            value={item.id}
                            className={cn(
                              'rounded-xl border px-2 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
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
                    <div className="flex items-center justify-between gap-3">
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
            </div>
          </div>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
