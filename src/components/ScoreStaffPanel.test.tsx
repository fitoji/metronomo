import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { ScoreStaffPanel } from '@/components/ScoreStaffPanel';

describe('ScoreStaffPanel', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useRealTimers();
  });

  test('renders pressed and sustained notes, toggles sharp/flat, clef mode, and labels', async () => {
    const user = userEvent.setup();

    render(
      <ScoreStaffPanel
        pressedNotes={{ 51: 100, 55: 90, 58: 90 }} // Eb3, G3, Bb3
        sustainedNotes={[62]} // D4
      />
    );

    const img = screen.getByRole('img');
    expect(img.getAttribute('aria-label')).toContain('D♯3');

    const pressedNote = document.querySelector('[data-staff-note="51"]');
    const sustainedNote = document.querySelector('[data-staff-note="62"]');
    expect(pressedNote?.getAttribute('data-state')).toBe('pressed');
    expect(sustainedNote?.getAttribute('data-state')).toBe('sustained');

    await user.click(screen.getByRole('button', { name: 'Usar bemoles' }));
    expect(screen.getByRole('img').getAttribute('aria-label')).toContain('E♭3');

    await user.click(screen.getByRole('button', { name: 'Solo clave de Sol' }));
    expect(
      document.querySelector('[data-staff-note="51"]')?.getAttribute('data-clef')
    ).toBe('treble');

    expect(screen.getByTestId('score-note-labels')).toBeTruthy();
    await user.click(screen.getByRole('switch', { name: 'Mostrar etiquetas de notas' }));
    expect(screen.queryByTestId('score-note-labels')).toBeNull();
  });

  test('debounces chord history by 180ms to skip quick arpeggio passing triads', () => {
    vi.useFakeTimers();
    const { rerender } = render(
      <ScoreStaffPanel pressedNotes={{ 60: 90, 64: 90, 67: 90 }} sustainedNotes={[]} />
    );

    // Display updates at ~40ms, history waits 180ms after active chord stabilizes
    act(() => {
      vi.advanceTimersByTime(60);
    });
    expect(screen.getByTestId('score-active-chord').textContent).toBe('C');
    expect(screen.queryByText('Últimos:')).toBeNull();

    // User adds B4 quickly (forming Cmaj7) before 180ms elapses
    rerender(
      <ScoreStaffPanel
        pressedNotes={{ 60: 90, 64: 90, 67: 90, 71: 90 }}
        sustainedNotes={[]}
      />
    );
    act(() => {
      vi.advanceTimersByTime(250);
    });

    expect(screen.getByTestId('score-active-chord').textContent).toBe('Cmaj7');
    expect(screen.getByText('Últimos:')).toBeTruthy();
  });
});
