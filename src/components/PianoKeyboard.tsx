import { isBlackKey, midiNumberToNoteName } from '@/lib/midi';

interface PianoKeyboardProps {
  pressedNotes: Record<number, number>;
  sustainedNotes: number[];
  startNote?: number;
  endNote?: number;
}

const WHITE_KEY_WIDTH = 14;
const WHITE_KEY_HEIGHT = 96;
const BLACK_KEY_WIDTH = 9;
const BLACK_KEY_HEIGHT = 60;

export function PianoKeyboard({
  pressedNotes,
  sustainedNotes,
  startNote = 21,
  endNote = 108,
}: PianoKeyboardProps) {
  const sustainedSet = new Set(sustainedNotes);
  const whiteKeys: { midi: number; x: number }[] = [];
  const blackKeys: { midi: number; x: number }[] = [];

  let whiteIndex = 0;
  for (let midi = startNote; midi <= endNote; midi += 1) {
    if (isBlackKey(midi)) {
      const x = whiteIndex * WHITE_KEY_WIDTH - BLACK_KEY_WIDTH / 2;
      blackKeys.push({ midi, x });
    } else {
      const x = whiteIndex * WHITE_KEY_WIDTH;
      whiteKeys.push({ midi, x });
      whiteIndex += 1;
    }
  }

  const totalWidth = Math.max(whiteIndex * WHITE_KEY_WIDTH, WHITE_KEY_WIDTH);

  return (
    <div className="w-full overflow-hidden rounded-xl border border-stone-800/80 bg-stone-950/70 p-2">
      <svg
        viewBox={`0 0 ${totalWidth} ${WHITE_KEY_HEIGHT}`}
        className="w-full h-auto block select-none"
        role="img"
        aria-label={`Teclado MIDI en tiempo real (${midiNumberToNoteName(startNote)} a ${midiNumberToNoteName(endNote)})`}
      >
        {whiteKeys.map(({ midi, x }) => {
          const isPressed = midi in pressedNotes;
          const isSustained = !isPressed && sustainedSet.has(midi);
          const fill = isPressed
            ? '#f59e0b'
            : isSustained
              ? '#b45309'
              : '#f5f5f4';
          return (
            <rect
              key={midi}
              data-midi-note={midi}
              data-state={isPressed ? 'pressed' : isSustained ? 'sustained' : 'idle'}
              x={x + 0.5}
              y={0.5}
              width={WHITE_KEY_WIDTH - 1}
              height={WHITE_KEY_HEIGHT - 1}
              rx={3}
              fill={fill}
              stroke="#292524"
              strokeWidth={1}
            >
              <title>{midiNumberToNoteName(midi)}</title>
            </rect>
          );
        })}

        {blackKeys.map(({ midi, x }) => {
          const isPressed = midi in pressedNotes;
          const isSustained = !isPressed && sustainedSet.has(midi);
          const fill = isPressed
            ? '#fbbf24'
            : isSustained
              ? '#d97706'
              : '#1c1917';
          return (
            <rect
              key={midi}
              data-midi-note={midi}
              data-state={isPressed ? 'pressed' : isSustained ? 'sustained' : 'idle'}
              x={x}
              y={0.5}
              width={BLACK_KEY_WIDTH}
              height={BLACK_KEY_HEIGHT}
              rx={2.5}
              fill={fill}
              stroke="#0c0a09"
              strokeWidth={1}
            >
              <title>{midiNumberToNoteName(midi)}</title>
            </rect>
          );
        })}
      </svg>
    </div>
  );
}
