import { describe, expect, test } from 'vitest';
import {
  clampPoint,
  clearStoredLayout,
  computeDefaultLayout,
  parseStoredLayout,
  readStoredLayout,
  serializeLayout,
  snapAndAvoidOverlap,
  writeStoredLayout,
} from '@/lib/layout';

describe('clampPoint', () => {
  const container = { width: 1200, height: 800 };
  const card = { width: 400, height: 300 };

  test('keeps coordinates inside container bounds', () => {
    expect(clampPoint({ x: 100, y: 200 }, card, container)).toEqual({ x: 100, y: 200 });
  });

  test('clamps negative coordinates to zero', () => {
    expect(clampPoint({ x: -50, y: -20 }, card, container)).toEqual({ x: 0, y: 0 });
  });

  test('clamps coordinates exceeding container dimensions', () => {
    expect(clampPoint({ x: 1000, y: 700 }, card, container)).toEqual({ x: 800, y: 500 });
  });

  test('anchors to zero when card is larger than container', () => {
    expect(
      clampPoint({ x: 50, y: 50 }, { width: 500, height: 900 }, { width: 400, height: 600 })
    ).toEqual({ x: 0, y: 0 });
  });

  test('handles non-finite coordinates safely', () => {
    expect(clampPoint({ x: Number.NaN, y: Number.POSITIVE_INFINITY }, card, container)).toEqual({
      x: 0,
      y: 0,
    });
  });
});

describe('computeDefaultLayout', () => {
  test('places cards side by side and centered on wide viewports', () => {
    const layout = computeDefaultLayout(
      { width: 1200, height: 800 },
      {
        metronome: { width: 400, height: 500 },
        pomodoro: { width: 400, height: 300 },
      },
      24
    );

    expect(layout.metronome).toEqual({ x: 188, y: 150 });
    expect(layout.pomodoro).toEqual({ x: 612, y: 250 });
  });

  test('falls back to stacked centered layout when two columns do not fit', () => {
    const layout = computeDefaultLayout(
      { width: 700, height: 900 },
      {
        metronome: { width: 400, height: 400 },
        pomodoro: { width: 400, height: 300 },
      },
      24
    );

    expect(layout.metronome).toEqual({ x: 150, y: 24 });
    expect(layout.pomodoro).toEqual({ x: 150, y: 448 });
  });
});

describe('layout serialization and storage', () => {
  test('round-trips valid layout', () => {
    const cards = {
      metronome: { x: 40, y: 80 },
      pomodoro: { x: 520, y: 120 },
      repertoire: { x: 960, y: 120 },
      midi: { x: 40, y: 420 },
    };
    const serialized = serializeLayout(cards);
    expect(parseStoredLayout(serialized)).toEqual(cards);
  });

  test('migrates v1 stored layouts missing midi or repertoire coordinates', () => {
    const legacy = JSON.stringify({
      v: 1,
      cards: { metronome: { x: 100, y: 50 }, pomodoro: { x: 540, y: 50 } },
    });
    expect(parseStoredLayout(legacy)).toEqual({
      metronome: { x: 100, y: 50 },
      pomodoro: { x: 540, y: 50 },
      repertoire: { x: 540, y: 74 },
      midi: { x: 100, y: 74 },
    });
  });

  test('returns null on corrupted JSON, unknown version, or invalid points', () => {
    expect(parseStoredLayout(null)).toBeNull();
    expect(parseStoredLayout('{not-json')).toBeNull();
    expect(parseStoredLayout(JSON.stringify({ v: 2, cards: {} }))).toBeNull();
    expect(
      parseStoredLayout(
        JSON.stringify({ v: 1, cards: { metronome: { x: '10', y: 20 }, pomodoro: { x: 0, y: 0 } } })
      )
    ).toBeNull();
  });

  test('degrades gracefully when storage throws', () => {
    const throwingStorage = {
      getItem() {
        throw new Error('blocked');
      },
      setItem() {
        throw new Error('quota');
      },
      removeItem() {
        throw new Error('blocked');
      },
    };

    expect(readStoredLayout(throwingStorage)).toBeNull();
    expect(() =>
      writeStoredLayout(
        {
          metronome: { x: 0, y: 0 },
          pomodoro: { x: 10, y: 10 },
          repertoire: { x: 20, y: 20 },
          midi: { x: 30, y: 30 },
        },
        throwingStorage
      )
    ).not.toThrow();
    expect(() => clearStoredLayout(throwingStorage)).not.toThrow();
  });
});

describe('snapAndAvoidOverlap', () => {
  const container = { width: 1400, height: 900 };
  const sizes = {
    metronome: { width: 400, height: 400 },
    pomodoro: { width: 400, height: 400 },
    repertoire: { width: 340, height: 360 },
    midi: { width: 0, height: 0 },
  };
  const positions = {
    metronome: { x: 100, y: 100 },
    pomodoro: { x: 524, y: 100 },
    repertoire: { x: 948, y: 100 },
    midi: { x: 100, y: 524 },
  };

  test('magnetically snaps near another card edge with standard gap', () => {
    // 100 + 400 + 24 = 524; dropping at x=534 (10px away) snaps to 524, y=108 snaps to 100
    const snapped = snapAndAvoidOverlap(
      'pomodoro',
      { x: 534, y: 108 },
      positions,
      sizes,
      container,
      24
    );
    expect(snapped).toEqual({ x: 524, y: 100 });
  });

  test('prevents overlapping by pushing to nearest non-overlapping side', () => {
    // Dropping pomodoro right on top of metronome pushes it to the nearest free side
    const resolved = snapAndAvoidOverlap(
      'pomodoro',
      { x: 200, y: 100 },
      { ...positions, repertoire: { x: 1000, y: 100 } },
      sizes,
      container,
      24
    );
    const overlapsMetronome =
      resolved.x < 100 + 400 &&
      resolved.x + 400 > 100 &&
      resolved.y < 100 + 400 &&
      resolved.y + 400 > 100;
    expect(overlapsMetronome).toBe(false);
  });
});
