import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, domAnimation, LazyMotion, m, useReducedMotion } from 'motion/react';
import { Button } from '@ui-sdk/react/button';
import { Progress, ProgressIndicator, ProgressTrack } from '@ui-sdk/react/progress';
import { Gauge, Pause, Play, Square, Timer } from 'lucide-react';
import type { DragEndEvent } from '@dnd-kit/core';
import { toast } from '@ui-sdk/react/toast';
import { StudioToastRegion } from '@/components/StudioToastRegion';
import { FreeModeCanvas } from '@/components/FreeModeCanvas';
import { MetronomePanel } from '@/components/MetronomePanel';
import type {
  MetronomeEngine,
  PianoMetronomeBinding,
} from '@/components/PianoMetronomeControls';
import { MidiRhythmPanel } from '@/components/MidiRhythmPanel';
import ParticleRays from '@/components/ParticleRays';
import { PomodoroPanel } from '@/components/PomodoroPanel';
import { TempoPresets } from '@/components/TempoPresets';
import { ShortcutsPopover } from '@/components/ShortcutsPopover';
import { RepertoireCard } from '@/components/RepertoireCard';
import { defaultAccentsForSignature } from '@/lib/beatPatterns';

const PracticeStatsCard = lazy(() =>
  import('@/components/PracticeStatsCard').then((m) => ({ default: m.PracticeStatsCard }))
);
import {
  DEFAULT_CV_THRESHOLD_PCT,
  DEFAULT_LEGATO_TARGET_MS,
  DEFAULT_REPLAY_SECONDS,
  REPLAY_SECONDS_MAX,
} from '@/components/SettingsMidiSection';
const SettingsDialog = lazy(() =>
  import('@/components/SettingsDialog').then((m) => ({ default: m.SettingsDialog }))
);
const MidiSoundDrawer = lazy(() =>
  import('@/components/MidiSoundDrawer').then((m) => ({ default: m.MidiSoundDrawer }))
);
const ScoreStaffPanel = lazy(() =>
  import('@/components/ScoreStaffPanel').then((m) => ({ default: m.ScoreStaffPanel }))
);
const StudioWorkspace = lazy(() =>
  import('@/components/StudioWorkspace').then((m) => ({ default: m.StudioWorkspace }))
);
import { useAppPreferences } from '@/hooks/useAppPreferences';
import { parseMidiMessage } from '@/lib/midi';
import {
  DEFAULT_ROLAND_METRONOME_STATE,
} from '@/lib/rolandSysex';
import {
  KEY_SIGNATURES,
  writeStoredHandSplitMode,
  writeStoredKeySignature,
  type KeySignatureId,
} from '@/lib/staffNotation';
import { useCardLayout } from '@/hooks/useCardLayout';
import { useMetronomeEngine } from '@/hooks/useMetronomeEngine';
import { useLoadedScore } from '@/hooks/useLoadedScore';
import { useMidiInput } from '@/hooks/useMidiInput';
import { nearestMaelzelBpm } from '@/lib/scoreTypes';
import { useMidiLatencyCalibration } from '@/hooks/useMidiLatencyCalibration';
import { useMidiRetrospectiveReplay } from '@/hooks/useMidiRetrospectiveReplay';
import { useMidiRhythmEval } from '@/hooks/useMidiRhythmEval';
import { useMidiStumbles } from '@/hooks/useMidiStumbles';
import { useMidiSoundPresets } from '@/hooks/useMidiSoundPresets';
import { useMidiSoundState } from '@/hooks/useMidiSoundState';
import { usePianoViewport } from '@/hooks/usePianoViewport';
import { usePracticeTimer } from '@/hooks/usePracticeTimer';
import { usePwa } from '@/hooks/usePwa';
import { useRepertoire } from '@/hooks/useRepertoire';
import { useStudioWorkspaceState } from '@/hooks/useStudioWorkspaceState';
import { useVisualEffects } from '@/hooks/useVisualEffects';
import { useWakeLock } from '@/hooks/useWakeLock';
import { type CardId } from '@/lib/layout';
import { isTauriRuntime } from '@/platform';
import { getFileExportAdapter } from '@/platform';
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
  type SavePracticeSessionInput,
  type UserSettingsRecord,
} from '@/lib/practiceDb';
import {
  computeMidiStats,
  computePracticeStats,
  type MidiStatsSummary,
  type PracticeStatsSummary,
} from '@/lib/practiceStats';
import { ROLAND_FP30X_TONES } from '@/lib/rolandFp30x';
import { type RepertoirePreset } from '@/lib/repertoire';
import { PRESETS } from '@/lib/tempo';
import { getParticleCount } from '@/lib/visualEffects';
import { PIANO_DOCK_HEIGHTS } from '@/lib/workspace';
import { cn } from '@/lib/utils';

function App() {
  const {
    countInEnabled,
    metronomeSound,
    metronomeVolume,
    pomodoroSoundEnabled,
    toolbarOrder,
    minimizedCards,
    presetsMinimized,
    cardGap,
    applyDbPreferences,
    handleToggleCountIn,
    handleTogglePomodoroSound,
    handleChangeMetronomeSound,
    handleChangeMetronomeVolume,
    handleChangeCardGap,
    toggleMinimizePresets,
    toggleMinimizeCard,
    handleToolbarDragEnd,
  } = useAppPreferences();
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

  const {
    rhythmGridMode,
    setRhythmGridMode,
    midiCalibrationOffsetMs,
    rhythmToleranceMs,
    lastRhythmEval,
    rhythmStats,
    timelineBeats,
    timelineNotes,
    handleChangeMidiCalibration,
    handleChangeRhythmTolerance,
    handleResetRhythmStats,
    pushBeatTarget,
    clearBeatTargets,
    evaluateOnset,
    showReplayRhythmEval,
    prepareReplayTimeline,
    getSessionSummaryForSave,
  } = useMidiRhythmEval();

  const onCountInCompleteRef = useRef<() => void>(() => undefined);
  const onAfterStopRef = useRef<(stoppedBpm: number) => void>(() => undefined);

  const metronome = useMetronomeEngine({
    metronomeSound,
    metronomeVolume,
    pomodoroSoundEnabled,
    countInEnabled,
    visualLatencyOffsetMs: midiCalibrationOffsetMs,
    onBeatTarget: pushBeatTarget,
    onBeforeStart: clearBeatTargets,
    onAfterStop: (stoppedBpm) => onAfterStopRef.current(stoppedBpm),
    onCountInComplete: () => onCountInCompleteRef.current(),
  });
  const {
    activeBeat,
    setActiveBeat,
    beatPulse,
    beatAccents,
    setBeatAccents,
    gapPattern,
    isGapActive,
    isCountingIn,
    isMuted,
    isPlaying,
    bpm,
    timeSignature,
    playingRef,
    changeBpm,
    changeTimeSignature,
    playPomodoroChime,
    handlePlayStop,
    handleCycleTimeSignature,
    handleCycleBeatAccent,
    handleCycleGapPattern,
    handleTapTempo,
    toggleMute,
    stepScale,
  } = metronome;

  const refreshStats = useCallback(async () => {
    const sessions = await listPracticeSessions(200);
    setStats(computePracticeStats(sessions));
  }, []);

  const midiActiveSecondsRef = useRef(0);
  const saveSession = useCallback(
    async (session: SavePracticeSessionInput) => {
      try {
        const activeSeconds =
          midiActiveSecondsRef.current > 0 ? midiActiveSecondsRef.current : null;
        const id = await savePracticeSession({
          ...session,
          ...(session.activeSeconds !== undefined ? {} : { activeSeconds }),
        });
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
    onComplete: playPomodoroChime,
  });
  const { hydrateSummary } = practice;
  useEffect(() => {
    onCountInCompleteRef.current = practice.start;
  }, [practice.start]);

  const handleStartPractice = useCallback(() => {
    metronome.handleStartPractice(practice.status, practice.start);
  }, [metronome, practice.start, practice.status]);

  const applyDbSettings = useCallback(
    (settings: UserSettingsRecord) => {
      applyDbPreferences(settings);
      if (
        typeof settings.dailyGoalMinutes === 'number' &&
        Number.isFinite(settings.dailyGoalMinutes) &&
        settings.dailyGoalMinutes >= 5 &&
        settings.dailyGoalMinutes <= 480
      ) {
        applyDailyGoalForActiveUser(Math.round(settings.dailyGoalMinutes));
      }
    },
    [applyDailyGoalForActiveUser, applyDbPreferences]
  );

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
          hydrateSummary(summary);
          setStats(computePracticeStats(sessions));
          setUsers(knownUsers);
          applyDbSettings(dbSettings);
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [applyDbSettings, hydrateSummary]);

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

  const pwa = usePwa();
  useWakeLock(isPlaying || practice.status === 'running');

  const containerRef = useRef<HTMLDivElement | null>(null);
  const layout = useCardLayout(containerRef, cardGap);

  const calibrationOnsetRef = useRef<(timestamp: number) => boolean>(() => false);
  const replayIsPlayingRef = useRef(false);
  const auditionIsPlayingRef = useRef(false);
  const practiceNoteOnRef = useRef<(midi: number, timestampMs?: number) => boolean>(() => false);
  const replayRecordRef = useRef<
    (event: import('@/lib/midi').MidiEvent, rhythm?: import('@/lib/rhythmEval').RhythmEvaluation | null) => void
  >(() => {});
  const midiStumbles = useMidiStumbles();
  const midiStumblesRecordRef = useRef(midiStumbles.recordMidiEvent);
  const currentBpmRef = useRef(bpm);
  const currentSubdivisionsRef = useRef(timeSignature === '12/8' ? 3 : 1);

  useEffect(() => {
    midiStumblesRecordRef.current = midiStumbles.recordMidiEvent;
    midiActiveSecondsRef.current = midiStumbles.dynamics.activeSeconds;
    currentBpmRef.current = bpm;
    currentSubdivisionsRef.current = timeSignature === '12/8' ? 3 : 1;
  });

  const midi = useMidiInput({
    onMidiEvent: (event) => {
      if (replayIsPlayingRef.current || auditionIsPlayingRef.current) return;
      midiStumblesRecordRef.current(
        event,
        playingRef.current ? currentBpmRef.current : null,
        currentSubdivisionsRef.current
      );
      if (event.type !== 'noteon') {
        replayRecordRef.current(event);
        return;
      }
      if (calibrationOnsetRef.current(event.timestamp)) return;
      practiceNoteOnRef.current(event.note, event.timestamp);
      if (!playingRef.current) {
        replayRecordRef.current(event);
        return;
      }
      const evaluation = evaluateOnset(event.timestamp, event.note, event.velocity);
      replayRecordRef.current(event, evaluation);
    },
  });

  const [midiReplaySeconds, setMidiReplaySeconds] = useState<number>(() => {
    try {
      const raw = Number(window.localStorage.getItem('metronomo:midi-replay-seconds:v1'));
      return Number.isFinite(raw) && raw >= 15 && raw <= REPLAY_SECONDS_MAX
        ? Math.round(raw)
        : DEFAULT_REPLAY_SECONDS;
    } catch {
      return DEFAULT_REPLAY_SECONDS;
    }
  });
  const [midiCvThresholdPct, setMidiCvThresholdPct] = useState<number>(() => {
    try {
      const raw = Number(window.localStorage.getItem('metronomo:midi-cv-threshold:v1'));
      return Number.isFinite(raw) && raw >= 5 && raw <= 40
        ? Math.round(raw)
        : DEFAULT_CV_THRESHOLD_PCT;
    } catch {
      return DEFAULT_CV_THRESHOLD_PCT;
    }
  });
  const [midiLegatoTargetMs, setMidiLegatoTargetMs] = useState<number>(() => {
    try {
      const raw = Number(window.localStorage.getItem('metronomo:midi-legato-target-ms:v1'));
      return Number.isFinite(raw) && raw >= -200 && raw <= 100
        ? Math.round(raw)
        : DEFAULT_LEGATO_TARGET_MS;
    } catch {
      return DEFAULT_LEGATO_TARGET_MS;
    }
  });

  const canUsePianoMetronome =
    midi.status === 'connected' &&
    Boolean(midi.selectedOutputId) &&
    Boolean(midi.sysexEnabled);
  const [metronomeEngine, setMetronomeEngine] =
    useState<MetronomeEngine>('app');
  const [shadowClockEnabled, setShadowClockEnabled] = useState(true);
  const savedMuteBeforePianoRef = useRef<boolean | null>(null);
  const lastAppMetroToggleAtRef = useRef(0);

  const effectiveMetronomeEngine: MetronomeEngine = canUsePianoMetronome
    ? metronomeEngine
    : 'app';
  const pianoMetronomeState =
    midi.pianoMetronomeState ?? DEFAULT_ROLAND_METRONOME_STATE;

  // Keep Shadow Clock aligned when user toggles the physical FP-30X metronome button.
  useEffect(() => {
    if (effectiveMetronomeEngine !== 'piano' || !shadowClockEnabled) return;
    if (Date.now() - lastAppMetroToggleAtRef.current < 400) return;
    if (pianoMetronomeState.on !== isPlaying) {
      handlePlayStop();
    }
  }, [
    effectiveMetronomeEngine,
    handlePlayStop,
    isPlaying,
    pianoMetronomeState.on,
    shadowClockEnabled,
  ]);

  const restoreLocalMute = useCallback(() => {
    if (savedMuteBeforePianoRef.current !== null) {
      const shouldBeMuted = savedMuteBeforePianoRef.current;
      savedMuteBeforePianoRef.current = null;
      if (isMuted !== shouldBeMuted) {
        toggleMute();
      }
    }
  }, [isMuted, toggleMute]);

  useEffect(() => {
    if (!canUsePianoMetronome && metronomeEngine === 'piano') {
      setMetronomeEngine('app');
      restoreLocalMute();
    }
  }, [canUsePianoMetronome, metronomeEngine, restoreLocalMute]);

  const handleChangeMetronomeEngine = useCallback(
    (nextEngine: MetronomeEngine) => {
      if (nextEngine === metronomeEngine) return;
      if (nextEngine === 'piano') {
        if (!canUsePianoMetronome) return;
        if (savedMuteBeforePianoRef.current === null) {
          savedMuteBeforePianoRef.current = isMuted;
        }
        if (!isMuted) {
          toggleMute();
        }
        midi.setPianoMetronomeTempo?.(bpm);
        const beatIndexMap: Record<string, number> = {
          '2/4': 1,
          '3/4': 2,
          '4/4': 3,
          '5/4': 4,
          '6/4': 5,
        };
        const mappedBeat = beatIndexMap[timeSignature];
        if (mappedBeat !== undefined) {
          midi.setPianoMetronomeBeat?.(mappedBeat);
        }
        if (isPlaying) {
          midi.setPianoMetronomeOn?.(true);
        }
        setMetronomeEngine('piano');
      } else {
        midi.setPianoMetronomeOn?.(false);
        setMetronomeEngine('app');
        restoreLocalMute();
      }
    },
    [
      bpm,
      canUsePianoMetronome,
      isMuted,
      isPlaying,
      metronomeEngine,
      midi,
      restoreLocalMute,
      timeSignature,
      toggleMute,
    ]
  );

  const handleUnifiedPlayStop = useCallback(() => {
    if (effectiveMetronomeEngine === 'piano') {
      lastAppMetroToggleAtRef.current = Date.now();
      const nextOn = !pianoMetronomeState.on;
      midi.setPianoMetronomeOn?.(nextOn);
      if (shadowClockEnabled) {
        if (nextOn !== isPlaying) {
          handlePlayStop();
        }
      } else if (isPlaying) {
        handlePlayStop();
      }
      return;
    }
    handlePlayStop();
  }, [
    effectiveMetronomeEngine,
    handlePlayStop,
    isPlaying,
    midi,
    pianoMetronomeState.on,
    shadowClockEnabled,
  ]);

  const handleUnifiedChangeBpm = useCallback(
    (nextBpm: number) => {
      changeBpm(nextBpm);
      if (effectiveMetronomeEngine === 'piano') {
        midi.setPianoMetronomeTempo?.(nextBpm);
      }
    },
    [changeBpm, effectiveMetronomeEngine, midi]
  );

  const handleUnifiedStepScale = useCallback(
    (direction: 1 | -1) => {
      stepScale(direction);
    },
    [stepScale]
  );

  const prevEngineBpmRef = useRef(bpm);
  useEffect(() => {
    if (prevEngineBpmRef.current === bpm) return;
    prevEngineBpmRef.current = bpm;
    if (effectiveMetronomeEngine === 'piano') {
      midi.setPianoMetronomeTempo?.(bpm);
    }
  }, [bpm, effectiveMetronomeEngine, midi]);

  const handleToggleShadowClock = useCallback(
    (enabled: boolean) => {
      setShadowClockEnabled(enabled);
      if (effectiveMetronomeEngine === 'piano') {
        if (!enabled && isPlaying) {
          handlePlayStop();
        } else if (enabled && pianoMetronomeState.on && !isPlaying) {
          handlePlayStop();
        }
      }
    },
    [
      effectiveMetronomeEngine,
      handlePlayStop,
      isPlaying,
      pianoMetronomeState.on,
    ]
  );

  const handlePianoMetronomeSetOn = useCallback(
    (nextOn: boolean) => {
      lastAppMetroToggleAtRef.current = Date.now();
      midi.setPianoMetronomeOn?.(nextOn);
      if (effectiveMetronomeEngine === 'piano' && shadowClockEnabled) {
        if (nextOn !== isPlaying) {
          handlePlayStop();
        }
      }
    },
    [effectiveMetronomeEngine, handlePlayStop, isPlaying, midi, shadowClockEnabled]
  );

  const handlePianoMetronomeSetTempo = useCallback(
    (nextBpm: number) => {
      midi.setPianoMetronomeTempo?.(nextBpm);
      if (effectiveMetronomeEngine === 'piano' && nextBpm >= 40 && nextBpm <= 208) {
        changeBpm(nextBpm);
      }
    },
    [changeBpm, effectiveMetronomeEngine, midi]
  );

  const pianoMetronomeBinding: PianoMetronomeBinding = {
    available: canUsePianoMetronome,
    engine: effectiveMetronomeEngine,
    onChangeEngine: handleChangeMetronomeEngine,
    shadowClockEnabled,
    onToggleShadowClock: handleToggleShadowClock,
    appTimeSignature: timeSignature,
    state: pianoMetronomeState,
    onSetOn: handlePianoMetronomeSetOn,
    onSetTempo: handlePianoMetronomeSetTempo,
    onSetVolume: (volume) => midi.setPianoMetronomeVolume?.(volume),
    onSetTone: (toneIndex) => midi.setPianoMetronomeTone?.(toneIndex),
    onSetBeat: (beatIndex) => midi.setPianoMetronomeBeat?.(beatIndex),
    onSetPattern: (patternIndex) => midi.setPianoMetronomePattern?.(patternIndex),
  };

  const handleChangeReplaySeconds = useCallback((seconds: number) => {
    setMidiReplaySeconds(seconds);
    try {
      window.localStorage.setItem('metronomo:midi-replay-seconds:v1', String(seconds));
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const handleChangeCvThresholdPct = useCallback((pct: number) => {
    setMidiCvThresholdPct(pct);
    try {
      window.localStorage.setItem('metronomo:midi-cv-threshold:v1', String(pct));
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const handleChangeLegatoTargetMs = useCallback((ms: number) => {
    setMidiLegatoTargetMs(ms);
    try {
      window.localStorage.setItem('metronomo:midi-legato-target-ms:v1', String(ms));
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const midiReplay = useMidiRetrospectiveReplay({
    retentionMs: REPLAY_SECONDS_MAX * 1000,
    sendFramesFallback: midi.sendRawFrames,
    onPlaybackStart: () => {
      prepareReplayTimeline();
    },
    onVisualEvent: (data, rhythm) => {
      const nowMs = performance.now();
      const parsed = parseMidiMessage(data, nowMs);
      if (!parsed) return;
      midi.applyVisualEvent?.(parsed);
      if (parsed.type === 'noteon' && rhythm) {
        showReplayRhythmEval(rhythm, parsed.note, parsed.velocity, nowMs);
      }
    },
    onPlaybackEnd: () => {
      midi.panic();
    },
  });

  const bleToastShownForPortRef = useRef<string | null>(null);
  useEffect(() => {
    const isBle = midi.status === 'connected' && Boolean(midi.isBluetoothPort || midi.isBleLattice);
    if (!isBle) {
      bleToastShownForPortRef.current = null;
      return;
    }
    const portKey = `${midi.selectedInputId ?? 'default'}:${midi.isBleLattice ? 'lattice' : 'name'}`;
    if (bleToastShownForPortRef.current === portKey) return;
    bleToastShownForPortRef.current = portKey;
    toast.warning('Bluetooth MIDI · rejilla 5 ms', {
      description: 'Para máxima precisión al milisegundo, usa cable USB-B COMPUTER.',
      duration: 7000,
    });
  }, [midi.status, midi.isBluetoothPort, midi.isBleLattice, midi.selectedInputId]);

  const lastDisconnectToastRef = useRef<'manual' | 'unexpected' | null>(null);
  useEffect(() => {
    const reason = midi.lastDisconnectReason ?? null;
    if (!reason) {
      lastDisconnectToastRef.current = null;
      return;
    }
    if (lastDisconnectToastRef.current === reason) return;
    lastDisconnectToastRef.current = reason;
    if (reason === 'manual') {
      toast.info('Piano MIDI desconectado', {
        description: 'Conexión cerrada correctamente.',
        duration: 4000,
      });
    } else {
      toast.error('Se perdió la conexión MIDI', {
        description: 'Revisa el cable USB-B o si el piano entró en Auto-Off.',
        duration: 7000,
      });
    }
  }, [midi.lastDisconnectReason]);

  const loadedScore = useLoadedScore({
    sendFramesFallback: midi.sendRawFrames,
    onVisualEvent: (data) => {
      const parsed = parseMidiMessage(data, performance.now());
      if (parsed) midi.applyVisualEvent?.(parsed);
    },
    onPlaybackEnd: () => {
      midi.panic();
    },
    onScoreLoaded: (score) => {
      const targetBpm = nearestMaelzelBpm(score.suggestedBpm);
      if (!playingRef.current) {
        changeBpm(targetBpm);
      }
      toast.success(`Partitura cargada: ${score.title}`, {
        description: `${score.measures.length} compases · ${score.timeSignature} · ${score.notes.length} notas · ${targetBpm} BPM`,
        duration: 5000,
      });
    },
    onLoadError: (message) => {
      toast.error('No se pudo cargar la partitura', {
        description: message,
        duration: 6000,
      });
    },
    onPracticeComplete: (summary, weakest) => {
      const weakestText = weakest
        ? ` · Compás con más fallos: ${weakest.measure} (${weakest.misses})`
        : '';
      toast.info(`Práctica completada: ${summary.accuracyPct}%`, {
        description: `${summary.hitCount} aciertos · ${summary.wrongCount} errores · ${summary.missedCount} omitidas${weakestText}`,
        duration: 7000,
      });
    },
  });

  useEffect(() => {
    auditionIsPlayingRef.current = loadedScore.isAuditioning;
    practiceNoteOnRef.current = loadedScore.handlePracticeNoteOn;
  }, [loadedScore.isAuditioning, loadedScore.handlePracticeNoteOn]);

  useEffect(() => {
    replayIsPlayingRef.current = midiReplay.isReplaying;
    replayRecordRef.current = midiReplay.recordEvent;
  });

  const hasActiveMidiInput =
    midi.status === 'connected' &&
    midi.selectedInputId !== null &&
    midi.inputs.some(
      (device) => device.id === midi.selectedInputId && device.state === 'connected'
    );

  const hasActiveMidiOutput =
    midi.status === 'connected' &&
    midi.selectedOutputId !== null &&
    midi.outputs.some(
      (device) => device.id === midi.selectedOutputId && device.state === 'connected'
    );

  const calibration = useMidiLatencyCalibration({
    hasActiveMidiInput,
    onEnsureMidiConnected: async () => {
      if (midi.status === 'connected') return hasActiveMidiInput;
      if (!midi.isSupported) return false;
      const connected = await midi.connect();
      return Boolean(connected);
    },
    sendMidiNotePing:
      hasActiveMidiOutput && midi.sendNotePing
        ? () => midi.sendNotePing?.(96, 100, 85, 1) ?? false
        : undefined,
    onBeforeStart: () => {
      if (playingRef.current) {
        handlePlayStop();
      }
    },
    onApplyOffset: handleChangeMidiCalibration,
  });

  useEffect(() => {
    calibrationOnsetRef.current = calibration.handleMidiOnset;
  }, [calibration.handleMidiOnset]);
  useEffect(() => {
    onAfterStopRef.current = (stoppedBpm: number) => {
      if (midi.status !== 'connected') return;
      const summary = getSessionSummaryForSave();
      if (!summary) return;
      const transport: 'usb' | 'ble-5ms' | 'web' = !isTauriRuntime()
        ? 'web'
        : midi.isBluetoothPort || midi.isBleLattice
          ? 'ble-5ms'
          : 'usb';
      void saveMidiSession({
        bpm: stoppedBpm,
        avgOffsetMs: summary.avgOffsetMs,
        stdDevMs: summary.stdDevMs,
        accuracyPct: summary.accuracyPct,
        notesEvaluated: summary.evaluatedCount,
        transport,
      })
        .then(() => listMidiSessions(30))
        .then((rows) => setMidiStats(computeMidiStats(rows)))
        .catch(() => undefined);
    };
  }, [midi.status, midi.isBluetoothPort, midi.isBleLattice, getSessionSummaryForSave]);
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
    minimizedStudioPanels,
    metronomeMinimized,
    pianoDockCollapsed,
    pianoDockSize,
    isFullscreen,
    fullscreenSupported,
    handleChangeWorkspaceMode,
    handleToggleMinimizeStudioPanel,
    handleToggleMetronomeMinimized,
    handleReorderMinimizedStudioPanels,
    handleSelectStudioPreset,
    handleToggleStudioPanel,
    handleTogglePianoDockCollapsed,
    handleChangePianoDockSize,
    handleToggleFullscreen,
  } = useStudioWorkspaceState(layout.isDesktop);
  const {
    midiOutputChannel,
    soundPresets,
    activeSoundPresetId,
    handleChangeMidiOutputChannel,
    handleSaveSoundPreset,
    handleApplySoundPreset,
    handleDeleteSoundPreset,
  } = useMidiSoundPresets(midi);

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
      if (
        preset.keySignature &&
        (KEY_SIGNATURES as readonly string[]).includes(preset.keySignature)
      ) {
        writeStoredKeySignature(preset.keySignature as KeySignatureId);
      }
      if (preset.handSplit) {
        writeStoredHandSplitMode(preset.handSplit);
      }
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
      setActiveBeat,
      setBeatAccents,
      soundPresets,
    ]
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const id = event.active.id as CardId;
    if (id !== 'metronome' && id !== 'pomodoro' && id !== 'repertoire') return;
    layout.moveBy(id, event.delta);
  };

  const handleExportDb = useCallback(async () => {
    const payload = await exportPracticeData();
    const fileExport = await getFileExportAdapter();
    await fileExport.saveJsonFile(
      `metronomo-practice-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(payload, null, 2)
    );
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
      hydrateSummary(summary);
      setStats(computePracticeStats(sessions));
      setMidiStats(computeMidiStats(midiSessions));
      applyDbSettings(dbSettings);
      syncRepertoireForUser(activeUser);
      return inserted;
    },
    [activeUser, applyDbSettings, hydrateSummary, syncRepertoireForUser]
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

  const settingsSlot = (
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
        replaySeconds={midiReplaySeconds}
        onChangeReplaySeconds={handleChangeReplaySeconds}
        cvThresholdPct={midiCvThresholdPct}
        onChangeCvThresholdPct={handleChangeCvThresholdPct}
        legatoTargetMs={midiLegatoTargetMs}
        onChangeLegatoTargetMs={handleChangeLegatoTargetMs}
      />
    </Suspense>
  );

  return (
    <LazyMotion features={domAnimation}>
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
        <Suspense fallback={null}>
        <StudioWorkspace
          activePanels={studioPanels}
          minimizedPanels={minimizedStudioPanels}
          onToggleMinimizePanel={handleToggleMinimizeStudioPanel}
          onReorderMinimizedPanels={handleReorderMinimizedStudioPanels}
          metronomeMinimized={metronomeMinimized}
          onToggleMetronomeMinimize={handleToggleMetronomeMinimized}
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
            settingsSlot,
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
            replay: midiReplay,
            replaySeconds: midiReplaySeconds,
            stumbles: midiStumbles.stumbles,
          }}
          minimizedContent={{
            pomodoro: (
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2 shrink-0">
                  <Timer className="h-4 w-4 text-amber-300" aria-hidden="true" />
                  <span className="text-lg font-bold tabular-nums tracking-tight text-amber-300">
                    {String(practice.minutes).padStart(2, '0')}:
                    {String(practice.seconds).padStart(2, '0')}
                  </span>
                </div>
                <div className="hidden min-w-0 flex-1 items-center gap-3 sm:flex">
                  <Progress
                    value={practice.progress}
                    aria-label="Progreso del pomodoro"
                    className="w-28 shrink-0"
                  >
                    <ProgressTrack className="h-1.5 w-full overflow-hidden rounded-full bg-stone-800/80">
                      <ProgressIndicator className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300 transition-[width] duration-300 ease-out" />
                    </ProgressTrack>
                  </Progress>
                  <span className="truncate text-xs text-stone-400">
                    {practice.studyTopic.trim() || `${practice.durationMinutes} min`}
                  </span>
                </div>
                <Button
                  type="button"
                  onClick={practice.status === 'running' ? practice.pause : handleStartPractice}
                  aria-label={
                    practice.status === 'running'
                      ? 'Pausar tiempo de práctica'
                      : isCountingIn
                        ? 'Cancelar cuenta previa'
                        : 'Iniciar tiempo de práctica'
                  }
                  className={cn(
                    'ml-auto flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                    practice.status === 'running'
                      ? 'border border-orange-300/30 bg-orange-400/15 text-orange-300 hover:bg-orange-400/25'
                      : 'bg-amber-400 text-stone-950 hover:bg-amber-300'
                  )}
                >
                  {practice.status === 'running' ? (
                    <Pause className="h-3.5 w-3.5 fill-current" />
                  ) : isCountingIn ? (
                    <Square className="h-3.5 w-3.5 fill-current" />
                  ) : (
                    <Play className="h-3.5 w-3.5 fill-current" />
                  )}
                </Button>
              </div>
            ),
            repertoire: (
              <div className="flex items-center gap-3 text-xs">
                <span className="shrink-0 font-semibold text-stone-100">
                  {activeRepertoireList?.name ?? 'General'}
                </span>
                <span className="shrink-0 font-semibold tabular-nums text-amber-300">
                  {activeListDoneCount}/{activeListItems.length} · {dailyGoalProgress}%
                </span>
                <Progress
                  value={dailyGoalProgress}
                  aria-label="Progreso de meta diaria"
                  className="hidden w-24 shrink-0 sm:block"
                >
                  <ProgressTrack className="h-1.5 w-full overflow-hidden rounded-full bg-stone-800/80">
                    <ProgressIndicator className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300 transition-[width] duration-300 ease-out" />
                  </ProgressTrack>
                </Progress>
                {nextPendingPreset && (
                  <span className="hidden truncate text-stone-400 md:inline">
                    Siguiente: <span className="text-stone-200">{nextPendingPreset.name}</span> (
                    {nextPendingPreset.bpm} BPM)
                  </span>
                )}
              </div>
            ),
            sync: (
              <div className="flex items-center gap-3 text-xs">
                <div className="flex shrink-0 items-center gap-1.5 font-semibold text-stone-100">
                  <Gauge className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  <span>Sync</span>
                </div>
                <span className="tabular-nums text-amber-300">
                  {rhythmStats.evaluatedCount > 0 ? `${rhythmStats.accuracyPct}%` : '--'}
                </span>
                <span className="tabular-nums text-stone-400">
                  {rhythmStats.evaluatedCount > 0
                    ? `${rhythmStats.avgOffsetMs > 0 ? `+${rhythmStats.avgOffsetMs}` : rhythmStats.avgOffsetMs} ms`
                    : isPlaying
                      ? 'Esperando ataques...'
                      : 'Metrónomo detenido'}
                </span>
                <span className="ml-auto hidden tabular-nums text-stone-500 sm:inline">
                  {rhythmStats.evaluatedCount} ataques
                </span>
              </div>
            ),
          }}
          panels={{
            metronome:
              metronomeMinimized ? (
                <MetronomePanel
                  bpm={bpm}
                  timeSignature={timeSignature}
                  activeBeat={activeBeat}
                  beatAccents={beatAccents}
                  gapPattern={gapPattern}
                  isGapActive={isGapActive}
                  isPlaying={isPlaying}
                  isMuted={isMuted}
                  onPlayStop={handleUnifiedPlayStop}
                  onCycleTimeSignature={handleCycleTimeSignature}
                  onCycleBeatAccent={handleCycleBeatAccent}
                  onCycleGapPattern={handleCycleGapPattern}
                  onTapTempo={handleTapTempo}
                  onToggleMute={toggleMute}
                  onStepScale={handleUnifiedStepScale}
                  onChangeBpm={handleUnifiedChangeBpm}
                  minimized
                />
              ) : studioPreset === 'focus' ? (
                <MetronomePanel
                  bpm={bpm}
                  timeSignature={timeSignature}
                  activeBeat={activeBeat}
                  beatAccents={beatAccents}
                  gapPattern={gapPattern}
                  isGapActive={isGapActive}
                  isPlaying={
                    effectiveMetronomeEngine === 'piano'
                      ? pianoMetronomeState.on
                      : isPlaying
                  }
                  isMuted={isMuted}
                  onPlayStop={handleUnifiedPlayStop}
                  onCycleTimeSignature={handleCycleTimeSignature}
                  onCycleBeatAccent={handleCycleBeatAccent}
                  onCycleGapPattern={handleCycleGapPattern}
                  onTapTempo={handleTapTempo}
                  onToggleMute={toggleMute}
                  onStepScale={handleUnifiedStepScale}
                  onChangeBpm={handleUnifiedChangeBpm}
                  pianoMetronome={pianoMetronomeBinding}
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
                    isPlaying={
                      effectiveMetronomeEngine === 'piano'
                        ? pianoMetronomeState.on
                        : isPlaying
                    }
                    isMuted={isMuted}
                    onPlayStop={handleUnifiedPlayStop}
                    onCycleTimeSignature={handleCycleTimeSignature}
                    onCycleBeatAccent={handleCycleBeatAccent}
                    onCycleGapPattern={handleCycleGapPattern}
                    onTapTempo={handleTapTempo}
                    onToggleMute={toggleMute}
                    onStepScale={handleUnifiedStepScale}
                    onChangeBpm={handleUnifiedChangeBpm}
                    pianoMetronome={pianoMetronomeBinding}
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
              <Suspense fallback={null}>
                <ScoreStaffPanel
                  pressedNotes={midi.keyboard.pressedNotes}
                  sustainedNotes={midi.keyboard.sustainedNotes}
                  bleLattice={Boolean(midi.isBluetoothPort || midi.isBleLattice)}
                  replayNotes={midiReplay.replayNotes}
                  replayOffsetMs={midiReplay.replayOffsetMs}
                  loadedScore={loadedScore}
                  bpm={bpm}
                />
              </Suspense>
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
                    <m.div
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
                    </m.div>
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
                  isMetronomePlaying={isPlaying || midiReplay.isReplaying}
                  rhythmStats={rhythmStats}
                  lastEvaluation={lastRhythmEval}
                  gridMode={rhythmGridMode}
                  onChangeGridMode={setRhythmGridMode}
                  calibrationOffsetMs={midiCalibrationOffsetMs}
                  onChangeCalibrationOffset={handleChangeMidiCalibration}
                  toleranceMs={rhythmToleranceMs}
                  onChangeToleranceMs={handleChangeRhythmTolerance}
                  onResetRhythmStats={handleResetRhythmStats}
                  timelineBeats={timelineBeats}
                  timelineNotes={timelineNotes}
                  calibration={calibration}
                />
              </div>
            ),
          }}
        />
        </Suspense>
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
          onPlayStop={handleUnifiedPlayStop}
          onCycleTimeSignature={handleCycleTimeSignature}
          onCycleBeatAccent={handleCycleBeatAccent}
          onCycleGapPattern={handleCycleGapPattern}
          onTapTempo={handleTapTempo}
          onToggleMute={toggleMute}
          onStepScale={handleUnifiedStepScale}
          onChangeBpm={handleUnifiedChangeBpm}
          pianoMetronome={pianoMetronomeBinding}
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
          rhythmToleranceMs={rhythmToleranceMs}
          onChangeRhythmTolerance={handleChangeRhythmTolerance}
          onResetRhythmStats={handleResetRhythmStats}
          timelineBeats={timelineBeats}
          timelineNotes={timelineNotes}
          calibration={calibration}
          midiReplay={midiReplay}
          midiReplaySeconds={midiReplaySeconds}
          midiStumbles={midiStumbles.stumbles}
          midiDynamics={midiStumbles.dynamics}
          midiCvThresholdPct={midiCvThresholdPct}
          midiLegatoTargetMs={midiLegatoTargetMs}
          onResetMidiStumbles={midiStumbles.reset}
          loadedScore={loadedScore}
          soundDrawerOpen={soundDrawerOpen}
          onToggleSoundDrawer={() => setSoundDrawerOpen((prev) => !prev)}
          pianoViewport={pianoViewport}
          pwa={pwa}
          toolbarOrder={toolbarOrder}
          onToolbarDragEnd={handleToolbarDragEnd}
          onEnterStudioMode={() => handleChangeWorkspaceMode('studio')}
          settingsSlot={settingsSlot}
        />
      )}

      <Suspense fallback={null}>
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
      </Suspense>
    </main>
    <StudioToastRegion />
    </LazyMotion>
  );
}

export default App;
