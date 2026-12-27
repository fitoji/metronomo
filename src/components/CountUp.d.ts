import type { CSSProperties, JSX } from 'react';

export type CountUpProps = {
  to: number;
  from?: number;
  direction?: 'up' | 'down';
  delay?: number;
  duration?: number;
  className?: string;
  style?: CSSProperties;
  startWhen?: boolean;
  separator?: string;
  prefix?: string;
  suffix?: string;
  /** Zero-pad the integer part to at least this many digits. */
  pad?: number;
  mode?: 'count' | 'roll';
  easing?: 'easeOut' | 'linear' | 'expo' | 'spring';
  decimals?: number;
  format?: 'standard' | 'compact';
  trigger?: 'view' | 'load';
  replayOnHover?: boolean;
  onStart?: () => void;
  onEnd?: () => void;
};

export default function CountUp(props: CountUpProps): JSX.Element;
