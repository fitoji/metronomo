import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { restrictToParentElement } from '@dnd-kit/modifiers';
import { Button } from '@ui-sdk/react/button';
import { Progress, ProgressIndicator, ProgressTrack } from '@ui-sdk/react/progress';
import { Switch, SwitchThumb } from '@ui-sdk/react/switch';
import { Play, Square, Minus, Plus, Timer, Pause, RotateCcw, Check, BarChart3, BookOpen, Download, RefreshCw, WifiOff } from 'lucide-react';
import BorderGlow from '@/components/BorderGlow';
import CountUp from '@/components/CountUp';
import { DraggableCard, freePositionCoordinates } from '@/components/DraggableCard';
import Magnet from '@/components/Magnet';
import ParticleRays from '@/components/ParticleRays';
import { TempoPresets } from '@/components/TempoPresets';
import CometDial from '@/components/CometDial';

const PracticeStatsCard = lazy(() =>
  import('@/components/PracticeStatsCard').then((m) => ({ default: m.PracticeStatsCard }))
);
const SettingsDialog = lazy(() =>
  import('@/components/SettingsDialog').then((m) => ({ default: m.SettingsDialog }))
);
import { useCardLayout } from '@/hooks/useCardLayout';
import { useMetronome, type BeatEvent } from '@/hooks/useMetronome';
import { usePracticeTimer, formatDuration, POMODORO_LONG_MINUTES, POMODORO_MINUTES } from '@/hooks/usePracticeTimer';
import { usePwa } from '@/hooks/usePwa';
import { useWakeLock } from '@/hooks/useWakeLock';
import type { CardId } from '@/lib/layout';
import {
  exportPracticeData,
  getActivePracticeUser,
  getPracticeSummary,
  getStoredPracticeUsers,
  importPracticeData,
  listPracticeSessions,
  listPracticeUsers,
  savePracticeSession,
  setActivePracticeUser,
  type SavePracticeSessionInput,
} from '@/lib/practiceDb';
import { computePracticeStats, type PracticeStatsSummary } from '@/lib/practiceStats';
import { MAX_BPM, MIN_BPM, MÄLZEL_SCALE, PRESETS, nearestScaleIndex } from '@/lib/tempo';
import { cn } from '@/lib/utils';

function App() {
  const [activeBeat, setActiveBeat] = useState(-1);
  const [beatPulse, setBeatPulse] = useState(0);
  const [saveError, setSaveError] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [stats, setStats] = useState<PracticeStatsSummary>(() => computePracticeStats([]));
  const shouldReduceMotion = useReducedMotion();
  const [activeUser, setActiveUser] = useState<string>(() => getActivePracticeUser());
  const [users, setUsers] = useState<string[]>(() => getStoredPracticeUsers());
  const audioCtxRef = useRef<AudioContext | null>(null);
  const playingRef = useRef(false);
  const scheduledOscillatorsRef = useRef<Set<OscillatorNode>>(new Set());
  const visualTimersRef = useRef<Set<number>>(new Set());

  const refreshStats = useCallback(async () => {
    const sessions = await listPracticeSessions(200);
    setStats(computePracticeStats(sessions));
  }, []);

  const saveSession = useCallback(
    async (session: SavePracticeSessionInput) => {
      try {
        const id = await savePracticeSession(session);
        setSaveError(false);
        void refreshStats().catch(() => undefined);
        return id;
      } catch {
        setSaveError(true);
        return undefined;
      }
    },
    [refreshStats]
  );

  const practice = usePracticeTimer({
    onSaveSession: saveSession,
  });

  useEffect(() => {
    let cancelled = false;
    void Promise.all([getPracticeSummary(), listPracticeSessions(200), listPracticeUsers()])
      .then(([summary, sessions, knownUsers]) => {
        if (!cancelled) {
          practice.hydrateSummary(summary);
          setStats(computePracticeStats(sessions));
          setUsers(knownUsers);
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [practice.hydrateSummary]);

  const handleSelectUser = useCallback(
    async (name: string) => {
      if (practice.status !== 'idle') {
        practice.reset();
      }
      const nextUser = setActivePracticeUser(name);
      setActiveUser(nextUser);
      setUsers(getStoredPracticeUsers());
      setSaveError(false);
      practice.hydrateSummary({ totalSeconds: 0, totalPomodoros: 0 });
      setStats(computePracticeStats([]));

      try {
        const [summary, sessions, knownUsers] = await Promise.all([
          getPracticeSummary(),
          listPracticeSessions(200),
          listPracticeUsers(),
        ]);
        practice.hydrateSummary(summary);
        setStats(computePracticeStats(sessions));
        setUsers(knownUsers);
      } catch {
        // Keep empty state when DB is unavailable (e.g. in unit tests)
      }
    },
    [practice]
  );

  const clearScheduledClicks = useCallback(() => {
    for (const osc of scheduledOscillatorsRef.current) {
      try {
        osc.stop();
      } catch {
        // The oscillator already ended.
      }
    }
    scheduledOscillatorsRef.current.clear();
    for (const timer of visualTimersRef.current) {
      window.clearTimeout(timer);
    }
    visualTimersRef.current.clear();
  }, []);

  const handleTick = useCallback(({ beat, leadMs }: BeatEvent) => {
    const ctx = audioCtxRef.current;
    if (!ctx || !playingRef.current) return;

    // The worker sends each beat ahead of time; schedule the click on the
    // AudioContext clock so main-thread timer jitter does not shift the pulse.
    const leadSeconds = Math.max(0, leadMs) / 1000;
    const when = ctx.currentTime + leadSeconds;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = beat === 0 ? 1000 : 600;
    gain.gain.setValueAtTime(0.4, when);
    gain.gain.exponentialRampToValueAtTime(0.001, when + 0.08);
    osc.connect(gain).connect(ctx.destination);
    osc.start(when);
    osc.stop(when + 0.1);

    scheduledOscillatorsRef.current.add(osc);
    osc.onended = () => {
      scheduledOscillatorsRef.current.delete(osc);
      gain.disconnect();
    };

    const visualTimer = window.setTimeout(() => {
      visualTimersRef.current.delete(visualTimer);
      setActiveBeat(beat);
      setBeatPulse((pulse) => pulse + 1);
    }, leadSeconds * 1000);
    visualTimersRef.current.add(visualTimer);
  }, []);

  const { isPlaying, bpm, start, stop, changeBpm } = useMetronome(handleTick);
  const pwa = usePwa();
  useWakeLock(isPlaying || practice.status === 'running');

  useEffect(() => {
    return () => {
      clearScheduledClicks();
      const ctx = audioCtxRef.current;
      audioCtxRef.current = null;
      if (ctx) void ctx.close().catch(() => undefined);
    };
  }, [clearScheduledClicks]);

  const handlePlayStop = () => {
    if (isPlaying) {
      playingRef.current = false;
      stop();
      setActiveBeat(-1);
      clearScheduledClicks();
      return;
    }
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioContext();
    }
    playingRef.current = true;
    void audioCtxRef.current.resume().catch(() => undefined);
    start();
  };

  const stepScale = (direction: 1 | -1) => {
    if (direction === -1) {
      const next = [...MÄLZEL_SCALE].reverse().find((m) => m < bpm);
      changeBpm(next ?? MIN_BPM);
    } else {
      const next = MÄLZEL_SCALE.find((m) => m > bpm);
      changeBpm(next ?? MAX_BPM);
    }
  };

  const containerRef = useRef<HTMLDivElement | null>(null);
  const layout = useCardLayout(containerRef);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: freePositionCoordinates })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const id = event.active.id as CardId;
    if (id !== 'metronome' && id !== 'pomodoro') return;
    layout.moveBy(id, event.delta);
  };

  const handleExportDb = useCallback(async () => {
    const payload = await exportPracticeData();
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `metronomo-practice-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }, []);

  const handleImportDb = useCallback(
    async (raw: string) => {
      const inserted = await importPracticeData(raw);
      const [summary, sessions] = await Promise.all([
        getPracticeSummary(),
        listPracticeSessions(200),
      ]);
      practice.hydrateSummary(summary);
      setStats(computePracticeStats(sessions));
      return inserted;
    },
    [practice.hydrateSummary]
  );

  const canDecrement = bpm > MIN_BPM;
  const canIncrement = bpm < MAX_BPM;
  const scaleIndex = MÄLZEL_SCALE.indexOf(bpm);
  const activePresetLabel = PRESETS.find((preset) => preset.bpm === bpm)?.label ?? null;

  return (
    <main
      ref={containerRef}
      className={cn(
        'relative min-h-dvh w-full overflow-x-hidden overscroll-contain bg-stone-950 text-stone-100 p-6 pb-20 selection:bg-amber-400/30',
        layout.isDesktop
          ? 'lg:h-dvh lg:overflow-hidden lg:pb-6'
          : 'flex flex-col items-center justify-center gap-6'
      )}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0">
        <ParticleRays
          color="#fbbf24"
          particleColor="#fde68a"
          angle={0}
          spread={1}
          particleCount={shouldReduceMotion ? 0 : layout.isDesktop ? 16500 : 6000}
          sparkle={1}
          rippleStrength={1}
          pulse={beatPulse}
          pulseStrength={activeBeat === 0 ? 1.1 : activeBeat > 0 ? 0.7 : 0}
          intro={!shouldReduceMotion}
          length={1.05}
          rayCount={10}
        />
      </div>
      <h1 className="sr-only">Metrónomo</h1>

      <DndContext
        sensors={sensors}
        modifiers={[restrictToParentElement]}
        onDragEnd={handleDragEnd}
      >
        <DraggableCard
          id="metronome"
          label="metrónomo"
          position={layout.positions.metronome}
          isDesktop={layout.isDesktop}
          isReady={layout.isReady}
          registerRef={layout.setCardElement('metronome')}
          onResetCard={() => layout.resetCard('metronome')}
        >
          <BorderGlow
            edgeSensitivity={25}
            glowColor="40 90 68"
            backgroundColor="#191613"
            borderRadius={24}
            glowRadius={36}
            glowIntensity={0.95}
            coneSpread={25}
            animated
            colors={['#fbbf24', '#f59e0b', '#fde68a']}
          >
            <div className="p-8">
          <div className="flex items-center justify-center gap-6 mb-8">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className={cn(
                  'w-5 h-5 rounded-full transition-all duration-100',
                  activeBeat === i
                    ? i === 0
                      ? 'bg-amber-400 scale-150 shadow-[0_0_20px_rgba(251,191,36,0.7)]'
                      : 'bg-stone-300 scale-125 shadow-[0_0_12px_rgba(255,255,255,0.4)]'
                    : 'bg-stone-800'
                )}
              />
            ))}
          </div>

          <div className="text-center mb-8">
            <div className="flex items-baseline justify-center gap-2">
              <span
                data-testid="bpm-value"
                className="text-7xl font-bold tabular-nums tracking-tighter text-amber-400"
              >
                <CountUp to={bpm} from={0} duration={0.45} easing="easeOut" trigger="load" />
              </span>
              <span className="text-xl text-stone-500 font-medium">BPM</span>
            </div>
          </div>

          <div className="flex items-center justify-center gap-4 mb-8">
            <Magnet padding={56} magnetStrength={3} tilt={11} scale={1.06} disabled={isPlaying || !canDecrement}>
              <Button
                onClick={() => stepScale(-1)}
                disabled={isPlaying || !canDecrement}
                aria-label="Bajar tempo"
                className="w-12 h-12 rounded-full border border-stone-700 text-stone-300 flex items-center justify-center hover:bg-stone-800 hover:border-stone-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <Minus className="w-5 h-5" />
              </Button>
            </Magnet>
            <CometDial
              value={bpm}
              min={MIN_BPM}
              max={MAX_BPM}
              step={1}
              unit=" BPM"
              label="Tempo en BPM"
              accent="#fbbf24"
              ink="#fde68a"
              size={220}
              thickness={8}
              disabled={isPlaying}
              onChange={(v) => {
                const index = nearestScaleIndex(v);
                if (index !== scaleIndex) changeBpm(MÄLZEL_SCALE[index]);
              }}
            />
            <Magnet padding={56} magnetStrength={3} tilt={11} scale={1.06} disabled={isPlaying || !canIncrement}>
              <Button
                onClick={() => stepScale(1)}
                disabled={isPlaying || !canIncrement}
                aria-label="Subir tempo"
                className="w-12 h-12 rounded-full border border-stone-700 text-stone-300 flex items-center justify-center hover:bg-stone-800 hover:border-stone-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <Plus className="w-5 h-5" />
              </Button>
            </Magnet>
          </div>

          <Magnet
            padding={56}
            magnetStrength={3}
            tilt={11}
            scale={1.06}
            wrapperClassName="w-full"
            innerClassName="w-full"
            style={{ display: 'block' }}
          >
            <Button
              onClick={handlePlayStop}
              aria-label={isPlaying ? 'Detener metrónomo' : 'Iniciar metrónomo'}
              className={cn(
                'w-full h-16 rounded-2xl font-semibold text-lg flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300',
                isPlaying
                  ? 'bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500/20'
                  : 'bg-amber-400 text-stone-950 hover:bg-amber-300 shadow-lg shadow-amber-400/20'
              )}
            >
              {isPlaying ? (
                <>
                  <Square className="w-5 h-5 fill-current" />
                  Detener
                </>
              ) : (
                <>
                  <Play className="w-5 h-5 fill-current" />
                  Iniciar
                </>
              )}
            </Button>
          </Magnet>
          </div>
          </BorderGlow>
          <TempoPresets
            activeLabel={activePresetLabel}
            onSelect={(preset) => changeBpm(preset.bpm)}
            disabled={isPlaying}
          />
        </DraggableCard>

        <DraggableCard
          id="pomodoro"
          label="pomodoro"
          position={layout.positions.pomodoro}
          isDesktop={layout.isDesktop}
          isReady={layout.isReady}
          registerRef={layout.setCardElement('pomodoro')}
          onResetCard={() => layout.resetCard('pomodoro')}
        >
          <BorderGlow
            edgeSensitivity={25}
            glowColor="40 90 68"
            backgroundColor="#191613"
            borderRadius={24}
            glowRadius={36}
            glowIntensity={0.95}
            coneSpread={25}
            animated
            colors={['#fbbf24', '#f59e0b', '#fde68a']}
          >
            <div className="p-8">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-amber-400/10 border border-amber-300/25 flex items-center justify-center">
                <Timer className="w-4 h-4 text-amber-300" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-stone-100">Tiempo de práctica</h2>
              </div>
            </div>
            <div className="flex items-center gap-3 pr-7">
              <div className="text-right">
                <div className="flex items-center justify-end gap-1.5 text-sm text-stone-400">
                  <Check className="w-4 h-4 text-amber-400" />
                  <span className="tabular-nums font-medium text-stone-200">{practice.completedPomodoros}</span>
                  <span>pomodoro{practice.completedPomodoros === 1 ? '' : 's'}</span>
                </div>
                <p className="text-xs text-stone-400 mt-0.5">
                  Total:{' '}
                  <span data-testid="practice-total-time" className="tabular-nums font-medium text-amber-300">
                    {formatDuration(practice.totalSeconds)}
                  </span>
                </p>
              </div>
              <Magnet padding={48} magnetStrength={3} tilt={11} scale={1.06}>
                <Button
                  onClick={() => setShowStats((open) => !open)}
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

          <div className="mb-5">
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

          <div className="text-center mb-5">
            <span
              data-testid="practice-timer"
              role="timer"
              aria-label={`Tiempo restante: ${String(practice.minutes).padStart(2, '0')}:${String(practice.seconds).padStart(2, '0')}`}
              className="text-5xl font-bold tabular-nums tracking-tighter text-amber-300"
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

          <Progress
            value={practice.progress}
            aria-label="Progreso del pomodoro"
            className="mb-5"
          >
            <ProgressTrack className="h-2 w-full overflow-hidden rounded-full border border-stone-800 bg-stone-900/90">
              <ProgressIndicator className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.35)] transition-[width] duration-300 ease-out" />
            </ProgressTrack>
          </Progress>

          <div className="flex items-center justify-center gap-3 mb-6">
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
              disabled={practice.status !== 'idle'}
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
                  className="w-full h-12 rounded-xl border border-orange-300/30 bg-orange-400/10 text-orange-300 font-medium flex items-center justify-center gap-2 hover:bg-orange-400/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300/60 transition-colors active:scale-[0.98]"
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
                  onClick={practice.start}
                  className="w-full h-12 rounded-xl bg-amber-400 text-stone-950 font-semibold flex items-center justify-center gap-2 hover:bg-amber-300 shadow-lg shadow-amber-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 transition-colors active:scale-[0.98]"
                >
                  <Play className="w-4 h-4 fill-current" />
                  {practice.status === 'paused' ? 'Continuar' : 'Iniciar tiempo de práctica'}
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
        </BorderGlow>
        <AnimatePresence initial={false}>
          {showStats && (
            <motion.div
              key="practice-stats-card"
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -12, scale: 0.97 }}
              animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.97 }}
              transition={{ duration: shouldReduceMotion ? 0.1 : 0.24, ease: [0.22, 1, 0.36, 1] }}
              style={{ transformOrigin: 'top center' }}
            >
              <Suspense fallback={null}>
                <PracticeStatsCard
                  stats={stats}
                  liveTotalSeconds={practice.totalSeconds}
                  livePomodoros={practice.completedPomodoros}
                  onExportDb={handleExportDb}
                  onImportDb={handleImportDb}
                />
              </Suspense>
            </motion.div>
          )}
        </AnimatePresence>
        </DraggableCard>
      </DndContext>

      <div className="fixed bottom-4 right-4 z-20 flex max-w-[calc(100vw-2rem)] flex-wrap items-center justify-end gap-2 pb-[env(safe-area-inset-bottom)] pr-[env(safe-area-inset-right)]">
        {pwa.isOffline && (
          <span
            role="status"
            aria-live="polite"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-stone-700/80 bg-stone-900/85 px-3.5 py-2 text-xs font-medium text-stone-300 shadow-lg backdrop-blur-md"
          >
            <WifiOff className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            Sin conexión
          </span>
        )}

        {pwa.needRefresh && (
          <Magnet
            padding={56}
            magnetStrength={3}
            tilt={11}
            scale={1.06}
          >
            <Button
              onClick={() => void pwa.updateServiceWorker()}
              aria-label="Actualizar aplicación"
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/15 px-4 py-2 text-xs font-medium text-amber-200 shadow-lg backdrop-blur-md transition-colors hover:bg-amber-400/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Actualizar
            </Button>
          </Magnet>
        )}

        {pwa.canInstall && (
          <Magnet
            padding={56}
            magnetStrength={3}
            tilt={11}
            scale={1.06}
          >
            <Button
              onClick={() => void pwa.promptInstall()}
              aria-label="Instalar aplicación"
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-amber-200/15 bg-stone-900/80 px-4 py-2 text-xs font-medium text-stone-200 shadow-lg backdrop-blur-md transition-colors hover:border-amber-400/35 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
            >
              <Download className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              Instalar
            </Button>
          </Magnet>
        )}

        {layout.isDesktop && (
          <Magnet
            padding={56}
            magnetStrength={3}
            tilt={11}
            scale={1.06}
          >
            <Button
              onClick={layout.reset}
              aria-label="Reordenar tarjetas"
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-amber-200/15 bg-stone-900/80 px-4 py-2 text-xs font-medium text-stone-200 shadow-lg backdrop-blur-md transition-colors hover:border-amber-400/35 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reordenar
            </Button>
          </Magnet>
        )}

        <Suspense fallback={null}>
          <SettingsDialog
            activeUser={activeUser}
            users={users}
            onSelectUser={handleSelectUser}
          />
        </Suspense>
      </div>
    </main>
  );
}

export default App;
