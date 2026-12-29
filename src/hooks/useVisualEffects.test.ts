import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { useVisualEffects } from '@/hooks/useVisualEffects';

describe('useVisualEffects', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.style.fontSize = '';
  });

  it('persists theme, font scale, particles mode, and border glow', () => {
    const { result } = renderHook(() => useVisualEffects());

    expect(result.current.appTheme).toBe('studio');
    expect(result.current.fontScale).toBe(100);
    expect(result.current.particlesMode).toBe('normal');
    expect(result.current.borderGlowEnabled).toBe(true);

    act(() => {
      result.current.handleChangeAppTheme('jazz');
      result.current.handleChangeFontScale(115);
      result.current.handleChangeParticlesMode('off');
      result.current.handleToggleBorderGlow(false);
    });

    expect(result.current.appTheme).toBe('jazz');
    expect(document.documentElement.getAttribute('data-theme')).toBe('jazz');
    expect(result.current.fontScale).toBe(115);
    expect(document.documentElement.style.fontSize).toBe('115%');
    expect(result.current.particlesMode).toBe('off');
    expect(result.current.borderGlowEnabled).toBe(false);
  });

  it('clamps font scale within valid bounds', () => {
    const { result } = renderHook(() => useVisualEffects());

    act(() => {
      result.current.handleChangeFontScale(200);
    });
    expect(result.current.fontScale).toBe(125);

    act(() => {
      result.current.handleChangeFontScale(50);
    });
    expect(result.current.fontScale).toBe(85);
  });
});
