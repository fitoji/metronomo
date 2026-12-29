import { Button } from '@ui-sdk/react/button';
import { Progress, ProgressIndicator, ProgressTrack } from '@ui-sdk/react/progress';
import { Switch, SwitchThumb } from '@ui-sdk/react/switch';
import {
  BarChart3,
  BookOpen,
  Check,
  Pause,
  Play,
  RotateCcw,
  Square,
  Timer,
} from 'lucide-react';
import CountUp from '@/components/CountUp';
import Magnet from '@/components/Magnet';
import {
  formatDuration,
  POMODORO_LONG_MINUTES,
  POMODORO_MINUTES,
  type usePracticeTimer,
} from '@/hooks/usePracticeTimer';
import { cn } from '@/lib/utils';

type PracticeTimerState = ReturnType<typeof usePracticeTimer>;

export interface PomodoroPanelProps {
  practice: PracticeTimerState;
  showStats: boolean;
  onToggleStats: () => void;
  countInEnabled: boolean;
  isCountingIn: boolean;
  onToggleCountIn: (enabled: boolean) => void;
  onStartPractice: () => void;
  saveError: boolean;
  compact?: boolean;
  className?: string;
}

export function PomodoroPanel({
  practice,
  showStats,
  onToggleStats,
  countInEnabled,
  isCountingIn,
  onToggleCountIn,
  onStartPractice,
  saveError,
  compact = false,
  className,
}: PomodoroPanelProps) {
  return (
    <div className={cn(compact ? 'p-5' : 'p-8', className)}>
      <div className={cn('flex items-center justify-between', compact ? 'mb-4' : 'mb-6')}>
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-amber-400/10 border border-amber-300/25 flex items-center justify-center">
            <Timer className="w-4 h-4 text-amber-300" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-stone-100">Tiempo de práctica</h2>
          </div>
        </div>
        <div className={cn('flex items-center gap-3', !compact && 'pr-7')}>
          <div className="text-right">
            <div className="flex items-center justify-end gap-1.5 text-sm text-stone-400">
              <Check className="w-4 h-4 text-amber-400" />
              <span className="tabular-nums font-medium text-stone-200">
                {practice.completedPomodoros}
              </span>
              <span>pomodoro{practice.completedPomodoros === 1 ? '' : 's'}</span>
            </div>
            <p className="text-xs text-stone-400 mt-0.5">
              Total:{' '}
              <span
                data-testid="practice-total-time"
                className="tabular-nums font-medium text-amber-300"
              >
                {formatDuration(practice.totalSeconds)}
              </span>
            </p>
          </div>
          <Magnet padding={48} magnetStrength={3} tilt={11} scale={1.06}>
            <Button
              onClick={onToggleStats}
              aria-label={showStats ? 'Ocultar estadísticas' : 'Ver estadísticas'}
              aria-expanded={showStats}
              className={cn(
                'w-11 h-11 rounded-xl border flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                showStats
                  ? 'border-amber-400/40 bg-amber-400/15 text-amber-300'
                  : 'border-stone-700 text-stone-400 hover:bg-stone-800 hover:text-amber-300'
              )}
            >
              <BarChart3 className="w-4 h-4" aria-hidden="true" />
            </Button>
          </Magnet>
        </div>
      </div>

      <div className={compact ? 'mb-3' : 'mb-5'}>
        <div className="relative flex items-center">
          <BookOpen
            className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-stone-500"
            aria-hidden="true"
          />
          <input
            type="text"
            value={practice.studyTopic}
            onChange={(e) => practice.setStudyTopic(e.target.value)}
            placeholder="¿Qué estás estudiando? (ej. Escalas, Bach...)"
            aria-label="¿Qué estás estudiando?"
            maxLength={120}
            className="h-11 w-full rounded-xl border border-stone-800 bg-stone-950/60 pl-9 pr-3 text-xs text-stone-100 placeholder:text-stone-500 transition-colors focus:border-amber-400/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/40"
          />
        </div>
      </div>

      <div className={cn('text-center', compact ? 'mb-3' : 'mb-5')}>
        <span
          data-testid="practice-timer"
          role="timer"
          aria-label={`Tiempo restante: ${String(practice.minutes).padStart(2, '0')}:${String(practice.seconds).padStart(2, '0')}`}
          className={cn(
            'font-bold tabular-nums tracking-tighter text-amber-300',
            compact ? 'text-4xl' : 'text-5xl'
          )}
        >
          <CountUp
            to={practice.minutes}
            from={POMODORO_MINUTES}
            pad={2}
            mode="roll"
            duration={0.5}
            easing="easeOut"
            trigger="load"
          />
          <span>:</span>
          <CountUp
            to={practice.seconds}
            from={0}
            pad={2}
            mode="roll"
            duration={0.5}
            easing="easeOut"
            trigger="load"
          />
        </span>
      </div>

      <Progress value={practice.progress} aria-label="Progreso del pomodoro" className="mb-5">
        <ProgressTrack className="h-2 w-full overflow-hidden rounded-full border border-stone-800 bg-stone-900/90">
          <ProgressIndicator className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.35)] transition-[width] duration-300 ease-out" />
        </ProgressTrack>
      </Progress>

      <div className="flex items-center justify-center gap-3 mb-4">
        <span
          className={cn(
            'text-xs font-medium tabular-nums transition-colors',
            practice.durationMinutes === POMODORO_MINUTES ? 'text-amber-300' : 'text-stone-400'
          )}
        >
          25 min
        </span>
        <Switch
          checked={practice.durationMinutes === POMODORO_LONG_MINUTES}
          onCheckedChange={(checked) =>
            practice.setDurationMinutes(checked ? POMODORO_LONG_MINUTES : POMODORO_MINUTES)
          }
          disabled={practice.status !== 'idle' || isCountingIn}
          aria-label="Pomodoro de 50 minutos"
          className={cn(
            'relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border border-stone-700 bg-stone-800/90 p-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
            'data-[checked]:border-amber-400/50 data-[checked]:bg-amber-400/25',
            'data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50'
          )}
        >
          <SwitchThumb
            className={cn(
              'pointer-events-none block h-5 w-5 rounded-full bg-stone-300 shadow-sm transition-transform duration-200',
              'data-[checked]:translate-x-5 data-[checked]:bg-amber-300'
            )}
          />
        </Switch>
        <div className="flex items-center gap-1.5">
          <span
            className={cn(
              'text-xs font-medium tabular-nums transition-colors',
              practice.durationMinutes === POMODORO_LONG_MINUTES ? 'text-amber-300' : 'text-stone-400'
            )}
          >
            50 min
          </span>
          <span
            className={cn(
              'rounded-full border px-1.5 py-0.5 text-[10px] font-semibold leading-none transition-colors',
              practice.durationMinutes === POMODORO_LONG_MINUTES
                ? 'border-amber-400/40 bg-amber-400/15 text-amber-300'
                : 'border-stone-700/80 bg-stone-900/60 text-stone-500'
            )}
          >
            ×2
          </span>
        </div>
      </div>

      <div className={cn('flex items-center justify-center gap-2.5', compact ? 'mb-4' : 'mb-6')}>
        <Switch
          id="count-in-switch"
          checked={countInEnabled}
          onCheckedChange={onToggleCountIn}
          disabled={practice.status !== 'idle' || isCountingIn}
          aria-label="Cuenta previa y metrónomo al iniciar"
          data-testid="count-in-switch"
          className={cn(
            'relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border border-stone-700 bg-stone-800/90 p-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
            'data-[checked]:border-amber-400/50 data-[checked]:bg-amber-400/25',
            'data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50'
          )}
        >
          <SwitchThumb
            className={cn(
              'pointer-events-none block h-3.5 w-3.5 rounded-full bg-stone-300 shadow-sm transition-transform duration-200',
              'data-[checked]:translate-x-4 data-[checked]:bg-amber-300'
            )}
          />
        </Switch>
        <label
          htmlFor="count-in-switch"
          className={cn(
            'text-xs select-none transition-colors',
            practice.status !== 'idle' || isCountingIn
              ? 'cursor-not-allowed text-stone-500'
              : countInEnabled
                ? 'cursor-pointer font-medium text-amber-300'
                : 'cursor-pointer text-stone-400 hover:text-stone-200'
          )}
        >
          Cuenta previa + metrónomo
        </label>
      </div>

      <div className="flex items-center justify-center gap-3">
        {practice.status === 'running' ? (
          <Magnet
            padding={56}
            magnetStrength={3}
            tilt={11}
            scale={1.06}
            wrapperClassName="flex-1"
            innerClassName="w-full"
          >
            <Button
              onClick={practice.pause}
              className={cn(
                'w-full rounded-xl border border-orange-300/30 bg-orange-400/10 px-3 text-orange-300 font-medium flex items-center justify-center gap-2 hover:bg-orange-400/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300/60 transition-colors active:scale-[0.98]',
                compact ? 'h-10 text-xs' : 'h-12'
              )}
            >
              <Pause className="w-4 h-4 fill-current" />
              Pausar
            </Button>
          </Magnet>
        ) : (
          <Magnet
            padding={56}
            magnetStrength={3}
            tilt={11}
            scale={1.06}
            wrapperClassName="flex-1"
            innerClassName="w-full"
          >
            <Button
              onClick={onStartPractice}
              className={cn(
                'w-full rounded-xl px-3 font-semibold flex items-center justify-center gap-2 focus-visible:outline-none transition-colors active:scale-[0.98]',
                compact ? 'h-10 text-xs' : 'h-12',
                isCountingIn
                  ? 'border border-amber-400/40 bg-amber-400/15 text-amber-200 hover:bg-amber-400/25 focus-visible:ring-2 focus-visible:ring-amber-400/60'
                  : 'bg-amber-400 text-stone-950 hover:bg-amber-300 shadow-lg shadow-amber-500/20 focus-visible:ring-2 focus-visible:ring-amber-300'
              )}
            >
              {isCountingIn ? (
                <>
                  <Square className={cn('fill-current shrink-0', compact ? 'w-3.5 h-3.5' : 'w-4 h-4')} />
                  <span className="truncate">Cancelar cuenta previa</span>
                </>
              ) : (
                <>
                  <Play className={cn('fill-current shrink-0', compact ? 'w-3.5 h-3.5' : 'w-4 h-4')} />
                  <span className="truncate">
                    {practice.status === 'paused'
                      ? 'Continuar'
                      : compact
                        ? 'Iniciar práctica'
                        : 'Iniciar tiempo de práctica'}
                  </span>
                </>
              )}
            </Button>
          </Magnet>
        )}
        {practice.status !== 'idle' && (
          <Magnet padding={48} magnetStrength={3} tilt={11} scale={1.06}>
            <Button
              onClick={practice.reset}
              aria-label="Reiniciar temporizador"
              data-agent-confirm="Reinicia el temporizador y descarta el tiempo de práctica actual"
              className="w-12 h-12 rounded-xl border border-stone-700 text-stone-400 flex items-center justify-center hover:bg-stone-800 hover:border-stone-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </Button>
          </Magnet>
        )}
      </div>

      {saveError && (
        <p className="mt-4 text-xs text-center text-red-400">
          No se pudo guardar el pomodoro en la base de datos.
        </p>
      )}
    </div>
  );
}
