export type ParticlesMode = 'normal' | 'reduced' | 'off';

export const PARTICLES_MODE_STORAGE_KEY = 'metronomo:particles-mode:v1';
export const BORDER_GLOW_STORAGE_KEY = 'metronomo:border-glow:v1';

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
