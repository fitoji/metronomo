import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CALIBRATION_COUNT_IN_PINGS,
  CALIBRATION_MAX_MATCH_WINDOW_MS,
  CALIBRATION_MEASURE_PINGS,
  CALIBRATION_PING_INTERVAL_MS,
  CALIBRATION_TOTAL_PINGS,
  computeCalibrationResult,
  matchPingDelta,
} from '@/lib/midiCalibration';
import { shouldClusterOnset } from '@/lib/rhythmEval';

export type CalibrationStatus = 'idle' | 'count_in' | 'listening' | 'done' | 'error';

export interface MidiLatencyCalibrationState {
  status: CalibrationStatus;
  isCalibrating: boolean;
  currentPing: number;
  countInPings: number;
  capturedCount: number;
  requiredCount: number;
  pulseActive: boolean;
  resultOffsetMs: number | null;
  resultSpreadMs: number | null;
  errorMessage: string | null;
  startCalibration: () => void;
  cancelCalibration: () => void;
  clearFeedback: () => void;
}

interface UseMidiLatencyCalibrationOptions {
  midiConnected: boolean;
  onBeforeStart?: () => void;
  onApplyOffset: (offsetMs: number) => void;
}

const FIRST_PING_LEAD_MS = 140;

function schedulePingTone(
  ctx: AudioContext,
  when: number,
  isMeasurePing: boolean,
  onNodeCreated: (node: AudioScheduledSourceNode) => void
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = isMeasurePing ? 'triangle' : 'sine';
  osc.frequency.value = isMeasurePing ? 1120 : 620;

  const peak = isMeasurePing ? 0.5 : 0.28;
  const duration = isMeasurePing ? 0.075 : 0.06;

  gain.gain.setValueAtTime(Math.max(0.001, peak), when);
  gain.gain.exponentialRampToValueAtTime(0.001, when + duration);

  osc.connect(gain).connect(ctx.destination);
  osc.start(when);
  osc.stop(when + duration + 0.02);
  osc.onended = () => {
    gain.disconnect();
  };
  onNodeCreated(osc);
}

export function useMidiLatencyCalibration({
  midiConnected,
  onBeforeStart,
  onApplyOffset,
}: UseMidiLatencyCalibrationOptions): MidiLatencyCalibrationState & {
  handleMidiOnset: (timestamp: number) => boolean;
} {
  const [status, setStatus] = useState<CalibrationStatus>('idle');
  const [currentPing, setCurrentPing] = useState(0);
  const [capturedCount, setCapturedCount] = useState(0);
  const [pulseActive, setPulseActive] = useState(false);
  const [resultOffsetMs, setResultOffsetMs] = useState<number | null>(null);
  const [resultSpreadMs, setResultSpreadMs] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const timersRef = useRef<number[]>([]);
  const nodesRef = useRef<Set<AudioScheduledSourceNode>>(new Set());
  const activeRef = useRef(false);
  const measurePingTimesRef = useRef<number[]>([]);
  const matchedPingsRef = useRef<Map<number, number>>(new Map());
  const lastClusterStartRef = useRef<number | null>(null);
  const onApplyOffsetRef = useRef(onApplyOffset);
  const onBeforeStartRef = useRef(onBeforeStart);

  useEffect(() => {
    onApplyOffsetRef.current = onApplyOffset;
    onBeforeStartRef.current = onBeforeStart;
  });

  const cleanupRuntime = useCallback(() => {
    activeRef.current = false;
    for (const timer of timersRef.current) {
      window.clearTimeout(timer);
    }
    timersRef.current = [];
    for (const node of nodesRef.current) {
      try {
        node.stop();
      } catch {
        // Already ended.
      }
    }
    nodesRef.current.clear();
    setPulseActive(false);
  }, []);

  const cancelCalibration = useCallback(() => {
    cleanupRuntime();
    setStatus('idle');
    setCurrentPing(0);
    setCapturedCount(0);
    setErrorMessage(null);
  }, [cleanupRuntime]);

  const clearFeedback = useCallback(() => {
    if (activeRef.current) return;
    setStatus('idle');
    setResultOffsetMs(null);
    setResultSpreadMs(null);
    setErrorMessage(null);
  }, []);

  const startCalibration = useCallback(() => {
    cleanupRuntime();

    if (!midiConnected) {
      setStatus('error');
      setResultOffsetMs(null);
      setResultSpreadMs(null);
      setErrorMessage('Conecta tu piano MIDI primero para medir el lag.');
      return;
    }

    onBeforeStartRef.current?.();

    let ctx = audioCtxRef.current;
    try {
      if (!ctx) {
        ctx = new AudioContext();
        audioCtxRef.current = ctx;
      }
      void ctx.resume().catch(() => undefined);
    } catch {
      setStatus('error');
      setErrorMessage('No se pudo iniciar el audio para enviar el ping.');
      return;
    }

    activeRef.current = true;
    measurePingTimesRef.current = [];
    matchedPingsRef.current = new Map();
    lastClusterStartRef.current = null;

    setStatus('count_in');
    setCurrentPing(0);
    setCapturedCount(0);
    setResultOffsetMs(null);
    setResultSpreadMs(null);
    setErrorMessage(null);

    const outputLatencyMs =
      typeof ctx.outputLatency === 'number' && Number.isFinite(ctx.outputLatency)
        ? ctx.outputLatency * 1000
        : 0;
    const baseAudioTime = ctx.currentTime + FIRST_PING_LEAD_MS / 1000;
    const basePerfTime = performance.now() + FIRST_PING_LEAD_MS;

    for (let i = 0; i < CALIBRATION_TOTAL_PINGS; i += 1) {
      const offsetMs = i * CALIBRATION_PING_INTERVAL_MS;
      const isMeasurePing = i >= CALIBRATION_COUNT_IN_PINGS;
      const whenAudio = baseAudioTime + offsetMs / 1000;
      const targetPerfMs = basePerfTime + offsetMs + outputLatencyMs;

      if (isMeasurePing) {
        measurePingTimesRef.current.push(targetPerfMs);
      }

      schedulePingTone(ctx, whenAudio, isMeasurePing, (node) => {
        nodesRef.current.add(node);
      });

      const uiDelay = Math.max(0, FIRST_PING_LEAD_MS + offsetMs + outputLatencyMs);
      const pingTimer = window.setTimeout(() => {
        if (!activeRef.current) return;
        setPulseActive(true);
        if (isMeasurePing) {
          setStatus('listening');
          setCurrentPing(i - CALIBRATION_COUNT_IN_PINGS + 1);
        } else {
          setStatus('count_in');
          setCurrentPing(i + 1);
        }
        const offTimer = window.setTimeout(() => {
          if (activeRef.current) setPulseActive(false);
        }, 120);
        timersRef.current.push(offTimer);
      }, uiDelay);
      timersRef.current.push(pingTimer);
    }

    const totalDelayMs =
      FIRST_PING_LEAD_MS +
      (CALIBRATION_TOTAL_PINGS - 1) * CALIBRATION_PING_INTERVAL_MS +
      outputLatencyMs +
      CALIBRATION_MAX_MATCH_WINDOW_MS +
      80;

    const finishTimer = window.setTimeout(() => {
      if (!activeRef.current) return;
      activeRef.current = false;
      setPulseActive(false);

      const deltas = Array.from(matchedPingsRef.current.values());
      const result = computeCalibrationResult(deltas);

      if (!result) {
        setStatus('error');
        setErrorMessage(
          'No se detectaron suficientes notas. Toca una tecla en cada ping.'
        );
        return;
      }

      onApplyOffsetRef.current(result.offsetMs);
      setResultOffsetMs(result.offsetMs);
      setResultSpreadMs(result.spreadMs);
      setStatus('done');
    }, totalDelayMs);

    timersRef.current.push(finishTimer);
  }, [cleanupRuntime, midiConnected]);

  const handleMidiOnset = useCallback((timestamp: number): boolean => {
    if (!activeRef.current) return false;
    if (shouldClusterOnset(timestamp, lastClusterStartRef.current)) return true;
    lastClusterStartRef.current = timestamp;

    const matched = matchPingDelta(timestamp, measurePingTimesRef.current);
    if (!matched) return true;

    if (!matchedPingsRef.current.has(matched.pingIndex)) {
      matchedPingsRef.current.set(matched.pingIndex, matched.deltaMs);
      setCapturedCount(matchedPingsRef.current.size);
    }
    return true;
  }, []);

  useEffect(() => {
    return () => {
      cleanupRuntime();
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => undefined);
        audioCtxRef.current = null;
      }
    };
  }, [cleanupRuntime]);

  return {
    status,
    isCalibrating: status === 'count_in' || status === 'listening',
    currentPing,
    countInPings: CALIBRATION_COUNT_IN_PINGS,
    capturedCount,
    requiredCount: CALIBRATION_MEASURE_PINGS,
    pulseActive,
    resultOffsetMs,
    resultSpreadMs,
    errorMessage,
    startCalibration,
    cancelCalibration,
    clearFeedback,
    handleMidiOnset,
  };
}
