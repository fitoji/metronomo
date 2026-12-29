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
import { Play, Square, Minus, Plus, Timer, Pause, RotateCcw, Check, BarChart3, BookOpen, Download, Piano, RefreshCw, Volume2, VolumeX, WifiOff } from 'lucide-react';
import BorderGlow from '@/components/BorderGlow';
import CountUp from '@/components/CountUp';
import { DraggableCard, freePositionCoordinates } from '@/components/DraggableCard';
import Magnet from '@/components/Magnet';
import ParticleRays from '@/components/ParticleRays';
import { TempoPresets } from '@/components/TempoPresets';
import { ShortcutsPopover } from '@/components/ShortcutsPopover';
import { RepertoireCard } from '@/components/RepertoireCard';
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
const MidiPracticeCard = lazy(() =>
  import('@/components/MidiPracticeCard').then((m) => ({ default: m.MidiPracticeCard }))
);
import { useCardLayout } from '@/hooks/useCardLayout';
import { useMetronome, type BeatEvent } from '@/hooks/useMetronome';
import { useMidiInput } from '@/hooks/useMidiInput';
import { usePracticeTimer, formatDuration, POMODORO_LONG_MINUTES, POMODORO_MINUTES } from '@/hooks/usePracticeTimer';
import { usePwa } from '@/hooks/usePwa';
import { useWakeLock } from '@/hooks/useWakeLock';
import { CARD_GAP_PX, clampCardGap, type CardId } from '@/lib/layout';
import {
  exportPracticeData,
  getActivePracticeUser,
  getPracticeSummary,
  getStoredPracticeUsers,
  getUserSettings,
  importPracticeData,
  listMidiSessions,
  listPracticeSessions,
  listPracticeUsers,
  saveMidiSession,
  savePracticeSession,
  setActivePracticeUser,
  setUserSetting,
  type SavePracticeSessionInput,
  type UserSettingsRecord,
} from '@/lib/practiceDb';
import {
  computeMidiStats,
  computePracticeStats,
  type MidiStatsSummary,
  type PracticeStatsSummary,
} from '@/lib/practiceStats';
import {
  FP30X_TUNING_PRESETS,
  readStoredSoundPresets,
  ROLAND_FP30X_DEFAULT_OUTPUT_CHANNEL,
  ROLAND_FP30X_TONES,
  writeStoredSoundPresets,
  type RolandSoundPreset,
} from '@/lib/rolandFp30x';
import {
  evaluateNoteOnset,
  shouldClusterOnset,
  summarizeRhythmSession,
  type BeatTarget,
  type RhythmEvaluation,
  type RhythmGridMode,
  type RhythmSessionStats,
} from '@/lib/rhythmEval';
import {
  readActiveRepertoireListId,
  readDailyGoalMinutes,
  readRepertoireLists,
  writeActiveRepertoireListId,
  writeDailyGoalMinutes,
  writeRepertoireLists,
  type RepertoireList,
  type RepertoirePreset,
} from '@/lib/repertoire';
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
const COUNT_IN_STORAGE_KEY = 'metronomo:count-in:v1';
const TOOLBAR_ORDER_STORAGE_KEY = 'metronomo:toolbar-order:v1';
const MINIMIZED_CARDS_STORAGE_KEY = 'metronomo:minimized-cards:v1';
const PRESETS_MINIMIZED_STORAGE_KEY = 'metronomo:presets-minimized:v1';
const CARD_GAP_STORAGE_KEY = 'metronomo:card-gap:v1';
const MIDI_CALIBRATION_STORAGE_KEY = 'metronomo:midi-calibration-ms:v1';
const MIDI_OUTPUT_CHANNEL_STORAGE_KEY = 'metronomo:midi-output-channel:v1';

function readStoredCardGap(): number {
  try {
    const raw = window.localStorage.getItem(CARD_GAP_STORAGE_KEY);
    if (raw === null) return CARD_GAP_PX;
    return clampCardGap(Number(raw));
  } catch {
    return CARD_GAP_PX;
  }
}

function readStoredPresetsMinimized(): boolean {
  try {
    return window.localStorage.getItem(PRESETS_MINIMIZED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function readStoredMinimizedCards(): Record<CardId, boolean> {
  try {
    const raw = window.localStorage.getItem(MINIMIZED_CARDS_STORAGE_KEY);
    if (!raw) return { metronome: false, pomodoro: false, repertoire: false, midi: false };
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return {
      metronome: Boolean(parsed?.metronome),
      pomodoro: Boolean(parsed?.pomodoro),
      repertoire: Boolean(parsed?.repertoire),
      midi: Boolean(parsed?.midi),
    };
  } catch {
    return { metronome: false, pomodoro: false, repertoire: false, midi: false };
  }
}

function readStoredCountIn(): boolean {
  try {
    return window.localStorage.getItem(COUNT_IN_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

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
  const [countInEnabled, setCountInEnabled] = useState<boolean>(readStoredCountIn);
  const [isCountingIn, setIsCountingIn] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [metronomeSound, setMetronomeSound] = useState<MetronomeSound>(readStoredMetronomeSound);
  const [metronomeVolume, setMetronomeVolume] = useState<number>(readStoredMetronomeVolume);
  const [pomodoroSoundEnabled, setPomodoroSoundEnabled] = useState<boolean>(readStoredPomodoroSound);
  const [toolbarOrder, setToolbarOrder] = useState<ToolbarButtonId[]>(readStoredToolbarOrder);
  const [minimizedCards, setMinimizedCards] = useState<Record<CardId, boolean>>(
    readStoredMinimizedCards
  );
  const [presetsMinimized, setPresetsMinimized] = useState<boolean>(readStoredPresetsMinimized);
  const [cardGap, setCardGap] = useState<number>(readStoredCardGap);
  const [saveError, setSaveError] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [stats, setStats] = useState<PracticeStatsSummary>(() => computePracticeStats([]));
  const [midiStats, setMidiStats] = useState<MidiStatsSummary>(() => computeMidiStats([]));
  const shouldReduceMotion = useReducedMotion();
  const [activeUser, setActiveUser] = useState<string>(() => getActivePracticeUser());
  const [users, setUsers] = useState<string[]>(() => getStoredPracticeUsers());
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState<number>(() =>
    readDailyGoalMinutes(getActivePracticeUser())
  );
  const [repertoireLists, setRepertoireLists] = useState<RepertoireList[]>(() =>
    readRepertoireLists(getActivePracticeUser())
  );
  const [activeRepertoireListId, setActiveRepertoireListId] = useState<string>(() => {
    const user = getActivePracticeUser();
    return readActiveRepertoireListId(user, readRepertoireLists(user));
  });
  const audioCtxRef = useRef<AudioContext | null>(null);
  const playingRef = useRef(false);
  const isMutedRef = useRef(false);
  isMutedRef.current = isMuted;
  const beatAccentsRef = useRef<BeatAccent[]>(beatAccents);
  beatAccentsRef.current = beatAccents;
  const gapPatternRef = useRef<GapPattern>(gapPattern);
  gapPatternRef.current = gapPattern;
  const isCountingInRef = useRef(false);
  const metronomeSoundRef = useRef<MetronomeSound>(metronomeSound);
  metronomeSoundRef.current = metronomeSound;
  const metronomeVolumeRef = useRef<number>(metronomeVolume);
  metronomeVolumeRef.current = metronomeVolume;
  const pomodoroSoundEnabledRef = useRef(pomodoroSoundEnabled);
  pomodoroSoundEnabledRef.current = pomodoroSoundEnabled;
  const timeSignatureRef = useRef<TimeSignature>('4/4');
  const bpmRef = useRef<number>(120);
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
  const practiceStartRef = useRef(practice.start);
  practiceStartRef.current = practice.start;

  const applyDbSettings = useCallback((settings: UserSettingsRecord) => {
    if (METRONOME_SOUNDS.some((item) => item.id === settings.metronomeSound)) {
      const sound = settings.metronomeSound as MetronomeSound;
      setMetronomeSound(sound);
      try {
        window.localStorage.setItem(METRONOME_SOUND_STORAGE_KEY, sound);
      } catch {
        // Ignore storage errors.
      }
    }
    if (typeof settings.metronomeVolume === 'number' && Number.isFinite(settings.metronomeVolume)) {
      const volume = Math.min(1, Math.max(0, settings.metronomeVolume));
      setMetronomeVolume(volume);
      try {
        window.localStorage.setItem(METRONOME_VOLUME_STORAGE_KEY, String(volume));
      } catch {
        // Ignore storage errors.
      }
    }
    if (typeof settings.pomodoroSoundEnabled === 'boolean') {
      setPomodoroSoundEnabled(settings.pomodoroSoundEnabled);
      try {
        window.localStorage.setItem(
          POMODORO_SOUND_STORAGE_KEY,
          settings.pomodoroSoundEnabled ? '1' : '0'
        );
      } catch {
        // Ignore storage errors.
      }
    }
    if (typeof settings.countInEnabled === 'boolean') {
      setCountInEnabled(settings.countInEnabled);
      try {
        window.localStorage.setItem(COUNT_IN_STORAGE_KEY, settings.countInEnabled ? '1' : '0');
      } catch {
        // Ignore storage errors.
      }
    }
    if (
      typeof settings.dailyGoalMinutes === 'number' &&
      Number.isFinite(settings.dailyGoalMinutes) &&
      settings.dailyGoalMinutes >= 5 &&
      settings.dailyGoalMinutes <= 480
    ) {
      const mins = Math.round(settings.dailyGoalMinutes);
      setDailyGoalMinutes(mins);
      writeDailyGoalMinutes(getActivePracticeUser(), mins);
    }
    if (Array.isArray(settings.toolbarOrder)) {
      const valid = settings.toolbarOrder.filter((id): id is ToolbarButtonId =>
        (DEFAULT_TOOLBAR_ORDER as readonly string[]).includes(String(id))
      );
      if (valid.length > 0) {
        const missing = DEFAULT_TOOLBAR_ORDER.filter((id) => !valid.includes(id));
        const nextOrder = [...valid, ...missing];
        setToolbarOrder(nextOrder);
        try {
          window.localStorage.setItem(TOOLBAR_ORDER_STORAGE_KEY, JSON.stringify(nextOrder));
        } catch {
          // Ignore storage errors.
        }
      }
    }
    if (typeof settings.minimizedCards === 'object' && settings.minimizedCards !== null) {
      const m = settings.minimizedCards as Record<string, unknown>;
      const nextMinimized = {
        metronome: Boolean(m.metronome),
        pomodoro: Boolean(m.pomodoro),
        repertoire: Boolean(m.repertoire),
        midi: Boolean(m.midi),
      };
      setMinimizedCards(nextMinimized);
      try {
        window.localStorage.setItem(MINIMIZED_CARDS_STORAGE_KEY, JSON.stringify(nextMinimized));
      } catch {
        // Ignore storage errors.
      }
    }
    if (typeof settings.presetsMinimized === 'boolean') {
      setPresetsMinimized(settings.presetsMinimized);
      try {
        window.localStorage.setItem(
          PRESETS_MINIMIZED_STORAGE_KEY,
          settings.presetsMinimized ? '1' : '0'
        );
      } catch {
        // Ignore storage errors.
      }
    }
    if (typeof settings.cardGap === 'number' && Number.isFinite(settings.cardGap)) {
      const nextGap = clampCardGap(settings.cardGap);
      setCardGap(nextGap);
      try {
        window.localStorage.setItem(CARD_GAP_STORAGE_KEY, String(nextGap));
      } catch {
        // Ignore storage errors.
      }
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      getPracticeSummary(),
      listPracticeSessions(200),
      listPracticeUsers(),
      getUserSettings().catch(() => ({})),
    ])
      .then(([summary, sessions, knownUsers, dbSettings]) => {
        if (!cancelled) {
          practice.hydrateSummary(summary);
          setStats(computePracticeStats(sessions));
          setUsers(knownUsers);
          applyDbSettings(dbSettings);
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [applyDbSettings, practice.hydrateSummary]);

  const handleSelectUser = useCallback(
    async (name: string) => {
      if (practice.status !== 'idle') {
        practice.reset();
      }
      const nextUser = setActivePracticeUser(name);
      setActiveUser(nextUser);
      setUsers(getStoredPracticeUsers());
      setDailyGoalMinutes(readDailyGoalMinutes(nextUser));
      const nextLists = readRepertoireLists(nextUser);
      setRepertoireLists(nextLists);
      setActiveRepertoireListId(readActiveRepertoireListId(nextUser, nextLists));
      setSaveError(false);
      practice.hydrateSummary({ totalSeconds: 0, totalPomodoros: 0 });
      setStats(computePracticeStats([]));

      try {
        const [summary, sessions, knownUsers, dbSettings] = await Promise.all([
          getPracticeSummary(),
          listPracticeSessions(200),
          listPracticeUsers(),
          getUserSettings().catch(() => ({})),
        ]);
        practice.hydrateSummary(summary);
        setStats(computePracticeStats(sessions));
        setUsers(knownUsers);
        applyDbSettings(dbSettings);
      } catch {
        // Keep empty state when DB is unavailable (e.g. in unit tests)
      }
    },
    [applyDbSettings, practice]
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

  const handleTick = useCallback(({ beat, bar, leadMs, targetTimeMs, isSubdivision }: BeatEvent) => {
    const ctx = audioCtxRef.current;
    if (!ctx || !playingRef.current) return;

    // The worker sends each beat ahead of time; schedule the click on the
    // AudioContext clock so main-thread timer jitter does not shift the pulse.
    const leadSeconds = Math.max(0, leadMs) / 1000;
    const when = ctx.currentTime + leadSeconds;
    const outputLatencyMs =
      typeof ctx.outputLatency === 'number' && Number.isFinite(ctx.outputLatency)
        ? ctx.outputLatency * 1000
        : 0;
    const { subdivisions } = TIME_SIGNATURE_CONFIG[timeSignatureRef.current];
    const beatIntervalMs =
      60000 / bpmRef.current / (rhythmGridModeRef.current === 'all' ? subdivisions : 1);
    beatTargetsRef.current.push({
      timeMs: targetTimeMs + outputLatencyMs + midiCalibrationOffsetRef.current,
      isSubdivision,
      beatIntervalMs,
    });
    if (beatTargetsRef.current.length > 32) {
      beatTargetsRef.current.shift();
    }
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
      if (isCountingInRef.current && bar >= 1) {
        isCountingInRef.current = false;
        setIsCountingIn(false);
        practiceStartRef.current();
      }
    }, leadSeconds * 1000);
    visualTimersRef.current.add(visualTimer);
  }, []);

  const { isPlaying, bpm, timeSignature, start, stop, changeBpm, changeTimeSignature } =
    useMetronome(handleTick);
  timeSignatureRef.current = timeSignature;
  bpmRef.current = bpm;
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
      isCountingInRef.current = false;
      setIsCountingIn(false);
      stop();
      setActiveBeat(-1);
      setIsGapActive(false);
      clearScheduledClicks();
      if (midi.status === 'connected' && rhythmDeltasRef.current.length >= 4) {
        const summary = summarizeRhythmSession(
          rhythmDeltasRef.current,
          unmatchedCountRef.current
        );
        void saveMidiSession({
          bpm,
          avgOffsetMs: summary.avgOffsetMs,
          stdDevMs: summary.stdDevMs,
          accuracyPct: summary.accuracyPct,
          notesEvaluated: summary.evaluatedCount,
        })
          .then(() => listMidiSessions(30))
          .then((rows) => setMidiStats(computeMidiStats(rows)))
          .catch(() => undefined);
      }
      return;
    }
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioContext();
    }
    beatTargetsRef.current = [];
    lastClusterStartRef.current = null;
    playingRef.current = true;
    void audioCtxRef.current.resume().catch(() => undefined);
    start();
  };

  const handleToggleCountIn = useCallback((enabled: boolean) => {
    setCountInEnabled(enabled);
    try {
      window.localStorage.setItem(COUNT_IN_STORAGE_KEY, enabled ? '1' : '0');
    } catch {
      // Ignore storage failures in restricted contexts.
    }
    void setUserSetting('countInEnabled', enabled).catch(() => undefined);
  }, []);

  const handleStartPractice = () => {
    if (isCountingIn) {
      isCountingInRef.current = false;
      setIsCountingIn(false);
      playingRef.current = false;
      stop();
      setActiveBeat(-1);
      setIsGapActive(false);
      clearScheduledClicks();
      return;
    }
    if (practice.status === 'idle' && countInEnabled && !isPlaying) {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioContext();
      }
      isCountingInRef.current = true;
      setIsCountingIn(true);
      playingRef.current = true;
      void audioCtxRef.current.resume().catch(() => undefined);
      start();
      return;
    }
    practice.start();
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
    void setUserSetting('pomodoroSoundEnabled', enabled).catch(() => undefined);
  }, []);

  const handleChangeMetronomeSound = useCallback((sound: MetronomeSound) => {
    setMetronomeSound(sound);
    try {
      window.localStorage.setItem(METRONOME_SOUND_STORAGE_KEY, sound);
    } catch {
      // Ignore storage failures in restricted contexts.
    }
    void setUserSetting('metronomeSound', sound).catch(() => undefined);
  }, []);

  const handleChangeMetronomeVolume = useCallback((volume: number) => {
    const clamped = Math.min(1, Math.max(0, volume));
    setMetronomeVolume(clamped);
    try {
      window.localStorage.setItem(METRONOME_VOLUME_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage failures in restricted contexts.
    }
    void setUserSetting('metronomeVolume', clamped).catch(() => undefined);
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

  const handleChangeCardGap = useCallback((gap: number) => {
    const clamped = clampCardGap(gap);
    setCardGap(clamped);
    try {
      window.localStorage.setItem(CARD_GAP_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage failures in restricted contexts.
    }
    void setUserSetting('cardGap', clamped).catch(() => undefined);
  }, []);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const layout = useCardLayout(containerRef, cardGap);

  const beatTargetsRef = useRef<BeatTarget[]>([]);
  const rhythmDeltasRef = useRef<number[]>([]);
  const unmatchedCountRef = useRef(0);
  const lastClusterStartRef = useRef<number | null>(null);
  const [rhythmGridMode, setRhythmGridMode] = useState<RhythmGridMode>('main');
  const rhythmGridModeRef = useRef<RhythmGridMode>(rhythmGridMode);
  rhythmGridModeRef.current = rhythmGridMode;

  const [midiCalibrationOffsetMs, setMidiCalibrationOffsetMs] = useState<number>(() => {
    try {
      const raw = window.localStorage.getItem(MIDI_CALIBRATION_STORAGE_KEY);
      const parsed = raw ? Number(raw) : 0;
      return Number.isFinite(parsed) ? Math.max(-100, Math.min(100, parsed)) : 0;
    } catch {
      return 0;
    }
  });
  const midiCalibrationOffsetRef = useRef(midiCalibrationOffsetMs);
  midiCalibrationOffsetRef.current = midiCalibrationOffsetMs;

  const [lastRhythmEval, setLastRhythmEval] = useState<RhythmEvaluation | null>(null);
  const [rhythmStats, setRhythmStats] = useState<RhythmSessionStats>(() =>
    summarizeRhythmSession([])
  );

  const handleChangeMidiCalibration = useCallback((offsetMs: number) => {
    const clamped = Math.max(-100, Math.min(100, Math.round(offsetMs)));
    setMidiCalibrationOffsetMs(clamped);
    try {
      window.localStorage.setItem(MIDI_CALIBRATION_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const handleResetRhythmStats = useCallback(() => {
    rhythmDeltasRef.current = [];
    unmatchedCountRef.current = 0;
    lastClusterStartRef.current = null;
    setLastRhythmEval(null);
    setRhythmStats(summarizeRhythmSession([]));
  }, []);

  const midi = useMidiInput({
    onMidiEvent: (event) => {
      if (event.type !== 'noteon' || !playingRef.current) return;
      if (shouldClusterOnset(event.timestamp, lastClusterStartRef.current)) return;
      lastClusterStartRef.current = event.timestamp;
      const evaluation = evaluateNoteOnset(
        event.timestamp,
        beatTargetsRef.current,
        rhythmGridModeRef.current
      );
      setLastRhythmEval(evaluation);
      if (evaluation.deltaMs !== null) {
        rhythmDeltasRef.current.push(evaluation.deltaMs);
      } else {
        unmatchedCountRef.current += 1;
      }
      setRhythmStats(
        summarizeRhythmSession(rhythmDeltasRef.current, unmatchedCountRef.current)
      );
    },
  });
  const [midiCardVisible, setMidiCardVisible] = useState(false);
  const [midiOutputChannel, setMidiOutputChannel] = useState<number>(() => {
    try {
      const raw = window.localStorage.getItem(MIDI_OUTPUT_CHANNEL_STORAGE_KEY);
      const parsed = raw ? Number(raw) : ROLAND_FP30X_DEFAULT_OUTPUT_CHANNEL;
      return Number.isFinite(parsed) && parsed >= 1 && parsed <= 16
        ? Math.round(parsed)
        : ROLAND_FP30X_DEFAULT_OUTPUT_CHANNEL;
    } catch {
      return ROLAND_FP30X_DEFAULT_OUTPUT_CHANNEL;
    }
  });
  const [soundPresets, setSoundPresets] = useState<RolandSoundPreset[]>(() =>
    readStoredSoundPresets()
  );
  const [activeSoundPresetId, setActiveSoundPresetId] = useState<string | null>(null);

  const handleChangeMidiOutputChannel = useCallback((nextChannel: number) => {
    const clamped = Math.max(1, Math.min(16, Math.round(nextChannel)));
    setMidiOutputChannel(clamped);
    try {
      window.localStorage.setItem(MIDI_OUTPUT_CHANNEL_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const handleSaveSoundPreset = useCallback(
    (
      name: string,
      toneId: string,
      ccValues: Record<number, number>,
      tuningHz: number,
      transposeSemitones: number
    ) => {
      const next: RolandSoundPreset = {
        id: `midi-preset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        toneId,
        ccValues,
        tuningHz,
        transposeSemitones,
      };
      setSoundPresets((prev) => {
        const updated = [next, ...prev];
        writeStoredSoundPresets(updated);
        return updated;
      });
      setActiveSoundPresetId(next.id);
    },
    []
  );

  const handleApplySoundPreset = useCallback(
    (preset: RolandSoundPreset) => {
      const tone = ROLAND_FP30X_TONES.find((t) => t.id === preset.toneId);
      if (tone) {
        midi.sendTone(tone.msb, tone.lsb, tone.pc, midiOutputChannel);
      }
      for (const [cc, val] of Object.entries(preset.ccValues)) {
        midi.sendControlChange(Number(cc), val, midiOutputChannel);
      }
      const tuning = FP30X_TUNING_PRESETS.find((p) => p.hz === preset.tuningHz);
      if (tuning) {
        midi.sendRpn(0x00, 0x01, tuning.msb, tuning.lsb, midiOutputChannel);
      }
      midi.sendRpn(
        0x00,
        0x02,
        64 + Math.max(-12, Math.min(12, Math.round(preset.transposeSemitones))),
        undefined,
        midiOutputChannel
      );
      setActiveSoundPresetId(preset.id);
    },
    [midi, midiOutputChannel]
  );

  const handleDeleteSoundPreset = useCallback((id: string) => {
    setSoundPresets((prev) => {
      const updated = prev.filter((p) => p.id !== id);
      writeStoredSoundPresets(updated);
      return updated;
    });
    setActiveSoundPresetId((prev) => (prev === id ? null : prev));
  }, []);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: freePositionCoordinates })
  );

  const toolbarSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } })
  );

  const handleChangeDailyGoal = useCallback(
    (minutes: number) => {
      setDailyGoalMinutes(minutes);
      writeDailyGoalMinutes(activeUser, minutes);
      void setUserSetting('dailyGoalMinutes', minutes).catch(() => undefined);
    },
    [activeUser]
  );

  const updateActiveListItems = useCallback(
    (updater: (items: RepertoirePreset[]) => RepertoirePreset[]) => {
      setRepertoireLists((prev) => {
        const next = prev.map((list) =>
          list.id === activeRepertoireListId ? { ...list, items: updater(list.items) } : list
        );
        writeRepertoireLists(activeUser, next);
        return next;
      });
    },
    [activeRepertoireListId, activeUser]
  );

  const handleSelectRepertoireList = useCallback(
    (listId: string) => {
      setActiveRepertoireListId(listId);
      writeActiveRepertoireListId(activeUser, listId);
    },
    [activeUser]
  );

  const handleCreateRepertoireList = useCallback(
    (name: string) => {
      const newList: RepertoireList = {
        id: `list-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        items: [],
      };
      setRepertoireLists((prev) => {
        const next = [...prev, newList];
        writeRepertoireLists(activeUser, next);
        return next;
      });
      setActiveRepertoireListId(newList.id);
      writeActiveRepertoireListId(activeUser, newList.id);
    },
    [activeUser]
  );

  const handleRenameRepertoireList = useCallback(
    (listId: string, name: string) => {
      setRepertoireLists((prev) => {
        const next = prev.map((list) => (list.id === listId ? { ...list, name } : list));
        writeRepertoireLists(activeUser, next);
        return next;
      });
    },
    [activeUser]
  );

  const handleDeleteRepertoireList = useCallback(
    (listId: string) => {
      setRepertoireLists((prev) => {
        if (prev.length <= 1) return prev;
        const next = prev.filter((list) => list.id !== listId);
        writeRepertoireLists(activeUser, next);
        if (activeRepertoireListId === listId && next[0]) {
          setActiveRepertoireListId(next[0].id);
          writeActiveRepertoireListId(activeUser, next[0].id);
        }
        return next;
      });
    },
    [activeRepertoireListId, activeUser]
  );

  const handleSaveRepertoirePreset = useCallback(
    (name: string) => {
      const nextItem: RepertoirePreset = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name,
        topic: practice.studyTopic.trim() || name,
        bpm,
        timeSignature,
        done: false,
        ...(midi.status === 'connected' && activeSoundPresetId
          ? { midiSoundPresetId: activeSoundPresetId }
          : midi.status === 'connected' && midi.activeToneId
            ? { midiToneId: midi.activeToneId }
            : {}),
      };
      updateActiveListItems((items) => [nextItem, ...items]);
    },
    [
      activeSoundPresetId,
      bpm,
      midi.activeToneId,
      midi.status,
      practice.studyTopic,
      timeSignature,
      updateActiveListItems,
    ]
  );

  const handleSelectRepertoirePreset = useCallback(
    (preset: RepertoirePreset) => {
      if (isPlaying) return;
      changeBpm(preset.bpm);
      changeTimeSignature(preset.timeSignature);
      setBeatAccents(defaultAccentsForSignature(preset.timeSignature));
      setActiveBeat(-1);
      practice.setStudyTopic(preset.topic);
      if (midi.status === 'connected') {
        if (preset.midiSoundPresetId) {
          const foundPreset = soundPresets.find((p) => p.id === preset.midiSoundPresetId);
          if (foundPreset) {
            handleApplySoundPreset(foundPreset);
            return;
          }
        }
        if (preset.midiToneId) {
          const tone = ROLAND_FP30X_TONES.find((t) => t.id === preset.midiToneId);
          if (tone) {
            midi.sendTone(tone.msb, tone.lsb, tone.pc, midiOutputChannel);
          }
        }
      }
    },
    [
      changeBpm,
      changeTimeSignature,
      handleApplySoundPreset,
      isPlaying,
      midi,
      midiOutputChannel,
      practice,
      soundPresets,
    ]
  );

  const handleTogglePresetDone = useCallback(
    (id: string) => {
      updateActiveListItems((items) =>
        items.map((item) => (item.id === id ? { ...item, done: !item.done } : item))
      );
    },
    [updateActiveListItems]
  );

  const handleUpdatePreset = useCallback(
    (id: string, patch: Pick<RepertoirePreset, 'name' | 'bpm' | 'timeSignature'>) => {
      updateActiveListItems((items) =>
        items.map((item) =>
          item.id === id
            ? { ...item, ...patch, topic: item.topic === item.name ? patch.name : item.topic }
            : item
        )
      );
    },
    [updateActiveListItems]
  );

  const handleDeleteRepertoirePreset = useCallback(
    (id: string) => {
      updateActiveListItems((items) => items.filter((item) => item.id !== id));
    },
    [updateActiveListItems]
  );

  const handleResetDoneInActiveList = useCallback(() => {
    updateActiveListItems((items) => items.map((item) => ({ ...item, done: false })));
  }, [updateActiveListItems]);

  const toggleMinimizePresets = useCallback(() => {
    setPresetsMinimized((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(PRESETS_MINIMIZED_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage failures in restricted contexts.
      }
      void setUserSetting('presetsMinimized', next).catch(() => undefined);
      return next;
    });
  }, []);

  const toggleMinimizeCard = useCallback((id: CardId) => {
    setMinimizedCards((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        window.localStorage.setItem(MINIMIZED_CARDS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage failures in restricted contexts.
      }
      void setUserSetting('minimizedCards', next).catch(() => undefined);
      return next;
    });
  }, []);

  const handleDragEnd = (event: DragEndEvent) => {
    const id = event.active.id as CardId;
    if (id !== 'metronome' && id !== 'pomodoro' && id !== 'repertoire') return;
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
      void setUserSetting('toolbarOrder', next).catch(() => undefined);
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
      const [summary, sessions, midiSessions, dbSettings] = await Promise.all([
        getPracticeSummary(),
        listPracticeSessions(200),
        listMidiSessions(30).catch(() => []),
        getUserSettings().catch(() => ({})),
      ]);
      practice.hydrateSummary(summary);
      setStats(computePracticeStats(sessions));
      setMidiStats(computeMidiStats(midiSessions));
      applyDbSettings(dbSettings);
      setDailyGoalMinutes(readDailyGoalMinutes(activeUser));
      const nextLists = readRepertoireLists(activeUser);
      setRepertoireLists(nextLists);
      setActiveRepertoireListId(readActiveRepertoireListId(activeUser, nextLists));
      return inserted;
    },
    [activeUser, applyDbSettings, practice.hydrateSummary]
  );

  const canDecrement = bpm > MIN_BPM;
  const canIncrement = bpm < MAX_BPM;
  const scaleIndex = MÄLZEL_SCALE.indexOf(bpm);
  const activePresetLabel = PRESETS.find((preset) => preset.bpm === bpm)?.label ?? null;
  const liveTodaySeconds =
    stats.todaySeconds + Math.max(0, practice.totalSeconds - stats.totalSeconds);
  const activeRepertoireList =
    repertoireLists.find((l) => l.id === activeRepertoireListId) ?? repertoireLists[0];
  const activeListItems = activeRepertoireList?.items ?? [];
  const activeListDoneCount = activeListItems.filter((item) => item.done).length;
  const nextPendingPreset = activeListItems.find((item) => !item.done) ?? null;
  const dailyGoalProgress = Math.min(
    100,
    Math.round((liveTodaySeconds / (dailyGoalMinutes * 60)) * 100)
  );

  return (
    <main
      ref={containerRef}
      className={cn(
        'relative min-h-dvh w-full overflow-x-hidden overscroll-contain bg-stone-950 text-stone-100 p-6 pb-20 selection:bg-amber-400/30',
        layout.isDesktop
          ? 'lg:h-dvh lg:overflow-hidden lg:pb-6'
          : 'flex flex-col items-center justify-center gap-3'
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
          customWidth={layout.widths.metronome}
          onResizeWidth={(w) => layout.setCardWidth('metronome', w)}
          onResetWidth={() => layout.resetCardWidth('metronome')}
          minimized={minimizedCards.metronome}
          onToggleMinimize={() => toggleMinimizeCard('metronome')}
          minimizedContent={
            <BorderGlow
              edgeSensitivity={25}
              glowColor="40 90 68"
              backgroundColor="#191613"
              borderRadius={20}
              glowRadius={28}
              glowIntensity={0.9}
              coneSpread={25}
              animated
              colors={['#fbbf24', '#f59e0b', '#fde68a']}
            >
              <div className="flex items-center justify-between gap-3 p-4 pr-20">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    aria-hidden="true"
                    className={cn(
                      'h-3 w-3 shrink-0 rounded-full transition-all duration-100',
                      activeBeat === 0
                        ? 'bg-amber-400 scale-125 shadow-[0_0_12px_rgba(251,191,36,0.8)]'
                        : activeBeat > 0
                          ? 'bg-stone-200 scale-110'
                          : 'bg-stone-700'
                    )}
                  />
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl font-bold tabular-nums tracking-tight text-amber-400">
                        {bpm}
                      </span>
                      <span className="text-xs text-stone-400">BPM</span>
                    </div>
                    <span className="text-[11px] font-medium text-stone-400 tabular-nums">
                      {timeSignature}
                    </span>
                  </div>
                </div>
                <Button
                  onClick={handlePlayStop}
                  aria-label={isPlaying ? 'Detener metrónomo' : 'Iniciar metrónomo'}
                  className={cn(
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                    isPlaying
                      ? 'border border-red-500/30 bg-red-500/15 text-red-400 hover:bg-red-500/25'
                      : 'bg-amber-400 text-stone-950 hover:bg-amber-300'
                  )}
                >
                  {isPlaying ? (
                    <Square className="h-4 w-4 fill-current" />
                  ) : (
                    <Play className="h-4 w-4 fill-current" />
                  )}
                </Button>
              </div>
            </BorderGlow>
          }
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
            minimized={presetsMinimized}
            onToggleMinimize={toggleMinimizePresets}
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
          customWidth={layout.widths.pomodoro}
          onResizeWidth={(w) => layout.setCardWidth('pomodoro', w)}
          onResetWidth={() => layout.resetCardWidth('pomodoro')}
          minimized={minimizedCards.pomodoro}
          onToggleMinimize={() => toggleMinimizeCard('pomodoro')}
          minimizedContent={
            <BorderGlow
              edgeSensitivity={25}
              glowColor="40 90 68"
              backgroundColor="#191613"
              borderRadius={20}
              glowRadius={28}
              glowIntensity={0.9}
              coneSpread={25}
              animated
              colors={['#fbbf24', '#f59e0b', '#fde68a']}
            >
              <div className="overflow-hidden rounded-[inherit]">
                <Progress
                  value={practice.progress}
                  aria-label="Progreso del pomodoro"
                  className="w-full"
                >
                  <ProgressTrack className="block h-1.5 w-full overflow-hidden bg-stone-800/70">
                    <ProgressIndicator className="block h-full bg-gradient-to-r from-amber-500 via-amber-400 to-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.5)] transition-[width] duration-300 ease-out" />
                  </ProgressTrack>
                </Progress>
                <div className="flex items-center justify-between gap-3 p-4 pr-20">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Timer className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                      <span className="text-2xl font-bold tabular-nums tracking-tight text-amber-400">
                        {String(practice.minutes).padStart(2, '0')}:
                        {String(practice.seconds).padStart(2, '0')}
                      </span>
                    </div>
                    <p className="truncate text-[11px] text-stone-400 mt-0.5">
                      {practice.studyTopic.trim() || `${practice.durationMinutes} min`}
                    </p>
                  </div>
                  <Button
                    onClick={practice.status === 'running' ? practice.pause : handleStartPractice}
                    aria-label={
                      practice.status === 'running'
                        ? 'Pausar tiempo de práctica'
                        : isCountingIn
                          ? 'Cancelar cuenta previa'
                          : 'Iniciar tiempo de práctica'
                    }
                    className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                      practice.status === 'running'
                        ? 'border border-orange-300/30 bg-orange-400/15 text-orange-300 hover:bg-orange-400/25'
                        : 'bg-amber-400 text-stone-950 hover:bg-amber-300'
                    )}
                  >
                    {practice.status === 'running' ? (
                      <Pause className="h-4 w-4 fill-current" />
                    ) : isCountingIn ? (
                      <Square className="h-4 w-4 fill-current" />
                    ) : (
                      <Play className="h-4 w-4 fill-current" />
                    )}
                  </Button>
                </div>
              </div>
            </BorderGlow>
          }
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

          <div className="flex items-center justify-center gap-2.5 mb-6">
            <Switch
              id="count-in-switch"
              checked={countInEnabled}
              onCheckedChange={handleToggleCountIn}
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
                  onClick={handleStartPractice}
                  className={cn(
                    'w-full h-12 rounded-xl font-semibold flex items-center justify-center gap-2 focus-visible:outline-none transition-colors active:scale-[0.98]',
                    isCountingIn
                      ? 'border border-amber-400/40 bg-amber-400/15 text-amber-200 hover:bg-amber-400/25 focus-visible:ring-2 focus-visible:ring-amber-400/60'
                      : 'bg-amber-400 text-stone-950 hover:bg-amber-300 shadow-lg shadow-amber-500/20 focus-visible:ring-2 focus-visible:ring-amber-300'
                  )}
                >
                  {isCountingIn ? (
                    <>
                      <Square className="w-4 h-4 fill-current" />
                      Cancelar cuenta previa
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current" />
                      {practice.status === 'paused' ? 'Continuar' : 'Iniciar tiempo de práctica'}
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
                  midiStats={midiStats}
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

        <DraggableCard
          id="repertoire"
          label="repertorio"
          position={layout.positions.repertoire}
          isDesktop={layout.isDesktop}
          isReady={layout.isReady}
          registerRef={layout.setCardElement('repertoire')}
          onResetCard={() => layout.resetCard('repertoire')}
          customWidth={layout.widths.repertoire}
          onResizeWidth={(w) => layout.setCardWidth('repertoire', w)}
          onResetWidth={() => layout.resetCardWidth('repertoire')}
          minimized={minimizedCards.repertoire}
          onToggleMinimize={() => toggleMinimizeCard('repertoire')}
          minimizedContent={
            <BorderGlow
              edgeSensitivity={25}
              glowColor="40 90 68"
              backgroundColor="#191613"
              borderRadius={20}
              glowRadius={28}
              glowIntensity={0.9}
              coneSpread={25}
              animated
              colors={['#fbbf24', '#f59e0b', '#fde68a']}
            >
              <div className="p-4 pr-20 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-stone-100 truncate">
                    {activeRepertoireList?.name ?? 'General'}
                  </span>
                  <span className="text-amber-300 font-semibold tabular-nums shrink-0">
                    {activeListDoneCount}/{activeListItems.length} · {dailyGoalProgress}%
                  </span>
                </div>
                <Progress value={dailyGoalProgress} aria-label="Progreso de meta diaria">
                  <ProgressTrack className="h-1.5 w-full overflow-hidden rounded-full border border-stone-800 bg-stone-900/90">
                    <ProgressIndicator className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300 transition-[width] duration-300 ease-out" />
                  </ProgressTrack>
                </Progress>
                {nextPendingPreset && (
                  <p className="truncate text-[11px] text-stone-400">
                    Siguiente: <span className="text-stone-200">{nextPendingPreset.name}</span> (
                    {nextPendingPreset.bpm} BPM)
                  </p>
                )}
              </div>
            </BorderGlow>
          }
        >
          <RepertoireCard
            todaySeconds={liveTodaySeconds}
            dailyGoalMinutes={dailyGoalMinutes}
            onChangeDailyGoal={handleChangeDailyGoal}
            lists={repertoireLists}
            activeListId={activeRepertoireListId}
            onSelectList={handleSelectRepertoireList}
            onCreateList={handleCreateRepertoireList}
            onRenameList={handleRenameRepertoireList}
            onDeleteList={handleDeleteRepertoireList}
            currentBpm={bpm}
            currentTimeSignature={timeSignature}
            currentTopic={practice.studyTopic}
            isMetronomePlaying={isPlaying}
            onSavePreset={handleSaveRepertoirePreset}
            onSelectPreset={handleSelectRepertoirePreset}
            onTogglePresetDone={handleTogglePresetDone}
            onUpdatePreset={handleUpdatePreset}
            onDeletePreset={handleDeleteRepertoirePreset}
            onResetDoneInActiveList={handleResetDoneInActiveList}
          />
        </DraggableCard>

        {midiCardVisible && (
          <DraggableCard
            id="midi"
            label="piano MIDI"
            position={layout.positions.midi}
            isDesktop={layout.isDesktop}
            isReady={layout.isReady}
            registerRef={layout.setCardElement('midi')}
            onResetCard={() => layout.resetCard('midi')}
            customWidth={layout.widths.midi}
            onResizeWidth={(w) => layout.setCardWidth('midi', w)}
            onResetWidth={() => layout.resetCardWidth('midi')}
            minimized={minimizedCards.midi}
            onToggleMinimize={() => toggleMinimizeCard('midi')}
            minimizedContent={
              <BorderGlow
                edgeSensitivity={25}
                glowColor="40 90 68"
                backgroundColor="#191613"
                borderRadius={20}
                glowRadius={28}
                glowIntensity={0.9}
                coneSpread={25}
                animated
                colors={['#fbbf24', '#f59e0b', '#fde68a']}
              >
                <div className="p-4 pr-20 flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-stone-100">Piano USB MIDI</span>
                  <span className="text-amber-300 font-medium shrink-0">
                    {midi.status === 'connected'
                      ? `${Object.keys(midi.keyboard.pressedNotes).length} activas`
                      : 'Desconectado'}
                  </span>
                </div>
              </BorderGlow>
            }
          >
            <Suspense fallback={null}>
              <MidiPracticeCard
                midi={midi}
                isMetronomePlaying={isPlaying}
                rhythmStats={rhythmStats}
                lastEvaluation={lastRhythmEval}
                gridMode={rhythmGridMode}
                onChangeGridMode={setRhythmGridMode}
                calibrationOffsetMs={midiCalibrationOffsetMs}
                onChangeCalibrationOffset={handleChangeMidiCalibration}
                onResetRhythmStats={handleResetRhythmStats}
                outputChannel={midiOutputChannel}
                onChangeOutputChannel={handleChangeMidiOutputChannel}
                soundPresets={soundPresets}
                activeSoundPresetId={activeSoundPresetId}
                onSaveSoundPreset={handleSaveSoundPreset}
                onApplySoundPreset={handleApplySoundPreset}
                onDeleteSoundPreset={handleDeleteSoundPreset}
              />
            </Suspense>
          </DraggableCard>
        )}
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

          <Magnet padding={56} magnetStrength={3} tilt={11} scale={1.06}>
            <Button
              onClick={() => setMidiCardVisible((prev) => !prev)}
              aria-label="Mostrar u ocultar Piano MIDI"
              aria-pressed={midiCardVisible}
              className={cn(
                'inline-flex min-h-11 items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium shadow-lg backdrop-blur-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                midiCardVisible || midi.status === 'connected'
                  ? 'border-amber-400/40 bg-amber-400/15 text-amber-200 hover:bg-amber-400/25'
                  : 'border-amber-200/15 bg-stone-900/80 text-stone-200 hover:border-amber-400/35 hover:text-amber-200'
              )}
            >
              <Piano className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              Piano MIDI
            </Button>
          </Magnet>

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
                    cardGap={cardGap}
                    onChangeCardGap={handleChangeCardGap}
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
