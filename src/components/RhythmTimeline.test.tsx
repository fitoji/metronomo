import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RhythmTimeline } from '@/components/RhythmTimeline';
import type { TimelineBeat, TimelineNote } from '@/lib/rhythmTimeline';

describe('RhythmTimeline', () => {
  it('renders vertical beat lines, projected beats, and pitched note capsules', () => {
    const beats: TimelineBeat[] = [
      {
        id: 1,
        timeMs: 1000,
        isSubdivision: false,
        isDownbeat: true,
        pulseLabel: '1',
        stepIntervalMs: 500,
        beatIndex: 0,
        beatsPerBar: 4,
        subdivisions: 1,
      },
      {
        id: 2,
        timeMs: 1500,
        isSubdivision: false,
        isDownbeat: false,
        pulseLabel: '2',
        stepIntervalMs: 500,
        beatIndex: 1,
        beatsPerBar: 4,
        subdivisions: 1,
      },
    ];

    const notes: TimelineNote[] = [
      {
        id: 10,
        timeMs: 1006,
        note: 60,
        velocity: 92,
        verdict: 'perfect',
        deltaMs: 6,
        targetTimeMs: 1000,
        isClusterPrimary: true,
      },
      {
        id: 11,
        timeMs: 1538,
        note: 67,
        velocity: 88,
        verdict: 'late',
        deltaMs: 38,
        targetTimeMs: 1500,
        isClusterPrimary: true,
      },
    ];

    render(
      <RhythmTimeline
        isMetronomePlaying
        gridMode="main"
        beats={beats}
        notes={notes}
        lastEvaluation={{ verdict: 'late', deltaMs: 38, targetTimeMs: 1500 }}
      />
    );

    expect(screen.getByTestId('rhythm-timeline')).toBeTruthy();
    const beatLines = screen.getAllByTestId('timeline-beat-line');
    // 2 recorded beats + projected upcoming beats
    expect(beatLines.length).toBeGreaterThanOrEqual(4);

    const notePills = screen.getAllByTestId('timeline-note-pill');
    expect(notePills).toHaveLength(2);
    expect(notePills[0].textContent).toBe('C4');
    expect(notePills[1].textContent).toBe('G4');
    expect(screen.getByText('Atrasado')).toBeTruthy();
    expect(screen.getByText(/\+38 ms/)).toBeTruthy();
  });
});
