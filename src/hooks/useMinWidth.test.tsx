import { act, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useMinWidth } from '@/hooks/useMinWidth';

function Probe({ minWidth }: { minWidth: number }) {
  const matches = useMinWidth(minWidth);
  return <span data-testid="probe">{matches ? 'wide' : 'narrow'}</span>;
}

function setInnerWidth(width: number) {
  Object.defineProperty(window, 'innerWidth', {
    writable: true,
    configurable: true,
    value: width,
  });
  act(() => {
    window.dispatchEvent(new Event('resize'));
  });
}

describe('useMinWidth', () => {
  it('tracks the viewport against the min width and reacts to resize', () => {
    setInnerWidth(390);
    render(<Probe minWidth={1024} />);
    expect(screen.getByTestId('probe').textContent).toBe('narrow');

    setInnerWidth(1280);
    expect(screen.getByTestId('probe').textContent).toBe('wide');

    setInnerWidth(640);
    expect(screen.getByTestId('probe').textContent).toBe('narrow');
  });

  it('reads the current viewport on first render', () => {
    setInnerWidth(1440);
    render(<Probe minWidth={1024} />);
    expect(screen.getByTestId('probe').textContent).toBe('wide');
  });
});
