import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { PracticeActivityChart } from '@/components/PracticeActivityChart';
import type { DailyPracticeStat } from '@/lib/practiceStats';

const SAMPLE_DAYS: DailyPracticeStat[] = [
  {
    dateKey: '2026-12-29',
    label: 'Hoy',
    firstStartedAt: '2026-12-29T10:00:00.000Z',
    totalSeconds: 5400,
    pomodoros: 3,
    topics: ['Bach'],
  },
  {
    dateKey: '2026-12-28',
    label: 'Ayer',
    firstStartedAt: '2026-12-28T09:00:00.000Z',
    totalSeconds: 1800,
    pomodoros: 1,
    topics: ['Escalas'],
  },
];

describe('PracticeActivityChart', () => {
  test('renders bars in chronological order and shows tooltip on hover and arrow keys', () => {
    const onExpand = vi.fn();
    render(<PracticeActivityChart days={SAMPLE_DAYS} onExpand={onExpand} />);

    const chart = screen.getByTestId('practice-activity-chart');
    const bars = chart.querySelectorAll('[data-testid^="chart-bar-"]');
    expect(bars[0].getAttribute('data-testid')).toBe('chart-bar-2026-12-28');
    expect(bars[1].getAttribute('data-testid')).toBe('chart-bar-2026-12-29');

    expect(screen.queryByTestId('practice-chart-tooltip')).toBeNull();

    fireEvent.pointerEnter(bars[1]);
    const tooltip = screen.getByTestId('practice-chart-tooltip');
    expect(tooltip.textContent).toContain('Hoy');
    expect(tooltip.textContent).toContain('1.5 h');
    expect(tooltip.textContent).toContain('3 pomodoros');

    const slider = screen.getByRole('slider', { name: 'Actividad de práctica por fecha' });
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    const updatedTooltip = screen.getByTestId('practice-chart-tooltip');
    expect(updatedTooltip.textContent).toContain('Ayer');
    expect(updatedTooltip.textContent).toContain('30 min');
    expect(updatedTooltip.textContent).toContain('1 pomodoro');

    fireEvent.click(bars[0]);
    expect(onExpand).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Estilo curva suave' }));
    expect(chart.getAttribute('data-chart-style')).toBe('curve');

    fireEvent.click(screen.getByRole('button', { name: 'Estilo línea recta' }));
    expect(chart.getAttribute('data-chart-style')).toBe('line');
  });
});
