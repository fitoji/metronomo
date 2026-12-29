import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from '@ui-sdk/react/slider';
import { Switch, SwitchThumb } from '@ui-sdk/react/switch';
import { Toggle, ToggleGroup } from '@ui-sdk/react/toggle';
import { LayoutGrid, Palette, Sparkles, Type } from 'lucide-react';
import { MAX_CARD_GAP_PX, MIN_CARD_GAP_PX } from '@/lib/layout';
import {
  MAX_FONT_SCALE,
  MIN_FONT_SCALE,
  PARTICLES_MODE_OPTIONS,
  THEME_OPTIONS,
  type AppTheme,
  type ParticlesMode,
} from '@/lib/visualEffects';
import { cn } from '@/lib/utils';

interface SettingsAppearanceSectionProps {
  cardGap: number;
  particlesMode: ParticlesMode;
  borderGlowEnabled: boolean;
  appTheme: AppTheme;
  fontScale: number;
  onChangeCardGap?: (gap: number) => void;
  onChangeParticlesMode?: (mode: ParticlesMode) => void;
  onToggleBorderGlow?: (enabled: boolean) => void;
  onChangeAppTheme?: (theme: AppTheme) => void;
  onChangeFontScale?: (scale: number) => void;
}

export function SettingsAppearanceSection({
  cardGap,
  particlesMode,
  borderGlowEnabled,
  appTheme,
  fontScale,
  onChangeCardGap,
  onChangeParticlesMode,
  onToggleBorderGlow,
  onChangeAppTheme,
  onChangeFontScale,
}: SettingsAppearanceSectionProps) {
  if (
    !onChangeAppTheme &&
    !onChangeFontScale &&
    !onChangeCardGap &&
    !onChangeParticlesMode &&
    !onToggleBorderGlow
  ) {
    return null;
  }

  return (
    <div className="space-y-4 border-t border-stone-800/80 pt-4">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-300/80">
        Apariencia
      </p>

      {onChangeFontScale && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Type className="h-4 w-4 text-amber-300" aria-hidden="true" />
              <p className="text-xs font-medium text-stone-200">Tamaño de fuente</p>
            </div>
            <span
              data-testid="font-scale-value"
              className="text-xs font-semibold tabular-nums text-amber-300"
            >
              {fontScale}%
            </span>
          </div>
          <Slider
            min={MIN_FONT_SCALE}
            max={MAX_FONT_SCALE}
            step={5}
            value={fontScale}
            onValueChange={(next) => {
              const val = Array.isArray(next) ? next[0] : next;
              onChangeFontScale(val);
            }}
          >
            <SliderControl className="relative flex h-7 w-full touch-none items-center select-none">
              <SliderTrack className="relative h-2 w-full rounded-full bg-stone-800">
                <SliderIndicator className="h-full rounded-full bg-amber-400" />
                <SliderThumb
                  aria-label="Tamaño de fuente en porcentaje"
                  className="block h-5 w-5 -translate-x-1/2 rounded-full border-2 border-amber-300 bg-stone-950 shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                />
              </SliderTrack>
            </SliderControl>
          </Slider>
        </div>
      )}

      {onChangeAppTheme && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-amber-300" aria-hidden="true" />
            <p className="text-xs font-medium text-stone-200">Tema</p>
          </div>
          <ToggleGroup
            aria-label="Tema visual de la aplicación"
            value={[appTheme]}
            onValueChange={(values) => {
              const next = values[0] as AppTheme | undefined;
              if (next === 'studio' || next === 'jazz') {
                onChangeAppTheme(next);
              }
            }}
            deselectable={false}
            className="grid grid-cols-2 gap-1.5"
          >
            {THEME_OPTIONS.map((item) => (
              <Toggle
                key={item.id}
                value={item.id}
                className={cn(
                  'rounded-xl border px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60',
                  'border-stone-800 bg-stone-900/60 text-stone-300 hover:border-amber-400/30 hover:text-stone-100',
                  'data-[pressed]:border-amber-400/50 data-[pressed]:bg-amber-400/15 data-[pressed]:text-amber-200'
                )}
              >
                <span className="block text-xs font-semibold">{item.label}</span>
                <span className="block text-[10px] text-stone-400">{item.hint}</span>
              </Toggle>
            ))}
          </ToggleGroup>
        </div>
      )}

      {onChangeCardGap && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <LayoutGrid className="h-4 w-4 text-amber-300" aria-hidden="true" />
              <p className="text-xs font-medium text-stone-200">
                Separación mínima entre cards
              </p>
            </div>
            <span
              data-testid="card-gap-value"
              className="text-xs font-semibold tabular-nums text-amber-300"
            >
              {cardGap} px
            </span>
          </div>
          <Slider
            min={MIN_CARD_GAP_PX}
            max={MAX_CARD_GAP_PX}
            step={2}
            value={cardGap}
            onValueChange={(next) => {
              const val = Array.isArray(next) ? next[0] : next;
              onChangeCardGap(val);
            }}
          >
            <SliderControl className="relative flex h-7 w-full touch-none items-center select-none">
              <SliderTrack className="relative h-2 w-full rounded-full bg-stone-800">
                <SliderIndicator className="h-full rounded-full bg-amber-400" />
                <SliderThumb
                  aria-label="Separación mínima entre cards"
                  className="block h-5 w-5 -translate-x-1/2 rounded-full border-2 border-amber-300 bg-stone-950 shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                />
              </SliderTrack>
            </SliderControl>
          </Slider>
        </div>
      )}

      {onChangeParticlesMode && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-300" aria-hidden="true" />
            <p className="text-xs font-medium text-stone-200">Partículas de fondo</p>
          </div>
          <ToggleGroup
            aria-label="Densidad de partículas de fondo"
            value={[particlesMode]}
            onValueChange={(values) => {
              const next = values[0] as ParticlesMode | undefined;
              if (next) onChangeParticlesMode(next);
            }}
            deselectable={false}
            className="grid grid-cols-3 gap-1.5"
          >
            {PARTICLES_MODE_OPTIONS.map((item) => (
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

      {onToggleBorderGlow && (
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-stone-200">
              Resplandor de bordes
            </p>
            <p className="text-[11px] text-stone-400">
              Borde luminoso reactivo en tarjetas
            </p>
          </div>
          <Switch
            aria-label="Resplandor de bordes"
            checked={borderGlowEnabled}
            onCheckedChange={(checked) => onToggleBorderGlow(checked)}
            className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-stone-700 bg-stone-800 p-0.5 transition-colors data-[checked]:border-amber-400/50 data-[checked]:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
          >
            <SwitchThumb className="block h-4.5 w-4.5 rounded-full bg-stone-200 shadow transition-transform data-[checked]:translate-x-5 data-[checked]:bg-stone-950" />
          </Switch>
        </div>
      )}
    </div>
  );
}
