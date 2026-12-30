import type { ReactNode } from 'react';
import BorderGlow from '@/components/BorderGlow';
import { cn } from '@/lib/utils';

interface CardSurfaceProps {
  borderGlowEnabled?: boolean;
  borderRadius?: number;
  glowRadius?: number;
  glowIntensity?: number;
  animated?: boolean;
  backgroundColor?: string;
  className?: string;
  children: ReactNode;
}

export function CardSurface({
  borderGlowEnabled = true,
  borderRadius = 24,
  glowRadius = 36,
  glowIntensity = 0.95,
  animated = false,
  backgroundColor = '#191613',
  className,
  children,
}: CardSurfaceProps) {
  if (!borderGlowEnabled) {
    return (
      <div
        style={{ borderRadius, backgroundColor }}
        className={cn(
          'border border-stone-800/80 shadow-lg shadow-black/40',
          className
        )}
      >
        {children}
      </div>
    );
  }

  return (
    <BorderGlow
      edgeSensitivity={25}
      glowColor="40 90 68"
      backgroundColor={backgroundColor}
      borderRadius={borderRadius}
      glowRadius={glowRadius}
      glowIntensity={glowIntensity}
      coneSpread={25}
      animated={animated}
      colors={['#fbbf24', '#f59e0b', '#fde68a']}
      className={className}
    >
      {children}
    </BorderGlow>
  );
}
