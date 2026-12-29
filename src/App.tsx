import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { DragEndEvent } from '@dnd-kit/core';
import { FreeModeCanvas } from '@/components/FreeModeCanvas';
import { MetronomePanel } from '@/components/MetronomePanel';
import { MidiRhythmPanel } from '@/components/MidiRhythmPanel';
import { MidiSoundDrawer } from '@/components/MidiSoundDrawer';
import ParticleRays from '@/components/ParticleRays';
import { PomodoroPanel } from '@/components/PomodoroPanel';
import { ScoreStaffPanel } from '@/components/ScoreStaffPanel';
import { StudioWorkspace } from '@/components/StudioWorkspace';
import { TempoPresets } from '@/components/TempoPresets';
import { ShortcutsPopover } from '@/components/ShortcutsPopover';
import { RepertoireCard } from '@/components/RepertoireCard';
import {
  defaultAccentsForSignature,
  nextBeatAccent,
  nextGapPattern,
  type GapPattern,
} from '@/components/BeatIndicators';
import {
  DEFAULT_TOOLBAR_ORDER,
  type ToolbarButtonId,
} from '@/components/DraggableToolbarItem';

const PracticeStatsCard = lazy(() =>
  import('@/components/PracticeStatsCard').then((m) => ({ default: m.PracticeStatsCard }))
);
const SettingsDialog = lazy(() =>
  import('@/components/SettingsDialog').then((m) => ({ default: m.SettingsDialog }))
);
import { useCardLayout } from '@/hooks/useCardLayout';
import { useMetronome, type BeatEvent } from '@/hooks/useMetronome';
import { useMidiInput } from '@/hooks/useMidiInput';
import { useMidiSoundState } from '@/hooks/useMidiSoundState';
import { usePianoViewport } from '@/hooks/usePianoViewport';
import { usePracticeTimer } from '@/hooks/usePracticeTimer';
import { usePwa } from '@/hooks/usePwa';
import { useRepertoire } from '@/hooks/useRepertoire';
import { useStudioWorkspaceState } from '@/hooks/useStudioWorkspaceState';
import { useVisualEffects } from '@/hooks/useVisualEffects';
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
import { type RepertoirePreset } from '@/lib/repertoire';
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
  nextTimeSignature,
  type TimeSignature,
} from '@/lib/tempo';
import { getParticleCount } from '@/lib/visualEffects';
import { PIANO_DOCK_HEIGHTS } from '@/lib/workspace';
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
  const repertoire = useRepertoire(activeUser);
  const {
    dailyGoalMinutes,
    repertoireLists,
    activeRepertoireListId,
    activeRepertoireList,
    activeListItems,
    activeListDoneCount,
    nextPendingPreset,
    syncForUser: syncRepertoireForUser,
    applyDailyGoalForActiveUser,
    handleChangeDailyGoal,
    handleSelectRepertoireList,
    handleCreateRepertoireList,
    handleRenameRepertoireList,
    handleDeleteRepertoireList,
    addRepertoirePreset,
    handleTogglePresetDone,
    handleUpdatePreset,
    handleDeleteRepertoirePreset,
    handleResetDoneInActiveList,
  } = repertoire;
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
      applyDailyGoalForActiveUser(Math.round(settings.dailyGoalMinutes));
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
  }, [applyDailyGoalForActiveUser]);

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
      syncRepertoireForUser(nextUser);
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
    [applyDbSettings, practice, syncRepertoireForUser]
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
  const [soundDrawerOpen, setSoundDrawerOpen] = useState(false);
  const {
    particlesMode,
    borderGlowEnabled,
    appTheme,
    fontScale,
    handleChangeParticlesMode,
    handleToggleBorderGlow,
    handleChangeAppTheme,
    handleChangeFontScale,
  } = useVisualEffects();
  const {
    workspaceMode,
    studioPanels,
    studioPreset,
    pianoDockCollapsed,
    pianoDockSize,
    isFullscreen,
    fullscreenSupported,
    handleChangeWorkspaceMode,
    handleSelectStudioPreset,
    handleToggleStudioPanel,
    handleTogglePianoDockCollapsed,
    handleChangePianoDockSize,
    handleToggleFullscreen,
  } = useStudioWorkspaceState(layout.isDesktop);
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

  const midiSoundState = useMidiSoundState({
    outputChannel: midiOutputChannel,
    sendControlChange: midi.sendControlChange,
    resetControllers: midi.resetControllers,
    sendRpn: midi.sendRpn,
  });

  const pressedNoteNumbers = Object.keys(midi.keyboard.pressedNotes).map(Number);
  const pianoViewport = usePianoViewport({
    pressedNotes: pressedNoteNumbers,
    lastNoteOn: midi.keyboard.lastNote?.note ?? null,
  });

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
      addRepertoirePreset(nextItem);
    },
    [
      activeSoundPresetId,
      addRepertoirePreset,
      bpm,
      midi.activeToneId,
      midi.status,
      practice.studyTopic,
      timeSignature,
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
      syncRepertoireForUser(activeUser);
      return inserted;
    },
    [activeUser, applyDbSettings, practice.hydrateSummary, syncRepertoireForUser]
  );

  const activePresetLabel = PRESETS.find((preset) => preset.bpm === bpm)?.label ?? null;
  const liveTodaySeconds =
    stats.todaySeconds + Math.max(0, practice.totalSeconds - stats.totalSeconds);
  const dailyGoalProgress = Math.min(
    100,
    Math.round((liveTodaySeconds / (dailyGoalMinutes * 60)) * 100)
  );

  const isStudioView = layout.isDesktop && workspaceMode === 'studio';
  const drawerTopOffset = isStudioView ? 64 : 16;
  const drawerBottomOffset = isStudioView
    ? (pianoDockCollapsed ? 60 : PIANO_DOCK_HEIGHTS[pianoDockSize] + 84)
    : 72;

  return (
    <main
      ref={containerRef}
      className={cn(
        'relative min-h-dvh w-full overflow-x-hidden overscroll-contain bg-stone-950 text-stone-100 selection:bg-amber-400/30',
        isStudioView
          ? 'h-dvh overflow-hidden p-0'
          : cn(
              'p-6 pb-20',
              layout.isDesktop
                ? 'lg:h-dvh lg:overflow-hidden lg:pb-6'
                : 'flex flex-col items-center justify-center gap-3'
            )
      )}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0">
        {getParticleCount(particlesMode, layout.isDesktop, Boolean(shouldReduceMotion)) > 0 && (
          <ParticleRays
            color="#fbbf24"
            particleColor="#fde68a"
            angle={0}
            spread={1}
            particleCount={getParticleCount(
              particlesMode,
              layout.isDesktop,
              Boolean(shouldReduceMotion)
            )}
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
        )}
      </div>
      <h1 className="sr-only">Metrónomo</h1>

      {isStudioView ? (
        <StudioWorkspace
          activePanels={studioPanels}
          borderGlowEnabled={borderGlowEnabled}
          topBar={{
            workspaceMode,
            onChangeWorkspaceMode: handleChangeWorkspaceMode,
            activePreset: studioPreset,
            onSelectPreset: handleSelectStudioPreset,
            activePanels: studioPanels,
            onTogglePanel: handleToggleStudioPanel,
            isOffline: pwa.isOffline,
            needRefresh: pwa.needRefresh,
            onUpdateApp: () => void pwa.updateServiceWorker(),
            canInstall: pwa.canInstall,
            onInstallApp: () => void pwa.promptInstall(),
            fullscreenSupported,
            isFullscreen,
            onToggleFullscreen: handleToggleFullscreen,
            shortcutsSlot: <ShortcutsPopover side="bottom" />,
            settingsSlot: (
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
                particlesMode={particlesMode}
                onChangeParticlesMode={handleChangeParticlesMode}
                borderGlowEnabled={borderGlowEnabled}
                onToggleBorderGlow={handleToggleBorderGlow}
                appTheme={appTheme}
                onChangeAppTheme={handleChangeAppTheme}
                fontScale={fontScale}
                onChangeFontScale={handleChangeFontScale}
                onExportDb={handleExportDb}
                onImportDb={handleImportDb}
              />
            ),
          }}
          pianoDock={{
            midi,
            viewport: pianoViewport,
            lastEvaluation: lastRhythmEval,
            dockSize: pianoDockSize,
            onChangeDockSize: handleChangePianoDockSize,
            collapsed: pianoDockCollapsed,
            onToggleCollapsed: handleTogglePianoDockCollapsed,
            soundDrawerOpen,
            onToggleSoundDrawer: () => setSoundDrawerOpen((prev) => !prev),
          }}
          panels={{
            metronome:
              studioPreset === 'focus' ? (
                <MetronomePanel
                  bpm={bpm}
                  timeSignature={timeSignature}
                  activeBeat={activeBeat}
                  beatAccents={beatAccents}
                  gapPattern={gapPattern}
                  isGapActive={isGapActive}
                  isPlaying={isPlaying}
                  isMuted={isMuted}
                  onPlayStop={handlePlayStop}
                  onCycleTimeSignature={handleCycleTimeSignature}
                  onCycleBeatAccent={handleCycleBeatAccent}
                  onCycleGapPattern={handleCycleGapPattern}
                  onTapTempo={handleTapTempo}
                  onToggleMute={toggleMute}
                  onStepScale={stepScale}
                  onChangeBpm={changeBpm}
                  minimal
                />
              ) : (
              <div className="flex h-full min-h-0 flex-row items-stretch">
                <div className="flex min-w-0 flex-1 flex-col justify-center">
                  <MetronomePanel
                    bpm={bpm}
                    timeSignature={timeSignature}
                    activeBeat={activeBeat}
                    beatAccents={beatAccents}
                    gapPattern={gapPattern}
                    isGapActive={isGapActive}
                    isPlaying={isPlaying}
                    isMuted={isMuted}
                    onPlayStop={handlePlayStop}
                    onCycleTimeSignature={handleCycleTimeSignature}
                    onCycleBeatAccent={handleCycleBeatAccent}
                    onCycleGapPattern={handleCycleGapPattern}
                    onTapTempo={handleTapTempo}
                    onToggleMute={toggleMute}
                    onStepScale={stepScale}
                    onChangeBpm={changeBpm}
                    compact
                  />
                </div>
                <TempoPresets
                  activeLabel={activePresetLabel}
                  onSelect={(preset) => changeBpm(preset.bpm)}
                  disabled={isPlaying}
                  minimized={presetsMinimized}
                  onToggleMinimize={toggleMinimizePresets}
                  variant="studio"
                />
              </div>
              ),
            score: (
              <ScoreStaffPanel
                pressedNotes={midi.keyboard.pressedNotes}
                sustainedNotes={midi.keyboard.sustainedNotes}
              />
            ),
            pomodoro: (
              <div className="flex h-full min-h-0 flex-row items-stretch">
                <div className="min-w-0 flex-1 overflow-y-auto">
                  <PomodoroPanel
                    practice={practice}
                    showStats={showStats}
                    onToggleStats={() => setShowStats((open) => !open)}
                    countInEnabled={countInEnabled}
                    isCountingIn={isCountingIn}
                    onToggleCountIn={handleToggleCountIn}
                    onStartPractice={handleStartPractice}
                    saveError={saveError}
                    compact
                  />
                </div>
                <AnimatePresence initial={false}>
                  {showStats && (
                    <motion.div
                      key="studio-practice-stats"
                      initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, x: -12 }}
                      animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, x: 0 }}
                      exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, x: -8 }}
                      transition={{ duration: shouldReduceMotion ? 0.1 : 0.2, ease: [0.22, 1, 0.36, 1] }}
                      className="w-72 shrink-0 overflow-y-auto border-l border-stone-800/70 bg-stone-950/30"
                    >
                      <Suspense fallback={null}>
                        <PracticeStatsCard
                          stats={stats}
                          midiStats={midiStats}
                          liveTotalSeconds={practice.totalSeconds}
                          livePomodoros={practice.completedPomodoros}
                          onExportDb={handleExportDb}
                          onImportDb={handleImportDb}
                          embedded
                        />
                      </Suspense>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ),
            repertoire: (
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
                embedded
              />
            ),
            sync: (
              <div className="p-6">
                <MidiRhythmPanel
                  isMetronomePlaying={isPlaying}
                  rhythmStats={rhythmStats}
                  lastEvaluation={lastRhythmEval}
                  gridMode={rhythmGridMode}
                  onChangeGridMode={setRhythmGridMode}
                  calibrationOffsetMs={midiCalibrationOffsetMs}
                  onChangeCalibrationOffset={handleChangeMidiCalibration}
                  onResetRhythmStats={handleResetRhythmStats}
                />
              </div>
            ),
          }}
        />
      ) : (
        <FreeModeCanvas
          layout={layout}
          borderGlowEnabled={borderGlowEnabled}
          shouldReduceMotion={Boolean(shouldReduceMotion)}
          minimizedCards={minimizedCards}
          onToggleMinimizeCard={toggleMinimizeCard}
          onCardDragEnd={handleDragEnd}
          bpm={bpm}
          timeSignature={timeSignature}
          activeBeat={activeBeat}
          beatAccents={beatAccents}
          gapPattern={gapPattern}
          isGapActive={isGapActive}
          isPlaying={isPlaying}
          isMuted={isMuted}
          activePresetLabel={activePresetLabel}
          presetsMinimized={presetsMinimized}
          onToggleMinimizePresets={toggleMinimizePresets}
          onPlayStop={handlePlayStop}
          onCycleTimeSignature={handleCycleTimeSignature}
          onCycleBeatAccent={handleCycleBeatAccent}
          onCycleGapPattern={handleCycleGapPattern}
          onTapTempo={handleTapTempo}
          onToggleMute={toggleMute}
          onStepScale={stepScale}
          onChangeBpm={changeBpm}
          practice={practice}
          showStats={showStats}
          onToggleStats={() => setShowStats((open) => !open)}
          countInEnabled={countInEnabled}
          isCountingIn={isCountingIn}
          onToggleCountIn={handleToggleCountIn}
          onStartPractice={handleStartPractice}
          saveError={saveError}
          stats={stats}
          midiStats={midiStats}
          onExportDb={handleExportDb}
          onImportDb={handleImportDb}
          liveTodaySeconds={liveTodaySeconds}
          dailyGoalMinutes={dailyGoalMinutes}
          dailyGoalProgress={dailyGoalProgress}
          onChangeDailyGoal={handleChangeDailyGoal}
          repertoireLists={repertoireLists}
          activeRepertoireListId={activeRepertoireListId}
          activeRepertoireList={activeRepertoireList}
          activeListItems={activeListItems}
          activeListDoneCount={activeListDoneCount}
          nextPendingPreset={nextPendingPreset}
          onSelectRepertoireList={handleSelectRepertoireList}
          onCreateRepertoireList={handleCreateRepertoireList}
          onRenameRepertoireList={handleRenameRepertoireList}
          onDeleteRepertoireList={handleDeleteRepertoireList}
          onSaveRepertoirePreset={handleSaveRepertoirePreset}
          onSelectRepertoirePreset={handleSelectRepertoirePreset}
          onTogglePresetDone={handleTogglePresetDone}
          onUpdatePreset={handleUpdatePreset}
          onDeleteRepertoirePreset={handleDeleteRepertoirePreset}
          onResetDoneInActiveList={handleResetDoneInActiveList}
          midi={midi}
          midiCardVisible={midiCardVisible}
          onToggleMidiCardVisible={() => setMidiCardVisible((prev) => !prev)}
          rhythmStats={rhythmStats}
          lastRhythmEval={lastRhythmEval}
          rhythmGridMode={rhythmGridMode}
          onChangeRhythmGridMode={setRhythmGridMode}
          midiCalibrationOffsetMs={midiCalibrationOffsetMs}
          onChangeMidiCalibration={handleChangeMidiCalibration}
          onResetRhythmStats={handleResetRhythmStats}
          soundDrawerOpen={soundDrawerOpen}
          onToggleSoundDrawer={() => setSoundDrawerOpen((prev) => !prev)}
          pianoViewport={pianoViewport}
          pwa={pwa}
          toolbarOrder={toolbarOrder}
          onToolbarDragEnd={handleToolbarDragEnd}
          onEnterStudioMode={() => handleChangeWorkspaceMode('studio')}
          settingsSlot={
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
                particlesMode={particlesMode}
                onChangeParticlesMode={handleChangeParticlesMode}
                borderGlowEnabled={borderGlowEnabled}
                onToggleBorderGlow={handleToggleBorderGlow}
                appTheme={appTheme}
                onChangeAppTheme={handleChangeAppTheme}
                fontScale={fontScale}
                onChangeFontScale={handleChangeFontScale}
                onExportDb={handleExportDb}
                onImportDb={handleImportDb}
              />
            </Suspense>
          }
        />
      )}

      <MidiSoundDrawer
        open={soundDrawerOpen}
        onClose={() => setSoundDrawerOpen(false)}
        midi={midi}
        soundState={midiSoundState}
        outputChannel={midiOutputChannel}
        onChangeOutputChannel={handleChangeMidiOutputChannel}
        soundPresets={soundPresets}
        activeSoundPresetId={activeSoundPresetId}
        onSaveSoundPreset={handleSaveSoundPreset}
        onApplySoundPreset={handleApplySoundPreset}
        onDeleteSoundPreset={handleDeleteSoundPreset}
        topOffsetPx={drawerTopOffset}
        bottomOffsetPx={drawerBottomOffset}
      />
    </main>
  );
}

export default App;
