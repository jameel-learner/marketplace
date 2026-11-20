/** U4 motion helpers. Every effect is skipped when the user prefers reduced motion. */
import { useEffect, useRef, useState, type MouseEvent } from 'react';

export const prefersReducedMotion = () =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Counts from 0 up to `target` with an ease-out curve once it is known. */
export function useCountUp(target: number | undefined, durationMs = 1100): number {
  const [value, setValue] = useState(0);
  const raf = useRef(0);
  useEffect(() => {
    if (target === undefined) return;
    if (prefersReducedMotion()) return setValue(target);
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / durationMs);
      setValue(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [target, durationMs]);
  return value;
}

/** Spotlight that follows the cursor on `.card-interactive` elements. */
export function trackSpotlight(e: MouseEvent<HTMLElement>) {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`);
  e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`);
}

/** Inline style for a staggered entrance (index × step ms). */
export const stagger = (i: number, step = 50) => ({ animationDelay: `${Math.min(i, 12) * step}ms` });
