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
/** An island in the way of the title block or another print shrinks by these steps, down to 0.3. */
const SCALE_STEPS = [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3];
/** Room kept between an island and what it keeps off, in px. */
const CLEARANCE = 4;

const round = value => Math.round(value * 10) / 10;

/**
 * The outline of an island under (or, when free, around) a print.
 * @param {{coast: number[][], rocks: Array<{at: number[], size: number, cross: boolean}>}} shape
 * @param {{left: number, top: number, width: number, height: number}} rect - The print.
 * @param {{free?: boolean, scale?: number}} [options] - A free island shows whole: nothing is
 *   squeezed. `scale` shrinks the island (islandPlacements): around its tape, or around its
 *   middle when free.
 * @returns {{path: string, rocks: Array<{x: number, y: number, r: number, cross: boolean}>,
 *   bounds: {left: number, top: number, width: number, height: number}}}
 */
export function islandOutline(shape, rect, { free = false, scale = 1 } = {}) {
  const whole = Math.min(rect.width, MAX_ISLAND_SCALE);
  const k = whole * scale;
  let ox = rect.left + rect.width / 2;
  let oy = rect.top;
  if (free) {
    // No tape holds a free island: it shrinks where it stands.
    const xs = shape.coast.map(([x]) => x);
    const ys = shape.coast.map(([, y]) => y);
    ox += ((Math.min(...xs) + Math.max(...xs)) / 2) * (whole - k);
    oy += ((Math.min(...ys) + Math.max(...ys)) / 2) * (whole - k);
  }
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

// Whether an island drawn this way stays off every rect: its coast and its rocks.
function keepsOff(shape, rect, options, obstacles) {
  const { path, rocks } = islandOutline(shape, rect, options);
  const points = [
    ...path.matchAll(/(-?[\d.]+),(-?[\d.]+)/g).map(m => [Number(m[1]), Number(m[2])]),
    ...rocks.map(rock => [rock.x, rock.y]),
  ];
  return !obstacles.some(box =>
    points.some(
      ([x, y]) =>
        x > box.left - CLEARANCE &&
        x < box.left + box.width + CLEARANCE &&
        y > box.top - CLEARANCE &&
        y < box.top + box.height + CLEARANCE,
    ),
  );
}

/**
 * Which island goes where: the placed prints on islands 1..n, in their order, then the free
 * islands on the spots left; on compact screens three spots and the free islet. An island that
 * would pass under another print (or, when free, reach the title block, the rose or the scale)
 * shrinks just enough to keep off them; a free island that cannot, even at the smallest step,
 * is left off the chart.
 * @param {Array<{left: number, top: number, width: number, height: number}>} placedRects
 * @param {{width: number, height: number}} stage
 * @param {{compact?: boolean, reservedRects?: Array<object>}} [options]
 * @returns {Array<{number: number, shape: object, rect: object, free: boolean, scale: number}>}
 */
export function islandPlacements(placedRects, stage, { compact = false, reservedRects = [] } = {}) {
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
      ? { number: index + 1, shape: islandsData.islands[index], rect: placedRects[index], free: false }
      : { number: index + 1, shape: islandsData.islands[index], rect: freeRect(slot), free: true },
  );
  if (compact)
    list.push({
      number: list.length + 1,
      shape: islandsData.islet,
      rect: freeRect(albumComposition.isletSlot),
      free: true,
    });
  return list.flatMap(item => {
    // An album island is held by its print, which the layout keeps off the title block, the
    // rose and the scale: only its edge can slip under them, and they cover it. Free islands
    // and every island next to another print keep clear.
    const others = placedRects.filter(rect => rect !== item.rect);
    const obstacles = item.free ? [...reservedRects, ...others] : others;
    const scale = SCALE_STEPS.find(step =>
      keepsOff(item.shape, item.rect, { free: item.free, scale: step }, obstacles),
    );
    if (scale) return [{ ...item, scale }];
    return item.free ? [] : [{ ...item, scale: SCALE_STEPS.at(-1) }];
  });
}

/**
 * The area of every island on the chart, for the depths written in the sea to keep out of.
 * @param {Array<object>} placedRects
 * @param {{width: number, height: number}} stage
 * @param {{compact?: boolean, reservedRects?: Array<object>}} [options]
 * @returns {Array<{left: number, top: number, width: number, height: number}>}
 */
export function islandBounds(placedRects, stage, options = {}) {
  return islandPlacements(placedRects, stage, options).map(
    ({ shape, rect, free, scale }) => islandOutline(shape, rect, { free, scale }).bounds,
  );
}
