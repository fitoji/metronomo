import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MidiCalibrationControls } from '@/components/MidiCalibrationControls';
import { useMidiLatencyCalibration, type MidiLatencyCalibrationState } from '@/hooks/useMidiLatencyCalibration';

function makeCalibrationState(
  overrides: Partial<MidiLatencyCalibrationState> = {}
): MidiLatencyCalibrationState {
  return {
    mode: 'acoustic',
    status: 'idle',
    micDetected: false,
    isCalibrating: false,
    statusText: null,
    currentPing: 0,
    totalMeasurePings: 3,
    capturedCount: 0,
    pulseActive: false,
    lastLiveDeltaMs: null,
    resultOffsetMs: null,
    resultSpreadMs: null,
    resultDetail: null,
    errorMessage: null,
    startAcousticCalibration: vi.fn(),
    startTapCalibration: vi.fn(),
    cancelCalibration: vi.fn(),
    clearFeedback: vi.fn(),
    ...overrides,
  };
}

function LiveCalibrationHarness() {
  const calibration = useMidiLatencyCalibration({
    hasActiveMidiInput: false,
    onApplyOffset: vi.fn(),
  });
  return (
    <MidiCalibrationControls
      calibrationOffsetMs={0}
      onChangeCalibrationOffset={vi.fn()}
      calibration={calibration}
    />
  );
}

describe('MidiCalibrationControls', () => {
  it('renders microphone icon green when detected and red when not detected', () => {
    const { rerender } = render(
      <MidiCalibrationControls
        calibrationOffsetMs={0}
        onChangeCalibrationOffset={vi.fn()}
        calibration={makeCalibrationState({ micDetected: true })}
      />
    );

    const greenIndicator = screen.getByTestId('mic-status-indicator');
    expect(greenIndicator.getAttribute('aria-label')).toBe('Micrófono detectado');
    expect(greenIndicator.className).toContain('text-emerald-400');

    rerender(
      <MidiCalibrationControls
        calibrationOffsetMs={0}
        onChangeCalibrationOffset={vi.fn()}
        calibration={makeCalibrationState({ micDetected: false })}
      />
    );

    const redIndicator = screen.getByTestId('mic-status-indicator');
    expect(redIndicator.getAttribute('aria-label')).toBe('No se detecta micrófono');
    expect(redIndicator.className).toContain('text-rose-400');
  });

  it('warns that no microphone is detected when clicking Auto-sync without a mic', () => {
    render(<LiveCalibrationHarness />);

    const indicator = screen.getByTestId('mic-status-indicator');
    expect(indicator.className).toContain('text-rose-400');

    fireEvent.click(
      screen.getByRole('button', {
        name: /Auto-sincronizar automáticamente/i,
      })
    );

    const alert = screen.getByRole('alert');
    expect(alert.textContent).toMatch(/No se detecta micrófono/i);
  });
});
