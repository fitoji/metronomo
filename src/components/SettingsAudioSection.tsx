import { Toggle, ToggleGroup } from '@ui-sdk/react/toggle';
import { Bell, Music, Volume2 } from 'lucide-react';
import {
  SettingsField,
  SettingsSection,
  SettingsSlider,
  SettingsSwitchRow,
  settingsIconClass,
  settingsTileClass,
} from '@/components/SettingsPrimitives';
import { METRONOME_SOUNDS, type MetronomeSound } from '@/lib/metronomeAudio';

interface SettingsAudioSectionProps {
  metronomeSound: MetronomeSound;
  metronomeVolume: number;
  pomodoroSoundEnabled: boolean;
  onChangeMetronomeSound?: (sound: MetronomeSound) => void;
  onChangeMetronomeVolume?: (volume: number) => void;
  onTogglePomodoroSound?: (enabled: boolean) => void;
}

export function SettingsAudioSection({
  metronomeSound,
  metronomeVolume,
  pomodoroSoundEnabled,
  onChangeMetronomeSound,
  onChangeMetronomeVolume,
  onTogglePomodoroSound,
}: SettingsAudioSectionProps) {
  if (!onChangeMetronomeSound && !onChangeMetronomeVolume && !onTogglePomodoroSound) {
    return null;
  }

  return (
    <SettingsSection title="Audio">
      {onChangeMetronomeSound && (
        <SettingsField
          icon={<Music className={settingsIconClass} aria-hidden="true" />}
          label="Timbre del metrónomo"
        >
          <ToggleGroup
            aria-label="Timbre del metrónomo"
            value={[metronomeSound]}
            onValueChange={(values) => {
              const next = values[0] as MetronomeSound | undefined;
              if (next) onChangeMetronomeSound(next);
            }}
            deselectable={false}
            className="grid grid-cols-3 gap-1.5"
          >
            {METRONOME_SOUNDS.map((item) => (
              <Toggle key={item.id} value={item.id} className={settingsTileClass}>
                {item.label}
              </Toggle>
            ))}
          </ToggleGroup>
        </SettingsField>
      )}

      {onChangeMetronomeVolume && (
        <SettingsField
          icon={<Volume2 className={settingsIconClass} aria-hidden="true" />}
          label="Volumen del metrónomo"
          value={
            <span data-testid="metronome-volume-value">
              {Math.round(metronomeVolume * 100)}%
            </span>
          }
        >
          <SettingsSlider
            ariaLabel="Volumen del metrónomo"
            min={0}
            max={100}
            step={5}
            value={Math.round(metronomeVolume * 100)}
            onChange={(pct) => onChangeMetronomeVolume(Math.min(1, Math.max(0, pct / 100)))}
          />
        </SettingsField>
      )}

      {onTogglePomodoroSound && (
        <SettingsSwitchRow
          icon={<Bell className={settingsIconClass} aria-hidden="true" />}
          label="Sonido al finalizar pomodoro"
          description="Tono suave al completar el bloque"
          ariaLabel="Sonido al finalizar pomodoro"
          checked={pomodoroSoundEnabled}
          onCheckedChange={(checked) => onTogglePomodoroSound(checked)}
        />
      )}
    </SettingsSection>
  );
}
