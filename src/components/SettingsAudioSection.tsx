import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from '@ui-sdk/react/slider';
import { Switch, SwitchThumb } from '@ui-sdk/react/switch';
import { Toggle, ToggleGroup } from '@ui-sdk/react/toggle';
import { Bell, Music, Volume2 } from 'lucide-react';
import { METRONOME_SOUNDS, type MetronomeSound } from '@/lib/metronomeAudio';
import { cn } from '@/lib/utils';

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
    <div className="space-y-4">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-300/80">
        Audio
      </p>

      {onChangeMetronomeSound && (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Music className="h-4 w-4 text-amber-300" aria-hidden="true" />
            <p className="text-xs font-medium text-stone-200">Timbre del metrónomo</p>
          </div>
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
              <Toggle
                key={item.id}
                value={item.id}
                className={cn(
                  'rounded-xl border px-2 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                  'border-stone-800 bg-stone-900/60 text-stone-300 hover:border-amber-400/30 hover:text-stone-100',
                  'data-[pressed]:border-amber-400/50 data-[pressed]:bg-amber-400/15 data-[pressed]:text-amber-200'
                )}
              >
                {item.label}
              </Toggle>
            ))}
          </ToggleGroup>
        </div>
      )}

      {onChangeMetronomeVolume && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Volume2 className="h-4 w-4 text-amber-300" aria-hidden="true" />
              <p className="text-xs font-medium text-stone-200">Volumen del metrónomo</p>
            </div>
            <span
              data-testid="metronome-volume-value"
              className="text-xs font-semibold tabular-nums text-amber-300"
            >
              {Math.round(metronomeVolume * 100)}%
            </span>
          </div>
          <Slider
            min={0}
            max={100}
            step={5}
            value={Math.round(metronomeVolume * 100)}
            onValueChange={(next) => {
              const pct = Array.isArray(next) ? next[0] : next;
              onChangeMetronomeVolume(Math.min(1, Math.max(0, pct / 100)));
            }}
          >
            <SliderControl className="relative flex h-7 w-full touch-none items-center select-none">
              <SliderTrack className="relative h-2 w-full rounded-full bg-stone-800">
                <SliderIndicator className="h-full rounded-full bg-amber-400" />
                <SliderThumb
                  aria-label="Volumen del metrónomo"
                  className="block h-5 w-5 -translate-x-1/2 rounded-full border-2 border-amber-300 bg-stone-950 shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                />
              </SliderTrack>
            </SliderControl>
          </Slider>
        </div>
      )}

      {onTogglePomodoroSound && (
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
            <div>
              <p className="text-xs font-medium text-stone-200">
                Sonido al finalizar pomodoro
              </p>
              <p className="text-[11px] text-stone-400">
                Tono suave al completar el bloque
              </p>
            </div>
          </div>
          <Switch
            aria-label="Sonido al finalizar pomodoro"
            checked={pomodoroSoundEnabled}
            onCheckedChange={(checked) => onTogglePomodoroSound(checked)}
            className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-stone-700 bg-stone-800 p-0.5 transition-colors data-[checked]:border-amber-400/50 data-[checked]:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
          >
            <SwitchThumb className="block h-4.5 w-4.5 rounded-full bg-stone-200 shadow transition-transform data-[checked]:translate-x-5 data-[checked]:bg-stone-950" />
          </Switch>
        </div>
      )}
    </div>
  );
}
