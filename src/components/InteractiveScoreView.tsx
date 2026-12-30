import { useEffect, useMemo, useRef } from 'react';
import type { AccidentalPreference } from '@/lib/chords';
import {
  buildScoreColumns,
  type LoadedScore,
  type ScoreColumn,
  type ScoreHandFilter,
  type ScoreNote,
  type ScoreNoteResult,
  type ScoreNoteStatus,
} from '@/lib/scoreTypes';
import {
  BASS_BOTTOM_STEP,
  BASS_TOP_STEP,
  getKeySignatureGlyphs,
  layoutStaffNotes,
  TREBLE_BOTTOM_STEP,
  TREBLE_TOP_STEP,
  type HandSplitMode,
  type KeySignatureId,
  type LaidOutStaffNote,
} from '@/lib/staffNotation';
import { cn } from '@/lib/utils';

const STEP_PX = 5.5;
const TREBLE_TOP_Y = 34;
const BASS_TOP_Y = 114;
const HEADER_LEFT_X = 18;
const CLEF_X = 24;
const KEY_SIG_START_X = 62;
const COLUMN_SPACING_PX = 42;
const NOTE_RX = 5.8;
const NOTE_RY = 4.2;
const STEM_LEN_PX = 23;

function stepToY(step: number, topLineStep: number, topLineY: number): number {
  return topLineY + (topLineStep - step) * STEP_PX;
}

function statusColors(
  status: ScoreNoteStatus,
  isTargetColumn: boolean
): { fill: string; stroke: string; text: string } {
  if (status === 'hit' || status === 'perfect' || status === 'ontime') {
    return { fill: '#34d399', stroke: '#a7f3d0', text: '#6ee7b7' };
  }
  if (status === 'early' || status === 'late') {
    return { fill: '#fbbf24', stroke: '#fde68a', text: '#fde68a' };
  }
  if (status === 'wrong' || status === 'missed') {
    return { fill: '#fb7185', stroke: '#fecdd3', text: '#fda4af' };
  }
  if (status === 'active' || isTargetColumn) {
    return { fill: '#fbbf24', stroke: '#fef3c7', text: '#fde68a' };
  }
  return { fill: '#d6d3d1', stroke: '#a8a29e', text: '#d6d3d1' };
}

interface LaidOutColumn {
  column: ScoreColumn;
  x: number;
  treble: { laid: LaidOutStaffNote; source: ScoreNote }[];
  bass: { laid: LaidOutStaffNote; source: ScoreNote }[];
}

export interface InteractiveScoreViewProps {
  score: LoadedScore;
  handFilter?: ScoreHandFilter;
  keySignature?: KeySignatureId;
  handSplitMode?: HandSplitMode;
  accidental?: AccidentalPreference;
  keepInStaff?: boolean;
  activeColumnIndex?: number;
  noteResults?: ReadonlyMap<string, ScoreNoteResult>;
  loopRange?: { startMeasure: number; endMeasure: number } | null;
  isAnimatingPlayhead?: boolean;
  playheadBeatsGetterRef?: React.RefObject<(() => number | null) | null>;
  onSelectColumn?: (columnIndex: number) => void;
  compact?: boolean;
}

export function InteractiveScoreView({
  score,
  handFilter = 'both',
  keySignature,
  handSplitMode = 'E4',
  accidental = 'sharp',
  keepInStaff = false,
  activeColumnIndex = -1,
  noteResults,
  loopRange = null,
  isAnimatingPlayhead = false,
  playheadBeatsGetterRef,
  onSelectColumn,
  compact = false,
}: InteractiveScoreViewProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const playheadGroupRef = useRef<SVGGElement | null>(null);

  const effectiveKeySig: KeySignatureId =
    keySignature && keySignature !== 'none' ? keySignature : score.keySignature;

  const columns = useMemo(
    () => buildScoreColumns(score.notes, handFilter),
    [score.notes, handFilter]
  );

  const trebleKeyGlyphs = useMemo(
    () => getKeySignatureGlyphs(effectiveKeySig, 'treble'),
    [effectiveKeySig]
  );
  const bassKeyGlyphs = useMemo(
    () => getKeySignatureGlyphs(effectiveKeySig, 'bass'),
    [effectiveKeySig]
  );

  const ksWidth = Math.max(trebleKeyGlyphs.length, bassKeyGlyphs.length) * 9;
  const firstColX = KEY_SIG_START_X + ksWidth + 36;

  const { laidColumns, measureBarlines, totalWidth } = useMemo(() => {
    const laidCols: LaidOutColumn[] = [];
    const barlines: { number: number; x: number; isPickup?: boolean }[] = [];

    let currentX = firstColX;
    let lastMeasureSeen: number | null = null;

    for (let i = 0; i < columns.length; i += 1) {
      const col = columns[i];
      if (lastMeasureSeen === null) {
        barlines.push({
          number: col.measure,
          x: currentX - 18,
          isPickup: col.measure === 0,
        });
        lastMeasureSeen = col.measure;
      } else if (col.measure !== lastMeasureSeen) {
        currentX += 14;
        barlines.push({
          number: col.measure,
          x: currentX - 18,
        });
        lastMeasureSeen = col.measure;
      }

      const trebleSource = col.attackNotes
        .filter((n) => n.staff === 1)
        .sort((a, b) => a.midi - b.midi);
      const bassSource = col.attackNotes
        .filter((n) => n.staff === 2)
        .sort((a, b) => a.midi - b.midi);

      const trebleLayout = layoutStaffNotes(
        trebleSource.map((n) => ({ midi: n.midi, velocity: n.velocity, state: 'pressed' })),
        'treble',
        accidental,
        keepInStaff,
        handSplitMode,
        effectiveKeySig
      ).treble;

      const bassLayout = layoutStaffNotes(
        bassSource.map((n) => ({ midi: n.midi, velocity: n.velocity, state: 'pressed' })),
        'bass',
        accidental,
        keepInStaff,
        handSplitMode,
        effectiveKeySig
      ).bass;

      laidCols.push({
        column: col,
        x: currentX,
        treble: trebleLayout.map((laid, idx) => ({
          laid,
          source: trebleSource[idx] ?? trebleSource[0],
        })),
        bass: bassLayout.map((laid, idx) => ({
          laid,
          source: bassSource[idx] ?? bassSource[0],
        })),
      });

      currentX += COLUMN_SPACING_PX;
    }

    return {
      laidColumns: laidCols,
      measureBarlines: barlines,
      totalWidth: Math.max(420, currentX + 36),
    };
  }, [accidental, columns, effectiveKeySig, firstColX, handSplitMode, keepInStaff]);

  // Fast beat -> X interpolation function kept in a ref for 60 fps rAF playhead
  const beatToXRef = useRef<(beats: number) => number>(() => firstColX);
  useEffect(() => {
    beatToXRef.current = (beats: number): number => {
      if (laidColumns.length === 0) return firstColX;
      if (beats <= laidColumns[0].column.onsetBeats) return laidColumns[0].x;
      const last = laidColumns[laidColumns.length - 1];
      if (beats >= last.column.onsetBeats) {
        const extra = Math.min(24, (beats - last.column.onsetBeats) * 14);
        return last.x + extra;
      }
      for (let i = 0; i < laidColumns.length - 1; i += 1) {
        const a = laidColumns[i];
        const b = laidColumns[i + 1];
        if (beats >= a.column.onsetBeats && beats <= b.column.onsetBeats) {
          const span = Math.max(0.001, b.column.onsetBeats - a.column.onsetBeats);
          const ratio = (beats - a.column.onsetBeats) / span;
          return a.x + ratio * (b.x - a.x);
        }
      }
      return last.x;
    };
  }, [firstColX, laidColumns]);

  // Auto-scroll when activeColumnIndex moves (Wait Mode / manual click)
  useEffect(() => {
    if (isAnimatingPlayhead || activeColumnIndex < 0) return;
    const target = laidColumns[activeColumnIndex];
    const container = scrollRef.current;
    if (!target || !container) return;

    const desiredScroll = Math.max(0, target.x - container.clientWidth * 0.32);
    container.scrollTo({ left: desiredScroll, behavior: 'smooth' });
  }, [activeColumnIndex, isAnimatingPlayhead, laidColumns]);

  // 60 fps DOM-ref playhead animation during Audition / Tempo Mode (0 React re-renders)
  useEffect(() => {
    const group = playheadGroupRef.current;
    if (!isAnimatingPlayhead || !playheadBeatsGetterRef) {
      if (group) group.style.opacity = '0';
      return;
    }

    let rafId = 0;
    const step = () => {
      const currentBeats = playheadBeatsGetterRef.current?.() ?? null;
      const el = playheadGroupRef.current;
      const container = scrollRef.current;
      if (el && currentBeats !== null) {
        const x = beatToXRef.current(currentBeats);
        el.style.opacity = '1';
        el.setAttribute('transform', `translate(${x.toFixed(2)}, 0)`);
        if (container) {
          const anchor = container.clientWidth * 0.32;
          const rightTrigger = container.scrollLeft + container.clientWidth * 0.72;
          const leftTrigger = container.scrollLeft + container.clientWidth * 0.1;
          if (x > rightTrigger || x < leftTrigger) {
            container.scrollLeft = Math.max(0, x - anchor);
          }
        }
      }
      rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [isAnimatingPlayhead, playheadBeatsGetterRef]);

  const trebleLines = [0, 2, 4, 6, 8].map((d) => TREBLE_TOP_STEP - d);
  const bassLines = [0, 2, 4, 6, 8].map((d) => BASS_TOP_STEP - d);
  const bottomBassY =
    BASS_TOP_Y + (BASS_TOP_STEP - BASS_BOTTOM_STEP) * STEP_PX;

  if (laidColumns.length === 0) {
    return (
      <div className="flex h-40 items-center justify-center rounded-xl border border-stone-800/70 bg-[#0c0a09]/80 text-xs text-stone-400">
        No hay notas para la mano seleccionada en esta partitura.
      </div>
    );
  }

  const renderClefNote = (
    item: { laid: LaidOutStaffNote; source: ScoreNote },
    colX: number,
    topStep: number,
    topY: number,
    midLineStep: number,
    isTargetColumn: boolean
  ) => {
    const { laid, source } = item;
    const result = noteResults?.get(source.id);
    const status: ScoreNoteStatus = result?.status ?? 'pending';
    const colors = statusColors(status, isTargetColumn);
    const y = stepToY(laid.displayStep, topStep, topY);
    const cx = colX + laid.offsetX * 11;
    const dur = source.durationBeats;
    const isHollow = dur >= 1.75;
    const hasStem = dur < 3.5;
    const hasEighthFlag = dur <= 0.6;
    const stemUp = laid.displayStep < midLineStep;
    const stemX = stemUp ? cx + NOTE_RX - 0.7 : cx - NOTE_RX + 0.7;
    const stemEndY = stemUp ? y - STEM_LEN_PX : y + STEM_LEN_PX;
    const accX = colX - 13 - laid.accidentalCol * 9;
    const deltaLabel =
      result?.deltaMs !== null && result?.deltaMs !== undefined
        ? ` (${result.deltaMs > 0 ? `+${result.deltaMs}` : result.deltaMs} ms)`
        : '';

    return (
      <g key={source.id} data-score-note={source.midi} data-status={status}>
        {laid.ledgerSteps.map((lStep) => {
          const ly = stepToY(lStep, topStep, topY);
          return (
            <line
              key={`led-${source.id}-${lStep}`}
              x1={cx - 9}
              x2={cx + 9}
              y1={ly}
              y2={ly}
              stroke="#78716c"
              strokeWidth="1.1"
            />
          );
        })}

        {laid.displayAccidental !== '' && (
          <text
            x={accX}
            y={y + 4}
            fill={colors.text}
            fontSize="11.5"
            className="select-none"
            aria-hidden="true"
          >
            {laid.displayAccidental === 'sharp'
              ? '♯'
              : laid.displayAccidental === 'flat'
                ? '♭'
                : '♮'}
          </text>
        )}

        {hasStem && (
          <line
            x1={stemX}
            x2={stemX}
            y1={y}
            y2={stemEndY}
            stroke={colors.stroke}
            strokeWidth="1.25"
          />
        )}

        {hasStem && hasEighthFlag && (
          <path
            d={
              stemUp
                ? `M ${stemX} ${stemEndY} Q ${stemX + 7} ${stemEndY + 5} ${stemX + 5} ${stemEndY + 12}`
                : `M ${stemX} ${stemEndY} Q ${stemX + 7} ${stemEndY - 5} ${stemX + 5} ${stemEndY - 12}`
            }
            fill="none"
            stroke={colors.stroke}
            strokeWidth="1.25"
          />
        )}

        <ellipse
          cx={cx}
          cy={y}
          rx={NOTE_RX}
          ry={NOTE_RY}
          transform={`rotate(-18 ${cx} ${y})`}
          fill={isHollow ? '#0c0a09' : colors.fill}
          fillOpacity={isHollow ? 1 : 0.92}
          stroke={isHollow ? colors.fill : colors.stroke}
          strokeWidth={isHollow ? 1.8 : 1}
        >
          <title>{`${laid.position.noteName} · compás ${source.measure}${deltaLabel}`}</title>
        </ellipse>
      </g>
    );
  };

  return (
    <div
      ref={scrollRef}
      data-testid="interactive-score-view"
      className={cn(
        'w-full overflow-x-auto overflow-y-hidden rounded-xl border border-stone-800/80 bg-[#0c0a09]/90 px-2 py-1.5',
        compact ? 'max-h-[185px]' : 'max-h-[240px]'
      )}
    >
      <svg
        width={totalWidth}
        height={186}
        viewBox={`0 0 ${totalWidth} 186`}
        className="block min-w-full select-none"
        role="img"
        aria-label={`Partitura interactiva: ${score.title} (${score.notes.length} notas)`}
      >
        {/* Opening system barline */}
        <line
          x1={HEADER_LEFT_X}
          x2={HEADER_LEFT_X}
          y1={TREBLE_TOP_Y}
          y2={bottomBassY}
          stroke="#78716c"
          strokeWidth="1.6"
        />

        {/* Treble staff 5 lines */}
        {trebleLines.map((step) => {
          const y = stepToY(step, TREBLE_TOP_STEP, TREBLE_TOP_Y);
          return (
            <line
              key={`tl-${step}`}
              x1={HEADER_LEFT_X}
              x2={totalWidth - 14}
              y1={y}
              y2={y}
              stroke="#44403c"
              strokeWidth="1.05"
            />
          );
        })}

        {/* Bass staff 5 lines */}
        {bassLines.map((step) => {
          const y = stepToY(step, BASS_TOP_STEP, BASS_TOP_Y);
          return (
            <line
              key={`bl-${step}`}
              x1={HEADER_LEFT_X}
              x2={totalWidth - 14}
              y1={y}
              y2={y}
              stroke="#44403c"
              strokeWidth="1.05"
            />
          );
        })}

        {/* Clefs */}
        <text
          x={CLEF_X}
          y={TREBLE_TOP_Y + 36}
          fill="#d6d3d1"
          fontSize="40"
          aria-hidden="true"
        >
          𝄞
        </text>
        <text
          x={CLEF_X}
          y={BASS_TOP_Y + 29}
          fill="#d6d3d1"
          fontSize="30"
          aria-hidden="true"
        >
          𝄢
        </text>

        {/* Key signature sharps / flats */}
        {trebleKeyGlyphs.map((g, i) => (
          <text
            key={`tks-${i}`}
            x={KEY_SIG_START_X + i * 9}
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
            x={KEY_SIG_START_X + i * 9}
            y={stepToY(g.step, BASS_TOP_STEP, BASS_TOP_Y) + 4}
            fill="#d6d3d1"
            fontSize="13"
            aria-hidden="true"
          >
            {g.kind === 'sharp' ? '♯' : '♭'}
          </text>
        ))}

        {/* Measure barlines + numbers + loop highlight */}
        {measureBarlines.map((bar, idx) => {
          const inLoop =
            loopRange !== null &&
            bar.number >= loopRange.startMeasure &&
            bar.number <= loopRange.endMeasure;
          return (
            <g key={`bar-${bar.number}-${idx}`}>
              {idx > 0 && (
                <line
                  x1={bar.x}
                  x2={bar.x}
                  y1={TREBLE_TOP_Y}
                  y2={bottomBassY}
                  stroke={inLoop ? '#fbbf24' : '#57534e'}
                  strokeOpacity={inLoop ? 0.6 : 0.75}
                  strokeWidth={inLoop ? 1.4 : 1}
                />
              )}
              <text
                x={bar.x + 3}
                y={16}
                fill={inLoop ? '#fcd34d' : '#78716c'}
                fontSize="10"
                fontWeight={inLoop ? '700' : '500'}
                aria-hidden="true"
              >
                {bar.isPickup ? 'Anac.' : bar.number}
              </text>
            </g>
          );
        })}

        {/* Active column highlight band (Wait Mode / selected step) */}
        {activeColumnIndex >= 0 && laidColumns[activeColumnIndex] && (
          <rect
            x={laidColumns[activeColumnIndex].x - 15}
            y={18}
            width={30}
            height={154}
            rx={6}
            fill="#fbbf24"
            fillOpacity={0.09}
            stroke="#fbbf24"
            strokeOpacity={0.32}
            strokeWidth={1}
          />
        )}

        {/* Columns of notes */}
        {laidColumns.map((col, idx) => {
          const isTarget = idx === activeColumnIndex;
          return (
            <g
              key={`col-${col.column.index}`}
              data-score-column={idx}
              onClick={onSelectColumn ? () => onSelectColumn(idx) : undefined}
              className={onSelectColumn ? 'cursor-pointer' : undefined}
            >
              {col.treble.map((item) =>
                renderClefNote(item, col.x, TREBLE_TOP_STEP, TREBLE_TOP_Y, 34, isTarget)
              )}
              {col.bass.map((item) =>
                renderClefNote(item, col.x, BASS_TOP_STEP, BASS_TOP_Y, 22, isTarget)
              )}
            </g>
          );
        })}

        {/* Closing double barline */}
        <line
          x1={totalWidth - 17}
          x2={totalWidth - 17}
          y1={TREBLE_TOP_Y}
          y2={bottomBassY}
          stroke="#78716c"
          strokeWidth="1"
        />
        <line
          x1={totalWidth - 14}
          x2={totalWidth - 14}
          y1={TREBLE_TOP_Y}
          y2={bottomBassY}
          stroke="#a8a29e"
          strokeWidth="2.2"
        />

        {/* 60 fps DOM-mutated Playhead */}
        <g
          ref={playheadGroupRef}
          style={{ opacity: 0 }}
          pointerEvents="none"
          aria-hidden="true"
        >
          <line
            x1={0}
            x2={0}
            y1={16}
            y2={172}
            stroke="#fde68a"
            strokeWidth="1.8"
            strokeOpacity="0.88"
          />
          <circle cx={0} cy={16} r={3} fill="#fbbf24" />
        </g>
      </svg>
    </div>
  );
}
