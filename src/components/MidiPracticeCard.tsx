import { useEffect, useRef, useState } from 'react';
import { Button } from '@ui-sdk/react/button';
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from '@ui-sdk/react/slider';
import { AlertTriangle, ChevronDown, Gauge, Music2, Piano, Plug, PlugZap, RotateCcw, Sliders } from 'lucide-react';
import BorderGlow from '@/components/BorderGlow';
import { PianoKeyboard } from '@/components/PianoKeyboard';
import { detectChord, type DetectedChord } from '@/lib/chords';
import { midiNumberToNoteName } from '@/lib/midi';
import {
  ROLAND_FP30X_DEFAULT_OUTPUT_CHANNEL,
  ROLAND_FP30X_TONES,
} from '@/lib/rolandFp30x';
import type {
  RhythmEvaluation,
  RhythmGridMode,
  RhythmSessionStats,
} from '@/lib/rhythmEval';
import type { UseMidiInputResult } from '@/hooks/useMidiInput';
import { cn } from '@/lib/utils';

const OUTPUT_CHANNEL_STORAGE_KEY = 'metronomo:midi-output-channel:v1';

interface MidiPracticeCardProps {
  midi: UseMidiInputResult;
  isMetronomePlaying: boolean;
  rhythmStats: RhythmSessionStats;
  lastEvaluation: RhythmEvaluation | null;
  gridMode: RhythmGridMode;
  onChangeGridMode: (mode: RhythmGridMode) => void;
  calibrationOffsetMs: number;
  onChangeCalibrationOffset: (offsetMs: number) => void;
  onResetRhythmStats: () => void;
}

const VERDICT_LABEL: Record<string, string> = {
  perfect: 'Perfecto',
  ontime: 'A tiempo',
  early: 'Adelantado',
  late: 'Atrasado',
  unmatched: 'Fuera de rejilla',
};

export function MidiPracticeCard({
  midi,
  isMetronomePlaying,
  rhythmStats,
  lastEvaluation,
  gridMode,
  onChangeGridMode,
  calibrationOffsetMs,
  onChangeCalibrationOffset,
  onResetRhythmStats,
}: MidiPracticeCardProps) {
  const pressedNotes = Object.entries(midi.keyboard.pressedNotes)
    .map(([note, velocity]) => ({ note: Number(note), velocity }))
    .sort((a, b) => a.note - b.note);

  const sustainedOnly = [...midi.keyboard.sustainedNotes]
    .filter((note) => !(note in midi.keyboard.pressedNotes))
    .sort((a, b) => a - b);

  const soundingNotes = [
    ...pressedNotes.map((n) => n.note),
    ...sustainedOnly,
  ];
  const soundingKey = soundingNotes.join(',');

  const [chord, setChord] = useState<DetectedChord | null>(null);
  const [soundPanelOpen, setSoundPanelOpen] = useState(false);
  const [outputChannel, setOutputChannel] = useState<number>(() => {
    try {
      const raw = window.localStorage.getItem(OUTPUT_CHANNEL_STORAGE_KEY);
      const parsed = raw ? Number(raw) : ROLAND_FP30X_DEFAULT_OUTPUT_CHANNEL;
      return Number.isFinite(parsed) && parsed >= 1 && parsed <= 16
        ? Math.round(parsed)
        : ROLAND_FP30X_DEFAULT_OUTPUT_CHANNEL;
    } catch {
      return ROLAND_FP30X_DEFAULT_OUTPUT_CHANNEL;
    }
  });
  const [partVolume, setPartVolume] = useState(127);
  const volumeThrottleRef = useRef<number | null>(null);
  const pendingVolumeRef = useRef<number>(127);

  const handleChangeOutputChannel = (nextChannel: number) => {
    const clamped = Math.max(1, Math.min(16, Math.round(nextChannel)));
    setOutputChannel(clamped);
    try {
      window.localStorage.setItem(OUTPUT_CHANNEL_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage errors.
    }
  };

  const handlePartVolumeChange = (nextVal: number) => {
    const clamped = Math.max(0, Math.min(127, Math.round(nextVal)));
    setPartVolume(clamped);
    pendingVolumeRef.current = clamped;
    if (volumeThrottleRef.current !== null) return;
    volumeThrottleRef.current = window.setTimeout(() => {
      volumeThrottleRef.current = null;
      midi.sendControlChange(7, pendingVolumeRef.current, outputChannel);
    }, 45);
  };

  useEffect(() => {
    return () => {
      if (volumeThrottleRef.current !== null) {
        window.clearTimeout(volumeThrottleRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (soundingNotes.length < 3) {
      setChord(null);
      return;
    }
    const timer = window.setTimeout(() => {
      setChord(detectChord(soundingNotes));
    }, 40);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soundingKey]);

  const activeDevice = midi.inputs.find((d) => d.id === midi.selectedInputId);
  const subtitle =
    midi.status === 'unsupported'
      ? 'No compatible con este navegador'
      : midi.status === 'connected'
        ? activeDevice
          ? activeDevice.name
          : 'Sin dispositivos USB MIDI'
        : 'Conecta tu piano por USB';

  const clampedDelta =
    lastEvaluation?.deltaMs !== null && lastEvaluation?.deltaMs !== undefined
      ? Math.max(-60, Math.min(60, lastEvaluation.deltaMs))
      : 0;
  const markerPercent = 50 + (clampedDelta / 60) * 45;

  return (
    <BorderGlow
      edgeSensitivity={25}
      glowColor="40 90 68"
      backgroundColor="#191613"
      borderRadius={24}
      glowRadius={32}
      glowIntensity={0.9}
      coneSpread={25}
      colors={['#fbbf24', '#f59e0b', '#fde68a']}
    >
      <div data-testid="midi-practice-card" className="p-6 space-y-4">
        <div className="flex items-center justify-between gap-2 pr-16">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 shrink-0 rounded-full bg-amber-400/10 border border-amber-300/25 flex items-center justify-center">
              <Piano className="w-4 h-4 text-amber-300" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-stone-100">Piano USB MIDI</h2>
              <p className="text-xs text-stone-400 truncate">{subtitle}</p>
            </div>
          </div>

          {chord && (
            <div
              data-testid="midi-detected-chord"
              className="shrink-0 rounded-xl border border-amber-400/35 bg-amber-400/15 px-3 py-1 text-right"
            >
              <div className="flex items-center gap-1.5 text-sm font-bold text-amber-200">
                <Music2 className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                <span>{chord.symbol}</span>
              </div>
              {chord.alternatives.length > 0 && (
                <p className="text-[10px] text-amber-300/70">
                  alt: {chord.alternatives.join(', ')}
                </p>
              )}
            </div>
          )}
        </div>

        {midi.status === 'unsupported' ? (
          <div className="rounded-2xl border border-amber-400/25 bg-amber-400/10 p-3.5 text-xs text-amber-200 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" aria-hidden="true" />
            <p>
              Tu navegador no soporta Web MIDI API. Usa Chrome, Edge, Brave, Opera o Firefox para
              conectar tu piano por USB.
            </p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {midi.status !== 'connected' ? (
                <Button
                  onClick={() => void midi.connect()}
                  disabled={midi.status === 'connecting'}
                  aria-label="Conectar piano"
                  className="inline-flex min-h-9 items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/15 px-4 py-1.5 text-xs font-medium text-amber-200 transition-colors hover:bg-amber-400/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                >
                  <Plug className="w-3.5 h-3.5" aria-hidden="true" />
                  {midi.status === 'connecting' ? 'Conectando...' : 'Conectar piano'}
                </Button>
              ) : (
                <>
                  {midi.inputs.length > 0 && (
                    <select
                      aria-label="Dispositivo MIDI"
                      value={midi.selectedInputId ?? ''}
                      onChange={(e) => midi.selectInput(e.target.value)}
                      className="min-h-9 flex-1 min-w-0 rounded-xl border border-stone-700/80 bg-stone-900/90 px-3 py-1.5 text-xs text-stone-100 focus:border-amber-400/50 focus:outline-none"
                    >
                      {midi.inputs.map((device) => (
                        <option key={device.id} value={device.id}>
                          {device.name}
                          {device.state !== 'connected' ? ' (desconectado)' : ''}
                        </option>
                      ))}
                    </select>
                  )}

                  <Button
                    onClick={midi.panic}
                    aria-label="Limpiar notas MIDI"
                    title="Limpiar notas colgadas"
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-stone-700/80 bg-stone-900/80 px-3 py-1.5 text-xs font-medium text-stone-300 transition-colors hover:border-amber-400/35 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    Limpiar
                  </Button>

                  <Button
                    onClick={midi.disconnect}
                    aria-label="Desconectar piano"
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-stone-700/80 bg-stone-900/80 px-3 py-1.5 text-xs font-medium text-stone-300 transition-colors hover:border-red-400/40 hover:text-red-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                  >
                    <PlugZap className="w-3.5 h-3.5" aria-hidden="true" />
                    Desconectar
                  </Button>
                </>
              )}
            </div>

            {midi.errorMessage && (
              <p role="alert" className="text-xs text-red-300">
                {midi.errorMessage}
              </p>
            )}

            {midi.status === 'connected' && midi.inputs.length === 0 && (
              <p className="text-xs text-stone-400">
                No se detectó ningún piano USB MIDI. Conéctalo y aparecerá automáticamente.
              </p>
            )}

            <PianoKeyboard
              pressedNotes={midi.keyboard.pressedNotes}
              sustainedNotes={midi.keyboard.sustainedNotes}
            />

            <div className="flex flex-wrap items-center justify-between gap-2 min-h-7">
              <div className="flex flex-wrap items-center gap-1.5">
                {pressedNotes.length === 0 && sustainedOnly.length === 0 ? (
                  <span className="text-xs text-stone-500">
                    {midi.keyboard.lastNote
                      ? `Última nota: ${midiNumberToNoteName(midi.keyboard.lastNote.note)} (vel ${midi.keyboard.lastNote.velocity})`
                      : 'Toca una nota en el piano...'}
                  </span>
                ) : (
                  <>
                    {pressedNotes.map(({ note, velocity }) => (
                      <span
                        key={note}
                        className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-400/15 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-amber-200"
                      >
                        {midiNumberToNoteName(note)}
                        <span className="text-[10px] font-normal text-amber-300/75">
                          {velocity}
                        </span>
                      </span>
                    ))}
                    {sustainedOnly.map((note) => (
                      <span
                        key={`sus-${note}`}
                        className="inline-flex items-center rounded-full border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-xs font-medium tabular-nums text-amber-300/80"
                      >
                        {midiNumberToNoteName(note)}
                      </span>
                    ))}
                  </>
                )}
              </div>

              <span
                className={cn(
                  'inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors',
                  midi.keyboard.sustainPedal
                    ? 'border-amber-400/40 bg-amber-400/15 text-amber-200'
                    : 'border-stone-800 bg-stone-900/60 text-stone-500'
                )}
              >
                Sustain {midi.keyboard.sustainPedal ? 'ON' : 'OFF'}
              </span>
            </div>

            <div className="rounded-2xl border border-stone-800/80 bg-stone-950/60 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-medium text-stone-200">
                  <Gauge className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                  <span>Sincronización con metrónomo</span>
                </div>

                <div className="flex items-center gap-1">
                  <Button
                    onClick={() => onChangeGridMode(gridMode === 'main' ? 'all' : 'main')}
                    aria-label="Cambiar rejilla de evaluación rítmica"
                    className="rounded-lg border border-stone-700/80 bg-stone-900/80 px-2 py-1 text-[11px] text-stone-300 hover:border-amber-400/35 hover:text-amber-200"
                  >
                    {gridMode === 'main' ? 'Pulsos' : 'Subdivisión'}
                  </Button>
                  {rhythmStats.evaluatedCount > 0 && (
                    <Button
                      onClick={onResetRhythmStats}
                      aria-label="Reiniciar métricas rítmicas"
                      className="rounded-lg border border-stone-700/80 bg-stone-900/80 px-2 py-1 text-[11px] text-stone-400 hover:text-stone-200"
                    >
                      Reiniciar
                    </Button>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="relative h-2.5 w-full rounded-full bg-stone-900 border border-stone-800 overflow-hidden">
                  <div
                    className="absolute inset-y-0 left-1/2 w-12 -translate-x-1/2 bg-emerald-500/20"
                    aria-hidden="true"
                  />
                  <div
                    className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-stone-500/60"
                    aria-hidden="true"
                  />
                  {lastEvaluation && lastEvaluation.deltaMs !== null && (
                    <div
                      style={{ left: `${markerPercent}%` }}
                      className={cn(
                        'absolute top-0.5 bottom-0.5 w-2 -translate-x-1/2 rounded-full transition-[left] duration-100',
                        lastEvaluation.verdict === 'perfect'
                          ? 'bg-emerald-400'
                          : lastEvaluation.verdict === 'ontime'
                            ? 'bg-amber-300'
                            : 'bg-rose-400'
                      )}
                    />
                  )}
                </div>

                <div className="flex items-center justify-between text-[11px] text-stone-400 tabular-nums">
                  <span>Temprano</span>
                  <span className="font-medium text-stone-200">
                    {!isMetronomePlaying && rhythmStats.evaluatedCount === 0
                      ? 'Inicia el metrónomo para evaluar'
                      : lastEvaluation
                        ? lastEvaluation.deltaMs !== null
                          ? `${VERDICT_LABEL[lastEvaluation.verdict]} (${lastEvaluation.deltaMs > 0 ? `+${lastEvaluation.deltaMs}` : lastEvaluation.deltaMs} ms)`
                          : VERDICT_LABEL.unmatched
                        : 'Esperando ataques...'}
                  </span>
                  <span>Tarde</span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl border border-stone-800/80 bg-stone-900/50 py-1.5 px-2">
                  <p className="text-[10px] text-stone-400">Precisión</p>
                  <p className="text-sm font-bold tabular-nums text-amber-300">
                    {rhythmStats.evaluatedCount > 0 ? `${rhythmStats.accuracyPct}%` : '--'}
                  </p>
                </div>
                <div className="rounded-xl border border-stone-800/80 bg-stone-900/50 py-1.5 px-2">
                  <p className="text-[10px] text-stone-400">Media</p>
                  <p className="text-sm font-bold tabular-nums text-stone-100">
                    {rhythmStats.evaluatedCount > 0
                      ? `${rhythmStats.avgOffsetMs > 0 ? `+${rhythmStats.avgOffsetMs}` : rhythmStats.avgOffsetMs} ms`
                      : '--'}
                  </p>
                </div>
                <div className="rounded-xl border border-stone-800/80 bg-stone-900/50 py-1.5 px-2">
                  <p className="text-[10px] text-stone-400">Ataques</p>
                  <p className="text-sm font-bold tabular-nums text-stone-100">
                    {rhythmStats.evaluatedCount}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 text-[11px] text-stone-400 pt-0.5">
                <span className="shrink-0">
                  Calibración: <span className="text-stone-200 tabular-nums">{calibrationOffsetMs > 0 ? `+${calibrationOffsetMs}` : calibrationOffsetMs} ms</span>
                </span>
                <div className="w-28">
                  <Slider
                    min={-100}
                    max={100}
                    step={5}
                    value={calibrationOffsetMs}
                    onValueChange={(next) => {
                      const val = Array.isArray(next) ? next[0] : next;
                      onChangeCalibrationOffset(val);
                    }}
                  >
                    <SliderControl className="relative flex h-5 w-full touch-none items-center select-none">
                      <SliderTrack className="relative h-1.5 w-full rounded-full bg-stone-800">
                        <SliderIndicator className="h-full rounded-full bg-amber-400" />
                        <SliderThumb
                          aria-label="Calibración de latencia MIDI en milisegundos"
                          className="block h-3.5 w-3.5 -translate-x-1/2 rounded-full border-2 border-amber-300 bg-stone-950 shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                        />
                      </SliderTrack>
                    </SliderControl>
                  </Slider>
                </div>
              </div>
            </div>

            {midi.status === 'connected' && (
              <div className="rounded-2xl border border-stone-800/80 bg-stone-950/60 p-3.5 space-y-3">
                <Button
                  onClick={() => setSoundPanelOpen((prev) => !prev)}
                  aria-expanded={soundPanelOpen}
                  aria-label="Control de sonido del piano"
                  className="flex w-full items-center justify-between text-xs font-medium text-stone-200 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 rounded-lg"
                >
                  <span className="flex items-center gap-2">
                    <Sliders className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                    Control de sonido (FP-30X)
                  </span>
                  <ChevronDown
                    className={cn(
                      'w-4 h-4 text-stone-400 transition-transform duration-200',
                      soundPanelOpen && 'rotate-180'
                    )}
                    aria-hidden="true"
                  />
                </Button>

                {soundPanelOpen && (
                  <div className="space-y-3 pt-1 border-t border-stone-800/70">
                    <div className="flex items-center gap-2">
                      {midi.outputs.length > 0 ? (
                        <select
                          aria-label="Salida MIDI"
                          value={midi.selectedOutputId ?? ''}
                          onChange={(e) => midi.selectOutput(e.target.value)}
                          className="min-h-8 flex-1 min-w-0 rounded-xl border border-stone-700/80 bg-stone-900/90 px-2.5 py-1 text-[11px] text-stone-100 focus:border-amber-400/50 focus:outline-none"
                        >
                          {midi.outputs.map((device) => (
                            <option key={device.id} value={device.id}>
                              {device.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="flex-1 text-[11px] text-stone-500">
                          Sin puertos de salida MIDI
                        </span>
                      )}

                      <select
                        aria-label="Canal de salida MIDI"
                        value={outputChannel}
                        onChange={(e) => handleChangeOutputChannel(Number(e.target.value))}
                        className="min-h-8 rounded-xl border border-stone-700/80 bg-stone-900/90 px-2 py-1 text-[11px] text-stone-100 focus:border-amber-400/50 focus:outline-none"
                      >
                        {Array.from({ length: 16 }, (_, idx) => idx + 1).map((ch) => (
                          <option key={ch} value={ch}>
                            Canal {ch}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {ROLAND_FP30X_TONES.map((tone) => {
                        const isActive = midi.activeToneId === tone.id;
                        return (
                          <Button
                            key={tone.id}
                            onClick={() =>
                              midi.sendTone(tone.msb, tone.lsb, tone.pc, outputChannel)
                            }
                            aria-pressed={isActive}
                            aria-label={`Seleccionar sonido ${tone.name}`}
                            className={cn(
                              'rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                              isActive
                                ? 'border-amber-400/50 bg-amber-400/20 text-amber-200'
                                : 'border-stone-700/80 bg-stone-900/80 text-stone-300 hover:border-amber-400/35 hover:text-amber-200'
                            )}
                          >
                            {tone.name}
                          </Button>
                        );
                      })}
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] text-stone-400">
                        <span>Volumen de parte (CC#7)</span>
                        <span className="text-stone-200 tabular-nums">
                          {Math.round((partVolume / 127) * 100)}%
                        </span>
                      </div>
                      <Slider
                        min={0}
                        max={127}
                        step={1}
                        value={partVolume}
                        onValueChange={(next) => {
                          const val = Array.isArray(next) ? next[0] : next;
                          handlePartVolumeChange(val);
                        }}
                      >
                        <SliderControl className="relative flex h-6 w-full touch-none items-center select-none">
                          <SliderTrack className="relative h-1.5 w-full rounded-full bg-stone-800">
                            <SliderIndicator className="h-full rounded-full bg-amber-400" />
                            <SliderThumb
                              aria-label="Volumen de parte del piano"
                              className="block h-4 w-4 -translate-x-1/2 rounded-full border-2 border-amber-300 bg-stone-950 shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                            />
                          </SliderTrack>
                        </SliderControl>
                      </Slider>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </BorderGlow>
  );
}
