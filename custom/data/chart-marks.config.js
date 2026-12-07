/**
 * Signs drawn on the photography chart, at real places [longitude, latitude]: they make
 * the drawing read as a nautical chart. Decoration only: no light characteristics, no
 * soundings of their own — not for navigation.
 */
export const chartMarks = Object.freeze([
  // The lighthouse on the Colle dei Cappuccini, Ancona.
  Object.freeze({ kind: 'lighthouse', at: Object.freeze([13.512, 43.624]) }),
  // An anchorage off the beach of Porto Recanati.
  Object.freeze({ kind: 'anchorage', at: Object.freeze([13.71, 43.42]) }),
  // Rocks off the outer islands of Croatia, inside what a phone shows.
  Object.freeze({ kind: 'rock', at: Object.freeze([14.93, 43.66]) }),
  Object.freeze({ kind: 'rock', at: Object.freeze([14.86, 43.97]) }),
  Object.freeze({ kind: 'rock', at: Object.freeze([14.96, 43.81]) }),
  // A wreck in open sea, halfway across.
  Object.freeze({ kind: 'wreck', at: Object.freeze([14.25, 43.58]) }),
]);
