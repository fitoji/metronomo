import { useEffect, useMemo, useState } from 'react';
import { Button } from '@ui-sdk/react/button';
import { Switch, SwitchThumb } from '@ui-sdk/react/switch';
import { Toggle, ToggleGroup } from '@ui-sdk/react/toggle';
import { Trash2 } from 'lucide-react';
import {
  detectActiveChord,
  type AccidentalPreference,
  type DetectedChord,
} from '@/lib/chords';
import {
  BASS_BOTTOM_STEP,
  BASS_TOP_STEP,
  layoutStaffNotes,
  midiToStaffPosition,
  readStoredAccidentalPreference,
  readStoredClefMode,
  readStoredKeepInStaff,
  readStoredShowNoteLabels,
  TREBLE_BOTTOM_STEP,
  TREBLE_TOP_STEP,
  writeStoredAccidentalPreference,
  writeStoredClefMode,
  writeStoredKeepInStaff,
  writeStoredShowNoteLabels,
  type ClefMode,
  type LaidOutStaffNote,
  type StaffClef,
  type StaffNoteInput,
} from '@/lib/staffNotation';
import { cn } from '@/lib/utils';

const STEP_PX = 6; // Half-space between adjacent diatonic steps (12px per staff line gap)
const NOTE_RX = 7.2;
const NOTE_RY = 5.2;
const NOTE_BASE_X = 200;
const STAFF_LEFT_X = 24;
const STAFF_RIGHT_X = 336;
const MAX_CHORD_HISTORY = 6;
const CHORD_DISPLAY_DEBOUNCE_MS = 40;
const CHORD_HISTORY_STABILITY_MS = 180;

function stepToY(step: number, topLineStep: number, topLineY: number): number {
  return topLineY + (topLineStep - step) * STEP_PX;
}

/**
 * Vector Treble Clef (G clef) anchored so the inner spiral wraps around G4
 * (second line from bottom: y = topLineY + 3 * 2 * STEP_PX).
 */
function TrebleClefGlyph({ x, topLineY }: { x: number; topLineY: number }) {
  // G4 line y = topLineY + 36 (at STEP_PX = 6)
  const scale = STEP_PX / 6;
  const tx = x;
  const ty = topLineY - 12 * scale;
  return (
    <g
      transform={`translate(${tx}, ${ty}) scale(${scale})`}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path
        d="M22 68 C16 68 11 63 11 56 C11 45 24 41 29 31 C33 22 30 9 23 6 C17 4 14 14 16 27 L25 74 C26 81 22 86 17 85 C13 84 12 79 15 76"
        strokeWidth="2.8"
      />
      <path
        d="M22 60 C29 60 34 55 34 48 C34 41 29 36 22 36 C15 36 10 41 10 48 C10 56 17 61 26 58"
        strokeWidth="2.5"
      />
      <circle cx="15" cy="77" r="2.2" fill="currentColor" stroke="none" />
    </g>
  );
}

/**
 * Vector Bass Clef (F clef) anchored so the starting dot and two side dots
 * straddle the F3 line (fourth line from bottom: y = topLineY + 12).
 */
function BassClefGlyph({ x, topLineY }: { x: number; topLineY: number }) {
  const scale = STEP_PX / 6;
  const tx = x;
  const ty = topLineY;
  return (
    <g
      transform={`translate(${tx}, ${ty}) scale(${scale})`}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="14" cy="12" r="4" fill="currentColor" stroke="none" />
      <path
        d="M12 12 C12 2 28 0 32 10 C36 21 26 36 11 45"
        strokeWidth="3.2"
      />
      <circle cx="40" cy="6" r="2.4" fill="currentColor" stroke="none" />
      <circle cx="40" cy="18" r="2.4" fill="currentColor" stroke="none" />
    </g>
  );
}

function AccidentalGlyph({
  kind,
  x,
  y,
  color,
  opacity,
}: {
  kind: 'sharp' | 'flat' | 'natural';
  x: number;
  y: number;
  color: string;
  opacity: number;
}) {
  if (kind === 'sharp') {
    return (
      <g
        transform={`translate(${x}, ${y})`}
        stroke={color}
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity={opacity}
        aria-hidden="true"
      >
        <line x1="-2.2" y1="-7" x2="-2.2" y2="7" />
        <line x1="2.2" y1="-8" x2="2.2" y2="6" />
        <line x1="-5" y1="-2" x2="5" y2="-3.8" strokeWidth="1.9" />
        <line x1="-5" y1="3.4" x2="5" y2="1.6" strokeWidth="1.9" />
      </g>
    );
  }
  if (kind === 'flat') {
    return (
      <g
        transform={`translate(${x}, ${y})`}
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={opacity}
        aria-hidden="true"
      >
        <line x1="-2.5" y1="-10" x2="-2.5" y2="4.5" />
        <path d="M-2.5 -0.5 C3 -2.5 5 1.5 -2.5 4.5" />
      </g>
    );
  }
  return (
    <g
      transform={`translate(${x}, ${y})`}
      stroke={color}
      strokeWidth="1.4"
      strokeLinecap="round"
      opacity={opacity}
      aria-hidden="true"
    >
      <line x1="-2.5" y1="-8" x2="-2.5" y2="3.5" />
      <line x1="2.5" y1="-3.5" x2="2.5" y2="8" />
      <line x1="-2.5" y1="-2" x2="2.5" y2="-3.5" strokeWidth="1.9" />
      <line x1="-2.5" y1="3.5" x2="2.5" y2="2" strokeWidth="1.9" />
    </g>
  );
}

function StaffSection({
  clef,
  topLineY,
  notes,
}: {
  clef: StaffClef;
  topLineY: number;
  notes: LaidOutStaffNote[];
}) {
  const topLineStep = clef === 'treble' ? TREBLE_TOP_STEP : BASS_TOP_STEP;
  const bottomLineStep = clef === 'treble' ? TREBLE_BOTTOM_STEP : BASS_BOTTOM_STEP;
  const lineSteps = [
    topLineStep,
    topLineStep - 2,
    topLineStep - 4,
    topLineStep - 6,
    bottomLineStep,
  ];

  const ledgerSet = new Set<number>();
  for (const note of notes) {
    for (const step of note.ledgerSteps) {
      ledgerSet.add(step);
    }
  }

  const octaveMarker = notes.find((n) => n.octaveShiftLabel !== null)?.octaveShiftLabel ?? null;

  return (
    <g>
      {lineSteps.map((step) => {
        const y = stepToY(step, topLineStep, topLineY);
        return (
          <line
            key={`${clef}-line-${step}`}
            x1={STAFF_LEFT_X}
            x2={STAFF_RIGHT_X}
            y1={y}
            y2={y}
            stroke="#44403c"
            strokeWidth="1.1"
          />
        );
      })}

      {clef === 'treble' ? (
        <TrebleClefGlyph x={STAFF_LEFT_X + 6} topLineY={topLineY} />
      ) : (
        <BassClefGlyph x={STAFF_LEFT_X + 6} topLineY={topLineY} />
      )}

      {Array.from(ledgerSet).map((step) => {
        const y = stepToY(step, topLineStep, topLineY);
        return (
          <line
            key={`${clef}-ledger-${step}`}
            x1={NOTE_BASE_X - 16}
            x2={NOTE_BASE_X + 29}
            y1={y}
            y2={y}
            stroke="#78716c"
            strokeWidth="1.2"
          />
        );
      })}

      {octaveMarker && (
        <text
          x={NOTE_BASE_X + 46}
          y={clef === 'treble' ? topLineY - 12 : topLineY + 62}
          fill="#fde68a"
          fontSize="11"
          fontStyle="italic"
          fontWeight="600"
          className="select-none"
        >
          {octaveMarker}
        </text>
      )}

      {notes.map((note) => {
        const y = stepToY(note.displayStep, topLineStep, topLineY);
        const cx = NOTE_BASE_X + note.offsetX * 14.5;
        const isPressed = note.state === 'pressed';
        const velocityOpacity = isPressed
          ? 0.72 + (Math.max(1, Math.min(127, note.velocity)) / 127) * 0.28
          : 0.44;
        const fill = isPressed ? '#fbbf24' : '#d97706';
        const accX = NOTE_BASE_X - 18 - note.accidentalCol * 13;

        return (
          <g
            key={`${clef}-${note.midi}-${note.state}`}
            data-staff-note={note.midi}
            data-state={note.state}
            data-clef={clef}
          >
            {note.displayAccidental !== '' && (
              <AccidentalGlyph
                kind={note.displayAccidental}
                x={accX}
                y={y}
                color={isPressed ? '#fde68a' : '#d97706'}
                opacity={isPressed ? 0.95 : 0.6}
              />
            )}
            <ellipse
              cx={cx}
              cy={y}
              rx={NOTE_RX}
              ry={NOTE_RY}
              transform={`rotate(-18 ${cx} ${y})`}
              fill={fill}
              fillOpacity={velocityOpacity}
              stroke={isPressed ? '#fde68a' : '#b45309'}
              strokeWidth={isPressed ? 1.1 : 1}
            >
              <title>{note.position.noteName}</title>
            </ellipse>
          </g>
        );
      })}
    </g>
  );
}

export interface ScoreStaffPanelProps {
  pressedNotes: Record<number, number>;
  sustainedNotes: number[];
  compact?: boolean;
  className?: string;
}

export function ScoreStaffPanel({
  pressedNotes,
  sustainedNotes,
  compact = false,
  className,
}: ScoreStaffPanelProps) {
  const [accidental, setAccidental] = useState<AccidentalPreference>(
    readStoredAccidentalPreference
  );
  const [clefMode, setClefMode] = useState<ClefMode>(readStoredClefMode);
  const [showLabels, setShowLabels] = useState<boolean>(readStoredShowNoteLabels);
  const [keepInStaff, setKeepInStaff] = useState<boolean>(readStoredKeepInStaff);
  const [activeChord, setActiveChord] = useState<DetectedChord | null>(null);
  const [chordHistory, setChordHistory] = useState<string[]>([]);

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

  const handleToggleLabels = (next: boolean) => {
    setShowLabels(next);
    writeStoredShowNoteLabels(next);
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

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setActiveChord(detectActiveChord(pressedMidis, sustainedOnly, accidental));
    }, CHORD_DISPLAY_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soundingKey]);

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
    () => layoutStaffNotes(staffInputs, clefMode, accidental, keepInStaff),
    [staffInputs, clefMode, accidental, keepInStaff]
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

  const isGrand = clefMode === 'grand';
  const viewBoxHeight = isGrand ? 210 : 120;
  const trebleTopY = 38;
  const bassTopY = isGrand ? 128 : 38;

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
          <div className="min-w-0 flex-1">
            {activeChord ? (
              <div>
                <div
                  data-testid="score-active-chord"
                  className={cn(
                    'font-bold leading-none tracking-tight text-amber-200 tabular-nums',
                    compact ? 'text-2xl' : 'text-4xl lg:text-5xl'
                  )}
                >
                  {activeChord.symbol}
                </div>
                {activeChord.alternatives.length > 0 && (
                  <p className="mt-1 text-[11px] text-amber-300/65">
                    alt: {activeChord.alternatives.join(', ')}
                  </p>
                )}
              </div>
            ) : noteLabels.length > 0 ? (
              <div
                data-testid="score-active-notes"
                className={cn(
                  'font-semibold leading-tight text-amber-200/90 tabular-nums',
                  compact ? 'text-lg' : 'text-2xl'
                )}
              >
                {noteLabels.slice(0, 4).join(' · ')}
              </div>
            ) : (
              <p className="text-xs text-stone-500">
                Toca notas o un acorde en tu piano...
              </p>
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

            <label className="inline-flex cursor-pointer select-none items-center gap-1.5 pl-1 text-[11px] text-stone-400">
              <span>Etiquetas</span>
              <Switch
                checked={showLabels}
                onCheckedChange={handleToggleLabels}
                aria-label="Mostrar etiquetas de notas"
                className="relative inline-flex h-4 w-8 shrink-0 items-center rounded-full border border-stone-700 bg-stone-900 transition-colors data-[checked]:border-amber-400/50 data-[checked]:bg-amber-400/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              >
                <SwitchThumb className="block h-3 w-3 translate-x-0.5 rounded-full bg-stone-400 transition-transform data-[checked]:translate-x-4 data-[checked]:bg-amber-300" />
              </Switch>
            </label>
          </div>
        </div>

        <div className="flex min-h-6 items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {chordHistory.length > 0 && (
              <>
                <span className="text-stone-500">Últimos:</span>
                {chordHistory.map((sym, idx) => (
                  <span key={`${sym}-${idx}`} className="inline-flex items-center gap-1.5">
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

      <div className="flex min-h-0 flex-1 items-center justify-center rounded-2xl border border-stone-800/80 bg-stone-950/65 px-2 py-2">
        <svg
          viewBox={`0 0 360 ${viewBoxHeight}`}
          className={cn('w-full text-stone-300', compact ? 'max-h-[160px]' : 'max-h-[300px]')}
          role="img"
          aria-label={ariaLabel}
        >
          {isGrand && (
            <line
              x1={STAFF_LEFT_X}
              x2={STAFF_LEFT_X}
              y1={trebleTopY}
              y2={bassTopY + 48}
              stroke="#57534e"
              strokeWidth="1.6"
            />
          )}

          {(isGrand || clefMode === 'treble') && (
            <StaffSection clef="treble" topLineY={trebleTopY} notes={layout.treble} />
          )}

          {(isGrand || clefMode === 'bass') && (
            <StaffSection clef="bass" topLineY={bassTopY} notes={layout.bass} />
          )}
        </svg>
      </div>

      {showLabels && (
        <div
          data-testid="score-note-labels"
          className="flex min-h-5 flex-wrap items-center justify-center gap-1.5 text-xs font-medium tabular-nums text-stone-300"
        >
          {noteLabels.length > 0 ? (
            noteLabels.map((label, idx) => (
              <span key={`${label}-${idx}`} className="inline-flex items-center gap-1.5">
                {idx > 0 && <span className="text-stone-600">·</span>}
                <span>{label}</span>
              </span>
            ))
          ) : (
            <span className="text-stone-600">—</span>
          )}
        </div>
      )}
    </div>
  );
}
