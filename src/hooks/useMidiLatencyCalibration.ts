import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ACOUSTIC_MAX_DETECT_MS,
  ACOUSTIC_MIN_DETECT_MS,
  ACOUSTIC_PING_COUNT,
  ACOUSTIC_PING_INTERVAL_MS,
  CALIBRATION_COUNT_IN_PINGS,
  CALIBRATION_MAX_DELTA_MS,
  CALIBRATION_MEASURE_PINGS,
  CALIBRATION_MIN_DELTA_MS,
  CALIBRATION_PING_INTERVAL_MS,
  CALIBRATION_TOTAL_PINGS,
  DEFAULT_MIC_LATENCY_ESTIMATE_MS,
  clampCalibrationOffsetMs,
  computeAcousticThreshold,
  computeCalibrationResult,
  computePeakAmplitude,
  findBufferOnsetSampleIndex,
  matchPingDelta,
} from '@/lib/midiCalibration';
import { shouldClusterOnset } from '@/lib/rhythmEval';

export type CalibrationMode = 'acoustic' | 'tap';
export type CalibrationStatus = 'idle' | 'count_in' | 'listening' | 'done' | 'error';

export interface MidiLatencyCalibrationState {
  mode: CalibrationMode;
  status: CalibrationStatus;
  micDetected: boolean;
  isCalibrating: boolean;
  statusText: string | null;
  currentPing: number;
  totalMeasurePings: number;
  capturedCount: number;
  pulseActive: boolean;
  lastLiveDeltaMs: number | null;
  resultOffsetMs: number | null;
  resultSpreadMs: number | null;
  resultDetail: string | null;
  errorMessage: string | null;
  startAcousticCalibration: () => void;
  startTapCalibration: () => void;
  cancelCalibration: () => void;
  clearFeedback: () => void;
}

interface UseMidiLatencyCalibrationOptions {
  hasActiveMidiInput: boolean;
  onEnsureMidiConnected?: () => Promise<boolean>;
  sendMidiNotePing?: () => boolean;
  onBeforeStart?: () => void;
  onApplyOffset: (offsetMs: number) => void;
}

const FIRST_PING_LEAD_MS = 140;
const NOISE_FLOOR_WARMUP_MS = 260;

function schedulePingTone(
  ctx: AudioContext,
  when: number,
  options: { frequency: number; peak: number; duration: number; type: OscillatorType },
  onNodeCreated: (node: AudioScheduledSourceNode) => void
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = options.type;
  osc.frequency.value = options.frequency;

  gain.gain.setValueAtTime(Math.max(0.001, options.peak), when);
  gain.gain.exponentialRampToValueAtTime(0.001, when + options.duration);

  osc.connect(gain).connect(ctx.destination);
  osc.start(when);
  osc.stop(when + options.duration + 0.02);
  osc.onended = () => {
    gain.disconnect();
  };
  onNodeCreated(osc);
}

async function probeMicrophoneDetected(): Promise<{
  detected: boolean;
  reason: 'ok' | 'unsupported' | 'no_device' | 'denied';
}> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== 'function'
  ) {
    return { detected: false, reason: 'unsupported' };
  }

  try {
    if (typeof navigator.permissions?.query === 'function') {
      const perm = await navigator.permissions.query({
        name: 'microphone' as PermissionName,
      });
      if (perm.state === 'denied') {
        return { detected: false, reason: 'denied' };
      }
    }
  } catch {
    // Some browsers do not support querying 'microphone' in Permissions API.
  }

  if (typeof navigator.mediaDevices.enumerateDevices === 'function') {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const hasAudioInput = devices.some((device) => device.kind === 'audioinput');
      if (!hasAudioInput) {
        return { detected: false, reason: 'no_device' };
      }
    } catch {
      return { detected: false, reason: 'no_device' };
    }
  }

  return { detected: true, reason: 'ok' };
}

export function useMidiLatencyCalibration({
  hasActiveMidiInput,
  onEnsureMidiConnected,
  sendMidiNotePing,
  onBeforeStart,
  onApplyOffset,
}: UseMidiLatencyCalibrationOptions): MidiLatencyCalibrationState & {
  handleMidiOnset: (timestamp: number) => boolean;
} {
  const [mode, setMode] = useState<CalibrationMode>('acoustic');
  const [status, setStatus] = useState<CalibrationStatus>('idle');
  const [micDetected, setMicDetected] = useState<boolean>(false);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [currentPing, setCurrentPing] = useState(0);
  const [totalMeasurePings, setTotalMeasurePings] = useState(ACOUSTIC_PING_COUNT);
  const [capturedCount, setCapturedCount] = useState(0);
  const [pulseActive, setPulseActive] = useState(false);
  const [lastLiveDeltaMs, setLastLiveDeltaMs] = useState<number | null>(null);
  const [resultOffsetMs, setResultOffsetMs] = useState<number | null>(null);
  const [resultSpreadMs, setResultSpreadMs] = useState<number | null>(null);
  const [resultDetail, setResultDetail] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const timersRef = useRef<number[]>([]);
  const pollIntervalRef = useRef<number | null>(null);
  const nodesRef = useRef<Set<AudioScheduledSourceNode>>(new Set());
  const activeTapRef = useRef(false);
  const runIdRef = useRef(0);

  const measurePingTimesRef = useRef<number[]>([]);
  const matchedPingsRef = useRef<Map<number, number>>(new Map());
  const seenNotesCountRef = useRef(0);
  const lastRawDeltaMsRef = useRef<number | null>(null);
  const lastClusterStartRef = useRef<number | null>(null);

  const hasActiveMidiInputRef = useRef(hasActiveMidiInput);
  const onEnsureMidiConnectedRef = useRef(onEnsureMidiConnected);
  const sendMidiNotePingRef = useRef(sendMidiNotePing);
  const onApplyOffsetRef = useRef(onApplyOffset);
  const onBeforeStartRef = useRef(onBeforeStart);

  useEffect(() => {
    hasActiveMidiInputRef.current = hasActiveMidiInput;
    onEnsureMidiConnectedRef.current = onEnsureMidiConnected;
    sendMidiNotePingRef.current = sendMidiNotePing;
    onApplyOffsetRef.current = onApplyOffset;
    onBeforeStartRef.current = onBeforeStart;
  });

  useEffect(() => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      return;
    }

    let cancelled = false;
    let permissionStatus: PermissionStatus | null = null;

    const refreshMic = () => {
      void probeMicrophoneDetected().then((res) => {
        if (!cancelled) {
          setMicDetected(res.detected);
        }
      });
    };

    refreshMic();
    navigator.mediaDevices.addEventListener?.('devicechange', refreshMic);

    if (typeof navigator.permissions?.query === 'function') {
      void navigator.permissions
        .query({ name: 'microphone' as PermissionName })
        .then((perm) => {
          if (cancelled) return;
          permissionStatus = perm;
          perm.onchange = refreshMic;
        })
        .catch(() => undefined);
    }

    return () => {
      cancelled = true;
      navigator.mediaDevices.removeEventListener?.('devicechange', refreshMic);
      if (permissionStatus) {
        permissionStatus.onchange = null;
      }
    };
  }, []);

  const stopMicStream = useCallback(() => {
    if (pollIntervalRef.current !== null) {
      window.clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    if (micSourceRef.current) {
      try {
        micSourceRef.current.disconnect();
      } catch {
        // Ignore disconnect error.
      }
      micSourceRef.current = null;
    }
    if (micStreamRef.current) {
      for (const track of micStreamRef.current.getTracks()) {
        track.stop();
      }
      micStreamRef.current = null;
    }
  }, []);

  const cleanupRuntime = useCallback(() => {
    runIdRef.current += 1;
    activeTapRef.current = false;
    stopMicStream();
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
  }, [stopMicStream]);

  const cancelCalibration = useCallback(() => {
    cleanupRuntime();
    setStatus('idle');
    setStatusText(null);
    setCurrentPing(0);
    setCapturedCount(0);
    setLastLiveDeltaMs(null);
    setErrorMessage(null);
  }, [cleanupRuntime]);

  const clearFeedback = useCallback(() => {
    if (activeTapRef.current || pollIntervalRef.current !== null) return;
    setStatus('idle');
    setStatusText(null);
    setResultOffsetMs(null);
    setResultSpreadMs(null);
    setResultDetail(null);
    setErrorMessage(null);
  }, []);

  const getOrCreateAudioContext = async (): Promise<AudioContext | null> => {
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioContext();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      return ctx;
    } catch {
      return null;
    }
  };

  const startAcousticCalibration = useCallback(() => {
    cleanupRuntime();
    const runId = runIdRef.current;

    setMode('acoustic');
    setStatus('count_in');
    setStatusText('Activando micrófono para escuchar el ping...');
    setCurrentPing(0);
    setTotalMeasurePings(ACOUSTIC_PING_COUNT);
    setCapturedCount(0);
    setLastLiveDeltaMs(null);
    setResultOffsetMs(null);
    setResultSpreadMs(null);
    setResultDetail(null);
    setErrorMessage(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setMicDetected(false);
      setStatus('error');
      setStatusText(null);
      setErrorMessage(
        'No se detecta micrófono en este navegador. Conecta un micrófono o usa «Tecla» para calibrar.'
      );
      return;
    }

    void (async () => {
      const micProbe = await probeMicrophoneDetected();
      if (runIdRef.current !== runId) return;

      setMicDetected(micProbe.detected);
      if (!micProbe.detected) {
        setStatus('error');
        setStatusText(null);
        setErrorMessage(
          micProbe.reason === 'denied'
            ? 'No se detecta micrófono disponible (permiso bloqueado). Habilita el micrófono o usa «Tecla».'
            : 'No se detecta ningún micrófono conectado. Conecta un micrófono o usa «Tecla» para calibrar.'
        );
        return;
      }

      onBeforeStartRef.current?.();

      if (!hasActiveMidiInputRef.current && onEnsureMidiConnectedRef.current) {
        await onEnsureMidiConnectedRef.current().catch(() => false);
      }
      if (runIdRef.current !== runId) return;

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          },
        });
        if (runIdRef.current === runId) {
          setMicDetected(true);
        }
      } catch (err) {
        if (runIdRef.current !== runId) return;
        setMicDetected(false);
        setStatus('error');
        setStatusText(null);
        const isNotFound =
          err instanceof DOMException &&
          (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError');
        setErrorMessage(
          isNotFound
            ? 'No se detecta ningún micrófono conectado. Conecta un micrófono o usa «Tecla» para calibrar.'
            : 'No se detecta micrófono disponible (permiso denegado). Actívalo o usa «Tecla».'
        );
        return;
      }

      if (runIdRef.current !== runId) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }
      micStreamRef.current = stream;

      const ctx = await getOrCreateAudioContext();
      if (!ctx || runIdRef.current !== runId) {
        stopMicStream();
        if (runIdRef.current === runId) {
          setStatus('error');
          setStatusText(null);
          setErrorMessage('No se pudo iniciar el motor de audio.');
        }
        return;
      }

      const source = ctx.createMediaStreamSource(stream);
      micSourceRef.current = source;

      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 1000;
      highpass.Q.value = 0.707;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(highpass);
      highpass.connect(analyser);

      const sampleBuffer = new Float32Array(analyser.fftSize);
      let maxNoisePeak = 0;

      setStatus('count_in');
      setStatusText('Midiendo silencio ambiente...');

      pollIntervalRef.current = window.setInterval(() => {
        analyser.getFloatTimeDomainData(sampleBuffer);
        const peak = computePeakAmplitude(sampleBuffer);
        if (peak > maxNoisePeak) maxNoisePeak = peak;
      }, 8);

      const startPingsTimer = window.setTimeout(() => {
        if (runIdRef.current !== runId) return;
        if (pollIntervalRef.current !== null) {
          window.clearInterval(pollIntervalRef.current);
          pollIntervalRef.current = null;
        }

        const threshold = computeAcousticThreshold(maxNoisePeak);
        const canPingMidi = Boolean(sendMidiNotePingRef.current);
        const totalExpected = canPingMidi
          ? ACOUSTIC_PING_COUNT * 2
          : ACOUSTIC_PING_COUNT;
        setTotalMeasurePings(totalExpected);
        setStatus('listening');
        setStatusText('Enviando pings de audio... guarda silencio un instante');

        interface ScheduledAcousticPing {
          kind: 'audio' | 'midi';
          sentPerfMs: number;
          detectedDeltaMs: number | null;
        }

        const scheduledPings: ScheduledAcousticPing[] = [];
        const baseAudioTime = ctx.currentTime + FIRST_PING_LEAD_MS / 1000;
        const basePerfTime = performance.now() + FIRST_PING_LEAD_MS;

        for (let i = 0; i < ACOUSTIC_PING_COUNT; i += 1) {
          const offsetMs = i * ACOUSTIC_PING_INTERVAL_MS;
          const whenAudio = baseAudioTime + offsetMs / 1000;
          const sentPerfMs = basePerfTime + offsetMs;
          scheduledPings.push({
            kind: 'audio',
            sentPerfMs,
            detectedDeltaMs: null,
          });

          schedulePingTone(
            ctx,
            whenAudio,
            { frequency: 2250, peak: 0.65, duration: 0.04, type: 'sine' },
            (node) => nodesRef.current.add(node)
          );

          const uiTimer = window.setTimeout(() => {
            if (runIdRef.current !== runId) return;
            setCurrentPing(i + 1);
            setPulseActive(true);
            const off = window.setTimeout(() => {
              if (runIdRef.current === runId) setPulseActive(false);
            }, 110);
            timersRef.current.push(off);
          }, FIRST_PING_LEAD_MS + offsetMs);
          timersRef.current.push(uiTimer);
        }

        let midiPhaseSupported = false;
        if (canPingMidi) {
          for (let j = 0; j < ACOUSTIC_PING_COUNT; j += 1) {
            const idx = ACOUSTIC_PING_COUNT + j;
            const offsetMs = idx * ACOUSTIC_PING_INTERVAL_MS;
            const pingEntry: ScheduledAcousticPing = {
              kind: 'midi',
              sentPerfMs: Number.POSITIVE_INFINITY,
              detectedDeltaMs: null,
            };
            scheduledPings.push(pingEntry);

            const midiTimer = window.setTimeout(() => {
              if (runIdRef.current !== runId) return;
              const sent = sendMidiNotePingRef.current?.() ?? false;
              if (sent) {
                midiPhaseSupported = true;
                pingEntry.sentPerfMs = performance.now();
                setStatusText('Enviando ping MIDI al piano...');
                setCurrentPing(idx + 1);
                setPulseActive(true);
                const off = window.setTimeout(() => {
                  if (runIdRef.current === runId) setPulseActive(false);
                }, 110);
                timersRef.current.push(off);
              } else if (j === 0) {
                setTotalMeasurePings(ACOUSTIC_PING_COUNT);
              }
            }, FIRST_PING_LEAD_MS + offsetMs);
            timersRef.current.push(midiTimer);
          }
        }

        let lastDetectionPerfMs = -1000;
        const sampleRate = ctx.sampleRate || 48000;

        pollIntervalRef.current = window.setInterval(() => {
          if (runIdRef.current !== runId) return;
          const now = performance.now();
          if (now - lastDetectionPerfMs < 420) return;

          analyser.getFloatTimeDomainData(sampleBuffer);
          const onsetIdx = findBufferOnsetSampleIndex(sampleBuffer, threshold);
          if (onsetIdx === -1) return;

          const samplesAgo = sampleBuffer.length - 1 - onsetIdx;
          const onsetPerfMs = now - (samplesAgo / sampleRate) * 1000;

          for (let p = scheduledPings.length - 1; p >= 0; p -= 1) {
            const item = scheduledPings[p];
            if (item.detectedDeltaMs !== null) continue;
            const delta = onsetPerfMs - item.sentPerfMs;
            if (delta >= ACOUSTIC_MIN_DETECT_MS && delta <= ACOUSTIC_MAX_DETECT_MS) {
              item.detectedDeltaMs = Math.round(delta);
              lastDetectionPerfMs = onsetPerfMs;
              const count = scheduledPings.filter((s) => s.detectedDeltaMs !== null).length;
              setCapturedCount(count);
              setLastLiveDeltaMs(item.detectedDeltaMs);
              break;
            }
          }
        }, 5);

        const finishWaitMs =
          FIRST_PING_LEAD_MS +
          ((canPingMidi ? ACOUSTIC_PING_COUNT * 2 : ACOUSTIC_PING_COUNT) - 1) *
            ACOUSTIC_PING_INTERVAL_MS +
          ACOUSTIC_MAX_DETECT_MS +
          80;

        const finishTimer = window.setTimeout(() => {
          if (runIdRef.current !== runId) return;
          stopMicStream();
          setPulseActive(false);

          const audioDeltas = scheduledPings
            .filter((p) => p.kind === 'audio' && p.detectedDeltaMs !== null)
            .map((p) => p.detectedDeltaMs as number);
          const midiDeltas = scheduledPings
            .filter((p) => p.kind === 'midi' && p.detectedDeltaMs !== null)
            .map((p) => p.detectedDeltaMs as number);

          const audioRes = computeCalibrationResult(audioDeltas, 2);
          const midiRes = midiPhaseSupported
            ? computeCalibrationResult(midiDeltas, 2)
            : null;

          if (!audioRes && !midiRes) {
            setStatus('error');
            setStatusText(null);
            setErrorMessage(
              'El micrófono no escuchó los pings. Sube el volumen del altavoz/piano o usa «Con tecla» si llevas audífonos.'
            );
            return;
          }

          const outputLatencyMs =
            typeof ctx.outputLatency === 'number' && Number.isFinite(ctx.outputLatency)
              ? ctx.outputLatency * 1000
              : 0;
          const baseLatencyMs =
            typeof ctx.baseLatency === 'number' &&
            Number.isFinite(ctx.baseLatency) &&
            ctx.baseLatency > 0
              ? Math.min(35, Math.max(6, ctx.baseLatency * 1000))
              : DEFAULT_MIC_LATENCY_ESTIMATE_MS;

          const extraAudioLag = audioRes
            ? Math.max(0, audioRes.offsetMs - baseLatencyMs - outputLatencyMs)
            : 0;
          const midiBleLag = midiRes
            ? Math.max(0, midiRes.offsetMs - baseLatencyMs)
            : 0;

          const finalOffset = clampCalibrationOffsetMs(extraAudioLag + midiBleLag);
          const combinedSpread =
            (audioRes?.spreadMs ?? 0) + (midiRes?.spreadMs ?? 0);

          const details: string[] = [];
          if (audioRes) details.push(`Audio +${Math.round(extraAudioLag)} ms`);
          if (midiRes) details.push(`MIDI +${Math.round(midiBleLag)} ms`);

          onApplyOffsetRef.current(finalOffset);
          setResultOffsetMs(finalOffset);
          setResultSpreadMs(combinedSpread);
          setResultDetail(details.join(' · '));
          setStatusText(null);
          setStatus('done');
        }, finishWaitMs);

        timersRef.current.push(finishTimer);
      }, NOISE_FLOOR_WARMUP_MS);

      timersRef.current.push(startPingsTimer);
    })();
  }, [cleanupRuntime, stopMicStream]);

  const startTapCalibration = useCallback(() => {
    cleanupRuntime();
    const runId = runIdRef.current;

    setMode('tap');
    setStatus('count_in');
    setStatusText('Verificando conexión MIDI...');
    setCurrentPing(0);
    setTotalMeasurePings(CALIBRATION_MEASURE_PINGS);
    setCapturedCount(0);
    setLastLiveDeltaMs(null);
    setResultOffsetMs(null);
    setResultSpreadMs(null);
    setResultDetail(null);
    setErrorMessage(null);

    void (async () => {
      let connected = hasActiveMidiInputRef.current;
      if (!connected && onEnsureMidiConnectedRef.current) {
        connected = await onEnsureMidiConnectedRef.current().catch(() => false);
      }
      if (runIdRef.current !== runId) return;

      if (!connected && !hasActiveMidiInputRef.current) {
        setStatus('error');
        setStatusText(null);
        setErrorMessage(
          'No hay ningún piano MIDI detectado. En Mac con Bluetooth, actívalo en Configuración de Audio MIDI → Estudio MIDI → Bluetooth y pulsa Conectar.'
        );
        return;
      }

      onBeforeStartRef.current?.();

      const ctx = await getOrCreateAudioContext();
      if (!ctx || runIdRef.current !== runId) {
        if (runIdRef.current === runId) {
          setStatus('error');
          setStatusText(null);
          setErrorMessage('No se pudo iniciar el audio para enviar el ping.');
        }
        return;
      }

      activeTapRef.current = true;
      measurePingTimesRef.current = [];
      matchedPingsRef.current = new Map();
      seenNotesCountRef.current = 0;
      lastRawDeltaMsRef.current = null;
      lastClusterStartRef.current = null;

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

        schedulePingTone(
          ctx,
          whenAudio,
          isMeasurePing
            ? { frequency: 1120, peak: 0.55, duration: 0.075, type: 'triangle' }
            : { frequency: 620, peak: 0.3, duration: 0.06, type: 'sine' },
          (node) => nodesRef.current.add(node)
        );

        const uiDelay = Math.max(0, FIRST_PING_LEAD_MS + offsetMs + outputLatencyMs);
        const pingTimer = window.setTimeout(() => {
          if (!activeTapRef.current || runIdRef.current !== runId) return;
          setPulseActive(true);
          if (isMeasurePing) {
            const step = i - CALIBRATION_COUNT_IN_PINGS + 1;
            setStatus('listening');
            setCurrentPing(step);
            setStatusText(`¡Toca una tecla en cada ping! (${step}/${CALIBRATION_MEASURE_PINGS})`);
          } else {
            setStatus('count_in');
            setCurrentPing(i + 1);
            setStatusText(
              `Escucha el pulso y prepárate... (${i + 1}/${CALIBRATION_COUNT_IN_PINGS})`
            );
          }
          const offTimer = window.setTimeout(() => {
            if (activeTapRef.current && runIdRef.current === runId) {
              setPulseActive(false);
            }
          }, 130);
          timersRef.current.push(offTimer);
        }, uiDelay);
        timersRef.current.push(pingTimer);
      }

      const totalDelayMs =
        FIRST_PING_LEAD_MS +
        (CALIBRATION_TOTAL_PINGS - 1) * CALIBRATION_PING_INTERVAL_MS +
        outputLatencyMs +
        CALIBRATION_MAX_DELTA_MS +
        120;

      const finishTimer = window.setTimeout(() => {
        if (!activeTapRef.current || runIdRef.current !== runId) return;
        activeTapRef.current = false;
        setPulseActive(false);

        const deltas = Array.from(matchedPingsRef.current.values());
        const result = computeCalibrationResult(deltas);

        if (!result) {
          setStatus('error');
          setStatusText(null);
          const seen = seenNotesCountRef.current;
          const lastDelta = lastRawDeltaMsRef.current;
          if (seen === 0) {
            setErrorMessage(
              'No llegó ninguna nota MIDI desde el piano. Verifica qué dispositivo MIDI está seleccionado o usa «Auto-sync» por micrófono.'
            );
          } else {
            const deltaText =
              lastDelta !== null
                ? ` (último desfase: ${lastDelta > 0 ? `+${lastDelta}` : lastDelta} ms)`
                : '';
            setErrorMessage(
              `Se recibieron ${seen} nota(s), pero solo ${deltas.length} coincidieron con los 4 pings${deltaText}. Prueba otra vez siguiendo el pulso.`
            );
          }
          return;
        }

        onApplyOffsetRef.current(result.offsetMs);
        setResultOffsetMs(result.offsetMs);
        setResultSpreadMs(result.spreadMs);
        setResultDetail(`${result.sampleCount}/${CALIBRATION_MEASURE_PINGS} notas medidas`);
        setStatusText(null);
        setStatus('done');
      }, totalDelayMs);

      timersRef.current.push(finishTimer);
    })();
  }, [cleanupRuntime]);

  const handleMidiOnset = useCallback((timestamp: number): boolean => {
    if (!activeTapRef.current) return false;
    if (shouldClusterOnset(timestamp, lastClusterStartRef.current)) return true;
    lastClusterStartRef.current = timestamp;

    seenNotesCountRef.current += 1;

    const pings = measurePingTimesRef.current;
    if (pings.length === 0) return true;

    const nearestAny = matchPingDelta(
      timestamp,
      pings,
      Number.NEGATIVE_INFINITY,
      Number.POSITIVE_INFINITY
    );
    if (nearestAny) {
      lastRawDeltaMsRef.current = nearestAny.deltaMs;
      setLastLiveDeltaMs(nearestAny.deltaMs);
    }

    if (timestamp < pings[0] + CALIBRATION_MIN_DELTA_MS) {
      return true;
    }

    const matched = matchPingDelta(timestamp, pings);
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
    mode,
    status,
    micDetected,
    isCalibrating: status === 'count_in' || status === 'listening',
    statusText,
    currentPing,
    totalMeasurePings,
    capturedCount,
    pulseActive,
    lastLiveDeltaMs,
    resultOffsetMs,
    resultSpreadMs,
    resultDetail,
    errorMessage,
    startAcousticCalibration,
    startTapCalibration,
    cancelCalibration,
    clearFeedback,
    handleMidiOnset,
  };
}
