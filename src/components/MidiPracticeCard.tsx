import { useEffect, useState } from 'react';
import { Button } from '@ui-sdk/react/button';
import { Switch, SwitchThumb } from '@ui-sdk/react/switch';
import { Toggle, ToggleGroup } from '@ui-sdk/react/toggle';
import { AlertTriangle, History, Music2, PanelBottom, Piano, Plug, PlugZap, RotateCcw, Sliders, Square } from 'lucide-react';
import { CardSurface } from '@/components/CardSurface';
import { MidiConnectionHelpPopover } from '@/components/MidiConnectionHelpPopover';
import { MidiRhythmPanel } from '@/components/MidiRhythmPanel';
import { PianoKeyboard } from '@/components/PianoKeyboard';
import { ScoreStaffPanel } from '@/components/ScoreStaffPanel';
import { usePianoViewport, type UsePianoViewportResult } from '@/hooks/usePianoViewport';
import { detectChord, type DetectedChord } from '@/lib/chords';
import { midiNumberToNoteName } from '@/lib/midi';
import { PIANO_KEY_SPANS } from '@/lib/pianoViewport';
import type {
  RhythmEvaluation,
  RhythmGridMode,
  RhythmSessionStats,
} from '@/lib/rhythmEval';
import type { TimelineBeat, TimelineNote } from '@/lib/rhythmTimeline';
import type { LoadedScoreControls } from '@/hooks/useLoadedScore';
import type { MidiDynamicsSummary } from '@/lib/midiDynamics';
import type { StumbleSummary } from '@/lib/stumbles';
import type { UseMidiInputResult } from '@/hooks/useMidiInput';
import type { MidiLatencyCalibrationState } from '@/hooks/useMidiLatencyCalibration';
import { cn } from '@/lib/utils';

import type { ReplayScoreNote } from '@/lib/midiReplayBuffer';
export interface MidiReplayControls {
  isReplaying: boolean;
  replayNotes?: readonly ReplayScoreNote[];
  replayOffsetMs?: number | null;
  playLast: (windowMs: number) => boolean;
  stop: () => void;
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
  toleranceMs?: number;
  onChangeToleranceMs?: (toleranceMs: number) => void;
  onResetRhythmStats: () => void;
  timelineBeats?: readonly TimelineBeat[];
  timelineNotes?: readonly TimelineNote[];
  calibration?: MidiLatencyCalibrationState;
  onOpenSoundDrawer?: () => void;
  isSoundDrawerOpen?: boolean;
  onDockToStudio?: () => void;
  borderGlowEnabled?: boolean;
  viewport?: UsePianoViewportResult;
  replay?: MidiReplayControls;
  replaySeconds?: number;
  stumbles?: StumbleSummary;
  dynamics?: MidiDynamicsSummary;
  cvThresholdPct?: number;
  legatoTargetMs?: number;
  onResetStumbles?: () => void;
  loadedScore?: LoadedScoreControls;
  bpm?: number;
}

type MidiCardView = 'keyboard' | 'score' | 'both';
const MIDI_CARD_VIEW_STORAGE_KEY = 'metronomo:midi-card-view:v1';
const BLE_INACTIVITY_WARNING_MS = 3 * 60 * 1000;
const BLE_INACTIVITY_CHECK_INTERVAL_MS = 15 * 1000;

function readStoredMidiCardView(): MidiCardView {
  try {
    const raw = window.localStorage.getItem(MIDI_CARD_VIEW_STORAGE_KEY);
    return raw === 'score' || raw === 'both' ? raw : 'keyboard';
  } catch {
    return 'keyboard';
  }
}

export function MidiPracticeCard({
  midi,
  isMetronomePlaying,
  rhythmStats,
  lastEvaluation,
  gridMode,
  onChangeGridMode,
  calibrationOffsetMs,
  onChangeCalibrationOffset,
  toleranceMs,
  onChangeToleranceMs,
  onResetRhythmStats,
  timelineBeats,
  timelineNotes,
  calibration,
  onOpenSoundDrawer,
  isSoundDrawerOpen = false,
  onDockToStudio,
  borderGlowEnabled = true,
  viewport: externalViewport,
  replay,
  replaySeconds = 60,
  stumbles,
  dynamics,
  cvThresholdPct = 20,
  legatoTargetMs = 0,
  onResetStumbles,
  loadedScore,
  bpm = 120,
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
  const [cardView, setCardView] = useState<MidiCardView>(readStoredMidiCardView);
  const [isBleInactive, setIsBleInactive] = useState(false);

  const isBleConnected = Boolean(
    midi.status === 'connected' && (midi.isBluetoothPort || midi.isBleLattice)
  );
  const lastMessageAtMs = midi.lastMessageAtMs ?? null;

  useEffect(() => {
    if (!isBleConnected || !isMetronomePlaying) {
      setIsBleInactive(false);
      return;
    }

    const referenceMs = lastMessageAtMs ?? Date.now();
    const checkInactivity = () => {
      setIsBleInactive(Date.now() - referenceMs >= BLE_INACTIVITY_WARNING_MS);
    };

    checkInactivity();
    const interval = window.setInterval(
      checkInactivity,
      BLE_INACTIVITY_CHECK_INTERVAL_MS
    );
    return () => window.clearInterval(interval);
  }, [isBleConnected, isMetronomePlaying, lastMessageAtMs]);

  const handleChangeCardView = (next: MidiCardView) => {
    setCardView(next);
    try {
      window.localStorage.setItem(MIDI_CARD_VIEW_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors.
    }
  };
  const pressedNoteNumbers = pressedNotes.map((n) => n.note);
  const internalViewport = usePianoViewport({
    pressedNotes: pressedNoteNumbers,
    lastNoteOn: midi.keyboard.lastNote?.note ?? null,
  });
  const {
    keySpan,
    autoFollow,
    windowStart,
    endNote,
    setKeySpan: handleChangeKeySpan,
    setAutoFollow: handleChangeAutoFollow,
    setManualWindowStart: handleManualWindowStart,
  } = externalViewport ?? internalViewport;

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

  return (
    <CardSurface
      borderGlowEnabled={borderGlowEnabled}
      borderRadius={24}
      glowRadius={32}
      glowIntensity={0.9}
      backgroundColor="#181c22"
    >
      <div
        data-testid="midi-practice-card"
        className="max-h-[calc(100dvh-5rem)] overflow-y-auto p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-2 pr-16">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 shrink-0 rounded-full bg-amber-400/10 border border-amber-300/25 flex items-center justify-center">
              <Piano className="w-4 h-4 text-amber-300" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-stone-100">Piano USB MIDI</h2>
              <p className="text-xs text-stone-400 truncate">{subtitle}</p>
            </div>
          </div>

          {onDockToStudio && (
            <Button
              onClick={onDockToStudio}
              aria-label="Acoplar piano en Modo Estudio"
              title="Abrir en Modo Estudio a todo lo ancho"
              className="hidden shrink-0 items-center gap-1 rounded-lg border border-stone-700/80 bg-stone-900/80 px-2 py-1 text-[11px] font-medium text-stone-300 transition-colors hover:border-amber-400/40 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 lg:inline-flex"
            >
              <PanelBottom className="h-3 w-3 text-amber-300" aria-hidden="true" />
              Estudio
            </Button>
          )}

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
              <MidiConnectionHelpPopover />
            </div>

            {midi.status === 'connected' && isBleConnected && !isBleInactive && (
              <p
                data-testid="midi-ble-lattice-badge"
                className="text-[11px] text-amber-300/80"
              >
                BLE · rejilla 5 ms — usa USB-B <span className="font-mono">COMPUTER</span> para máxima precisión.
              </p>
            )}

            {isBleInactive && (
              <div
                role="status"
                data-testid="midi-ble-inactive-warning"
                className="flex items-start justify-between gap-2.5 rounded-2xl border border-amber-400/30 bg-amber-400/10 px-3.5 py-2.5 text-xs text-amber-200"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-300"
                    aria-hidden="true"
                  />
                  <p>
                    Sin actividad MIDI por Bluetooth en más de 3 min. Comprueba si el
                    FP-30X entró en Auto-Off (30 min).
                  </p>
                </div>
                <Button
                  onClick={midi.panic}
                  className="shrink-0 rounded-lg border border-amber-300/35 bg-amber-400/15 px-2 py-1 text-[11px] font-medium text-amber-100 transition-colors hover:bg-amber-400/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                >
                  Limpiar
                </Button>
              </div>
            )}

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
              <div className="flex flex-wrap items-center justify-between gap-2">
                <ToggleGroup
                  value={[cardView]}
                  onValueChange={(vals) => {
                    const next = vals[0];
                    if (next === 'keyboard' || next === 'score' || next === 'both') {
                      handleChangeCardView(next);
                    }
                  }}
                  deselectable={false}
                  aria-label="Vista del piano MIDI"
                  className="inline-flex items-center rounded-xl border border-stone-800 bg-stone-950/70 p-0.5"
                >
                  <Toggle
                    value="keyboard"
                    aria-label="Ver solo teclado"
                    className="rounded-lg px-2 py-1 text-[11px] font-medium text-stone-400 transition-colors hover:text-stone-200 data-[pressed]:bg-amber-400/20 data-[pressed]:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                  >
                    Teclado
                  </Toggle>
                  <Toggle
                    value="score"
                    aria-label="Ver solo atril"
                    className="rounded-lg px-2 py-1 text-[11px] font-medium text-stone-400 transition-colors hover:text-stone-200 data-[pressed]:bg-amber-400/20 data-[pressed]:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                  >
                    Atril
                  </Toggle>
                  <Toggle
                    value="both"
                    aria-label="Ver atril y teclado"
                    className="rounded-lg px-2 py-1 text-[11px] font-medium text-stone-400 transition-colors hover:text-stone-200 data-[pressed]:bg-amber-400/20 data-[pressed]:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                  >
                    Ambos
                  </Toggle>
                </ToggleGroup>

                {cardView !== 'score' && (
                <div className="flex items-center gap-2">
                <ToggleGroup
                  value={[String(keySpan)]}
                  onValueChange={(vals) => {
                    const next = Number(vals[0]);
                    if (next === 25 || next === 37 || next === 61 || next === 88) {
                      handleChangeKeySpan(next);
                    }
                  }}
                  aria-label="Número de teclas visibles"
                  className="inline-flex items-center rounded-xl border border-stone-800 bg-stone-950/70 p-0.5"
                >
                  {PIANO_KEY_SPANS.map((spanOption) => (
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
                )}
              </div>

              {(cardView === 'score' || cardView === 'both') && (
                <div className="rounded-2xl border border-stone-800/80 bg-stone-950/50">
                  <ScoreStaffPanel
                    pressedNotes={midi.keyboard.pressedNotes}
                    sustainedNotes={midi.keyboard.sustainedNotes}
                    bleLattice={isBleConnected}
                    replayNotes={replay?.replayNotes}
                    replayOffsetMs={replay?.replayOffsetMs}
                    loadedScore={loadedScore}
                    bpm={bpm}
                    compact
                  />
                </div>
              )}

              {(cardView === 'keyboard' || cardView === 'both') && (
                <PianoKeyboard
                  pressedNotes={midi.keyboard.pressedNotes}
                  sustainedNotes={midi.keyboard.sustainedNotes}
                  startNote={windowStart}
                  endNote={endNote}
                  span={keySpan}
                  onChangeWindowStart={handleManualWindowStart}
                  splitPointMidi={
                    midi.keyboardModeState?.mode === 1
                      ? midi.keyboardModeState.splitPoint
                      : null
                  }
                />
              )}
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

              <div className="flex items-center gap-1.5">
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
                {midi.keyboard.sostenutoPedal && (
                  <span className="inline-flex items-center rounded-full border border-amber-400/40 bg-amber-400/15 px-2 py-0.5 text-[11px] font-medium text-amber-200">
                    Sostenuto ON
                  </span>
                )}
                {midi.keyboard.softPedal && (
                  <span className="inline-flex items-center rounded-full border border-amber-400/40 bg-amber-400/15 px-2 py-0.5 text-[11px] font-medium text-amber-200">
                    Una corda ON
                  </span>
                )}
              </div>
            </div>

            <MidiRhythmPanel
              isMetronomePlaying={isMetronomePlaying || Boolean(replay?.isReplaying)}
              rhythmStats={rhythmStats}
              lastEvaluation={lastEvaluation}
              gridMode={gridMode}
              onChangeGridMode={onChangeGridMode}
              calibrationOffsetMs={calibrationOffsetMs}
              onChangeCalibrationOffset={onChangeCalibrationOffset}
              toleranceMs={toleranceMs}
              onChangeToleranceMs={onChangeToleranceMs}
              onResetRhythmStats={onResetRhythmStats}
              timelineBeats={timelineBeats}
              timelineNotes={timelineNotes}
              calibration={calibration}
            />

            {midi.status === 'connected' && replay && (
              <div
                data-testid="midi-replay-controls"
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-800/80 bg-stone-950/60 px-3 py-2 text-[11px]"
              >
                <span className="inline-flex items-center gap-1.5 font-medium text-stone-300">
                  <History className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  Replay
                </span>
                {replay.isReplaying ? (
                  <Button
                    onClick={replay.stop}
                    aria-label="Detener replay"
                    className="inline-flex items-center gap-1 rounded-lg border border-red-400/40 bg-red-500/15 px-2.5 py-1 text-[11px] font-medium text-red-200 transition-colors hover:bg-red-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                  >
                    <Square className="h-3 w-3" aria-hidden="true" />
                    Detener
                  </Button>
                ) : (
                  <div className="flex flex-wrap items-center gap-1">
                    {[15, 30, replaySeconds]
                      .filter((sec, idx, arr) => arr.indexOf(sec) === idx)
                      .sort((a, b) => a - b)
                      .map((sec) => (
                        <Button
                          key={sec}
                          onClick={() => replay.playLast(sec * 1000)}
                          aria-label={`Escuchar últimos ${sec} s`}
                          className="rounded-lg border border-stone-700/80 bg-stone-900/80 px-2 py-1 text-[11px] font-medium tabular-nums text-stone-200 transition-colors hover:border-amber-400/40 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                        >
                          {sec} s
                        </Button>
                      ))}
                  </div>
                )}
              </div>
            )}

            {midi.status === 'connected' && stumbles && stumbles.totalNotes > 0 && (
              <div
                data-testid="midi-stumbles-summary"
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-800/80 bg-stone-950/60 px-3 py-2 text-[11px] text-stone-300"
              >
                <div className="flex flex-wrap items-center gap-2 tabular-nums">
                  <span className="font-medium text-stone-200">
                    Técnica: {stumbles.errorRatePer100}/100
                  </span>
                  <span className="text-stone-500">
                    G:{stumbles.grabCount} D:{stumbles.doubleCount} B:{stumbles.brushCount}
                  </span>
                  {dynamics && dynamics.noteCount > 1 && (
                    <span className="flex items-center gap-1.5 text-stone-400">
                      <span
                        className={
                          dynamics.velocityCvPct <= cvThresholdPct
                            ? 'text-emerald-300'
                            : 'text-amber-300'
                        }
                      >
                        CV {dynamics.velocityCvPct}%
                      </span>
                      {dynamics.avgLegatoOverlapMs !== null && (
                        <span
                          className={
                            Math.abs(dynamics.avgLegatoOverlapMs - legatoTargetMs) <= 25
                              ? 'text-emerald-300'
                              : 'text-amber-300'
                          }
                        >
                          Leg {dynamics.avgLegatoOverlapMs > 0 ? '+' : ''}
                          {dynamics.avgLegatoOverlapMs} ms
                        </span>
                      )}
                    </span>
                  )}
                </div>
                {onResetStumbles && (
                  <Button
                    onClick={onResetStumbles}
                    aria-label="Reiniciar métricas técnicas"
                    className="rounded-lg border border-stone-800 px-1.5 py-0.5 text-[10px] text-stone-400 transition-colors hover:border-amber-400/35 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                  >
                    Reiniciar
                  </Button>
                )}
              </div>
            )}

            {midi.status === 'connected' && onOpenSoundDrawer && (
              <Button
                onClick={onOpenSoundDrawer}
                aria-expanded={isSoundDrawerOpen}
                aria-label="Control de sonido del piano"
                className={cn(
                  'flex w-full items-center justify-between rounded-2xl border px-3.5 py-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                  isSoundDrawerOpen
                    ? 'border-amber-400/45 bg-amber-400/15 text-amber-200'
                    : 'border-stone-800/80 bg-stone-950/60 text-stone-200 hover:border-amber-400/35 hover:text-amber-200'
                )}
              >
                <span className="flex items-center gap-2">
                  <Sliders className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                  Control de sonido (FP-30X)
                </span>
                <span className="text-[11px] text-stone-400">
                  {isSoundDrawerOpen ? 'Abierto' : 'Abrir panel'}
                </span>
              </Button>
            )}
          </>
        )}
      </div>
    </CardSurface>
  );
}
