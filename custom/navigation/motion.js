/**
 * Whether the menu animates: only where the system allows motion. Without matchMedia,
 * as in tests, it opens and closes at once.
 * @param {{matchMedia?: (query: string) => {matches: boolean}}} [win]
 */
export function menuMotion(win = globalThis.window) {
  if (typeof win?.matchMedia !== 'function') return false;
  return !win.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
