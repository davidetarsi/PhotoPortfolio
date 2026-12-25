/**
 * The marks drawn by hand over the chart: the red pencil route that joins the featured
 * albums, and the rhumb lines that leave the compass rose. Plain geometry, in the
 * coordinates of the chart stage.
 */

/** How much each leg of the route sags, as a share of the chart's height (stage or sheet). */
const SAG = 0.12;

const round = value => Math.round(value * 10) / 10;
const finite = (...values) => values.every(Number.isFinite);

/**
 * One point on each island's spot, in order: the route runs from island to island, under the
 * prints, and shows in the sea between them. Spots, not prints: a print the layout moves does
 * not move the route (Davide, 15/12/2026).
 * @param {Array<{x: number, y: number}>} spots - Shares of the chart (islandSpots).
 * @param {{width: number, height: number}} stage
 * @param {{left: number, top: number, width: number, height: number}} [frame] - What the
 *   shares are of: the stage, or on phones the fixed sheet (geo/sheet.js).
 * @returns {Array<{x: number, y: number}>}
 */
export function routePoints(spots, stage, frame = { left: 0, top: 0, ...stage }) {
  return spots
    .filter(spot => spot && finite(spot.x, spot.y))
    .map(spot => ({
      x: round(frame.left + spot.x * frame.width),
      y: round(frame.top + spot.y * frame.height),
    }));
}

/**
 * The route through the points: one sagging cubic per pair, '' with fewer than two.
 * @param {Array<{x: number, y: number}>} points
 * @param {{height: number}} stage
 * @param {{height: number}} [frame] - The sheet on phones: the legs sag with it.
 * @returns {string}
 */
export function routePath(points, stage, frame = stage) {
  if (points.length < 2) return '';
  const sag = frame.height * SAG;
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
