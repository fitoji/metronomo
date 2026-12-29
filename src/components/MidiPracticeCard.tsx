import { useEffect, useRef, useState } from 'react';
import { Button } from '@ui-sdk/react/button';
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from '@ui-sdk/react/slider';
import { Switch, SwitchThumb } from '@ui-sdk/react/switch';
import { Toggle, ToggleGroup } from '@ui-sdk/react/toggle';
import { AlertTriangle, BookmarkPlus, ChevronDown, Gauge, Music2, Piano, Plug, PlugZap, RotateCcw, Sliders, Star, Trash2 } from 'lucide-react';
import BorderGlow from '@/components/BorderGlow';
import { PianoKeyboard } from '@/components/PianoKeyboard';
import { detectChord, type DetectedChord } from '@/lib/chords';
import { midiNumberToNoteName } from '@/lib/midi';
import {
  clampPianoWindowStart,
  computeAutoFollowWindowStart,
  readStoredPianoAutoFollow,
  readStoredPianoKeySpan,
  readStoredPianoWindowStart,
  writeStoredPianoAutoFollow,
  writeStoredPianoKeySpan,
  writeStoredPianoWindowStart,
  type PianoKeySpan,
} from '@/lib/pianoViewport';
import {
  FP30X_TUNING_PRESETS,
  readStoredFavoriteToneIds,
  ROLAND_FP30X_TONES,
  toggleFavoriteToneId,
  writeStoredFavoriteToneIds,
  type RolandSoundPreset,
  type RolandToneCategory,
} from '@/lib/rolandFp30x';
import type {
  RhythmEvaluation,
  RhythmGridMode,
  RhythmSessionStats,
} from '@/lib/rhythmEval';
import type { UseMidiInputResult } from '@/hooks/useMidiInput';
import { cn } from '@/lib/utils';

const TONE_CATEGORIES: readonly RolandToneCategory[] = ['Piano', 'E.Piano', 'Other'];

const CC_SLIDER_CONFIG = [
  { cc: 7, label: 'Volumen (CC#7)', defaultValue: 100, relative: false },
  { cc: 91, label: 'Reverb (CC#91)', defaultValue: 40, relative: false },
  { cc: 93, label: 'Chorus (CC#93)', defaultValue: 0, relative: false },
  { cc: 74, label: 'Brillo / Cutoff (CC#74)', defaultValue: 64, relative: true },
  { cc: 71, label: 'Resonancia (CC#71)', defaultValue: 64, relative: true },
  { cc: 73, label: 'Ataque (CC#73)', defaultValue: 64, relative: true },
  { cc: 72, label: 'Release (CC#72)', defaultValue: 64, relative: true },
] as const;

type CcValuesMap = Record<number, number>;

function createDefaultCcValues(): CcValuesMap {
  const map: CcValuesMap = {};
  for (const item of CC_SLIDER_CONFIG) {
    map[item.cc] = item.defaultValue;
  }
  return map;
}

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
  outputChannel: number;
  onChangeOutputChannel: (channel: number) => void;
  soundPresets: RolandSoundPreset[];
  activeSoundPresetId: string | null;
  onSaveSoundPreset: (
    name: string,
    toneId: string,
    ccValues: Record<number, number>,
    tuningHz: number,
    transposeSemitones: number
  ) => void;
  onApplySoundPreset: (preset: RolandSoundPreset) => void;
  onDeleteSoundPreset: (id: string) => void;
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
  outputChannel,
  onChangeOutputChannel,
  soundPresets,
  activeSoundPresetId,
  onSaveSoundPreset,
  onApplySoundPreset,
  onDeleteSoundPreset,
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
  const [keySpan, setKeySpan] = useState<PianoKeySpan>(() => readStoredPianoKeySpan());
  const [autoFollow, setAutoFollow] = useState<boolean>(() => readStoredPianoAutoFollow());
  const [windowStart, setWindowStart] = useState<number>(() =>
    readStoredPianoWindowStart(readStoredPianoKeySpan())
  );
  const lastAutoJumpRef = useRef<number | null>(null);
  const manualPauseUntilRef = useRef<number>(0);

  const handleChangeKeySpan = (nextSpan: PianoKeySpan) => {
    setKeySpan(nextSpan);
    writeStoredPianoKeySpan(nextSpan);
    const clamped = clampPianoWindowStart(windowStart, nextSpan);
    setWindowStart(clamped);
    writeStoredPianoWindowStart(clamped);
  };

  const handleChangeAutoFollow = (nextEnabled: boolean) => {
    setAutoFollow(nextEnabled);
    writeStoredPianoAutoFollow(nextEnabled);
    manualPauseUntilRef.current = 0;
  };

  const handleManualWindowStart = (nextStart: number) => {
    const clamped = clampPianoWindowStart(nextStart, keySpan);
    setWindowStart(clamped);
    writeStoredPianoWindowStart(clamped);
    manualPauseUntilRef.current = Date.now() + 3000;
  };

  const pressedKey = pressedNotes.map((n) => n.note).join(',');
  useEffect(() => {
    if (!autoFollow || keySpan === 88 || pressedNotes.length === 0) return;
    const now = Date.now();
    if (now < manualPauseUntilRef.current) return;
    const result = computeAutoFollowWindowStart({
      currentStart: windowStart,
      span: keySpan,
      pressedNotes: pressedNotes.map((n) => n.note),
      lastNoteOn: midi.keyboard.lastNote?.note ?? null,
      nowMs: now,
      lastJumpMs: lastAutoJumpRef.current,
    });
    if (result.jumped) {
      lastAutoJumpRef.current = now;
      setWindowStart(result.start);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pressedKey, midi.keyboard.lastNote?.note, autoFollow, keySpan]);
  const [favoriteToneIds, setFavoriteToneIds] = useState<string[]>(() =>
    readStoredFavoriteToneIds()
  );
  const [presetDraftName, setPresetDraftName] = useState('');
  const [ccValues, setCcValues] = useState<CcValuesMap>(createDefaultCcValues);
  const [tuningHz, setTuningHz] = useState(440);
  const [transposeSemitones, setTransposeSemitones] = useState(0);
  const ccTimersRef = useRef<Record<number, number>>({});
  const ccPendingRef = useRef<Record<number, number>>({});

  const handleToggleFavoriteTone = (toneId: string) => {
    setFavoriteToneIds((prev) => {
      const next = toggleFavoriteToneId(prev, toneId);
      writeStoredFavoriteToneIds(next);
      return next;
    });
  };

  const handleApplyPreset = (preset: RolandSoundPreset) => {
    setCcValues({ ...createDefaultCcValues(), ...preset.ccValues });
    setTuningHz(preset.tuningHz);
    setTransposeSemitones(preset.transposeSemitones);
    onApplySoundPreset(preset);
  };

  const handleSavePreset = () => {
    const toneId = midi.activeToneId ?? ROLAND_FP30X_TONES[0].id;
    const toneName = ROLAND_FP30X_TONES.find((t) => t.id === toneId)?.name ?? 'Ajuste';
    const finalName = presetDraftName.trim() || toneName;
    onSaveSoundPreset(finalName, toneId, { ...ccValues }, tuningHz, transposeSemitones);
    setPresetDraftName('');
  };

  const handleCcSliderChange = (cc: number, nextVal: number) => {
    const clamped = Math.max(0, Math.min(127, Math.round(nextVal)));
    setCcValues((prev) => ({ ...prev, [cc]: clamped }));
    ccPendingRef.current[cc] = clamped;
    if (ccTimersRef.current[cc] !== undefined) return;
    ccTimersRef.current[cc] = window.setTimeout(() => {
      delete ccTimersRef.current[cc];
      midi.sendControlChange(cc, ccPendingRef.current[cc], outputChannel);
    }, 45);
  };

  const handleResetSoundControllers = () => {
    for (const timerId of Object.values(ccTimersRef.current)) {
      window.clearTimeout(timerId);
    }
    ccTimersRef.current = {};
    setCcValues(createDefaultCcValues());
    midi.resetControllers(outputChannel);
  };

  const handleChangeTuning = (hz: number) => {
    const preset = FP30X_TUNING_PRESETS.find((p) => p.hz === hz);
    if (!preset) return;
    setTuningHz(preset.hz);
    midi.sendRpn(0x00, 0x01, preset.msb, preset.lsb, outputChannel);
  };

  const handleChangeTranspose = (semitones: number) => {
    const clamped = Math.max(-12, Math.min(12, Math.round(semitones)));
    setTransposeSemitones(clamped);
    midi.sendRpn(0x00, 0x02, 64 + clamped, undefined, outputChannel);
  };

  useEffect(() => {
    const timers = ccTimersRef.current;
    return () => {
      for (const timerId of Object.values(timers)) {
        window.clearTimeout(timerId);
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

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <ToggleGroup
                  value={[String(keySpan)]}
                  onValueChange={(vals) => {
                    const next = Number(vals[0]);
                    if (next === 25 || next === 37 || next === 88) {
                      handleChangeKeySpan(next);
                    }
                  }}
                  aria-label="Número de teclas visibles"
                  className="inline-flex items-center rounded-xl border border-stone-800 bg-stone-950/70 p-0.5"
                >
                  {([25, 37, 88] as const).map((spanOption) => (
                    <Toggle
                      key={spanOption}
                      value={String(spanOption)}
                      aria-label={`Mostrar ${spanOption} teclas`}
                      className="rounded-lg px-2 py-1 text-[11px] font-medium tabular-nums text-stone-400 transition-colors hover:text-stone-200 data-[pressed]:bg-amber-400/20 data-[pressed]:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                    >
                      {spanOption}
                    </Toggle>
                  ))}
                </ToggleGroup>

                {keySpan < 88 && (
                  <label className="inline-flex items-center gap-2 text-[11px] text-stone-300 cursor-pointer select-none">
                    <span>Auto</span>
                    <Switch
                      checked={autoFollow}
                      onCheckedChange={handleChangeAutoFollow}
                      aria-label="Seguir notas automáticamente"
                      className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-stone-700 bg-stone-900 transition-colors data-[checked]:border-amber-400/50 data-[checked]:bg-amber-400/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                    >
                      <SwitchThumb className="block h-3.5 w-3.5 translate-x-0.5 rounded-full bg-stone-400 transition-transform data-[checked]:translate-x-4 data-[checked]:bg-amber-300" />
                    </Switch>
                  </label>
                )}
              </div>

              <PianoKeyboard
                pressedNotes={midi.keyboard.pressedNotes}
                sustainedNotes={midi.keyboard.sustainedNotes}
                startNote={windowStart}
                endNote={windowStart + keySpan - 1}
                span={keySpan}
                onChangeWindowStart={handleManualWindowStart}
              />
            </div>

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
                        onChange={(e) => onChangeOutputChannel(Number(e.target.value))}
                        className="min-h-8 rounded-xl border border-stone-700/80 bg-stone-900/90 px-2 py-1 text-[11px] text-stone-100 focus:border-amber-400/50 focus:outline-none"
                      >
                        {Array.from({ length: 16 }, (_, idx) => idx + 1).map((ch) => (
                          <option key={ch} value={ch}>
                            Canal {ch}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5">
                        <select
                          aria-label="Seleccionar tono Roland FP-30X"
                          value={midi.activeToneId ?? ''}
                          onChange={(e) => {
                            const found = ROLAND_FP30X_TONES.find((t) => t.id === e.target.value);
                            if (found) {
                              midi.sendTone(found.msb, found.lsb, found.pc, outputChannel);
                            }
                          }}
                          className="min-h-9 flex-1 min-w-0 rounded-xl border border-stone-700/80 bg-stone-900/90 px-3 py-1.5 text-xs text-stone-100 focus:border-amber-400/50 focus:outline-none"
                        >
                          <option value="" disabled>
                            Elegir sonido (56 tonos oficiales)...
                          </option>
                          {favoriteToneIds.length > 0 && (
                            <optgroup label="★ Favoritos">
                              {favoriteToneIds.map((favId) => {
                                const tone = ROLAND_FP30X_TONES.find((t) => t.id === favId);
                                if (!tone) return null;
                                return (
                                  <option key={`fav-${tone.id}`} value={tone.id}>
                                    ★ {tone.name}
                                  </option>
                                );
                              })}
                            </optgroup>
                          )}
                          {TONE_CATEGORIES.map((category) => (
                            <optgroup key={category} label={category}>
                              {ROLAND_FP30X_TONES.filter((t) => t.category === category).map((tone) => (
                                <option key={tone.id} value={tone.id}>
                                  {tone.name}
                                </option>
                              ))}
                            </optgroup>
                          ))}
                        </select>

                        <Button
                          onClick={() => {
                            if (midi.activeToneId) {
                              handleToggleFavoriteTone(midi.activeToneId);
                            }
                          }}
                          disabled={!midi.activeToneId}
                          aria-pressed={
                            midi.activeToneId ? favoriteToneIds.includes(midi.activeToneId) : false
                          }
                          aria-label="Marcar o desmarcar tono favorito"
                          title="Agregar o quitar de favoritos"
                          className={cn(
                            'inline-flex min-h-9 min-w-9 items-center justify-center rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 disabled:opacity-40',
                            midi.activeToneId && favoriteToneIds.includes(midi.activeToneId)
                              ? 'border-amber-400/50 bg-amber-400/20 text-amber-300'
                              : 'border-stone-700/80 bg-stone-900/80 text-stone-400 hover:border-amber-400/35 hover:text-amber-200'
                          )}
                        >
                          <Star
                            className="w-3.5 h-3.5"
                            fill={
                              midi.activeToneId && favoriteToneIds.includes(midi.activeToneId)
                                ? 'currentColor'
                                : 'none'
                            }
                            aria-hidden="true"
                          />
                        </Button>
                      </div>

                      {favoriteToneIds.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {favoriteToneIds.map((toneId) => {
                            const tone = ROLAND_FP30X_TONES.find((t) => t.id === toneId);
                            if (!tone) return null;
                            const isActive = midi.activeToneId === tone.id;
                            return (
                              <Button
                                key={tone.id}
                                onClick={() =>
                                  midi.sendTone(tone.msb, tone.lsb, tone.pc, outputChannel)
                                }
                                aria-pressed={isActive}
                                aria-label={`Seleccionar sonido favorito ${tone.name}`}
                                className={cn(
                                  'rounded-xl border px-2.5 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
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
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 pt-1 border-t border-stone-800/60">
                      {CC_SLIDER_CONFIG.map((item) => {
                        const value = ccValues[item.cc] ?? item.defaultValue;
                        const displayValue = item.relative
                          ? `${value - 64 > 0 ? `+${value - 64}` : value - 64}`
                          : `${Math.round((value / 127) * 100)}%`;
                        return (
                          <div key={item.cc} className="space-y-1">
                            <div className="flex items-center justify-between text-[10px] text-stone-400">
                              <span className="truncate">{item.label}</span>
                              <span className="text-stone-200 tabular-nums shrink-0 ml-1">
                                {displayValue}
                              </span>
                            </div>
                            <Slider
                              min={0}
                              max={127}
                              step={1}
                              value={value}
                              onValueChange={(next) => {
                                const val = Array.isArray(next) ? next[0] : next;
                                handleCcSliderChange(item.cc, val);
                              }}
                            >
                              <SliderControl className="relative flex h-5 w-full touch-none items-center select-none">
                                <SliderTrack className="relative h-1.5 w-full rounded-full bg-stone-800">
                                  <SliderIndicator className="h-full rounded-full bg-amber-400" />
                                  <SliderThumb
                                    aria-label={item.label}
                                    className="block h-3.5 w-3.5 -translate-x-1/2 rounded-full border-2 border-amber-300 bg-stone-950 shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                                  />
                                </SliderTrack>
                              </SliderControl>
                            </Slider>
                          </div>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1 border-t border-stone-800/60">
                      <label className="space-y-1 text-[10px] text-stone-400">
                        <span>Afinación (RPN #1)</span>
                        <select
                          aria-label="Afinación en Hz"
                          value={tuningHz}
                          onChange={(e) => handleChangeTuning(Number(e.target.value))}
                          className="min-h-8 w-full rounded-xl border border-stone-700/80 bg-stone-900/90 px-2 py-1 text-[11px] text-stone-100 focus:border-amber-400/50 focus:outline-none"
                        >
                          {FP30X_TUNING_PRESETS.map((preset) => (
                            <option key={preset.hz} value={preset.hz}>
                              {preset.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="space-y-1 text-[10px] text-stone-400">
                        <span>Transposición (RPN #2)</span>
                        <select
                          aria-label="Transposición en semitonos"
                          value={transposeSemitones}
                          onChange={(e) => handleChangeTranspose(Number(e.target.value))}
                          className="min-h-8 w-full rounded-xl border border-stone-700/80 bg-stone-900/90 px-2 py-1 text-[11px] text-stone-100 focus:border-amber-400/50 focus:outline-none"
                        >
                          {Array.from({ length: 25 }, (_, idx) => idx - 12).map((st) => (
                            <option key={st} value={st}>
                              {st === 0 ? '0 st (Original)' : `${st > 0 ? `+${st}` : st} st`}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <div className="flex justify-end">
                      <Button
                        onClick={handleResetSoundControllers}
                        aria-label="Restaurar controladores MIDI"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-stone-700/80 bg-stone-900/80 px-3 py-1.5 text-[11px] font-medium text-stone-300 hover:border-amber-400/35 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                      >
                        <RotateCcw className="w-3 h-3" aria-hidden="true" />
                        Restaurar efectos
                      </Button>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-stone-800/60">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={presetDraftName}
                          onChange={(e) => setPresetDraftName(e.target.value)}
                          placeholder="Nombre del preset (ej. Jazz cálido)"
                          aria-label="Nombre del preset de sonido MIDI"
                          className="min-h-8 flex-1 min-w-0 rounded-xl border border-stone-700/80 bg-stone-900/90 px-2.5 py-1 text-[11px] text-stone-100 placeholder:text-stone-500 focus:border-amber-400/50 focus:outline-none"
                        />
                        <Button
                          onClick={handleSavePreset}
                          aria-label="Guardar preset de sonido MIDI"
                          className="inline-flex min-h-8 items-center gap-1 rounded-xl border border-amber-400/35 bg-amber-400/15 px-2.5 py-1 text-[11px] font-medium text-amber-200 hover:bg-amber-400/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                        >
                          <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                          Guardar
                        </Button>
                      </div>

                      {soundPresets.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {soundPresets.map((preset) => {
                            const isActive = activeSoundPresetId === preset.id;
                            return (
                              <div
                                key={preset.id}
                                className={cn(
                                  'inline-flex items-center rounded-xl border text-[11px] transition-colors',
                                  isActive
                                    ? 'border-amber-400/50 bg-amber-400/20 text-amber-200'
                                    : 'border-stone-700/80 bg-stone-900/80 text-stone-300'
                                )}
                              >
                                <Button
                                  onClick={() => handleApplyPreset(preset)}
                                  aria-label={`Aplicar preset de sonido ${preset.name}`}
                                  className="px-2.5 py-1 font-medium hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 rounded-l-xl"
                                >
                                  {preset.name}
                                </Button>
                                <Button
                                  onClick={() => onDeleteSoundPreset(preset.id)}
                                  aria-label={`Eliminar preset de sonido ${preset.name}`}
                                  className="px-1.5 py-1 text-stone-500 hover:text-red-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 rounded-r-xl"
                                >
                                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                                </Button>
                              </div>
                            );
                          })}
                        </div>
                      )}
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
