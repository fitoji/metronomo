import { useState } from 'react';
import { Button } from '@ui-sdk/react/button';
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@ui-sdk/react/dialog';
import { BarChart3, CalendarDays, Clock, Download, Flame, Upload, X } from 'lucide-react';
import BorderGlow from '@/components/BorderGlow';
import Magnet from '@/components/Magnet';
import { PracticeActivityChart } from '@/components/PracticeActivityChart';
import { useDatabaseBackup } from '@/hooks/useDatabaseBackup';
import { formatDuration } from '@/hooks/usePracticeTimer';
import { formatStartTime, type MidiStatsSummary, type PracticeStatsSummary } from '@/lib/practiceStats';

interface PracticeStatsCardProps {
  stats: PracticeStatsSummary;
  midiStats?: MidiStatsSummary;
  liveTotalSeconds: number;
  livePomodoros: number;
  onExportDb: () => Promise<void>;
  onImportDb: (raw: string) => Promise<number>;
  embedded?: boolean;
}

export function PracticeStatsCard({
  stats,
  midiStats,
  liveTotalSeconds,
  livePomodoros,
  onExportDb,
  onImportDb,
  embedded = false,
}: PracticeStatsCardProps) {
  const [chartDialogOpen, setChartDialogOpen] = useState(false);
  const {
    fileInputRef,
    busy,
    notice: dbNotice,
    handleExport,
    handleFileChange,
  } = useDatabaseBackup({ onExportDb, onImportDb });
  const inner = (
    <div data-testid="practice-stats-card" className={embedded ? 'p-4' : 'p-5'}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 shrink-0 rounded-full bg-amber-400/10 border border-amber-300/25 flex items-center justify-center">
            <BarChart3 className="w-4 h-4 text-amber-300" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-stone-100 leading-tight truncate">Estadísticas</h2>
            <p className="text-[11px] text-stone-400 leading-tight truncate">Resumen de práctica</p>
          </div>
        </div>

        {stats.currentStreakDays > 0 && (
          <div className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-400/25 bg-amber-400/10 px-2 py-0.5 text-[11px] font-medium text-amber-300">
            <Flame className="w-3 h-3" aria-hidden="true" />
            <span>
              {stats.currentStreakDays}d
            </span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-3 gap-1.5 mb-3">
        <div className="min-w-0 rounded-xl border border-stone-800/80 bg-stone-950/50 px-1.5 py-2 text-center">
          <p className="truncate text-[10px] text-stone-400">Pomod.</p>
          <p
            data-testid="stats-total-pomodoros"
            className="mt-0.5 text-base font-bold tabular-nums text-amber-300"
          >
            {livePomodoros}
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-stone-800/80 bg-stone-950/50 px-1.5 py-2 text-center">
          <p className="truncate text-[10px] text-stone-400">Tiempo</p>
          <p
            data-testid="stats-total-time"
            className="mt-0.5 truncate text-base font-bold tabular-nums text-stone-100"
          >
            {formatDuration(liveTotalSeconds)}
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-stone-800/80 bg-stone-950/50 px-1.5 py-2 text-center">
          <p className="truncate text-[10px] text-stone-400">Días</p>
          <p
            data-testid="stats-active-days"
            className="mt-0.5 text-base font-bold tabular-nums text-amber-200"
          >
            {stats.activeDays}
          </p>
        </div>
      </div>

      {stats.recentDays.length > 0 ? (
        <div className="space-y-1.5">
          <PracticeActivityChart
            days={stats.recentDays}
            onExpand={() => setChartDialogOpen(true)}
          />
          <p className="text-[10px] font-medium uppercase tracking-wider text-stone-500">
            Últimos días
          </p>
          {stats.recentDays.map((day) => (
            <div
              key={day.dateKey}
              className="rounded-xl border border-stone-800/60 bg-stone-950/35 px-2.5 py-2 text-[11px]"
            >
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <div className="flex min-w-0 items-center gap-1.5 text-stone-200">
                  <CalendarDays className="w-3 h-3 shrink-0 text-amber-400/80" aria-hidden="true" />
                  <span className="truncate font-medium">{day.label}</span>
                  <span className="shrink-0 text-stone-500">{formatStartTime(day.firstStartedAt)}</span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5 tabular-nums">
                  <span className="inline-flex items-center gap-1 text-stone-300">
                    <Clock className="w-3 h-3 text-stone-500" aria-hidden="true" />
                    {formatDuration(day.totalSeconds)}
                  </span>
                  <span className="rounded-md bg-amber-400/10 px-1.5 py-0.5 font-medium text-amber-300">
                    {day.pomodoros}p
                  </span>
                </div>
              </div>
              {day.topics.length > 0 && (
                <p className="mt-1 truncate pl-4 text-[10px] text-stone-400">
                  {day.topics.join(' · ')}
                </p>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-[11px] text-center text-stone-500 py-1">
          Aún no hay sesiones guardadas. Inicia una práctica para ver tu historial.
        </p>
      )}

      {midiStats && midiStats.totalSessions > 0 && (
        <div className="mt-3 pt-3 border-t border-stone-800/70 space-y-2">
          <p className="text-[10px] font-medium uppercase tracking-wider text-stone-500">
            MIDI ({midiStats.totalSessions} ses.)
          </p>
          <div className="grid grid-cols-3 gap-1.5 text-center">
            <div className="min-w-0 rounded-xl border border-stone-800/70 bg-stone-950/40 px-1 py-1.5">
              <p className="truncate text-[9px] text-stone-400">Precisión</p>
              <p className="text-xs font-bold tabular-nums text-amber-300">
                {midiStats.avgAccuracyPct}%
              </p>
            </div>
            <div className="min-w-0 rounded-xl border border-stone-800/70 bg-stone-950/40 px-1 py-1.5">
              <p className="truncate text-[9px] text-stone-400">Media</p>
              <p className="text-xs font-bold tabular-nums text-stone-100">
                {midiStats.avgOffsetMs > 0 ? `+${midiStats.avgOffsetMs}` : midiStats.avgOffsetMs}ms
              </p>
            </div>
            <div className="min-w-0 rounded-xl border border-stone-800/70 bg-stone-950/40 px-1 py-1.5">
              <p className="truncate text-[9px] text-stone-400">Ataques</p>
              <p className="text-xs font-bold tabular-nums text-stone-100">
                {midiStats.totalNotesEvaluated}
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="mt-3 pt-3 border-t border-stone-800/80 flex flex-wrap items-center gap-1.5">
        <Magnet
          padding={48}
          magnetStrength={3}
          tilt={11}
          scale={1.06}
          disabled={busy}
          wrapperClassName="flex-1 min-w-[100px]"
          innerClassName="w-full"
        >
          <Button
            onClick={() => void handleExport()}
            disabled={busy}
            aria-label="Descargar base de datos"
            className="w-full h-9 rounded-xl border border-stone-700/80 bg-stone-950/50 px-2.5 text-[11px] font-medium text-stone-200 flex items-center justify-center gap-1.5 whitespace-nowrap hover:border-amber-400/35 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 transition-colors disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Exportar
          </Button>
        </Magnet>
        <Magnet
          padding={48}
          magnetStrength={3}
          tilt={11}
          scale={1.06}
          disabled={busy}
          wrapperClassName="flex-1 min-w-[100px]"
          innerClassName="w-full"
        >
          <Button
            onClick={() => fileInputRef.current?.click()}
            disabled={busy}
            aria-label="Cargar base de datos"
            className="w-full h-9 rounded-xl border border-amber-400/25 bg-amber-400/10 px-2.5 text-[11px] font-medium text-amber-300 flex items-center justify-center gap-1.5 whitespace-nowrap hover:bg-amber-400/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 transition-colors disabled:opacity-40"
          >
            <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Importar
          </Button>
        </Magnet>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={(e) => void handleFileChange(e)}
          aria-label="Seleccionar archivo de base de datos"
          className="hidden"
        />
      </div>

      {dbNotice && (
        <p
          className={`mt-2 text-[11px] text-center ${
            dbNotice.isError ? 'text-red-400' : 'text-amber-300/90'
          }`}
        >
          {dbNotice.text}
        </p>
      )}

      <footer className="mt-3 pt-2.5 border-t border-stone-800/60 text-center text-[10px] tabular-nums text-stone-500">
        Metrónomo v{__APP_VERSION__}
      </footer>

      <Dialog open={chartDialogOpen} onOpenChange={setChartDialogOpen}>
        <DialogBackdrop className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm" />
        <DialogContent className="fixed left-1/2 top-1/2 z-50 w-[94vw] max-w-4xl -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-stone-800 bg-[#191613] p-5 text-stone-100 shadow-2xl outline-none sm:p-6">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <DialogTitle className="text-base font-semibold text-stone-100">
                Actividad de práctica
              </DialogTitle>
              <DialogDescription className="mt-0.5 text-xs text-stone-400">
                Tiempo practicado y pomodoros completados por fecha. Pasa el cursor o usa las flechas para ver el detalle.
              </DialogDescription>
            </div>
            <DialogClose
              aria-label="Cerrar gráfico"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-stone-800 bg-stone-900/70 text-stone-400 transition-colors hover:border-amber-400/40 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </DialogClose>
          </div>

          <div className="mb-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
            <div className="rounded-xl border border-stone-800/80 bg-stone-950/50 px-3 py-2 text-center">
              <p className="text-[10px] text-stone-400">Pomodoros</p>
              <p className="text-lg font-bold tabular-nums text-amber-300">{livePomodoros}</p>
            </div>
            <div className="rounded-xl border border-stone-800/80 bg-stone-950/50 px-3 py-2 text-center">
              <p className="text-[10px] text-stone-400">Tiempo total</p>
              <p className="text-lg font-bold tabular-nums text-stone-100">
                {formatDuration(liveTotalSeconds)}
              </p>
            </div>
            <div className="rounded-xl border border-stone-800/80 bg-stone-950/50 px-3 py-2 text-center">
              <p className="text-[10px] text-stone-400">Días activos</p>
              <p className="text-lg font-bold tabular-nums text-amber-200">{stats.activeDays}</p>
            </div>
            <div className="hidden rounded-xl border border-stone-800/80 bg-stone-950/50 px-3 py-2 text-center sm:block">
              <p className="text-[10px] text-stone-400">Racha</p>
              <p className="text-lg font-bold tabular-nums text-amber-300">
                {stats.currentStreakDays}d
              </p>
            </div>
          </div>

          <PracticeActivityChart days={stats.recentDays} expanded />
        </DialogContent>
      </Dialog>
    </div>
  );

  if (embedded) return inner;

  return (
    <BorderGlow
      edgeSensitivity={25}
      glowColor="40 90 68"
      backgroundColor="#191613"
      borderRadius={24}
      glowRadius={32}
      glowIntensity={0.9}
      coneSpread={25}
      colors={['#fbbf24', '#f59e0b', '#fde68a']}
    >
      {inner}
    </BorderGlow>
  );
}
