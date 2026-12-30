import { useCallback, useEffect, useRef, useState } from 'react';
import {
  defaultAccentsForSignature,
  nextBeatAccent,
  nextGapPattern,
  type GapPattern,
} from '@/lib/beatPatterns';
import type { BeatAccent, MetronomeSound } from '@/lib/metronomeAudio';
import {
  DEFAULT_TIME_SIGNATURE,
  MAX_BPM,
  MIN_BPM,
  MÄLZEL_SCALE,
  TAP_TEMPO_RESET_MS,
  TIME_SIGNATURE_CONFIG,
  computeTapBpm,
  nextTimeSignature,
  type TimeSignature,
} from '@/lib/tempo';
import { disposeAudioEngineAdapter, getAudioEngineAdapter } from '@/platform';
import type { AudioTickEvent } from '@/platform/types';

interface UseMetronomeEngineOptions {
  metronomeSound: MetronomeSound;
  metronomeVolume: number;
  pomodoroSoundEnabled: boolean;
  countInEnabled: boolean;
  visualLatencyOffsetMs?: number;
  onBeatTarget: (
    targetTimeMs: number,
    outputLatencyMs: number,
    isSubdivision: boolean,
    bpm: number,
    subdivisions: number,
    beatIndex: number,
    beatsPerBar: number
  ) => void;
  onBeforeStart: () => void;
  onAfterStop: (bpm: number) => void;
  onCountInComplete: () => void;
}

export function useMetronomeEngine({
  metronomeSound,
  metronomeVolume,
  pomodoroSoundEnabled,
  countInEnabled,
  visualLatencyOffsetMs = 0,
  onBeatTarget,
  onBeforeStart,
  onAfterStop,
  onCountInComplete,
}: UseMetronomeEngineOptions) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [bpm, setBpm] = useState(120);
  const [timeSignature, setTimeSignature] = useState<TimeSignature>(DEFAULT_TIME_SIGNATURE);
  const [activeBeat, setActiveBeat] = useState(-1);
  const [beatPulse, setBeatPulse] = useState(0);
  const [beatAccents, setBeatAccents] = useState<BeatAccent[]>(() =>
    defaultAccentsForSignature('4/4')
  );
  const [gapPattern, setGapPattern] = useState<GapPattern>(0);
  const [isGapActive, setIsGapActive] = useState(false);
  const [isCountingIn, setIsCountingIn] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  const adapterRef = useRef<ReturnType<typeof getAudioEngineAdapter> | null>(null);
  if (!adapterRef.current) {
    adapterRef.current = getAudioEngineAdapter();
  }
  const getAdapter = useCallback(() => {
    if (!adapterRef.current) {
      adapterRef.current = getAudioEngineAdapter();
    }
    return adapterRef.current;
  }, []);
  const playingRef = useRef(false);
  const isMutedRef = useRef(isMuted);
  const beatAccentsRef = useRef<BeatAccent[]>(beatAccents);
  const gapPatternRef = useRef<GapPattern>(gapPattern);
  const isCountingInRef = useRef(false);
  const metronomeSoundRef = useRef(metronomeSound);
  const metronomeVolumeRef = useRef(metronomeVolume);
  const pomodoroSoundEnabledRef = useRef(pomodoroSoundEnabled);
  const visualLatencyOffsetRef = useRef(visualLatencyOffsetMs);
  const timeSignatureRef = useRef<TimeSignature>(DEFAULT_TIME_SIGNATURE);
  const bpmRef = useRef<number>(120);
  const tapTimestampsRef = useRef<number[]>([]);
  const visualTimersRef = useRef<Set<number>>(new Set());
  const onBeatTargetRef = useRef(onBeatTarget);
  const onBeforeStartRef = useRef(onBeforeStart);
  const onAfterStopRef = useRef(onAfterStop);
  const onCountInCompleteRef = useRef(onCountInComplete);

  useEffect(() => {
    isMutedRef.current = isMuted;
    beatAccentsRef.current = beatAccents;
    gapPatternRef.current = gapPattern;
    metronomeSoundRef.current = metronomeSound;
    metronomeVolumeRef.current = metronomeVolume;
    pomodoroSoundEnabledRef.current = pomodoroSoundEnabled;
    visualLatencyOffsetRef.current = Math.max(0, visualLatencyOffsetMs);
    timeSignatureRef.current = timeSignature;
    bpmRef.current = bpm;
    onBeatTargetRef.current = onBeatTarget;
    onBeforeStartRef.current = onBeforeStart;
    onAfterStopRef.current = onAfterStop;
    onCountInCompleteRef.current = onCountInComplete;
  });

  useEffect(() => {
    getAdapter().updateSoundConfig({
      sound: metronomeSound,
      volume: metronomeVolume,
      accents: beatAccents,
      gapPattern,
      muted: isMuted,
    });
  }, [beatAccents, gapPattern, getAdapter, isMuted, metronomeSound, metronomeVolume]);

  const clearVisualTimers = useCallback(() => {
    for (const timer of visualTimersRef.current) {
      window.clearTimeout(timer);
    }
    visualTimersRef.current.clear();
  }, []);

  useEffect(() => {
    const adapter = getAdapter();

    const handleTick = ({
      beat,
      bar,
      leadMs,
      targetTimeMs,
      outputLatencyMs,
      isSubdivision,
    }: AudioTickEvent) => {
      if (!playingRef.current) return;

      const { beatsPerBar, subdivisions } = TIME_SIGNATURE_CONFIG[timeSignatureRef.current];
      onBeatTargetRef.current(
        targetTimeMs,
        outputLatencyMs,
        isSubdivision,
        bpmRef.current,
        subdivisions,
        beat,
        beatsPerBar
      );

      const gapBars = gapPatternRef.current;
      const isGapBar = gapBars > 0 && bar % (gapBars + 1) === gapBars;

      // Schedule against the absolute target so transport jitter (worker message
      // transit on web, IPC channel delivery on Tauri) never delays the visual beat.
      const nowMs = performance.now();
      const absoluteTargetMs = Number.isFinite(targetTimeMs)
        ? targetTimeMs
        : nowMs + Math.max(0, leadMs);
      const visualDelayMs = Math.max(
        0,
        absoluteTargetMs + outputLatencyMs + visualLatencyOffsetRef.current - nowMs
      );
      const visualTimer = window.setTimeout(() => {
        visualTimersRef.current.delete(visualTimer);
        setActiveBeat(beat);
        setIsGapActive(isGapBar);
        setBeatPulse((pulse) => pulse + 1);
        if (isCountingInRef.current && bar >= 1) {
          isCountingInRef.current = false;
          setIsCountingIn(false);
          onCountInCompleteRef.current();
        }
      }, visualDelayMs);
      visualTimersRef.current.add(visualTimer);
    };

    const unsubTick = adapter.onTick(handleTick);
    const unsubState = adapter.onStateChange((playing) => {
      setIsPlaying(playing);
    });

    return () => {
      unsubTick();
      unsubState();
      clearVisualTimers();
      playingRef.current = false;
      isCountingInRef.current = false;
      disposeAudioEngineAdapter();
      adapterRef.current = null;
    };
  }, [clearVisualTimers, getAdapter]);

  const playPomodoroChime = useCallback(() => {
    getAdapter().playChime(pomodoroSoundEnabledRef.current);
  }, [getAdapter]);

  const changeBpm = useCallback((newBpm: number) => {
    setBpm(newBpm);
    bpmRef.current = newBpm;
    getAdapter().setBpm(newBpm);
  }, [getAdapter]);

  const changeTimeSignature = useCallback((next: TimeSignature) => {
    setTimeSignature(next);
    timeSignatureRef.current = next;
    getAdapter().setTimeSignature(next);
  }, [getAdapter]);

  const handlePlayStop = useCallback(() => {
    if (isPlaying) {
      playingRef.current = false;
      isCountingInRef.current = false;
      setIsCountingIn(false);
      getAdapter().stop();
      setIsPlaying(false);
      setActiveBeat(-1);
      setIsGapActive(false);
      clearVisualTimers();
      onAfterStopRef.current(bpmRef.current);
      return;
    }
    onBeforeStartRef.current();
    playingRef.current = true;
    setIsPlaying(true);
    getAdapter().start(bpmRef.current, timeSignatureRef.current);
  }, [clearVisualTimers, getAdapter, isPlaying]);

  const handleStartPractice = useCallback(
    (practiceStatus: 'idle' | 'running' | 'paused', startPracticeTimer: () => void) => {
      if (isCountingIn) {
        isCountingInRef.current = false;
        setIsCountingIn(false);
        playingRef.current = false;
        getAdapter().stop();
        setIsPlaying(false);
        setActiveBeat(-1);
        setIsGapActive(false);
        clearVisualTimers();
        return;
      }
      if (practiceStatus === 'idle' && countInEnabled && !isPlaying) {
        isCountingInRef.current = true;
        setIsCountingIn(true);
        playingRef.current = true;
        setIsPlaying(true);
        getAdapter().start(bpmRef.current, timeSignatureRef.current);
        return;
      }
      startPracticeTimer();
    },
    [clearVisualTimers, countInEnabled, getAdapter, isCountingIn, isPlaying]
  );

  const handleCycleTimeSignature = useCallback(() => {
    const next = nextTimeSignature(timeSignature);
    changeTimeSignature(next);
    setBeatAccents(defaultAccentsForSignature(next));
    setActiveBeat((prev) => (prev >= TIME_SIGNATURE_CONFIG[next].beatsPerBar ? -1 : prev));
  }, [changeTimeSignature, timeSignature]);

  const handleCycleBeatAccent = useCallback((index: number) => {
    setBeatAccents((prev) => prev.map((item, i) => (i === index ? nextBeatAccent(item) : item)));
  }, []);

  const handleCycleGapPattern = useCallback(() => {
    const next = nextGapPattern(gapPattern);
    setGapPattern(next);
    if (next === 0) setIsGapActive(false);
  }, [gapPattern]);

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
      if (next) getAdapter().clearScheduled();
      return next;
    });
  }, [getAdapter]);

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

  useEffect(() => {
    shortcutsRef.current = {
      isPlaying,
      handlePlayStop,
      handleTapTempo,
      toggleMute,
      stepScale,
    };
  }, [isPlaying, handlePlayStop, handleTapTempo, toggleMute, stepScale]);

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
          target?.closest(
            'button, a, [role="button"], [role="switch"], [role="slider"], [role="checkbox"]'
          )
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

  return {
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
    handleStartPractice,
    handleCycleTimeSignature,
    handleCycleBeatAccent,
    handleCycleGapPattern,
    handleTapTempo,
    toggleMute,
    stepScale,
  };
}
