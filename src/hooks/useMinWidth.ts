import { useEffect, useState } from 'react';

function readMinWidth(minWidth: number): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth >= minWidth;
}

export function useMinWidth(minWidth: number): boolean {
  const [matches, setMatches] = useState(() => readMinWidth(minWidth));

  useEffect(() => {
    const handleResize = () => setMatches(readMinWidth(minWidth));
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [minWidth]);

  return matches;
}
