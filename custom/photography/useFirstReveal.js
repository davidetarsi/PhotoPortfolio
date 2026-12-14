import { useEffect, useState } from 'react';

/** Longest wait before the chart shows, in ms from the start of the navigation. */
// 3 s: on a phone network the albums and the fonts need more than 1 s, and a chart shown
// before them came in by pieces (Davide, 14/12/2026).
export const FIRST_REVEAL_CAP_MS = 3000;

const sinceNavigationStart = () => performance.now();

/**
 * The first time of the page's loading: whether the chart may show. True once the page is
 * ready, or once the cap has passed even if it is not, so a slow network never leaves the
 * page blank for long; it never goes back to false.
 * @param {boolean} ready - Map, words, fonts and print sizes are in.
 * @param {{capMs?: number, now?: () => number}} [options] - `now`: ms since the navigation started.
 * @returns {boolean}
 */
export function useFirstReveal(ready, { capMs = FIRST_REVEAL_CAP_MS, now = sinceNavigationStart } = {}) {
  const [revealed, setRevealed] = useState(() => ready || now() >= capMs);
  if (ready && !revealed) setRevealed(true);
  useEffect(() => {
    if (revealed) return undefined;
    const timer = setTimeout(() => setRevealed(true), Math.max(0, capMs - now()));
    return () => clearTimeout(timer);
  }, [revealed, capMs, now]);
  return revealed || ready;
}
