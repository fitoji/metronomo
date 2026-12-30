import { useMemo } from 'react';
import type { AccidentalPreference } from '@/lib/chords';
import type { ReplayScoreNote } from '@/lib/midiReplayBuffer';
import {
  assignClef,
  BASS_BOTTOM_STEP,
  BASS_TOP_STEP,
  foldMidiIntoComfortRange,
  getKeySignatureGlyphs,
  getLedgerLines,
  midiToStaffPosition,
  resolveHandSplitMidi,
  TREBLE_BOTTOM_STEP,
  TREBLE_TOP_STEP,
  type HandSplitMode,
  type KeySignatureId,
} from '@/lib/staffNotation';

const STEP_PX = 5;
const TREBLE_TOP_Y = 28;
const BASS_TOP_Y = 98;
const HEADER_WIDTH = 72;
const COLUMN_WIDTH = 30;
const CHORD_CLUSTER_MS = 35;

function stepToY(step: number, topLineStep: number, topLineY: number): number {
  return topLineY + (topLineStep - step) * STEP_PX;
}

interface ScoreColumn {
  onsetMs: number;
  notes: ReplayScoreNote[];
}

export interface ReplayScoreStripProps {
  notes: readonly ReplayScoreNote[];
  keySignature?: KeySignatureId;
  handSplitMode?: HandSplitMode;
  accidental?: AccidentalPreference;
  keepInStaff?: boolean;
  currentOffsetMs?: number | null;
}

export function ReplayScoreStrip({
  notes,
  keySignature = 'none',
  handSplitMode = 'C4',
  accidental = 'sharp',
  keepInStaff = false,
  currentOffsetMs = null,
}: ReplayScoreStripProps) {
  const columns = useMemo<ScoreColumn[]>(() => {
    if (notes.length === 0) return [];
    const sorted = [...notes].sort(
      (a, b) => a.onsetMs - b.onsetMs || a.midi - b.midi
    );
    const groups: ScoreColumn[] = [];
    for (const n of sorted) {
      const last = groups[groups.length - 1];
      if (last && n.onsetMs - last.onsetMs <= CHORD_CLUSTER_MS) {
        last.notes.push(n);
      } else {
        groups.push({ onsetMs: n.onsetMs, notes: [n] });
      }
    }
    return groups;
  }, [notes]);

  const splitMidi = useMemo(
    () =>
      resolveHandSplitMidi(
        handSplitMode,
        notes.map((n) => ({ midi: n.midi, velocity: n.velocity, state: 'pressed' }))
      ),
    [handSplitMode, notes]
  );

  const trebleKeyGlyphs = getKeySignatureGlyphs(keySignature, 'treble');
  const bassKeyGlyphs = getKeySignatureGlyphs(keySignature, 'bass');
  const ksWidth = Math.max(trebleKeyGlyphs.length, bassKeyGlyphs.length) * 9;
  const startX = HEADER_WIDTH + ksWidth + 16;
  const width = Math.max(360, startX + columns.length * COLUMN_WIDTH + 32);

  const trebleLines = [0, 2, 4, 6, 8].map((d) => TREBLE_TOP_STEP - d);
  const bassLines = [0, 2, 4, 6, 8].map((d) => BASS_TOP_STEP - d);

  const playheadX = useMemo(() => {
    if (currentOffsetMs === null || columns.length === 0) return null;
    let idx = 0;
    for (let i = 0; i < columns.length; i += 1) {
      if (columns[i].onsetMs <= currentOffsetMs) {
        idx = i;
      } else {
        break;
      }
    }
    return startX + idx * COLUMN_WIDTH;
  }, [columns, currentOffsetMs, startX]);

  if (columns.length === 0) {
    return (
      <div className="flex h-36 items-center justify-center text-xs text-stone-500">
        No hay notas en el último replay todavía.
      </div>
    );
  }

  return (
    <div
      data-testid="replay-score-strip"
      className="w-full overflow-x-auto overflow-y-hidden rounded-xl border border-stone-800/70 bg-[#0c0a09]/80 px-2 py-1"
    >
      <svg
        width={width}
        height={160}
        viewBox={`0 0 ${width} 160`}
        className="block min-w-full"
        role="img"
        aria-label={`Partitura del replay (${notes.length} notas)`}
      >
        {/* Brace / Left barline */}
        <line
          x1={16}
          x2={16}
          y1={TREBLE_TOP_Y}
          y2={BASS_TOP_Y + (BASS_TOP_STEP - BASS_BOTTOM_STEP) * STEP_PX}
          stroke="#57534e"
          strokeWidth="1.5"
        />

        {/* Treble staff lines */}
        {trebleLines.map((step) => (
          <line
            key={`t-${step}`}
            x1={16}
            x2={width - 12}
            y1={stepToY(step, TREBLE_TOP_STEP, TREBLE_TOP_Y)}
            y2={stepToY(step, TREBLE_TOP_STEP, TREBLE_TOP_Y)}
            stroke="#44403c"
            strokeWidth="1"
          />
        ))}

        {/* Bass staff lines */}
        {bassLines.map((step) => (
          <line
            key={`b-${step}`}
            x1={16}
            x2={width - 12}
            y1={stepToY(step, BASS_TOP_STEP, BASS_TOP_Y)}
            y2={stepToY(step, BASS_TOP_STEP, BASS_TOP_Y)}
            stroke="#44403c"
            strokeWidth="1"
          />
        ))}

        {/* Clef labels */}
        <text x={24} y={TREBLE_TOP_Y + 33} fill="#d6d3d1" fontSize="38" aria-hidden="true">
          𝄞
        </text>
        <text x={24} y={BASS_TOP_Y + 26} fill="#d6d3d1" fontSize="28" aria-hidden="true">
          𝄢
        </text>

        {/* Key signature accidentals */}
        {trebleKeyGlyphs.map((g, i) => (
          <text
            key={`tks-${i}`}
            x={58 + i * 9}
            y={stepToY(g.step, TREBLE_TOP_STEP, TREBLE_TOP_Y) + 4}
            fill="#d6d3d1"
            fontSize="13"
            aria-hidden="true"
          >
            {g.kind === 'sharp' ? '♯' : '♭'}
          </text>
        ))}
        {bassKeyGlyphs.map((g, i) => (
          <text
            key={`bks-${i}`}
            x={58 + i * 9}
            y={stepToY(g.step, BASS_TOP_STEP, BASS_TOP_Y) + 4}
            fill="#d6d3d1"
            fontSize="13"
            aria-hidden="true"
          >
            {g.kind === 'sharp' ? '♯' : '♭'}
          </text>
        ))}

        {/* Playhead */}
        {playheadX !== null && (
          <line
            x1={playheadX}
            x2={playheadX}
            y1={12}
            y2={148}
            stroke="#fde68a"
            strokeWidth="1.5"
            strokeOpacity="0.65"
          />
        )}

        {/* Notes grouped in onset columns */}
        {columns.map((col, colIdx) => {
          const cx = startX + colIdx * COLUMN_WIDTH;
          const isCurrent =
            currentOffsetMs !== null &&
            currentOffsetMs >= col.onsetMs - 30 &&
            col.notes.some((n) => currentOffsetMs <= n.onsetMs + n.durationMs);

          return (
            <g key={`${col.onsetMs}-${colIdx}`}>
              {col.notes.map((n, nIdx) => {
                const clef = assignClef(n.midi, 'grand', splitMidi);
                const topStep = clef === 'treble' ? TREBLE_TOP_STEP : BASS_TOP_STEP;
                const topY = clef === 'treble' ? TREBLE_TOP_Y : BASS_TOP_Y;
                const { displayMidi } = foldMidiIntoComfortRange(
                  n.midi,
                  clef,
                  keepInStaff
                );
                const pos = midiToStaffPosition(displayMidi, accidental, keySignature);
                const y = stepToY(pos.diatonicStep, topStep, topY);
                const ledgers = getLedgerLines(pos.diatonicStep, clef);

                return (
                  <g key={`${n.midi}-${nIdx}`}>
                    {ledgers.map((lStep) => {
                      const ly = stepToY(lStep, topStep, topY);
                      return (
                        <line
                          key={`l-${lStep}`}
                          x1={cx - 8}
                          x2={cx + 8}
                          y1={ly}
                          y2={ly}
                          stroke="#78716c"
                          strokeWidth="1"
                        />
                      );
                    })}
                    {pos.accidental !== '' && (
                      <text
                        x={cx - 12}
                        y={y + 4}
                        fill={isCurrent ? '#fde68a' : '#d6d3d1'}
                        fontSize="11"
                        aria-hidden="true"
                      >
                        {pos.accidental === 'sharp'
                          ? '♯'
                          : pos.accidental === 'flat'
                            ? '♭'
                            : '♮'}
                      </text>
                    )}
                    <ellipse
                      cx={cx}
                      cy={y}
                      rx={5.5}
                      ry={4}
                      transform={`rotate(-18 ${cx} ${y})`}
                      fill={isCurrent ? '#fbbf24' : '#a8a29e'}
                      fillOpacity={isCurrent ? 0.95 : 0.8}
                      stroke={isCurrent ? '#fde68a' : '#78716c'}
                      strokeWidth={0.9}
                    >
                      <title>{pos.noteName}</title>
                    </ellipse>
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
