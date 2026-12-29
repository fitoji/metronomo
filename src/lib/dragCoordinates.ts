import { KeyboardCode, type KeyboardCoordinateGetter } from '@dnd-kit/core';

const KEYBOARD_STEP_PX = 8;
const KEYBOARD_FAST_STEP_PX = 32;

export const freePositionCoordinates: KeyboardCoordinateGetter = (
  event,
  { currentCoordinates }
) => {
  const step = event.shiftKey ? KEYBOARD_FAST_STEP_PX : KEYBOARD_STEP_PX;

  switch (event.code) {
    case KeyboardCode.Right:
      return { x: currentCoordinates.x + step, y: currentCoordinates.y };
    case KeyboardCode.Left:
      return { x: currentCoordinates.x - step, y: currentCoordinates.y };
    case KeyboardCode.Down:
      return { x: currentCoordinates.x, y: currentCoordinates.y + step };
    case KeyboardCode.Up:
      return { x: currentCoordinates.x, y: currentCoordinates.y - step };
    default:
      return undefined;
  }
};
