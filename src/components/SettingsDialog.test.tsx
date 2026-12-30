import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { SettingsDialog } from '@/components/SettingsDialog';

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
});
