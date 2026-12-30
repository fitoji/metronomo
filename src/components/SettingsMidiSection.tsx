import { Activity, History, Waves } from 'lucide-react';
import {
  SettingsField,
  SettingsSection,
  SettingsSlider,
  settingsIconClass,
} from '@/components/SettingsPrimitives';

export const REPLAY_SECONDS_MIN = 15;
export const REPLAY_SECONDS_MAX = 600;
export const REPLAY_SECONDS_STEP = 15;
export const DEFAULT_REPLAY_SECONDS = 60;

export const CV_THRESHOLD_MIN = 5;
export const CV_THRESHOLD_MAX = 40;
export const DEFAULT_CV_THRESHOLD_PCT = 20;

export const LEGATO_TARGET_MIN_MS = -200;
export const LEGATO_TARGET_MAX_MS = 100;
export const LEGATO_TARGET_STEP_MS = 10;
export const DEFAULT_LEGATO_TARGET_MS = 0;

export interface SettingsMidiSectionProps {
  replaySeconds?: number;
  onChangeReplaySeconds?: (seconds: number) => void;
  cvThresholdPct?: number;
  onChangeCvThresholdPct?: (pct: number) => void;
  legatoTargetMs?: number;
  onChangeLegatoTargetMs?: (ms: number) => void;
}

export function SettingsMidiSection({
  replaySeconds = DEFAULT_REPLAY_SECONDS,
  onChangeReplaySeconds,
  cvThresholdPct = DEFAULT_CV_THRESHOLD_PCT,
  onChangeCvThresholdPct,
  legatoTargetMs = DEFAULT_LEGATO_TARGET_MS,
  onChangeLegatoTargetMs,
}: SettingsMidiSectionProps) {
  if (!onChangeReplaySeconds && !onChangeCvThresholdPct && !onChangeLegatoTargetMs) {
    return null;
  }

  return (
    <SettingsSection title="MIDI y práctica">
      {onChangeReplaySeconds && (
        <SettingsField
          icon={<History className={settingsIconClass} aria-hidden="true" />}
          label="Duración del Replay"
          value={`${replaySeconds} s`}
          hint="Hasta 600 s (10 min) para escuchar temas completos en el FP-30X."
        >
          <SettingsSlider
            ariaLabel="Duración del Replay en segundos"
            min={REPLAY_SECONDS_MIN}
            max={REPLAY_SECONDS_MAX}
            step={REPLAY_SECONDS_STEP}
            value={replaySeconds}
            onChange={(val) =>
              onChangeReplaySeconds(
                Math.max(REPLAY_SECONDS_MIN, Math.min(REPLAY_SECONDS_MAX, Math.round(val)))
              )
            }
          />
        </SettingsField>
      )}

      {onChangeCvThresholdPct && (
        <SettingsField
          icon={<Activity className={settingsIconClass} aria-hidden="true" />}
          label="Umbral CV dinámica"
          value={`≤ ${cvThresholdPct}%`}
        >
          <SettingsSlider
            ariaLabel="Umbral CV de velocidad en porcentaje"
            min={CV_THRESHOLD_MIN}
            max={CV_THRESHOLD_MAX}
            step={1}
            value={cvThresholdPct}
            onChange={(val) =>
              onChangeCvThresholdPct(
                Math.max(CV_THRESHOLD_MIN, Math.min(CV_THRESHOLD_MAX, Math.round(val)))
              )
            }
          />
        </SettingsField>
      )}

      {onChangeLegatoTargetMs && (
        <SettingsField
          icon={<Waves className={settingsIconClass} aria-hidden="true" />}
          label="Objetivo de legato"
          value={`${legatoTargetMs > 0 ? `+${legatoTargetMs}` : legatoTargetMs} ms`}
          hint="Positivo = ligado (solapamiento); negativo = staccato (hueco)."
        >
          <SettingsSlider
            ariaLabel="Objetivo de legato en milisegundos"
            min={LEGATO_TARGET_MIN_MS}
            max={LEGATO_TARGET_MAX_MS}
            step={LEGATO_TARGET_STEP_MS}
            value={legatoTargetMs}
            onChange={(val) =>
              onChangeLegatoTargetMs(
                Math.max(
                  LEGATO_TARGET_MIN_MS,
                  Math.min(LEGATO_TARGET_MAX_MS, Math.round(val))
                )
              )
            }
          />
        </SettingsField>
      )}
    </SettingsSection>
  );
}
