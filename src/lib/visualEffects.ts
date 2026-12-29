export type ParticlesMode = 'normal' | 'reduced' | 'off';
export type AppTheme = 'studio' | 'jazz';

export const PARTICLES_MODE_STORAGE_KEY = 'metronomo:particles-mode:v1';
export const BORDER_GLOW_STORAGE_KEY = 'metronomo:border-glow:v1';
export const APP_THEME_STORAGE_KEY = 'metronomo:theme:v1';
export const FONT_SCALE_STORAGE_KEY = 'metronomo:font-scale:v1';
export const DEFAULT_FONT_SCALE = 100;
export const MIN_FONT_SCALE = 85;
export const MAX_FONT_SCALE = 125;

export function clampFontScale(value: number): number {
  const safe = Number.isFinite(value) ? value : DEFAULT_FONT_SCALE;
  return Math.round(Math.min(Math.max(MIN_FONT_SCALE, safe), MAX_FONT_SCALE));
}

export function readStoredFontScale(): number {
  try {
    const raw = window.localStorage.getItem(FONT_SCALE_STORAGE_KEY);
    if (raw === null) return DEFAULT_FONT_SCALE;
    return clampFontScale(Number(raw));
  } catch {
    return DEFAULT_FONT_SCALE;
  }
}

export function writeStoredFontScale(scale: number): void {
  try {
    window.localStorage.setItem(FONT_SCALE_STORAGE_KEY, String(clampFontScale(scale)));
  } catch {
    // Ignore storage failures in restricted contexts.
  }
}

export function applyFontScale(scale: number): void {
  if (typeof document === 'undefined') return;
  const clamped = clampFontScale(scale);
  if (clamped === DEFAULT_FONT_SCALE) {
    document.documentElement.style.fontSize = '';
  } else {
    document.documentElement.style.fontSize = `${clamped}%`;
  }
}

export const THEME_OPTIONS: readonly { id: AppTheme; label: string; hint: string }[] = [
  { id: 'studio', label: 'Estudio', hint: 'Warm Obsidian y Stage Gold' },
  { id: 'jazz', label: 'Jazz', hint: 'Estilo Real Book manuscrito' },
];

export function readStoredAppTheme(): AppTheme {
  try {
    return window.localStorage.getItem(APP_THEME_STORAGE_KEY) === 'jazz' ? 'jazz' : 'studio';
  } catch {
    return 'studio';
  }
}

export function writeStoredAppTheme(theme: AppTheme): void {
  try {
    window.localStorage.setItem(APP_THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage failures in restricted contexts.
  }
}

export function applyAppTheme(theme: AppTheme): void {
  if (typeof document === 'undefined') return;
  if (theme === 'jazz') {
    document.documentElement.dataset.theme = 'jazz';
  } else {
    delete document.documentElement.dataset.theme;
  }
}

export const PARTICLES_MODE_OPTIONS: readonly { id: ParticlesMode; label: string }[] = [
  { id: 'normal', label: 'Normal' },
  { id: 'reduced', label: 'Reducidas' },
  { id: 'off', label: 'Apagadas' },
];

export function readStoredParticlesMode(): ParticlesMode {
  try {
    const raw = window.localStorage.getItem(PARTICLES_MODE_STORAGE_KEY);
    if (raw === 'normal' || raw === 'reduced' || raw === 'off') {
      return raw;
    }
    return 'normal';
  } catch {
    return 'normal';
  }
}

export function writeStoredParticlesMode(mode: ParticlesMode): void {
  try {
    window.localStorage.setItem(PARTICLES_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore storage failures in restricted contexts.
  }
}

export function readStoredBorderGlow(): boolean {
  try {
    return window.localStorage.getItem(BORDER_GLOW_STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

export function writeStoredBorderGlow(enabled: boolean): void {
  try {
    window.localStorage.setItem(BORDER_GLOW_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage failures in restricted contexts.
  }
}

export function getParticleCount(
  mode: ParticlesMode,
  isDesktop: boolean,
  shouldReduceMotion: boolean
): number {
  if (shouldReduceMotion || mode === 'off') return 0;
  if (mode === 'reduced') return isDesktop ? 3500 : 1500;
  return isDesktop ? 16500 : 6000;
}
