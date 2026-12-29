import { useState, type FormEvent } from 'react';
import { Button } from '@ui-sdk/react/button';
import { Progress, ProgressIndicator, ProgressTrack } from '@ui-sdk/react/progress';
import { ChevronLeft, ChevronRight, Target } from 'lucide-react';
import { DAILY_GOAL_OPTIONS } from '@/lib/repertoire';
import { cn } from '@/lib/utils';

interface DailyGoalSectionProps {
  todaySeconds: number;
  dailyGoalMinutes: number;
  onChangeDailyGoal: (minutes: number) => void;
  embedded?: boolean;
}

export function DailyGoalSection({
  todaySeconds,
  dailyGoalMinutes,
  onChangeDailyGoal,
  embedded = false,
}: DailyGoalSectionProps) {
  const [showCustomGoal, setShowCustomGoal] = useState(false);
  const [customGoalDraft, setCustomGoalDraft] = useState(String(dailyGoalMinutes));
  const [goalCollapsed, setGoalCollapsed] = useState(false);
  const [goalHovered, setGoalHovered] = useState(false);
  const goalOptionsOpen = !goalCollapsed || goalHovered || showCustomGoal;

  const todayMinutes = Math.floor(Math.max(0, todaySeconds) / 60);
  const goalProgress = Math.min(100, Math.round((todaySeconds / (dailyGoalMinutes * 60)) * 100));
  const goalReached = goalProgress >= 100;
  const isCustomGoal = !(DAILY_GOAL_OPTIONS as readonly number[]).includes(dailyGoalMinutes);

  const handleSubmitCustomGoal = (event: FormEvent) => {
    event.preventDefault();
    const parsed = Number(customGoalDraft);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.min(480, Math.max(5, Math.round(parsed)));
    onChangeDailyGoal(clamped);
    setShowCustomGoal(false);
    setGoalCollapsed(true);
    setGoalHovered(false);
  };

  return (
    <section aria-label="Meta diaria de práctica" className="min-w-0">
      <div className={cn('flex flex-wrap items-center justify-between gap-2 mb-3', !embedded && 'pr-7')}>
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 shrink-0 rounded-full bg-amber-400/10 border border-amber-300/25 flex items-center justify-center">
            <Target className="w-4 h-4 text-amber-300" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-stone-100 leading-tight">Meta diaria</h2>
            <p
              data-testid="daily-goal-summary"
              className="text-xs text-stone-400 tabular-nums leading-tight"
            >
              {todayMinutes} / {dailyGoalMinutes} min
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <div
            className="flex items-center justify-end gap-1"
            onMouseEnter={() => setGoalHovered(true)}
            onMouseLeave={() => setGoalHovered(false)}
          >
            <div
              data-testid="daily-goal-options"
              aria-hidden={!goalOptionsOpen}
              className={cn(
                'flex items-center gap-1 overflow-hidden transition-all duration-200 ease-out',
                goalOptionsOpen
                  ? 'max-w-[260px] opacity-100'
                  : 'max-w-0 opacity-0 pointer-events-none'
              )}
            >
              {goalOptionsOpen && (
                <>
                  {DAILY_GOAL_OPTIONS.map((minutes) => {
                    const active = minutes === dailyGoalMinutes;
                    const label = minutes === 120 ? '2h' : `${minutes}m`;
                    return (
                      <Button
                        key={minutes}
                        type="button"
                        onClick={() => {
                          onChangeDailyGoal(minutes);
                          setShowCustomGoal(false);
                          setGoalCollapsed(true);
                          setGoalHovered(false);
                        }}
                        aria-label={
                          minutes === 120 ? 'Meta de 2 horas' : `Meta de ${minutes} minutos`
                        }
                        aria-pressed={active}
                        className={cn(
                          'shrink-0 rounded-md border px-1.5 py-0.5 text-[11px] font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                          active
                            ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                            : 'border-stone-800 bg-stone-900/60 text-stone-400 hover:border-amber-400/30 hover:text-stone-200'
                        )}
                      >
                        {label}
                      </Button>
                    );
                  })}
                  <Button
                    type="button"
                    onClick={() => {
                      setCustomGoalDraft(String(dailyGoalMinutes));
                      setShowCustomGoal((open) => !open);
                    }}
                    aria-label="Meta diaria personalizada"
                    aria-pressed={isCustomGoal || showCustomGoal}
                    className={cn(
                      'shrink-0 rounded-md border px-1.5 py-0.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                      isCustomGoal || showCustomGoal
                        ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                        : 'border-stone-800 bg-stone-900/60 text-stone-400 hover:border-amber-400/30 hover:text-stone-200'
                    )}
                  >
                    {isCustomGoal ? `${dailyGoalMinutes}m` : 'Custom'}
                  </Button>
                </>
              )}
            </div>

            <Button
              type="button"
              onClick={() => setGoalCollapsed((prev) => !prev)}
              aria-expanded={goalOptionsOpen}
              aria-label="Opciones de meta diaria"
              title={goalOptionsOpen ? 'Ocultar tiempos de meta' : 'Cambiar tiempo de meta'}
              className={cn(
                'inline-flex h-6 shrink-0 items-center gap-0.5 rounded-md border px-1.5 text-[11px] font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                !goalOptionsOpen
                  ? 'border-amber-400/35 bg-amber-400/10 text-amber-200 hover:bg-amber-400/20'
                  : 'border-stone-800 bg-stone-900/80 text-stone-400 hover:border-amber-400/35 hover:text-amber-200'
              )}
            >
              {goalOptionsOpen ? (
                <ChevronRight className="h-3 w-3" aria-hidden="true" />
              ) : (
                <ChevronLeft className="h-3 w-3" aria-hidden="true" />
              )}
              <span>{dailyGoalMinutes === 120 ? '2h' : `${dailyGoalMinutes}m`}</span>
            </Button>
          </div>

          <span
            className={cn(
              'shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums',
              goalReached
                ? 'border-amber-400/50 bg-amber-400/20 text-amber-300'
                : 'border-stone-800 bg-stone-900/70 text-stone-400'
            )}
          >
            {goalProgress}%
          </span>
        </div>
      </div>

      <Progress value={goalProgress} aria-label="Progreso de meta diaria">
        <ProgressTrack className="h-2 w-full overflow-hidden rounded-full border border-stone-800 bg-stone-900/90">
          <ProgressIndicator className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.35)] transition-[width] duration-300 ease-out" />
        </ProgressTrack>
      </Progress>

      {showCustomGoal && (
        <form onSubmit={handleSubmitCustomGoal} className="mt-2 flex items-center gap-1.5">
          <input
            type="number"
            min={5}
            max={480}
            value={customGoalDraft}
            onChange={(e) => setCustomGoalDraft(e.target.value)}
            aria-label="Minutos de meta personalizada"
            className="h-8 flex-1 min-w-0 rounded-lg border border-stone-700 bg-stone-900/90 px-2.5 text-xs text-stone-100 tabular-nums focus:border-amber-400/50 focus:outline-none"
          />
          <span className="text-[11px] text-stone-400">min</span>
          <Button
            type="submit"
            aria-label="Guardar meta personalizada"
            className="h-8 rounded-lg bg-amber-400 px-2.5 text-xs font-semibold text-stone-950 hover:bg-amber-300"
          >
            Guardar
          </Button>
        </form>
      )}
    </section>
  );
}
