import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';

export interface MagnetSpring {
  stiffness?: number;
  damping?: number;
  mass?: number;
}

export interface MagnetProps extends Omit<HTMLAttributes<HTMLDivElement>, 'style'> {
  children: ReactNode;
  padding?: number;
  magnetStrength?: number;
  exclusive?: boolean;
  axis?: 'both' | 'x' | 'y';
  maxOffset?: number;
  tilt?: number;
  scale?: number;
  spring?: MagnetSpring;
  disabled?: boolean;
  onActiveChange?: (active: boolean) => void;
  wrapperClassName?: string;
  innerClassName?: string;
  style?: CSSProperties;
}

declare const Magnet: (props: MagnetProps) => ReactNode;

export default Magnet;
