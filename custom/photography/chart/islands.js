import islandsData from '../geo/generated/islands.json';
import { albumComposition } from '../../data/photography-layout.config.js';

/**
 * The islands of the photography chart (design "isole degli album", 07/12/2026). The chart is
 * the same whatever albums it shows (Davide, 15/12/2026): every island stands whole on its spot,
 * and album N is taped over island N without changing it.
 * Shapes come from islands.json (scripts/maps/islands.js), in print widths with the origin on
 * the tape — the middle of the top edge of the print the island was drawn for.
 */

/** An island is as wide as a print this many px wide, at most. */
export const MAX_ISLAND_SCALE = 200;
/** An island stands as if under an invisible print this wide (share of the chart, capped). */
const ISLAND_PRINT_SHARE = 0.36;
/** An island in the way of the title block, the rose or the scale shrinks by these steps, down to 0.3. */
const SCALE_STEPS = [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3];
/** Room kept between an island and what it keeps off, in px. */
const CLEARANCE = 4;

const round = value => Math.round(value * 10) / 10;

/**
 * The outline of an island, whole, in the rect of the print it was drawn for.
 * @param {{coast: number[][], rocks: Array<{at: number[], size: number, cross: boolean}>}} shape
 * @param {{left: number, top: number, width: number, height: number}} rect
 * @param {{scale?: number}} [options] - `scale` shrinks the island around its middle
 *   (islandPlacements), where it stands.
 * @returns {{path: string, rocks: Array<{x: number, y: number, r: number, cross: boolean}>,
 *   bounds: {left: number, top: number, width: number, height: number}}}
 */
export function islandOutline(shape, rect, { scale = 1 } = {}) {
  const whole = Math.min(rect.width, MAX_ISLAND_SCALE);
  const k = whole * scale;
  const xs0 = shape.coast.map(([x]) => x);
  const ys0 = shape.coast.map(([, y]) => y);
  const ox = rect.left + rect.width / 2 + ((Math.min(...xs0) + Math.max(...xs0)) / 2) * (whole - k);
  const oy = rect.top + ((Math.min(...ys0) + Math.max(...ys0)) / 2) * (whole - k);
  const at = ([x, y]) => [round(ox + x * k), round(oy + y * k)];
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
 * The islands of the chart, each on its spot (albumComposition.slots, or compactSlots and the
 * islet on compact screens). They do not depend on the albums: prints are taped over them.
 * An island that would reach the title block, the rose or the scale shrinks just enough to
 * keep off them; one that cannot, even at the smallest step, is left off the chart.
 * @param {{width: number, height: number}} stage
 * @param {{compact?: boolean, reservedRects?: Array<object>}} [options]
 * @returns {Array<{number: number, shape: object, rect: object, scale: number}>}
 */
export function islandPlacements(stage, { compact = false, reservedRects = [] } = {}) {
  const slots = compact ? albumComposition.compactSlots : albumComposition.slots;
  const width = Math.min(MAX_ISLAND_SCALE, stage.width * ISLAND_PRINT_SHARE);
  const spotRect = ({ x, y }) => ({
    left: x * stage.width - width / 2,
    top: y * stage.height - width * 0.7,
    width,
    height: width * 1.4,
  });
  const list = slots.map((slot, index) => ({
    number: index + 1,
    shape: islandsData.islands[index],
    rect: spotRect(slot),
  }));
  if (compact)
    list.push({
      number: list.length + 1,
      shape: islandsData.islet,
      rect: spotRect(albumComposition.isletSlot),
    });
  return list.flatMap(item => {
    const scale = SCALE_STEPS.find(step => keepsOff(item.shape, item.rect, { scale: step }, reservedRects));
    return scale ? [{ ...item, scale }] : [];
  });
}

/**
 * Where the route stops: the spots of the first `count` islands, as shares of the chart.
 * @param {number} count - The albums on the chart.
 * @param {{compact?: boolean}} [options]
 * @returns {Array<{x: number, y: number}>}
 */
export function islandSpots(count, { compact = false } = {}) {
  const slots = compact ? albumComposition.compactSlots : albumComposition.slots;
  return slots.slice(0, Math.max(0, count));
}

/**
 * The area of every island on the chart, for the depths written in the sea to keep out of.
 * @param {{width: number, height: number}} stage
 * @param {{compact?: boolean, reservedRects?: Array<object>}} [options]
 * @returns {Array<{left: number, top: number, width: number, height: number}>}
 */
export function islandBounds(stage, options = {}) {
  return islandPlacements(stage, options).map(
    ({ shape, rect, scale }) => islandOutline(shape, rect, { scale }).bounds,
  );
}
