import { Fragment, useEffect, useState, type FormEvent, type ReactNode } from 'react';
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
  Check,
  Database,
  Download,
  FolderOpen,
  Settings,
  Upload,
  User,
  UsersRound,
  X,
} from 'lucide-react';
import Magnet from '@/components/Magnet';
import { SettingsAppearanceSection } from '@/components/SettingsAppearanceSection';
import { SettingsAudioSection } from '@/components/SettingsAudioSection';
import { SettingsMidiSection } from '@/components/SettingsMidiSection';
import {
  SettingsField,
  SettingsSection,
  settingsIconClass,
} from '@/components/SettingsPrimitives';
import { useDatabaseBackup } from '@/hooks/useDatabaseBackup';
import { useMinWidth } from '@/hooks/useMinWidth';
import { CARD_GAP_PX } from '@/lib/layout';
import {
  DEFAULT_METRONOME_SOUND,
  DEFAULT_METRONOME_VOLUME,
  type MetronomeSound,
} from '@/lib/metronomeAudio';
import {
  DEFAULT_FONT_SCALE,
  type AppTheme,
  type ParticlesMode,
} from '@/lib/visualEffects';
import { getLocalDataDir, openLocalDataDir } from '@/platform';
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
  replaySeconds?: number;
  onChangeReplaySeconds?: (seconds: number) => void;
  cvThresholdPct?: number;
  onChangeCvThresholdPct?: (pct: number) => void;
  legatoTargetMs?: number;
  onChangeLegatoTargetMs?: (ms: number) => void;
}

const THREE_COLUMN_BREAKPOINT_PX = 1024;

const sectionStackClass =
  'space-y-5 [&>*+*]:border-t [&>*+*]:border-stone-800/80 [&>*+*]:pt-5';

type SettingsSectionKey = 'perfil' | 'datos' | 'audio' | 'apariencia' | 'midi';

/**
 * Column groupings keep the panels balanced in height for each column count.
 * Two columns follow the logical reading order; three columns pack the tall
 * "Apariencia" panel alone and pair the short panels with the medium ones.
 */
const columnGroupsByCount: Record<'two' | 'three', SettingsSectionKey[][]> = {
  two: [
    ['perfil', 'datos', 'audio'],
    ['apariencia', 'midi'],
  ],
  three: [
    ['perfil', 'audio'],
    ['datos', 'midi'],
    ['apariencia'],
  ],
};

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
  replaySeconds,
  onChangeReplaySeconds,
  cvThresholdPct,
  onChangeCvThresholdPct,
  legatoTargetMs,
  onChangeLegatoTargetMs,
}: SettingsDialogProps) {
  const [open, setOpen] = useState(false);
  const [draftName, setDraftName] = useState(activeUser);
  const [dataDir, setDataDir] = useState<string | null>(null);
  const [dataDirError, setDataDirError] = useState<string | null>(null);
  const [openingDataDir, setOpeningDataDir] = useState(false);
  const isThreeColumn = useMinWidth(THREE_COLUMN_BREAKPOINT_PX);
  const {
    fileInputRef,
    busy: dbBusy,
    notice: dbNotice,
    handleExport: handleExportDbClick,
    handleFileChange: handleImportFileChange,
  } = useDatabaseBackup({ onExportDb, onImportDb });

  useEffect(() => {
    if (open) {
      setDraftName(activeUser);
    }
  }, [activeUser, open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setDataDirError(null);
    void getLocalDataDir()
      .then((dir) => {
        if (!cancelled) {
          setDataDir(dir);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDataDir(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const handleOpenDataDir = async () => {
    setOpeningDataDir(true);
    setDataDirError(null);
    try {
      await openLocalDataDir();
    } catch (error) {
      setDataDirError(
        error instanceof Error ? error.message : 'No se pudo abrir la carpeta de datos.'
      );
    } finally {
      setOpeningDataDir(false);
    }
  };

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

  const hasDatos = Boolean(onExportDb || onImportDb || dataDir);
  const hasAudio = Boolean(
    onChangeMetronomeSound || onChangeMetronomeVolume || onTogglePomodoroSound
  );
  const hasApariencia = Boolean(
    onChangeAppTheme ||
      onChangeFontScale ||
      onChangeCardGap ||
      onChangeParticlesMode ||
      onToggleBorderGlow
  );
  const hasMidi = Boolean(onChangeReplaySeconds || onChangeCvThresholdPct || onChangeLegatoTargetMs);

  const sections: Record<SettingsSectionKey, ReactNode> = {
    perfil: (
      <SettingsSection title="Perfil">
        <SettingsField
          htmlFor="settings-username"
          icon={<User className={settingsIconClass} aria-hidden="true" />}
          label="Nombre de usuario"
        >
          <div className="flex items-center gap-2">
            <input
              id="settings-username"
              type="text"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder="Ej. Fito"
              autoComplete="off"
              className="h-10 min-w-0 flex-1 rounded-xl border border-stone-700 bg-stone-900/90 px-3 text-sm text-stone-100 placeholder:text-stone-400 focus:border-amber-400/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/40"
            />
            <Button
              type="submit"
              className="h-10 shrink-0 rounded-xl bg-amber-400 px-3.5 text-xs font-semibold text-stone-950 transition-colors hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            >
              Guardar
            </Button>
          </div>
        </SettingsField>

        {users.length > 0 && (
          <SettingsField
            icon={<UsersRound className={settingsIconClass} aria-hidden="true" />}
            label="Usuarios guardados"
          >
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
          </SettingsField>
        )}
      </SettingsSection>
    ),
    datos: hasDatos ? (
      <SettingsSection title="Datos y respaldo">
        {dataDir && (
          <SettingsField
            icon={<FolderOpen className={settingsIconClass} aria-hidden="true" />}
            label="Carpeta de datos"
          >
            <div className="space-y-2">
              <p
                title={dataDir}
                data-testid="data-dir-path"
                className="select-all break-all rounded-xl border border-stone-800 bg-stone-950/70 px-3 py-2 font-mono text-[11px] leading-relaxed text-stone-300"
              >
                {dataDir}
              </p>
              <p className="text-[11px] text-stone-400">
                Guarda <span className="font-mono text-stone-300">settings.json</span> y{' '}
                <span className="font-mono text-stone-300">metronomo-practice.db</span>.
              </p>
              <Button
                type="button"
                onClick={() => void handleOpenDataDir()}
                disabled={openingDataDir}
                aria-label="Abrir carpeta de datos"
                className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-stone-700/80 bg-stone-950/60 px-3 text-xs font-medium text-stone-200 transition-colors hover:border-amber-400/35 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 disabled:opacity-40"
              >
                <FolderOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Abrir carpeta
              </Button>
              {dataDirError && (
                <p className="text-[11px] text-red-400">{dataDirError}</p>
              )}
            </div>
          </SettingsField>
        )}
        {(onExportDb || onImportDb) && (
          <SettingsField
            icon={<Database className={settingsIconClass} aria-hidden="true" />}
            label="Base de datos local"
          >
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                {onExportDb && (
                  <Button
                    type="button"
                    onClick={() => void handleExportDbClick()}
                    disabled={dbBusy}
                    aria-label="Descargar respaldo de base de datos"
                    className="flex h-10 min-w-[110px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-stone-700/80 bg-stone-950/60 px-3 text-xs font-medium text-stone-200 transition-colors hover:border-amber-400/35 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 disabled:opacity-40"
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
                      className="flex h-10 min-w-[110px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 text-xs font-medium text-amber-300 transition-colors hover:bg-amber-400/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 disabled:opacity-40"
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
          </SettingsField>
        )}
      </SettingsSection>
    ) : null,
    audio: hasAudio ? (
      <SettingsAudioSection
        metronomeSound={metronomeSound}
        metronomeVolume={metronomeVolume}
        pomodoroSoundEnabled={pomodoroSoundEnabled}
        onChangeMetronomeSound={onChangeMetronomeSound}
        onChangeMetronomeVolume={onChangeMetronomeVolume}
        onTogglePomodoroSound={onTogglePomodoroSound}
      />
    ) : null,
    apariencia: hasApariencia ? (
      <SettingsAppearanceSection
        cardGap={cardGap}
        particlesMode={particlesMode}
        borderGlowEnabled={borderGlowEnabled}
        appTheme={appTheme}
        fontScale={fontScale}
        onChangeCardGap={onChangeCardGap}
        onChangeParticlesMode={onChangeParticlesMode}
        onToggleBorderGlow={onToggleBorderGlow}
        onChangeAppTheme={onChangeAppTheme}
        onChangeFontScale={onChangeFontScale}
      />
    ) : null,
    midi: hasMidi ? (
      <SettingsMidiSection
        replaySeconds={replaySeconds}
        onChangeReplaySeconds={onChangeReplaySeconds}
        cvThresholdPct={cvThresholdPct}
        onChangeCvThresholdPct={onChangeCvThresholdPct}
        legatoTargetMs={legatoTargetMs}
        onChangeLegatoTargetMs={onChangeLegatoTargetMs}
      />
    ) : null,
  };

  const columns = columnGroupsByCount[isThreeColumn ? 'three' : 'two']
    .map((group) => group.filter((key) => sections[key] !== null))
    .filter((group) => group.length > 0);

  return (
    <Drawer side="left" open={open} onOpenChange={(nextOpen) => setOpen(nextOpen)}>
      <Magnet padding={56} magnetStrength={3} tilt={11} scale={1.06}>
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

      <DrawerContent className="flex h-dvh w-[calc(100vw-2rem)] max-w-2xl flex-col overflow-hidden border-r border-amber-200/15 bg-[#191613]/95 text-stone-100 shadow-2xl backdrop-blur-md focus-visible:outline-none lg:max-w-5xl">
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-stone-800/80 px-6 py-5">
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
          className="min-h-0 flex-1 overflow-y-auto px-6 py-6"
        >
          <div
            className={cn(
              'grid grid-cols-1 gap-6 sm:gap-0',
              isThreeColumn ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
            )}
          >
            {columns.map((group, index) => (
              <div
                key={group.join('-')}
                className={cn(
                  sectionStackClass,
                  index === 0
                    ? 'sm:pr-6'
                    : 'border-t border-stone-800/80 pt-5 sm:border-t-0 sm:border-l sm:border-stone-800/80 sm:pl-6 sm:pt-0'
                )}
              >
                {group.map((key) => (
                  <Fragment key={key}>{sections[key]}</Fragment>
                ))}
              </div>
            ))}
          </div>
        </form>

        <footer className="shrink-0 border-t border-stone-800/80 px-6 py-3.5">
          <p className="text-center text-[11px] tabular-nums text-stone-400">
            Metrónomo v{__APP_VERSION__}
          </p>
        </footer>
      </DrawerContent>
    </Drawer>
  );
}
