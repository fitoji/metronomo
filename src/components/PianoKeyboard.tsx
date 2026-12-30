import { useEffect, useRef, useState } from 'react';
import {
  Slider,
  SliderControl,
  SliderThumb,
  SliderTrack,
} from '@ui-sdk/react/slider';
import { isBlackKey, midiNumberToNoteName } from '@/lib/midi';
import {
  getValidWindowStarts,
  PIANO_MAX_MIDI,
  PIANO_MIN_MIDI,
  type PianoKeySpan,
} from '@/lib/pianoViewport';

interface PianoKeyboardProps {
  pressedNotes: Record<number, number>;
  sustainedNotes: number[];
  startNote?: number;
  endNote?: number;
  span?: PianoKeySpan;
  onChangeWindowStart?: (nextStart: number) => void;
  heightPx?: number;
  splitPointMidi?: number | null;
}

const TOTAL_PIANO_KEYS = PIANO_MAX_MIDI - PIANO_MIN_MIDI + 1;

export function PianoKeyboard({
  pressedNotes,
  sustainedNotes,
  startNote = 48,
  endNote = 84,
  span = 37,
  onChangeWindowStart,
  heightPx,
  splitPointMidi = null,
}: PianoKeyboardProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [measuredWidth, setMeasuredWidth] = useState<number>(0);

  useEffect(() => {
    if (!heightPx) return;
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const next = el.clientWidth || el.getBoundingClientRect().width;
      if (next > 0) setMeasuredWidth(next);
    };
    update();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }

    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [heightPx]);

  const sustainedSet = new Set(sustainedNotes);
  const defaultWhiteKeyWidth =
    span === 88 ? 14 : span === 61 ? 16 : span === 37 ? 20 : 24;

  let whiteKeyCount = 0;
  for (let midi = startNote; midi <= endNote; midi += 1) {
    if (!isBlackKey(midi)) whiteKeyCount += 1;
  }
  const safeWhiteKeyCount = Math.max(1, whiteKeyCount);

  const whiteKeyHeight = heightPx ?? 92;
  const whiteKeyWidth =
    heightPx && measuredWidth > 0
      ? measuredWidth / safeWhiteKeyCount
      : defaultWhiteKeyWidth;
  const blackKeyWidth = whiteKeyWidth * 0.62;
  const blackKeyHeight = Math.round(whiteKeyHeight * (heightPx ? 0.6 : 56 / 92));

  const whiteKeys: { midi: number; x: number }[] = [];
  const blackKeys: { midi: number; x: number }[] = [];

  let whiteIndex = 0;
  for (let midi = startNote; midi <= endNote; midi += 1) {
    if (isBlackKey(midi)) {
      const x = whiteIndex * whiteKeyWidth - blackKeyWidth / 2;
      blackKeys.push({ midi, x });
    } else {
      const x = whiteIndex * whiteKeyWidth;
      whiteKeys.push({ midi, x });
      whiteIndex += 1;
    }
  }

  const totalWidth = Math.max(whiteIndex * whiteKeyWidth, whiteKeyWidth);

  const showMinimap = span < 88 && Boolean(onChangeWindowStart);
  const validStarts = showMinimap ? getValidWindowStarts(span) : [];
  const currentStartIndex = showMinimap
    ? Math.max(0, validStarts.indexOf(startNote))
    : 0;
  const windowLeftPct = ((startNote - PIANO_MIN_MIDI) / TOTAL_PIANO_KEYS) * 100;
  const windowWidthPct = ((endNote - startNote + 1) / TOTAL_PIANO_KEYS) * 100;

  return (
    <div className="w-full space-y-2">
      {showMinimap && onChangeWindowStart && validStarts.length > 1 && (
        <div className="space-y-1">
          <Slider
            min={0}
            max={validStarts.length - 1}
            step={1}
            value={currentStartIndex}
            onValueChange={(next) => {
              const idx = Array.isArray(next) ? next[0] : next;
              const targetStart = validStarts[idx];
              if (targetStart !== undefined) {
                onChangeWindowStart(targetStart);
              }
            }}
          >
            <SliderControl className="relative flex h-5 w-full touch-none items-center select-none cursor-pointer">
              <SliderTrack className="relative h-4 w-full overflow-hidden rounded-md border border-stone-800 bg-stone-950/90">
                <svg
                  viewBox={`0 0 ${TOTAL_PIANO_KEYS} 16`}
                  preserveAspectRatio="none"
                  className="h-full w-full block"
                  aria-hidden="true"
                >
                  {Array.from({ length: TOTAL_PIANO_KEYS }, (_, idx) => {
                    const midi = PIANO_MIN_MIDI + idx;
                    const black = isBlackKey(midi);
                    const isPressed = midi in pressedNotes;
                    const isSustained = !isPressed && sustainedSet.has(midi);
                    const isSplitLeft =
                      splitPointMidi !== null && midi <= splitPointMidi;
                    const fill = isPressed
                      ? isSplitLeft
                        ? '#38bdf8'
                        : '#fbbf24'
                      : isSustained
                        ? isSplitLeft
                          ? '#0284c7'
                          : '#b45309'
                        : isSplitLeft
                          ? black
                            ? '#0f2942'
                            : '#38bdf855'
                          : black
                            ? '#1c1917'
                            : '#44403c';
                    return (
                      <rect
                        key={midi}
                        x={idx}
                        y={0}
                        width={0.9}
                        height={black && !isPressed && !isSustained ? 10 : 16}
                        fill={fill}
                      />
                    );
                  })}
                </svg>

                <div
                  aria-hidden="true"
                  style={{ left: `${windowLeftPct}%`, width: `${windowWidthPct}%` }}
                  className="pointer-events-none absolute inset-y-0 rounded-sm border border-amber-300/80 bg-amber-400/20"
                />

                <SliderThumb
                  aria-label="Posición de la ventana en el minimapa de 88 teclas"
                  className="absolute top-1/2 h-4 w-2 -translate-x-1/2 -translate-y-1/2 rounded-sm bg-amber-300 shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                />
              </SliderTrack>
            </SliderControl>
          </Slider>
        </div>
      )}

      <div
        ref={containerRef}
        className={
          heightPx
            ? 'w-full overflow-hidden rounded-xl border border-stone-800/80 bg-stone-950/80 px-2 py-1.5'
            : 'w-full overflow-hidden rounded-xl border border-stone-800/80 bg-stone-950/70 p-2'
        }
      >
        <svg
          viewBox={`0 0 ${totalWidth} ${whiteKeyHeight}`}
          style={heightPx ? { height: `${heightPx}px` } : undefined}
          className="w-full h-auto block select-none"
          role="img"
          aria-label={`Teclado MIDI en tiempo real (${midiNumberToNoteName(startNote)} a ${midiNumberToNoteName(endNote)})`}
        >
          {whiteKeys.map(({ midi, x }) => {
            const isPressed = midi in pressedNotes;
            const isSustained = !isPressed && sustainedSet.has(midi);
            const isSplitLeft =
              splitPointMidi !== null && midi <= splitPointMidi;
            const fill = isPressed
              ? isSplitLeft
                ? '#38bdf8'
                : '#f59e0b'
              : isSustained
                ? isSplitLeft
                  ? '#0284c7'
                  : '#b45309'
                : isSplitLeft
                  ? '#dbeafe'
                  : '#f5f5f4';
            const showLabel =
              span === 88
                ? heightPx && measuredWidth >= 1000
                  ? midi % 12 === 0
                  : midi === 60
                : midi % 12 === 0;
            const fontSize = heightPx ? (span === 88 ? 10 : 11) : span === 88 ? 9 : 8;
            return (
              <g key={midi}>
                <rect
                  data-midi-note={midi}
                  data-state={isPressed ? 'pressed' : isSustained ? 'sustained' : 'idle'}
                  data-zone={
                    splitPointMidi !== null
                      ? isSplitLeft
                        ? 'split-left'
                        : 'split-right'
                      : undefined
                  }
                  x={x + 0.5}
                  y={0.5}
                  width={Math.max(1, whiteKeyWidth - 1)}
                  height={whiteKeyHeight - 1}
                  rx={3}
                  fill={fill}
                  stroke={isSplitLeft ? '#38bdf8' : '#292524'}
                  strokeWidth={isSplitLeft ? 0.9 : 1}
                >
                  <title>{midiNumberToNoteName(midi)}</title>
                </rect>
                {showLabel && (
                  <text
                    x={x + whiteKeyWidth / 2}
                    y={whiteKeyHeight - (heightPx ? 8 : 7)}
                    textAnchor="middle"
                    fontSize={fontSize}
                    fontWeight={600}
                    fill={
                      isPressed || isSustained
                        ? '#1c1917'
                        : isSplitLeft
                          ? '#0369a1'
                          : '#78716c'
                    }
                    className="pointer-events-none select-none"
                  >
                    {midiNumberToNoteName(midi)}
                  </text>
                )}
              </g>
            );
          })}

          {blackKeys.map(({ midi, x }) => {
            const isPressed = midi in pressedNotes;
            const isSustained = !isPressed && sustainedSet.has(midi);
            const isSplitLeft =
              splitPointMidi !== null && midi <= splitPointMidi;
            const fill = isPressed
              ? isSplitLeft
                ? '#7dd3fc'
                : '#fbbf24'
              : isSustained
                ? isSplitLeft
                  ? '#0369a1'
                  : '#d97706'
                : isSplitLeft
                  ? '#0f2942'
                  : '#1c1917';
            return (
              <rect
                key={midi}
                data-midi-note={midi}
                data-state={isPressed ? 'pressed' : isSustained ? 'sustained' : 'idle'}
                data-zone={
                  splitPointMidi !== null
                    ? isSplitLeft
                      ? 'split-left'
                      : 'split-right'
                    : undefined
                }
                x={x}
                y={0.5}
                width={blackKeyWidth}
                height={blackKeyHeight}
                rx={2.5}
                fill={fill}
                stroke={isSplitLeft ? '#075985' : '#0c0a09'}
                strokeWidth={1}
              >
                <title>{midiNumberToNoteName(midi)}</title>
              </rect>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
