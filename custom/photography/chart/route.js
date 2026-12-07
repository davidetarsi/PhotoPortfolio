/**
 * The marks drawn by hand over the chart: the red pencil route that joins the featured
 * albums, and the rhumb lines that leave the compass rose. Plain geometry, in the
 * coordinates of the chart stage.
 */

/** How far under a print its route point sits, in px. */
const BELOW_PRINT = 18;
/** Minimum distance of a route point from the stage edges: room for its circle, in px. */
const EDGE = 22;
/** Room on the right of a point for its number, in px. */
const NUMBER_ROOM = 40;
/** Distance of a point from the side of a print that has no room under it, in px. */
const BESIDE_PRINT = 26;
/** How much each leg of the route sags, as a share of the stage height. */
const SAG = 0.12;

const round = value => Math.round(value * 10) / 10;
const finite = (...values) => values.every(Number.isFinite);

/**
 * One point under each print, in the order of the prints, with its circle and number inside
 * the stage. A print that reaches the bottom gets its point beside it: on the left, with the
 * number on the circle's left (`numberLeft`), when there is room for both, else on the right.
 * @param {Array<{left: number, top: number, width: number, height: number}>} rects
 * @param {{width: number, height: number}} stage
 * @returns {Array<{x: number, y: number, numberLeft?: true}>}
 */
export function routePoints(rects, stage) {
  const clampX = value => Math.min(Math.max(value, EDGE), stage.width - NUMBER_ROOM);
  const bottom = stage.height - EDGE;
  return rects
    .filter(rect => rect && finite(rect.left, rect.top, rect.width, rect.height))
    .map(rect => {
      const under = rect.top + rect.height + BELOW_PRINT;
      if (under <= bottom) return { x: round(clampX(rect.left + rect.width / 2)), y: round(under) };
      const y = round(Math.min(rect.top + rect.height - EDGE, bottom));
      const left = rect.left - BESIDE_PRINT;
      if (left >= NUMBER_ROOM) return { x: round(left), y, numberLeft: true };
      return { x: round(clampX(rect.left + rect.width + BESIDE_PRINT)), y };
    });
}

/**
 * The route through the points: one sagging cubic per pair, '' with fewer than two.
 * @param {Array<{x: number, y: number}>} points
 * @param {{height: number}} stage
 * @returns {string}
 */
export function routePath(points, stage) {
  if (points.length < 2) return '';
  const sag = stage.height * SAG;
  let path = `M${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    const pull = (b.x - a.x) * 0.4;
    path += `C${round(a.x + pull)} ${round(a.y + sag)} ${round(b.x - pull)} ${round(b.y + sag)} ${b.x} ${b.y}`;
  }
  return path;
}

/**
 * Rhumb lines from the rose, long enough to cross the whole stage; one in four is major.
 * @param {{x: number, y: number}} center
 * @param {{width: number, height: number}} stage
 * @param {number} [count=32]
 * @returns {Array<{x1: number, y1: number, x2: number, y2: number, major: boolean}>}
 */
export function rhumbLines(center, stage, count = 32) {
  const length = Math.hypot(stage.width, stage.height) * 1.05;
  return Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * Math.PI * 2;
    return {
      x1: center.x,
      y1: center.y,
      x2: round(center.x + Math.cos(angle) * length),
      y2: round(center.y + Math.sin(angle) * length),
      major: index % 4 === 0,
    };
  });
}
