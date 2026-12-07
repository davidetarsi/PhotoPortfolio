/** Lengths the scale bar may show, in nautical miles. */
const ROUND_MILES = [1, 2, 5, 10, 20, 50, 100];
const MIN_WIDTH = 60;
const MAX_WIDTH = 140;

/**
 * Screen pixels for one nautical mile (1/60° of latitude) at a latitude, on the chart as drawn.
 * Mercator keeps the same scale in both directions at that latitude.
 * @param {{scale: number}} frame - The atlas frame (projection.js).
 * @param {{scale: number}} viewport - The drawn viewport (fitAtlasViewport).
 * @param {number} latitude - In degrees.
 * @returns {number}
 */
export function pixelsPerNauticalMile(frame, viewport, latitude) {
  return (frame.scale * viewport.scale * (Math.PI / 180 / 60)) / Math.cos((latitude * Math.PI) / 180);
}

/**
 * The longest round length whose bar is between 60 and 140 px, or null.
 * @param {number} perMile - Pixels for one nautical mile.
 * @returns {{miles: number, width: number} | null}
 */
export function scaleBar(perMile) {
  if (!(perMile > 0)) return null;
  const fitting = ROUND_MILES.filter(miles => miles * perMile >= MIN_WIDTH && miles * perMile <= MAX_WIDTH);
  if (!fitting.length) return null;
  const miles = fitting.at(-1);
  return { miles, width: Math.round(miles * perMile * 10) / 10 };
}
