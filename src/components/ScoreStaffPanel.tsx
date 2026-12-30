import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@ui-sdk/react/button';
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
} from '@ui-sdk/react/popover';
import { Switch, SwitchThumb } from '@ui-sdk/react/switch';
import { Toggle, ToggleGroup } from '@ui-sdk/react/toggle';
import { Download, FolderOpen, Play, Square, Trash2, X } from 'lucide-react';
import { GrandStaffSvg } from '@/components/GrandStaffSvg';
import { InteractiveScoreView } from '@/components/InteractiveScoreView';
import { ReplayScoreStrip } from '@/components/ReplayScoreStrip';
import type { LoadedScoreControls } from '@/hooks/useLoadedScore';
import { downloadMidiFile, downloadMusicXmlFile } from '@/lib/midiExport';
import type { ReplayScoreNote } from '@/lib/midiReplayBuffer';
import {
  detectActiveChord,
  type AccidentalPreference,
  type DetectedChord,
} from '@/lib/chords';
import {
  KEY_SIGNATURES,
  layoutStaffNotes,
  midiToStaffPosition,
  readStoredAccidentalPreference,
  readStoredClefMode,
  readStoredHandSplitMode,
  readStoredKeepInStaff,
  readStoredKeySignature,
  writeStoredAccidentalPreference,
  writeStoredClefMode,
  writeStoredHandSplitMode,
  writeStoredKeepInStaff,
  writeStoredKeySignature,
  type ClefMode,
  type HandSplitMode,
  type KeySignatureId,
  type StaffNoteInput,
} from '@/lib/staffNotation';
import { cn } from '@/lib/utils';

const MAX_CHORD_HISTORY = 6;
const CHORD_DISPLAY_DEBOUNCE_MS = 40;
const CHORD_DISPLAY_DEBOUNCE_BLE_MS = 50;
const CHORD_HISTORY_STABILITY_MS = 180;

export interface ScoreStaffPanelProps {
  pressedNotes: Record<number, number>;
  sustainedNotes: number[];
  compact?: boolean;
  bleLattice?: boolean;
  replayNotes?: readonly ReplayScoreNote[];
  replayOffsetMs?: number | null;
  loadedScore?: LoadedScoreControls;
  bpm?: number;
  className?: string;
}

export function ScoreStaffPanel({
  pressedNotes,
  sustainedNotes,
  compact = false,
  bleLattice = false,
  replayNotes,
  replayOffsetMs = null,
  loadedScore,
  bpm = 120,
  className,
}: ScoreStaffPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [accidental, setAccidental] = useState<AccidentalPreference>(
    readStoredAccidentalPreference
  );
  const [clefMode, setClefMode] = useState<ClefMode>(readStoredClefMode);
  const [keepInStaff, setKeepInStaff] = useState<boolean>(readStoredKeepInStaff);
  const [showReplayScore, setShowReplayScore] = useState<boolean>(false);
  const [handSplitMode, setHandSplitMode] = useState<HandSplitMode>(
    readStoredHandSplitMode
  );
  const [keySignature, setKeySignature] = useState<KeySignatureId>(
    readStoredKeySignature
  );
  const [activeChord, setActiveChord] = useState<DetectedChord | null>(null);
  const [chordHistory, setChordHistory] = useState<string[]>([]);

  const handleChangeHandSplit = (next: HandSplitMode) => {
    setHandSplitMode(next);
    writeStoredHandSplitMode(next);
  };

  const handleChangeKeySignature = (next: KeySignatureId) => {
    setKeySignature(next);
    writeStoredKeySignature(next);
  };

  const handleToggleKeepInStaff = (next: boolean) => {
    setKeepInStaff(next);
    writeStoredKeepInStaff(next);
  };

  const handleChangeAccidental = (next: AccidentalPreference) => {
    setAccidental(next);
    writeStoredAccidentalPreference(next);
  };

  const handleChangeClefMode = (next: ClefMode) => {
    setClefMode(next);
    writeStoredClefMode(next);
  };

  const pressedList = useMemo(
    () =>
      Object.entries(pressedNotes)
        .map(([midi, velocity]) => ({ midi: Number(midi), velocity }))
        .sort((a, b) => a.midi - b.midi),
    [pressedNotes]
  );

  const sustainedOnly = useMemo(
    () =>
      [...sustainedNotes]
        .filter((midi) => !(midi in pressedNotes))
        .sort((a, b) => a - b),
    [sustainedNotes, pressedNotes]
  );

  const staffInputs = useMemo<StaffNoteInput[]>(
    () => [
      ...pressedList.map((n) => ({
        midi: n.midi,
        velocity: n.velocity,
        state: 'pressed' as const,
      })),
      ...sustainedOnly.map((midi) => ({
        midi,
        velocity: 64,
        state: 'sustained' as const,
      })),
    ],
    [pressedList, sustainedOnly]
  );

  const pressedMidis = useMemo(() => pressedList.map((n) => n.midi), [pressedList]);
  const soundingKey = useMemo(
    () => `${pressedMidis.join(',')}|${sustainedOnly.join(',')}|${accidental}`,
    [pressedMidis, sustainedOnly, accidental]
  );

  const chordDebounceMs = bleLattice
    ? CHORD_DISPLAY_DEBOUNCE_BLE_MS
    : CHORD_DISPLAY_DEBOUNCE_MS;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setActiveChord(detectActiveChord(pressedMidis, sustainedOnly, accidental));
    }, chordDebounceMs);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soundingKey, chordDebounceMs]);

  const activeSymbol = activeChord?.symbol ?? null;
  useEffect(() => {
    if (!activeSymbol) return;
    const timer = window.setTimeout(() => {
      setChordHistory((prev) => {
        if (prev[prev.length - 1] === activeSymbol) return prev;
        return [...prev, activeSymbol].slice(-MAX_CHORD_HISTORY);
      });
    }, CHORD_HISTORY_STABILITY_MS);
    return () => window.clearTimeout(timer);
  }, [activeSymbol]);

  const layout = useMemo(
    () =>
      layoutStaffNotes(
        staffInputs,
        clefMode,
        accidental,
        keepInStaff,
        handSplitMode,
        keySignature
      ),
    [staffInputs, clefMode, accidental, keepInStaff, handSplitMode, keySignature]
  );

  const noteLabels = useMemo(
    () =>
      staffInputs
        .slice()
        .sort((a, b) => a.midi - b.midi)
        .map((n) => midiToStaffPosition(n.midi, accidental).noteName),
    [staffInputs, accidental]
  );

  const ariaLabel =
    noteLabels.length > 0
      ? `Pentagrama mostrando ${noteLabels.join(', ')}`
      : 'Pentagrama en espera de notas MIDI';

  return (
    <div
      data-testid="score-staff-panel"
      className={cn(
        'flex h-full min-h-0 flex-col justify-between gap-3 text-stone-100',
        compact ? 'p-3' : 'p-5',
        className
      )}
    >
      <div className="space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div
            className={cn(
              'min-w-[140px] flex-1 overflow-hidden',
              compact ? 'h-11' : 'h-14 lg:h-[68px]'
            )}
          >
            {activeChord ? (
              <div className="flex h-full flex-col justify-center">
                <div
                  data-testid="score-active-chord"
                  className={cn(
                    'truncate font-bold leading-none tracking-tight text-amber-200 tabular-nums',
                    compact ? 'text-2xl' : 'text-4xl lg:text-5xl'
                  )}
                >
                  {activeChord.symbol}
                </div>
                <p className="mt-1 h-4 truncate text-[11px] leading-4 text-amber-300/65">
                  {activeChord.alternatives.length > 0
                    ? `alt: ${activeChord.alternatives.join(', ')}`
                    : ''}
                </p>
              </div>
            ) : noteLabels.length > 0 ? (
              <div className="flex h-full items-center">
                <div
                  data-testid="score-active-notes"
                  className={cn(
                    'truncate font-semibold leading-tight text-amber-200/90 tabular-nums',
                    compact ? 'text-lg' : 'text-2xl'
                  )}
                >
                  {noteLabels.slice(0, 4).join(' · ')}
                </div>
              </div>
            ) : (
              <div className="flex h-full items-center">
                <p className="truncate text-xs text-stone-500">
                  Toca notas o un acorde en tu piano...
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <ToggleGroup
              value={[accidental]}
              onValueChange={(vals) => {
                const next = vals[0];
                if (next === 'sharp' || next === 'flat') {
                  handleChangeAccidental(next);
                }
              }}
              deselectable={false}
              aria-label="Preferencia de alteraciones"
              className="inline-flex items-center rounded-lg border border-stone-800 bg-stone-950/75 p-0.5"
            >
              <Toggle
                value="sharp"
                aria-label="Usar sostenidos"
                className="rounded-md px-2 py-0.5 text-xs font-semibold text-stone-400 transition-colors hover:text-stone-200 data-[pressed]:bg-amber-400/20 data-[pressed]:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              >
                ♯
              </Toggle>
              <Toggle
                value="flat"
                aria-label="Usar bemoles"
                className="rounded-md px-2 py-0.5 text-xs font-semibold text-stone-400 transition-colors hover:text-stone-200 data-[pressed]:bg-amber-400/20 data-[pressed]:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              >
                ♭
              </Toggle>
            </ToggleGroup>

            <ToggleGroup
              value={[clefMode]}
              onValueChange={(vals) => {
                const next = vals[0];
                if (next === 'grand' || next === 'treble' || next === 'bass') {
                  handleChangeClefMode(next);
                }
              }}
              deselectable={false}
              aria-label="Modo de clave"
              className="inline-flex items-center rounded-lg border border-stone-800 bg-stone-950/75 p-0.5"
            >
              <Toggle
                value="grand"
                aria-label="Gran pentagrama"
                className="rounded-md px-2 py-0.5 text-[11px] font-medium text-stone-400 transition-colors hover:text-stone-200 data-[pressed]:bg-amber-400/20 data-[pressed]:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              >
                Doble
              </Toggle>
              <Toggle
                value="treble"
                aria-label="Solo clave de Sol"
                className="rounded-md px-2 py-0.5 text-[11px] font-medium text-stone-400 transition-colors hover:text-stone-200 data-[pressed]:bg-amber-400/20 data-[pressed]:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              >
                Sol
              </Toggle>
              <Toggle
                value="bass"
                aria-label="Solo clave de Fa"
                className="rounded-md px-2 py-0.5 text-[11px] font-medium text-stone-400 transition-colors hover:text-stone-200 data-[pressed]:bg-amber-400/20 data-[pressed]:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              >
                Fa
              </Toggle>
            </ToggleGroup>

            <ToggleGroup
              value={[handSplitMode]}
              onValueChange={(vals) => {
                const next = vals[0];
                if (next === 'C4' || next === 'E4' || next === 'auto') {
                  handleChangeHandSplit(next);
                }
              }}
              deselectable={false}
              aria-label="Punto de corte entre manos"
              className="inline-flex items-center rounded-lg border border-stone-800 bg-stone-950/75 p-0.5"
            >
              <Toggle
                value="C4"
                aria-label="Cortar en C4"
                className="rounded-md px-1.5 py-0.5 text-[11px] font-medium text-stone-400 transition-colors hover:text-stone-200 data-[pressed]:bg-amber-400/20 data-[pressed]:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              >
                C4
              </Toggle>
              <Toggle
                value="E4"
                aria-label="Cortar en E4"
                title="Recomendado para piano/ragtime (FP-30X Studio)"
                className="rounded-md px-1.5 py-0.5 text-[11px] font-medium text-stone-400 transition-colors hover:text-stone-200 data-[pressed]:bg-amber-400/20 data-[pressed]:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              >
                E4
              </Toggle>
              <Toggle
                value="auto"
                aria-label="Corte automático de manos"
                className="rounded-md px-1.5 py-0.5 text-[11px] font-medium text-stone-400 transition-colors hover:text-stone-200 data-[pressed]:bg-amber-400/20 data-[pressed]:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              >
                Auto
              </Toggle>
            </ToggleGroup>

            <select
              aria-label="Armadura de tonalidad"
              value={keySignature}
              onChange={(e) => handleChangeKeySignature(e.target.value as KeySignatureId)}
              className="h-6 rounded-lg border border-stone-800 bg-stone-950/75 px-1.5 text-[11px] text-stone-300 focus:border-amber-400/50 focus:outline-none"
            >
              {KEY_SIGNATURES.map((sig) => (
                <option key={sig} value={sig}>
                  {sig === 'none' ? 'Sin arm.' : sig}
                </option>
              ))}
            </select>

            <label className="inline-flex cursor-pointer select-none items-center gap-1.5 pl-1 text-[11px] text-stone-400">
              <span>En rango</span>
              <Switch
                checked={keepInStaff}
                onCheckedChange={handleToggleKeepInStaff}
                aria-label="Mantener notas dentro del pentagrama"
                className="relative inline-flex h-4 w-8 shrink-0 items-center rounded-full border border-stone-700 bg-stone-900 transition-colors data-[checked]:border-amber-400/50 data-[checked]:bg-amber-400/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              >
                <SwitchThumb className="block h-3 w-3 translate-x-0.5 rounded-full bg-stone-400 transition-transform data-[checked]:translate-x-4 data-[checked]:bg-amber-300" />
              </Switch>
            </label>

            {replayNotes && replayNotes.length > 0 && (
              <>
                <label className="inline-flex cursor-pointer select-none items-center gap-1.5 pl-1 text-[11px] text-amber-200">
                  <span>Partitura</span>
                  <Switch
                    checked={showReplayScore}
                    onCheckedChange={setShowReplayScore}
                    aria-label="Mostrar todas las notas del replay como partitura"
                    className="relative inline-flex h-4 w-8 shrink-0 items-center rounded-full border border-amber-400/40 bg-stone-900 transition-colors data-[checked]:border-amber-400/60 data-[checked]:bg-amber-400/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                  >
                    <SwitchThumb className="block h-3 w-3 translate-x-0.5 rounded-full bg-stone-400 transition-transform data-[checked]:translate-x-4 data-[checked]:bg-amber-300" />
                  </Switch>
                </label>

                <Popover>
                  <PopoverTrigger
                    aria-label="Exportar partitura del replay"
                    className="inline-flex h-6 items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-400/10 px-2 text-[11px] font-medium text-amber-200 transition-colors hover:bg-amber-400/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                  >
                    <Download className="h-3 w-3" aria-hidden="true" />
                    Exportar
                  </PopoverTrigger>
                  <PopoverContent
                    side="bottom"
                    align="end"
                    sideOffset={6}
                    className="z-50 w-56 rounded-xl border border-amber-200/15 bg-[#191613] p-2 text-stone-100 shadow-2xl focus-visible:outline-none"
                  >
                    <div className="space-y-1">
                      <PopoverClose
                        onClick={() => {
                          const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
                          downloadMidiFile(replayNotes, `replay-${stamp}.mid`);
                        }}
                        className="flex w-full flex-col items-start rounded-lg px-2.5 py-2 text-left text-xs transition-colors hover:bg-amber-400/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                      >
                        <span className="font-semibold text-amber-200">MIDI estándar (.mid)</span>
                        <span className="text-[10px] text-stone-400">
                          Timing y velocidad exactos (DAWs / MuseScore)
                        </span>
                      </PopoverClose>
                      <PopoverClose
                        onClick={() => {
                          const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
                          downloadMusicXmlFile(replayNotes, `replay-${stamp}.musicxml`, {
                            keySignature,
                            handSplitMode,
                            accidental,
                          });
                        }}
                        className="flex w-full flex-col items-start rounded-lg px-2.5 py-2 text-left text-xs transition-colors hover:bg-amber-400/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                      >
                        <span className="font-semibold text-amber-200">MusicXML (.musicxml)</span>
                        <span className="text-[10px] text-stone-400">
                          Gran pentagrama, armadura y corte de manos
                        </span>
                      </PopoverClose>
                    </div>
                  </PopoverContent>
                </Popover>
              </>
            )}

            {loadedScore && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".mid,.midi,.musicxml,.xml,.mxl"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) {
                      void loadedScore.loadFile(file);
                    }
                  }}
                />
                <Button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={loadedScore.isLoading}
                  aria-label="Cargar partitura MIDI o MusicXML"
                  className="inline-flex h-6 items-center gap-1 rounded-lg border border-stone-700/80 bg-stone-900/80 px-2 text-[11px] font-medium text-stone-200 transition-colors hover:border-amber-400/40 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                >
                  <FolderOpen className="h-3 w-3 text-amber-300" aria-hidden="true" />
                  {loadedScore.isLoading ? 'Cargando...' : 'Cargar'}
                </Button>
              </>
            )}
          </div>
        </div>

        {loadedScore?.score && (
          <div
            data-testid="loaded-score-bar"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-2.5 py-1.5 text-[11px]"
          >
            <div className="flex min-w-0 items-center gap-2">
              <span className="max-w-[160px] truncate font-semibold text-amber-200">
                {loadedScore.score.title}
              </span>
              <span className="shrink-0 text-[10px] text-stone-400 tabular-nums">
                {loadedScore.score.measures.length} comp. · {loadedScore.score.timeSignature}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <ToggleGroup
                value={[loadedScore.handFilter]}
                onValueChange={(vals) => {
                  const next = vals[0];
                  if (next === 'both' || next === 'right' || next === 'left') {
                    loadedScore.setHandFilter(next);
                  }
                }}
                deselectable={false}
                aria-label="Filtro de mano de la partitura"
                className="inline-flex items-center rounded-lg border border-stone-800 bg-stone-950/75 p-0.5"
              >
                <Toggle
                  value="both"
                  className="rounded-md px-1.5 py-0.5 text-[10px] font-medium text-stone-400 data-[pressed]:bg-amber-400/20 data-[pressed]:text-amber-200"
                >
                  Ambas
                </Toggle>
                <Toggle
                  value="right"
                  className="rounded-md px-1.5 py-0.5 text-[10px] font-medium text-stone-400 data-[pressed]:bg-amber-400/20 data-[pressed]:text-amber-200"
                >
                  MD
                </Toggle>
                <Toggle
                  value="left"
                  className="rounded-md px-1.5 py-0.5 text-[10px] font-medium text-stone-400 data-[pressed]:bg-amber-400/20 data-[pressed]:text-amber-200"
                >
                  MI
                </Toggle>
              </ToggleGroup>

              <Button
                onClick={() =>
                  loadedScore.setPracticeMode(
                    loadedScore.practiceMode === 'wait' ? 'off' : 'wait'
                  )
                }
                aria-label={
                  loadedScore.practiceMode === 'wait'
                    ? 'Salir de modo Espera'
                    : 'Activar modo Espera'
                }
                className={cn(
                  'inline-flex h-6 items-center gap-1 rounded-lg border px-2 text-[10px] font-medium transition-colors',
                  loadedScore.practiceMode === 'wait'
                    ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                    : 'border-stone-700/80 bg-stone-900/80 text-stone-300 hover:border-emerald-400/35 hover:text-emerald-200'
                )}
              >
                {loadedScore.practiceMode === 'wait' ? 'Espera ON' : 'Espera'}
              </Button>

              <Button
                onClick={() =>
                  loadedScore.practiceMode === 'tempo'
                    ? loadedScore.setPracticeMode('off')
                    : loadedScore.startTempoPractice(bpm)
                }
                aria-label={
                  loadedScore.practiceMode === 'tempo'
                    ? 'Detener modo Tempo'
                    : 'Activar modo Tempo'
                }
                className={cn(
                  'inline-flex h-6 items-center gap-1 rounded-lg border px-2 text-[10px] font-medium transition-colors',
                  loadedScore.practiceMode === 'tempo'
                    ? 'border-sky-400/45 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
                    : 'border-stone-700/80 bg-stone-900/80 text-stone-300 hover:border-sky-400/35 hover:text-sky-200'
                )}
              >
                {loadedScore.practiceMode === 'tempo' ? 'Tempo ON' : 'Tempo'}
              </Button>

              {loadedScore.score.measures.length > 1 && (
                <Button
                  onClick={() => {
                    if (loadedScore.loopRange) {
                      loadedScore.setLoopRange(null);
                    } else {
                      const first = loadedScore.score!.measures[0]?.number ?? 1;
                      const last = Math.min(
                        first + 3,
                        loadedScore.score!.measures[loadedScore.score!.measures.length - 1]?.number ?? first
                      );
                      loadedScore.setLoopRange({ startMeasure: first, endMeasure: last });
                    }
                  }}
                  aria-label="Activar o desactivar bucle A-B"
                  className={cn(
                    'inline-flex h-6 items-center gap-1 rounded-lg border px-2 text-[10px] font-medium transition-colors tabular-nums',
                    loadedScore.loopRange
                      ? 'border-amber-400/45 bg-amber-400/15 text-amber-200'
                      : 'border-stone-700/80 bg-stone-900/80 text-stone-400 hover:text-amber-200'
                  )}
                >
                  {loadedScore.loopRange
                    ? `A–B ${loadedScore.loopRange.startMeasure}–${loadedScore.loopRange.endMeasure}`
                    : 'Bucle A–B'}
                </Button>
              )}

              {(loadedScore.practiceMode !== 'off' ||
                loadedScore.practiceSummary.hitCount > 0 ||
                loadedScore.practiceSummary.wrongCount > 0) && (
                <span
                  data-testid="score-practice-accuracy"
                  className={cn(
                    'rounded-md border px-1.5 py-0.5 text-[10px] font-semibold tabular-nums',
                    loadedScore.lastWrongMidi !== null
                      ? 'border-rose-400/45 bg-rose-500/15 text-rose-200'
                      : 'border-stone-800 bg-stone-950/70 text-emerald-300'
                  )}
                >
                  {loadedScore.lastWrongMidi !== null
                    ? `Error`
                    : `${loadedScore.practiceSummary.accuracyPct}%`}
                  {loadedScore.practiceSummary.wrongCount > 0
                    ? ` · ${loadedScore.practiceSummary.wrongCount} err`
                    : ''}
                </span>
              )}

              <Button
                onClick={() =>
                  loadedScore.isAuditioning
                    ? loadedScore.stopAudition()
                    : loadedScore.startAudition(bpm)
                }
                aria-label={
                  loadedScore.isAuditioning
                    ? 'Detener reproducción de partitura'
                    : 'Escuchar partitura en el piano'
                }
                className={cn(
                  'inline-flex h-6 items-center gap-1 rounded-lg border px-2 text-[10px] font-medium transition-colors',
                  loadedScore.isAuditioning
                    ? 'border-red-400/40 bg-red-500/15 text-red-200 hover:bg-red-500/25'
                    : 'border-amber-400/35 bg-amber-400/15 text-amber-200 hover:bg-amber-400/25'
                )}
              >
                {loadedScore.isAuditioning ? (
                  <>
                    <Square className="h-2.5 w-2.5" aria-hidden="true" />
                    Parar
                  </>
                ) : (
                  <>
                    <Play className="h-2.5 w-2.5" aria-hidden="true" />
                    Escuchar
                  </>
                )}
              </Button>

              <Button
                onClick={loadedScore.clearScore}
                aria-label="Cerrar partitura cargada"
                className="flex h-6 w-6 items-center justify-center rounded-lg border border-stone-800 text-stone-400 hover:border-red-400/40 hover:text-red-200"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}

        <div className="flex h-6 items-center justify-between gap-2 overflow-hidden">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden whitespace-nowrap text-[11px]">
            {chordHistory.length > 0 && (
              <>
                <span className="shrink-0 text-stone-500">Últimos:</span>
                {chordHistory.map((sym, idx) => (
                  <span key={`${sym}-${idx}`} className="inline-flex shrink-0 items-center gap-1.5">
                    {idx > 0 && <span className="text-stone-600">→</span>}
                    <span
                      className={cn(
                        'rounded-md border px-1.5 py-0.5 font-medium tabular-nums',
                        idx === chordHistory.length - 1
                          ? 'border-amber-400/35 bg-amber-400/15 text-amber-200'
                          : 'border-stone-800 bg-stone-900/60 text-stone-400'
                      )}
                    >
                      {sym}
                    </span>
                  </span>
                ))}
              </>
            )}
          </div>
          {chordHistory.length > 0 && (
            <Button
              onClick={() => setChordHistory([])}
              aria-label="Limpiar historial de acordes"
              className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] text-stone-500 hover:bg-stone-800/80 hover:text-stone-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" />
              Limpiar
            </Button>
          )}
        </div>
      </div>

      <div
        className={cn(
          'flex min-h-0 items-center justify-center rounded-2xl border border-stone-800/80 bg-stone-950/65 px-2 py-2',
          compact ? 'h-[192px] flex-none' : 'flex-1'
        )}
      >
        {loadedScore?.score ? (
          <InteractiveScoreView
            score={loadedScore.score}
            handFilter={loadedScore.handFilter}
            keySignature={keySignature}
            handSplitMode={handSplitMode}
            accidental={accidental}
            keepInStaff={keepInStaff}
            activeColumnIndex={loadedScore.activeColumnIndex}
            noteResults={loadedScore.noteResults}
            loopRange={loadedScore.loopRange}
            isAnimatingPlayhead={
              loadedScore.isAuditioning || loadedScore.practiceMode === 'tempo'
            }
            playheadBeatsGetterRef={loadedScore.playheadBeatsGetterRef}
            onSelectColumn={loadedScore.setActiveColumnIndex}
            compact={compact}
          />
        ) : showReplayScore && replayNotes && replayNotes.length > 0 ? (
          <ReplayScoreStrip
            notes={replayNotes}
            keySignature={keySignature}
            handSplitMode={handSplitMode}
            accidental={accidental}
            keepInStaff={keepInStaff}
            currentOffsetMs={replayOffsetMs}
          />
        ) : (
          <GrandStaffSvg
            clefMode={clefMode}
            trebleNotes={layout.treble}
            bassNotes={layout.bass}
            ariaLabel={ariaLabel}
            compact={compact}
            keySignature={keySignature}
          />
        )}
      </div>
    </div>
  );
}
