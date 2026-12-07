/**
 * The compass menu drawn as a folded sheet of chart paper: a torn top edge, and one fold
 * across the middle that opens as the sheet rises (photo-atlas.css, "Menu a carta").
 */

/** How long the sheet takes to fold back and go down, in ms: the menu closes after it. */
export const MENU_CLOSE_MS = 620;

/**
 * A torn top edge, as a clip-path: a slow wave for the way the paper was pulled, fine
 * jitter, and a few fibre bites. The same seed always gives the same edge.
 * @param {number} seed - A positive integer.
 * @returns {string}
 */
export function tornEdge(seed) {
  let state = seed;
  const rand = () => ((state = (state * 16807) % 2147483647) - 1) / 2147483646;
  const p1 = rand() * 6;
  const p2 = rand() * 6;
  const p3 = rand() * 6;
  const points = [];
  const steps = 90;
  for (let i = 0; i <= steps; i += 1) {
    const x = (i / steps) * 100;
    let y =
      9 + 3.2 * Math.sin(x * 0.055 + p1) + 1.8 * Math.sin(x * 0.17 + p2) + 0.9 * Math.sin(x * 0.53 + p3);
    y += (rand() - 0.5) * 1.6;
    if (rand() < 0.07) y += 1.5 + rand() * 2.5;
    points.push(`${x.toFixed(2)}% ${Math.max(0.5, y).toFixed(2)}px`);
  }
  return `polygon(${points.join(', ')}, 100% 100%, 0% 100%)`;
}

/** The edge Davide chose from the drafts (06/12/2026). */
export const MENU_EDGE = tornEdge(48271);

/**
 * Folds the sheet after the piece at `lastFlap`: that piece and those above it turn
 * together around the crease, each with its own transform origin on the same line.
 * The first piece below gets the crease's shadow; the rest stay flat.
 * @param {HTMLElement[]} pieces - The sheet's pieces, top to bottom, touching each other,
 *   all with the same offsetParent (the dialog).
 * @param {number} lastFlap - Index of the last piece above the crease.
 */
export function foldAt(pieces, lastFlap) {
  // Layout positions (offsetTop), not on-screen boxes: those move and squash while the
  // sheet rises and unfolds, and every piece must turn around the very same line.
  const last = pieces[lastFlap];
  if (!last) return;
  const crease = last.offsetTop + last.offsetHeight;
  pieces.forEach((piece, index) => {
    if (index <= lastFlap) {
      piece.dataset.fold = 'flap';
      piece.style.setProperty('--fold-origin', `${crease - piece.offsetTop}px`);
    } else {
      piece.dataset.fold = index === lastFlap + 1 ? 'crease' : 'base';
    }
  });
}

/**
 * Where to fold the sheet: after the piece whose bottom is closest to the middle of the
 * sheet, always leaving at least one piece under the crease.
 * @param {HTMLElement[]} pieces - The sheet's pieces, top to bottom (layout positions).
 * @returns {number} Index of the last piece above the crease, -1 with fewer than two pieces.
 */
export function middleCrease(pieces) {
  if (pieces.length < 2) return -1;
  const top = pieces[0].offsetTop;
  const last = pieces.at(-1);
  const middle = (top + last.offsetTop + last.offsetHeight) / 2;
  let best = 0;
  for (let index = 1; index < pieces.length - 1; index += 1) {
    const distance = piece => Math.abs(piece.offsetTop + piece.offsetHeight - middle);
    if (distance(pieces[index]) < distance(pieces[best])) best = index;
  }
  return best;
}

/**
 * Whether the menu animates: only where the system allows motion. Without matchMedia,
 * as in tests, it opens and closes at once.
 * @param {{matchMedia?: (query: string) => {matches: boolean}}} [win]
 */
export function menuMotion(win = globalThis.window) {
  if (typeof win?.matchMedia !== 'function') return false;
  return !win.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
