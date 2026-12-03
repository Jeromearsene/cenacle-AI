import { useEffect, useRef, useState } from 'preact/hooks';

/** Whether `value` changed less than `ms` ago. It lets a style transition run for that one change
 * only: any other update of the same style, like a cell that is being resized, must apply at once.
 * The component renders once more when the time is up, so what it draws from this never stays
 * stale. */
export function useRecentChange(value: unknown, ms: number): boolean {
  const seen = useRef(value);
  const changedAt = useRef(Number.NEGATIVE_INFINITY);
  const [, rerender] = useState(0);
  if (seen.current !== value) {
    seen.current = value;
    changedAt.current = performance.now();
  }
  useEffect(() => {
    const timer = setTimeout(() => rerender((n) => n + 1), ms + 16);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return performance.now() - changedAt.current < ms;
}
