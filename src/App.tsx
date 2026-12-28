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
import { Play, Square, Minus, Plus, Timer, Pause, RotateCcw, Check, BarChart3, BookOpen, Download, RefreshCw, Volume2, VolumeX, WifiOff } from 'lucide-react';
import BorderGlow from '@/components/BorderGlow';
import CountUp from '@/components/CountUp';
import { DraggableCard, freePositionCoordinates } from '@/components/DraggableCard';
import Magnet from '@/components/Magnet';
import ParticleRays from '@/components/ParticleRays';
import { TempoPresets } from '@/components/TempoPresets';
import { ShortcutsPopover } from '@/components/ShortcutsPopover';
import {
  BeatIndicators,
  defaultAccentsForSignature,
  nextBeatAccent,
  nextGapPattern,
  type GapPattern,
} from '@/components/BeatIndicators';
import {
  DEFAULT_TOOLBAR_ORDER,
  DraggableToolbarItem,
  type ToolbarButtonId,
} from '@/components/DraggableToolbarItem';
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
import {
  DEFAULT_METRONOME_SOUND,
  DEFAULT_METRONOME_VOLUME,
  METRONOME_SOUNDS,
  scheduleMetronomeClick,
  type BeatAccent,
  type MetronomeSound,
} from '@/lib/metronomeAudio';
import {
  MAX_BPM,
  MIN_BPM,
  MÄLZEL_SCALE,
  PRESETS,
  TAP_TEMPO_RESET_MS,
  TIME_SIGNATURE_CONFIG,
  computeTapBpm,
  nearestScaleIndex,
  nextTimeSignature,
  type TimeSignature,
} from '@/lib/tempo';
import { cn } from '@/lib/utils';

const POMODORO_SOUND_STORAGE_KEY = 'metronomo:pomodoro-sound:v1';
const METRONOME_SOUND_STORAGE_KEY = 'metronomo:sound:v1';
const METRONOME_VOLUME_STORAGE_KEY = 'metronomo:volume:v1';
const TOOLBAR_ORDER_STORAGE_KEY = 'metronomo:toolbar-order:v1';

function readStoredPomodoroSound(): boolean {
  try {
    return window.localStorage.getItem(POMODORO_SOUND_STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

function readStoredMetronomeSound(): MetronomeSound {
  try {
    const raw = window.localStorage.getItem(METRONOME_SOUND_STORAGE_KEY);
    if (METRONOME_SOUNDS.some((item) => item.id === raw)) {
      return raw as MetronomeSound;
    }
    return DEFAULT_METRONOME_SOUND;
  } catch {
    return DEFAULT_METRONOME_SOUND;
  }
}

function readStoredMetronomeVolume(): number {
  try {
    const raw = window.localStorage.getItem(METRONOME_VOLUME_STORAGE_KEY);
    if (raw === null) return DEFAULT_METRONOME_VOLUME;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return DEFAULT_METRONOME_VOLUME;
    return Math.min(1, Math.max(0, parsed));
  } catch {
    return DEFAULT_METRONOME_VOLUME;
  }
}

function readStoredToolbarOrder(): ToolbarButtonId[] {
  try {
    const raw = window.localStorage.getItem(TOOLBAR_ORDER_STORAGE_KEY);
    if (!raw) return [...DEFAULT_TOOLBAR_ORDER];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_TOOLBAR_ORDER];
    const valid = parsed.filter((id): id is ToolbarButtonId =>
      (DEFAULT_TOOLBAR_ORDER as readonly string[]).includes(String(id))
    );
    const missing = DEFAULT_TOOLBAR_ORDER.filter((id) => !valid.includes(id));
    return [...valid, ...missing];
  } catch {
    return [...DEFAULT_TOOLBAR_ORDER];
  }
}

function App() {
  const [activeBeat, setActiveBeat] = useState(-1);
  const [beatPulse, setBeatPulse] = useState(0);
  const [beatAccents, setBeatAccents] = useState<BeatAccent[]>(() =>
    defaultAccentsForSignature('4/4')
  );
  const [gapPattern, setGapPattern] = useState<GapPattern>(0);
  const [isGapActive, setIsGapActive] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [metronomeSound, setMetronomeSound] = useState<MetronomeSound>(readStoredMetronomeSound);
  const [metronomeVolume, setMetronomeVolume] = useState<number>(readStoredMetronomeVolume);
  const [pomodoroSoundEnabled, setPomodoroSoundEnabled] = useState<boolean>(readStoredPomodoroSound);
  const [toolbarOrder, setToolbarOrder] = useState<ToolbarButtonId[]>(readStoredToolbarOrder);
  const [saveError, setSaveError] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [stats, setStats] = useState<PracticeStatsSummary>(() => computePracticeStats([]));
  const shouldReduceMotion = useReducedMotion();
  const [activeUser, setActiveUser] = useState<string>(() => getActivePracticeUser());
  const [users, setUsers] = useState<string[]>(() => getStoredPracticeUsers());
  const audioCtxRef = useRef<AudioContext | null>(null);
  const playingRef = useRef(false);
  const isMutedRef = useRef(false);
  isMutedRef.current = isMuted;
  const beatAccentsRef = useRef<BeatAccent[]>(beatAccents);
  beatAccentsRef.current = beatAccents;
  const gapPatternRef = useRef<GapPattern>(gapPattern);
  gapPatternRef.current = gapPattern;
  const metronomeSoundRef = useRef<MetronomeSound>(metronomeSound);
  metronomeSoundRef.current = metronomeSound;
  const metronomeVolumeRef = useRef<number>(metronomeVolume);
  metronomeVolumeRef.current = metronomeVolume;
  const pomodoroSoundEnabledRef = useRef(pomodoroSoundEnabled);
  pomodoroSoundEnabledRef.current = pomodoroSoundEnabled;
  const timeSignatureRef = useRef<TimeSignature>('4/4');
  const tapTimestampsRef = useRef<number[]>([]);
  const scheduledOscillatorsRef = useRef<Set<AudioScheduledSourceNode>>(new Set());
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

  const playPomodoroChime = useCallback(() => {
    if (!pomodoroSoundEnabledRef.current) return;
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioContext();
      }
      const ctx = audioCtxRef.current;
      void ctx.resume().catch(() => undefined);
      const now = ctx.currentTime;
      const notes = [523.25, 659.25];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const startAt = now + idx * 0.16;
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.001, startAt);
        gain.gain.exponentialRampToValueAtTime(0.18, startAt + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.45);
        osc.connect(gain).connect(ctx.destination);
        osc.start(startAt);
        osc.stop(startAt + 0.48);
        osc.onended = () => gain.disconnect();
      });
    } catch {
      // Ignore audio errors when AudioContext cannot start without user gesture.
    }
  }, []);

  const practice = usePracticeTimer({
    onSaveSession: saveSession,
    onComplete: playPomodoroChime,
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

  const handleTick = useCallback(({ beat, bar, leadMs }: BeatEvent) => {
    const ctx = audioCtxRef.current;
    if (!ctx || !playingRef.current) return;

    // The worker sends each beat ahead of time; schedule the click on the
    // AudioContext clock so main-thread timer jitter does not shift the pulse.
    const leadSeconds = Math.max(0, leadMs) / 1000;
    const when = ctx.currentTime + leadSeconds;
    const gapBars = gapPatternRef.current;
    const isGapBar = gapBars > 0 && bar % (gapBars + 1) === gapBars;
    const accent = beatAccentsRef.current[beat] ?? (beat === 0 ? 'accent' : 'normal');

    if (!isMutedRef.current && !isGapBar && accent !== 'mute') {
      const isSubdivision = timeSignatureRef.current === '12/8' && beat % 3 !== 0;
      scheduleMetronomeClick(ctx, {
        when,
        beat,
        isSubdivision,
        accent,
        sound: metronomeSoundRef.current,
        volume: metronomeVolumeRef.current,
        onNodeCreated: (node, gain) => {
          scheduledOscillatorsRef.current.add(node);
          node.onended = () => {
            scheduledOscillatorsRef.current.delete(node);
            gain.disconnect();
          };
        },
      });
    }

    const visualTimer = window.setTimeout(() => {
      visualTimersRef.current.delete(visualTimer);
      setActiveBeat(beat);
      setIsGapActive(isGapBar);
      setBeatPulse((pulse) => pulse + 1);
    }, leadSeconds * 1000);
    visualTimersRef.current.add(visualTimer);
  }, []);

  const { isPlaying, bpm, timeSignature, start, stop, changeBpm, changeTimeSignature } =
    useMetronome(handleTick);
  timeSignatureRef.current = timeSignature;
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
      setIsGapActive(false);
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

  const handleCycleTimeSignature = () => {
    const next = nextTimeSignature(timeSignature);
    changeTimeSignature(next);
    setBeatAccents(defaultAccentsForSignature(next));
    setActiveBeat((prev) => (prev >= TIME_SIGNATURE_CONFIG[next].beatsPerBar ? -1 : prev));
  };

  const handleCycleBeatAccent = (index: number) => {
    setBeatAccents((prev) =>
      prev.map((item, i) => (i === index ? nextBeatAccent(item) : item))
    );
  };

  const handleCycleGapPattern = () => {
    setGapPattern((prev) => {
      const next = nextGapPattern(prev);
      if (next === 0) setIsGapActive(false);
      return next;
    });
  };

  const handleTapTempo = useCallback(() => {
    if (isPlaying) return;
    const now = Date.now();
    const prev = tapTimestampsRef.current;
    const nextTaps =
      prev.length > 0 && now - prev[prev.length - 1] > TAP_TEMPO_RESET_MS
        ? [now]
        : [...prev, now].slice(-5);
    tapTimestampsRef.current = nextTaps;
    const nextBpm = computeTapBpm(nextTaps);
    if (nextBpm !== null) {
      changeBpm(nextBpm);
    }
  }, [changeBpm, isPlaying]);

  const toggleMute = useCallback(() => {
    setIsMuted((muted) => {
      const next = !muted;
      if (next) clearScheduledClicks();
      return next;
    });
  }, [clearScheduledClicks]);

  const handleTogglePomodoroSound = useCallback((enabled: boolean) => {
    setPomodoroSoundEnabled(enabled);
    try {
      window.localStorage.setItem(POMODORO_SOUND_STORAGE_KEY, enabled ? '1' : '0');
    } catch {
      // Ignore storage failures in restricted contexts.
    }
  }, []);

  const handleChangeMetronomeSound = useCallback((sound: MetronomeSound) => {
    setMetronomeSound(sound);
    try {
      window.localStorage.setItem(METRONOME_SOUND_STORAGE_KEY, sound);
    } catch {
      // Ignore storage failures in restricted contexts.
    }
  }, []);

  const handleChangeMetronomeVolume = useCallback((volume: number) => {
    const clamped = Math.min(1, Math.max(0, volume));
    setMetronomeVolume(clamped);
    try {
      window.localStorage.setItem(METRONOME_VOLUME_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage failures in restricted contexts.
    }
  }, []);

  const stepScale = useCallback(
    (direction: 1 | -1) => {
      if (direction === -1) {
        const next = [...MÄLZEL_SCALE].reverse().find((m) => m < bpm);
        changeBpm(next ?? MIN_BPM);
      } else {
        const next = MÄLZEL_SCALE.find((m) => m > bpm);
        changeBpm(next ?? MAX_BPM);
      }
    },
    [bpm, changeBpm]
  );

  const shortcutsRef = useRef({
    isPlaying,
    handlePlayStop,
    handleTapTempo,
    toggleMute,
    stepScale,
  });
  shortcutsRef.current = {
    isPlaying,
    handlePlayStop,
    handleTapTempo,
    toggleMute,
    stepScale,
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) {
        return;
      }

      if (event.key === ' ') {
        if (
          event.repeat ||
          target?.closest('button, a, [role="button"], [role="switch"], [role="slider"], [role="checkbox"]')
        ) {
          return;
        }
        event.preventDefault();
        shortcutsRef.current.handlePlayStop();
      } else if (event.key === 't' || event.key === 'T') {
        if (event.repeat) return;
        event.preventDefault();
        shortcutsRef.current.handleTapTempo();
      } else if (event.key === 'm' || event.key === 'M') {
        if (event.repeat) return;
        event.preventDefault();
        shortcutsRef.current.toggleMute();
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        if (target?.closest('[role="slider"], button, a')) return;
        if (shortcutsRef.current.isPlaying) return;
        event.preventDefault();
        shortcutsRef.current.stepScale(event.key === 'ArrowLeft' ? -1 : 1);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const layout = useCardLayout(containerRef);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: freePositionCoordinates })
  );

  const toolbarSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const id = event.active.id as CardId;
    if (id !== 'metronome' && id !== 'pomodoro') return;
    layout.moveBy(id, event.delta);
  };

  const handleToolbarDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setToolbarOrder((prev) => {
      const oldIndex = prev.indexOf(active.id as ToolbarButtonId);
      const newIndex = prev.indexOf(over.id as ToolbarButtonId);
      if (oldIndex === -1 || newIndex === -1) return prev;
      const next = [...prev];
      const [moved] = next.splice(oldIndex, 1);
      next.splice(newIndex, 0, moved);
      try {
        window.localStorage.setItem(TOOLBAR_ORDER_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage failures in restricted contexts.
      }
      return next;
    });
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
          pulseStrength={
            activeBeat === 0
              ? 1.1
              : activeBeat > 0
                ? timeSignature === '12/8' && activeBeat % 3 !== 0
                  ? 0.35
                  : 0.7
                : 0
          }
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
          <BeatIndicators
            timeSignature={timeSignature}
            activeBeat={activeBeat}
            accents={beatAccents}
            onCycleAccent={handleCycleBeatAccent}
            gapPattern={gapPattern}
            onCycleGapPattern={handleCycleGapPattern}
            isGapActive={isGapActive}
          />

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
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <Button
                onClick={handleCycleTimeSignature}
                aria-label={`Cambiar ritmo: ${timeSignature}`}
                data-testid="time-signature-button"
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-stone-800 bg-stone-900/70 text-xs font-medium text-stone-400 hover:border-amber-400/40 hover:text-stone-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              >
                <span>Ritmo</span>
                <span className="text-amber-400 font-semibold tabular-nums">{timeSignature}</span>
              </Button>
              <Button
                onClick={handleTapTempo}
                disabled={isPlaying}
                aria-label="Tap tempo"
                data-testid="tap-tempo-button"
                className="inline-flex items-center px-3.5 py-1.5 rounded-full border border-stone-800 bg-stone-900/70 text-xs font-medium text-stone-300 hover:border-amber-400/40 hover:text-amber-300 transition-colors disabled:opacity-40 data-[disabled]:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              >
                Tap
              </Button>
              <Button
                onClick={toggleMute}
                aria-label={isMuted ? 'Activar sonido' : 'Silenciar metrónomo'}
                aria-pressed={isMuted}
                data-testid="mute-button"
                className={cn(
                  'inline-flex items-center justify-center w-8 h-8 rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                  isMuted
                    ? 'border-red-500/40 bg-red-500/15 text-red-400 hover:bg-red-500/25'
                    : 'border-stone-800 bg-stone-900/70 text-stone-400 hover:border-amber-400/40 hover:text-stone-200'
                )}
              >
                {isMuted ? (
                  <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </Button>
            </div>
          </div>

          <div className="flex items-center justify-center gap-4 mb-8">
            <Magnet padding={56} magnetStrength={3} tilt={11} scale={1.06} disabled={isPlaying || !canDecrement}>
              <Button
                onClick={() => stepScale(-1)}
                disabled={isPlaying || !canDecrement}
                aria-label="Bajar tempo"
                className="tempo-step-btn w-12 h-12 rounded-full text-stone-300 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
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
                className="tempo-step-btn w-12 h-12 rounded-full text-stone-300 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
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

      <DndContext sensors={toolbarSensors} onDragEnd={handleToolbarDragEnd}>
        <div
          data-testid="bottom-toolbar"
          className="fixed bottom-4 right-4 z-20 flex max-w-[calc(100vw-2rem)] flex-wrap items-center justify-end gap-2 pb-[env(safe-area-inset-bottom)] pr-[env(safe-area-inset-right)]"
        >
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

          {toolbarOrder.map((itemId) => {
            if (itemId === 'install') {
              if (!pwa.canInstall) return null;
              return (
                <DraggableToolbarItem key="install" id="install">
                  <Magnet padding={56} magnetStrength={3} tilt={11} scale={1.06}>
                    <Button
                      onClick={() => void pwa.promptInstall()}
                      aria-label="Instalar aplicación"
                      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-amber-200/15 bg-stone-900/80 px-4 py-2 text-xs font-medium text-stone-200 shadow-lg backdrop-blur-md transition-colors hover:border-amber-400/35 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                    >
                      <Download className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                      Instalar
                    </Button>
                  </Magnet>
                </DraggableToolbarItem>
              );
            }
            if (itemId === 'reorder') {
              if (!layout.isDesktop) return null;
              return (
                <DraggableToolbarItem key="reorder" id="reorder">
                  <Magnet padding={56} magnetStrength={3} tilt={11} scale={1.06}>
                    <Button
                      onClick={layout.reset}
                      aria-label="Reordenar tarjetas"
                      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-amber-200/15 bg-stone-900/80 px-4 py-2 text-xs font-medium text-stone-200 shadow-lg backdrop-blur-md transition-colors hover:border-amber-400/35 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Reordenar
                    </Button>
                  </Magnet>
                </DraggableToolbarItem>
              );
            }
            if (itemId === 'shortcuts') {
              return (
                <DraggableToolbarItem key="shortcuts" id="shortcuts">
                  <ShortcutsPopover />
                </DraggableToolbarItem>
              );
            }
            return (
              <DraggableToolbarItem key="settings" id="settings">
                <Suspense fallback={null}>
                  <SettingsDialog
                    activeUser={activeUser}
                    users={users}
                    onSelectUser={handleSelectUser}
                    pomodoroSoundEnabled={pomodoroSoundEnabled}
                    onTogglePomodoroSound={handleTogglePomodoroSound}
                    metronomeSound={metronomeSound}
                    onChangeMetronomeSound={handleChangeMetronomeSound}
                    metronomeVolume={metronomeVolume}
                    onChangeMetronomeVolume={handleChangeMetronomeVolume}
                  />
                </Suspense>
              </DraggableToolbarItem>
            );
          })}
        </div>
      </DndContext>
    </main>
  );
}

export default App;
