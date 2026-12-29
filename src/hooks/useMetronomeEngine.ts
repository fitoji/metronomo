import { useCallback, useEffect, useRef, useState } from 'react';
import {
  defaultAccentsForSignature,
  nextBeatAccent,
  nextGapPattern,
  type GapPattern,
} from '@/lib/beatPatterns';
import { useMetronome, type BeatEvent } from '@/hooks/useMetronome';
import {
  scheduleMetronomeClick,
  type BeatAccent,
  type MetronomeSound,
} from '@/lib/metronomeAudio';
import {
  MAX_BPM,
  MIN_BPM,
  MÄLZEL_SCALE,
  TAP_TEMPO_RESET_MS,
  TIME_SIGNATURE_CONFIG,
  computeTapBpm,
  nextTimeSignature,
  type TimeSignature,
} from '@/lib/tempo';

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
  const [activeBeat, setActiveBeat] = useState(-1);
  const [beatPulse, setBeatPulse] = useState(0);
  const [beatAccents, setBeatAccents] = useState<BeatAccent[]>(() =>
    defaultAccentsForSignature('4/4')
  );
  const [gapPattern, setGapPattern] = useState<GapPattern>(0);
  const [isGapActive, setIsGapActive] = useState(false);
  const [isCountingIn, setIsCountingIn] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const playingRef = useRef(false);
  const isMutedRef = useRef(isMuted);
  const beatAccentsRef = useRef<BeatAccent[]>(beatAccents);
  const gapPatternRef = useRef<GapPattern>(gapPattern);
  const isCountingInRef = useRef(false);
  const metronomeSoundRef = useRef(metronomeSound);
  const metronomeVolumeRef = useRef(metronomeVolume);
  const pomodoroSoundEnabledRef = useRef(pomodoroSoundEnabled);
  const visualLatencyOffsetRef = useRef(visualLatencyOffsetMs);
  const timeSignatureRef = useRef<TimeSignature>('4/4');
  const bpmRef = useRef<number>(120);
  const tapTimestampsRef = useRef<number[]>([]);
  const scheduledOscillatorsRef = useRef<Set<AudioScheduledSourceNode>>(new Set());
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
    onBeatTargetRef.current = onBeatTarget;
    onBeforeStartRef.current = onBeforeStart;
    onAfterStopRef.current = onAfterStop;
    onCountInCompleteRef.current = onCountInComplete;
  });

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

  const handleTick = useCallback(
    ({ beat, bar, leadMs, targetTimeMs, isSubdivision }: BeatEvent) => {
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
      const accent = beatAccentsRef.current[beat] ?? (beat === 0 ? 'accent' : 'normal');

      if (!isMutedRef.current && !isGapBar && accent !== 'mute') {
        const isTripletSub = timeSignatureRef.current === '12/8' && beat % 3 !== 0;
        scheduleMetronomeClick(ctx, {
          when,
          beat,
          isSubdivision: isTripletSub,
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

      const visualDelayMs = Math.max(
        0,
        leadSeconds * 1000 + outputLatencyMs + visualLatencyOffsetRef.current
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
    },
    []
  );

  const { isPlaying, bpm, timeSignature, start, stop, changeBpm, changeTimeSignature } =
    useMetronome(handleTick);

  useEffect(() => {
    timeSignatureRef.current = timeSignature;
    bpmRef.current = bpm;
  }, [timeSignature, bpm]);

  useEffect(() => {
    return () => {
      clearScheduledClicks();
      const ctx = audioCtxRef.current;
      audioCtxRef.current = null;
      if (ctx) void ctx.close().catch(() => undefined);
    };
  }, [clearScheduledClicks]);

  const handlePlayStop = useCallback(() => {
    if (isPlaying) {
      playingRef.current = false;
      isCountingInRef.current = false;
      setIsCountingIn(false);
      stop();
      setActiveBeat(-1);
      setIsGapActive(false);
      clearScheduledClicks();
      onAfterStopRef.current(bpmRef.current);
      return;
    }
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioContext();
    }
    onBeforeStartRef.current();
    playingRef.current = true;
    void audioCtxRef.current.resume().catch(() => undefined);
    start();
  }, [clearScheduledClicks, isPlaying, start, stop]);

  const handleStartPractice = useCallback(
    (practiceStatus: 'idle' | 'running' | 'paused', startPracticeTimer: () => void) => {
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
      if (practiceStatus === 'idle' && countInEnabled && !isPlaying) {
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
      startPracticeTimer();
    },
    [clearScheduledClicks, countInEnabled, isCountingIn, isPlaying, start, stop]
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
      if (next) clearScheduledClicks();
      return next;
    });
  }, [clearScheduledClicks]);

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
