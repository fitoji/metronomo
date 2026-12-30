import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsDialog } from '@/components/SettingsDialog';
import * as platform from '@/platform';

vi.mock('@/platform', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform')>();
  return {
    ...actual,
    getLocalDataDir: vi.fn().mockResolvedValue(null),
    openLocalDataDir: vi.fn().mockResolvedValue(undefined),
  };
});

beforeEach(() => {
  vi.mocked(platform.getLocalDataDir).mockResolvedValue(null);
  vi.mocked(platform.openLocalDataDir).mockClear();
});

function setInnerWidth(width: number) {
  Object.defineProperty(window, 'innerWidth', {
    writable: true,
    configurable: true,
    value: width,
  });
}

function renderDialog() {
  return render(
    <SettingsDialog
      activeUser="Invitado"
      users={['Invitado']}
      onSelectUser={() => {}}
      onChangeMetronomeSound={() => {}}
      onChangeMetronomeVolume={() => {}}
      onTogglePomodoroSound={() => {}}
      onChangeAppTheme={() => {}}
      onChangeFontScale={() => {}}
      onChangeCardGap={() => {}}
      onChangeParticlesMode={() => {}}
      onToggleBorderGlow={() => {}}
      onChangeReplaySeconds={() => {}}
      onChangeCvThresholdPct={() => {}}
      onChangeLegatoTargetMs={() => {}}
      onExportDb={async () => {}}
      onImportDb={async () => 0}
    />
  );
}

function readColumns(container: HTMLElement): string[][] {
  const grid = container.querySelector('form > div');
  if (!grid) throw new Error('Settings grid not found');
  return Array.from(grid.children).map((column) =>
    Array.from(column.querySelectorAll('h3')).map((heading) => heading.textContent ?? '')
  );
}

describe('SettingsDialog column layout', () => {
  it('packs sections into three balanced columns on wide viewports', async () => {
    setInnerWidth(1280);
    const user = userEvent.setup();
    const { container } = renderDialog();

    await user.click(screen.getByRole('button', { name: 'Configuración' }));

    expect(readColumns(container)).toEqual([
      ['Perfil', 'Audio'],
      ['Datos y respaldo', 'MIDI y práctica'],
      ['Apariencia'],
    ]);
  });

  it('keeps logical reading order in two columns on medium viewports', async () => {
    setInnerWidth(760);
    const user = userEvent.setup();
    const { container } = renderDialog();

    await user.click(screen.getByRole('button', { name: 'Configuración' }));

    expect(readColumns(container)).toEqual([
      ['Perfil', 'Datos y respaldo', 'Audio'],
      ['Apariencia', 'MIDI y práctica'],
    ]);
  });

  it('shows local data directory and opens it when requested', async () => {
    setInnerWidth(1280);
    vi.mocked(platform.getLocalDataDir).mockResolvedValue('/Users/fito/Documents/MetronomoFito');
    const user = userEvent.setup();
    renderDialog();

    await user.click(screen.getByRole('button', { name: 'Configuración' }));

    expect((await screen.findByTestId('data-dir-path')).textContent).toBe(
      '/Users/fito/Documents/MetronomoFito'
    );

    await user.click(screen.getByRole('button', { name: 'Abrir carpeta de datos' }));
    expect(platform.openLocalDataDir).toHaveBeenCalledTimes(1);
  });
});
