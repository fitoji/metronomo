import { useCallback, useEffect, useState } from 'react';
import {
  applyAppTheme,
  applyFontScale,
  clampFontScale,
  readStoredAppTheme,
  readStoredBorderGlow,
  readStoredFontScale,
  readStoredParticlesMode,
  writeStoredAppTheme,
  writeStoredBorderGlow,
  writeStoredFontScale,
  writeStoredParticlesMode,
  type AppTheme,
  type ParticlesMode,
} from '@/lib/visualEffects';

export function useVisualEffects() {
  const [particlesMode, setParticlesMode] = useState<ParticlesMode>(readStoredParticlesMode);
  const [borderGlowEnabled, setBorderGlowEnabled] = useState<boolean>(readStoredBorderGlow);
  const [appTheme, setAppTheme] = useState<AppTheme>(readStoredAppTheme);
  const [fontScale, setFontScale] = useState<number>(readStoredFontScale);

  useEffect(() => {
    applyAppTheme(appTheme);
  }, [appTheme]);

  useEffect(() => {
    applyFontScale(fontScale);
  }, [fontScale]);

  const handleChangeFontScale = useCallback((scale: number) => {
    const clamped = clampFontScale(scale);
    setFontScale(clamped);
    writeStoredFontScale(clamped);
    applyFontScale(clamped);
  }, []);

  const handleChangeAppTheme = useCallback((theme: AppTheme) => {
    setAppTheme(theme);
    writeStoredAppTheme(theme);
    applyAppTheme(theme);
  }, []);

  const handleChangeParticlesMode = useCallback((mode: ParticlesMode) => {
    setParticlesMode(mode);
    writeStoredParticlesMode(mode);
  }, []);

  const handleToggleBorderGlow = useCallback((enabled: boolean) => {
    setBorderGlowEnabled(enabled);
    writeStoredBorderGlow(enabled);
  }, []);

  return {
    particlesMode,
    borderGlowEnabled,
    appTheme,
    fontScale,
    handleChangeParticlesMode,
    handleToggleBorderGlow,
    handleChangeAppTheme,
    handleChangeFontScale,
  };
}
