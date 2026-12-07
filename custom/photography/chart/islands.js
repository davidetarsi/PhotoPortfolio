import islandsData from '../geo/generated/islands.json';
import { albumComposition } from '../../data/photography-layout.config.js';

/**
 * The islands of the photography chart (design "isole degli album", 07/12/2026): album N is
 * taped on island N, and the islands without an album stay on the chart, whole and free.
 * Shapes come from islands.json (scripts/maps/islands.js), in print widths with the origin on
 * the tape — the middle of the print's top edge.
 */

/** Islands grow with their print, up to this many px: a wide print does not swell them. */
export const MAX_ISLAND_SCALE = 200;
/** How far above its print's bottom edge an island must stop, in island-scale units. */
const BOTTOM_MARGIN = 0.1;
/** A free island stands as if under an invisible print this wide (share of the chart, capped). */
const FREE_PRINT_SHARE = 0.36;

const round = value => Math.round(value * 10) / 10;

/**
 * The outline of an island under (or, when free, around) a print.
 * @param {{coast: number[][], rocks: Array<{at: number[], size: number, cross: boolean}>}} shape
 * @param {{left: number, top: number, width: number, height: number}} rect - The print.
 * @param {{free?: boolean}} [options] - A free island shows whole: nothing is squeezed.
 * @returns {{path: string, rocks: Array<{x: number, y: number, r: number, cross: boolean}>,
 *   bounds: {left: number, top: number, width: number, height: number}}}
 */
export function islandOutline(shape, rect, { free = false } = {}) {
  const k = Math.min(rect.width, MAX_ISLAND_SCALE);
  const ox = rect.left + rect.width / 2;
  const oy = rect.top;
  // Below the tape the island may not reach the print's bottom edge: squeeze that part.
  const deepest = Math.max(...shape.coast.map(([, y]) => y));
  const room = rect.height / k - BOTTOM_MARGIN;
  const squeeze = !free && deepest > room ? room / deepest : 1;
  const at = ([x, y]) => [round(ox + x * k), round(oy + (y > 0 ? y * squeeze : y) * k)];
  const points = shape.coast.map(at);
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  return {
    path: `M${points.map(point => point.join(',')).join('L')}Z`,
    rocks: shape.rocks.map(rock => {
      const [x, y] = at(rock.at);
      return { x, y, r: round(rock.size * k), cross: rock.cross };
    }),
    bounds: { left, top, width: Math.max(...xs) - left, height: Math.max(...ys) - top },
  };
}

/**
 * Which island goes where: the placed prints on islands 1..n, in their order, then the free
 * islands on the spots left; on compact screens three spots and the free islet.
 * @param {Array<{left: number, top: number, width: number, height: number}>} placedRects
 * @param {{width: number, height: number}} stage
 * @param {{compact?: boolean}} [options]
 * @returns {Array<{shape: object, rect: object, free: boolean}>}
 */
export function islandPlacements(placedRects, stage, { compact = false } = {}) {
  const slots = compact ? albumComposition.compactSlots : albumComposition.slots;
  const freeWidth = Math.min(MAX_ISLAND_SCALE, stage.width * FREE_PRINT_SHARE);
  const freeRect = ({ x, y }, width = freeWidth) => ({
    left: x * stage.width - width / 2,
    top: y * stage.height - width * 0.7,
    width,
    height: width * 1.4,
  });
  const list = slots.map((slot, index) =>
    index < placedRects.length
      ? { shape: islandsData.islands[index], rect: placedRects[index], free: false }
      : { shape: islandsData.islands[index], rect: freeRect(slot), free: true },
  );
  if (compact)
    list.push({ shape: islandsData.islet, rect: freeRect(albumComposition.isletSlot), free: true });
  return list;
}

/**
 * The area of every island on the chart, for the depths written in the sea to keep out of.
 * @param {Array<object>} placedRects
 * @param {{width: number, height: number}} stage
 * @param {{compact?: boolean}} [options]
 * @returns {Array<{left: number, top: number, width: number, height: number}>}
 */
export function islandBounds(placedRects, stage, options = {}) {
  return islandPlacements(placedRects, stage, options).map(
    ({ shape, rect, free }) => islandOutline(shape, rect, { free }).bounds,
  );
}
