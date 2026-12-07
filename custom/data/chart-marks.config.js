/**
 * Signs drawn on the photography chart's open sea, placed with [longitude, latitude] on its
 * frame: they make the drawing read as a nautical chart. Only signs that belong to open sea
 * (no lighthouse, no anchorage: there is no coast). Decoration only, not for navigation.
 */
export const chartMarks = Object.freeze([
  // Rocks, inside what a phone shows.
  Object.freeze({ kind: 'rock', at: Object.freeze([14.93, 43.66]) }),
  Object.freeze({ kind: 'rock', at: Object.freeze([14.86, 43.97]) }),
  Object.freeze({ kind: 'rock', at: Object.freeze([14.96, 43.81]) }),
  // A wreck, halfway across.
  Object.freeze({ kind: 'wreck', at: Object.freeze([14.25, 43.58]) }),
]);
