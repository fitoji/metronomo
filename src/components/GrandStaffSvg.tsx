import {
  BASS_BOTTOM_STEP,
  BASS_TOP_STEP,
  getKeySignatureGlyphs,
  TREBLE_BOTTOM_STEP,
  TREBLE_TOP_STEP,
  type ClefMode,
  type KeySignatureId,
  type LaidOutStaffNote,
  type StaffClef,
} from '@/lib/staffNotation';
import { cn } from '@/lib/utils';

const STEP_PX = 6;
const NOTE_RX = 7.2;
const NOTE_RY = 5.2;
const NOTE_BASE_X = 200;
const STAFF_LEFT_X = 24;
const STAFF_RIGHT_X = 336;

function stepToY(step: number, topLineStep: number, topLineY: number): number {
  return topLineY + (topLineStep - step) * STEP_PX;
}

function TrebleClefGlyph({ x, topLineY }: { x: number; topLineY: number }) {
  const scale = STEP_PX / 6;
  const ty = topLineY - 12 * scale;
  return (
    <g
      transform={`translate(${x}, ${ty}) scale(${scale})`}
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

function BassClefGlyph({ x, topLineY }: { x: number; topLineY: number }) {
  const scale = STEP_PX / 6;
  return (
    <g
      transform={`translate(${x}, ${topLineY}) scale(${scale})`}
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
  keySignature = 'none',
}: {
  clef: StaffClef;
  topLineY: number;
  notes: LaidOutStaffNote[];
  keySignature?: KeySignatureId;
}) {
  const topLineStep = clef === 'treble' ? TREBLE_TOP_STEP : BASS_TOP_STEP;
  const bottomLineStep = clef === 'treble' ? TREBLE_BOTTOM_STEP : BASS_BOTTOM_STEP;
  const keyGlyphs = getKeySignatureGlyphs(keySignature, clef);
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

      {keyGlyphs.length > 0 && (
        <g data-key-signature={keySignature} data-clef={clef} aria-hidden="true">
          {keyGlyphs.map((glyph, idx) => (
            <AccidentalGlyph
              key={`${clef}-ks-${idx}-${glyph.step}`}
              kind={glyph.kind}
              x={84 + idx * 10}
              y={stepToY(glyph.step, topLineStep, topLineY)}
              color="#d6d3d1"
              opacity={0.9}
            />
          ))}
        </g>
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

export interface GrandStaffSvgProps {
  clefMode: ClefMode;
  trebleNotes: LaidOutStaffNote[];
  bassNotes: LaidOutStaffNote[];
  ariaLabel: string;
  compact?: boolean;
  keySignature?: KeySignatureId;
}

export function GrandStaffSvg({
  clefMode,
  trebleNotes,
  bassNotes,
  ariaLabel,
  compact = false,
  keySignature = 'none',
}: GrandStaffSvgProps) {
  const isGrand = clefMode === 'grand';
  const viewBoxHeight = isGrand ? 210 : 120;
  const trebleTopY = 38;
  const bassTopY = isGrand ? 128 : 38;

  return (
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
        <StaffSection
          clef="treble"
          topLineY={trebleTopY}
          notes={trebleNotes}
          keySignature={keySignature}
        />
      )}

      {(isGrand || clefMode === 'bass') && (
        <StaffSection
          clef="bass"
          topLineY={bassTopY}
          notes={bassNotes}
          keySignature={keySignature}
        />
      )}
    </svg>
  );
}
