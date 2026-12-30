import { Toggle, ToggleGroup } from '@ui-sdk/react/toggle';
import { LayoutGrid, Palette, Sparkles, Sun, Type } from 'lucide-react';
import {
  SettingsField,
  SettingsSection,
  SettingsSlider,
  SettingsSwitchRow,
  settingsIconClass,
  settingsTileClass,
} from '@/components/SettingsPrimitives';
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
    <SettingsSection title="Apariencia">
      {onChangeFontScale && (
        <SettingsField
          icon={<Type className={settingsIconClass} aria-hidden="true" />}
          label="Tamaño de fuente"
          value={<span data-testid="font-scale-value">{fontScale}%</span>}
        >
          <SettingsSlider
            ariaLabel="Tamaño de fuente en porcentaje"
            min={MIN_FONT_SCALE}
            max={MAX_FONT_SCALE}
            step={5}
            value={fontScale}
            onChange={(val) => onChangeFontScale(val)}
          />
        </SettingsField>
      )}

      {onChangeAppTheme && (
        <SettingsField
          icon={<Palette className={settingsIconClass} aria-hidden="true" />}
          label="Tema"
        >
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
                className={cn(settingsTileClass, 'flex-col items-start justify-center gap-0.5 text-left')}
              >
                <span className="block text-xs font-semibold">{item.label}</span>
                <span className="block text-[10px] font-normal text-stone-400 group-data-[pressed]:text-amber-200/70">
                  {item.hint}
                </span>
              </Toggle>
            ))}
          </ToggleGroup>
        </SettingsField>
      )}

      {onChangeCardGap && (
        <SettingsField
          icon={<LayoutGrid className={settingsIconClass} aria-hidden="true" />}
          label="Separación mínima entre cards"
          value={<span data-testid="card-gap-value">{cardGap} px</span>}
        >
          <SettingsSlider
            ariaLabel="Separación mínima entre cards"
            min={MIN_CARD_GAP_PX}
            max={MAX_CARD_GAP_PX}
            step={2}
            value={cardGap}
            onChange={(val) => onChangeCardGap(val)}
          />
        </SettingsField>
      )}

      {onChangeParticlesMode && (
        <SettingsField
          icon={<Sparkles className={settingsIconClass} aria-hidden="true" />}
          label="Partículas de fondo"
        >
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
              <Toggle key={item.id} value={item.id} className={settingsTileClass}>
                {item.label}
              </Toggle>
            ))}
          </ToggleGroup>
        </SettingsField>
      )}

      {onToggleBorderGlow && (
        <SettingsSwitchRow
          icon={<Sun className={settingsIconClass} aria-hidden="true" />}
          label="Resplandor de bordes"
          description="Borde luminoso reactivo en tarjetas"
          ariaLabel="Resplandor de bordes"
          checked={borderGlowEnabled}
          onCheckedChange={(checked) => onToggleBorderGlow(checked)}
        />
      )}
    </SettingsSection>
  );
}
