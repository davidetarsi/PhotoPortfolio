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
/**
 * Open sea kept between two coasts, in px: each island's far shallow water reaches 17 px out
 * (stroke 34 in photo-atlas.css), so two coasts closer than this would read as one island.
 * Islands never touch each other (Davide, 25/12/2026).
 */
export const SEA_BETWEEN_ISLANDS = 34;

const round = value => Math.round(value * 10) / 10;

/**
 * The outline of an island, whole, in the rect of the print it was drawn for.
 * @param {{coast: number[][], rocks: Array<{at: number[], size: number, cross: boolean}>}} shape
 * @param {{left: number, top: number, width: number, height: number}} rect
 * @param {{scale?: number, mirror?: boolean, cap?: number}} [options] - `scale` shrinks the
 *   island around its middle (islandPlacements), where it stands; `mirror` turns it over left to
 *   right around the tape, so that on phones it faces the edge of the screen; `cap` is the
 *   widest print it may stand for (MAX_ISLAND_SCALE, grown with the phone sheet).
 * @returns {{path: string, rocks: Array<{x: number, y: number, r: number, cross: boolean}>,
 *   bounds: {left: number, top: number, width: number, height: number}}}
 */
export function islandOutline(shape, rect, { scale = 1, mirror = false, cap = MAX_ISLAND_SCALE } = {}) {
  const whole = Math.min(rect.width, cap);
  const k = whole * scale;
  const flip = mirror ? -1 : 1;
  const xs0 = shape.coast.map(([x]) => x * flip);
  const ys0 = shape.coast.map(([, y]) => y);
  const ox = rect.left + rect.width / 2 + ((Math.min(...xs0) + Math.max(...xs0)) / 2) * (whole - k);
  const oy = rect.top + ((Math.min(...ys0) + Math.max(...ys0)) / 2) * (whole - k);
  const at = ([x, y]) => [round(ox + x * flip * k), round(oy + y * k)];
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

// The coast of an island drawn this way, as points, with its rocks, and the sea it keeps
// around it (SEA_BETWEEN_ISLANDS, grown with the phone sheet).
function coastPoints(shape, rect, options, unit = 1) {
  const { path, rocks } = islandOutline(shape, rect, options);
  const coast = [...path.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(m => [Number(m[1]), Number(m[2])]);
  const sea = SEA_BETWEEN_ISLANDS * unit;
  return { coast, rocks: rocks.map(rock => [rock.x, rock.y]), sea, grid: segmentGrid(coast, sea) };
}

function inPolygon([x, y], polygon) {
  let hit = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

function toSegment([px, py], [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

// The coast's segments, filed in square cells as wide as the sea kept between islands: a point
// is near the coast only if a segment in its cell or the eight around it is.
function segmentGrid(polygon, size) {
  const cells = new Map();
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    const x0 = Math.floor(Math.min(a[0], b[0]) / size);
    const x1 = Math.floor(Math.max(a[0], b[0]) / size);
    const y0 = Math.floor(Math.min(a[1], b[1]) / size);
    const y1 = Math.floor(Math.max(a[1], b[1]) / size);
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++) {
        const key = `${x},${y}`;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push([a, b]);
      }
  }
  return cells;
}

function nearCoast(point, grid, size) {
  const cx = Math.floor(point[0] / size);
  const cy = Math.floor(point[1] / size);
  for (let x = cx - 1; x <= cx + 1; x++)
    for (let y = cy - 1; y <= cy + 1; y++)
      for (const [a, b] of grid.get(`${x},${y}`) ?? []) if (toSegment(point, a, b) < size) return true;
  return false;
}

// Whether two islands keep open sea between them: neither inside the other, and no point of
// one, rocks included, closer than SEA_BETWEEN_ISLANDS to the other's coast.
function apart(a, b) {
  if (inPolygon(a.coast[0], b.coast) || inPolygon(b.coast[0], a.coast)) return false;
  return (
    ![...a.coast, ...a.rocks].some(p => nearCoast(p, b.grid, b.sea)) &&
    ![...b.coast, ...b.rocks].some(p => nearCoast(p, a.grid, a.sea))
  );
}

// Whether an island drawn this way stays off every rect: its coast and its rocks.
function keepsOff(shape, rect, options, obstacles, unit = 1) {
  const { path, rocks } = islandOutline(shape, rect, options);
  const room = CLEARANCE * unit;
  const points = [
    ...path.matchAll(/(-?[\d.]+),(-?[\d.]+)/g).map(m => [Number(m[1]), Number(m[2])]),
    ...rocks.map(rock => [rock.x, rock.y]),
  ];
  return !obstacles.some(box =>
    points.some(
      ([x, y]) =>
        x > box.left - room &&
        x < box.left + box.width + room &&
        y > box.top - room &&
        y < box.top + box.height + room,
    ),
  );
}

/**
 * The islands of the chart, each on its spot (albumComposition.slots, or compactSlots and the
 * islet on compact screens). They do not depend on the albums: prints are taped over them.
 * An island that would reach the title block, the rose or the scale shrinks just enough to
 * keep off them; one that cannot, even at the smallest step, is left off the chart.
 * Two islands never touch: while two are closer than SEA_BETWEEN_ISLANDS, the bigger of the
 * two shrinks a step (the other, when the bigger is already at the smallest); when both are,
 * the later one is left off the chart.
 * @param {{width: number, height: number}} stage
 * @param {{compact?: boolean, reservedRects?: Array<object>, frame?: object}} [options] - `frame`:
 *   what the spots are shares of, the stage or on phones the fixed sheet (geo/sheet.js), whose
 *   unit also grows the islands, their clearance and the sea between them.
 * On phones an island that would reach for the middle of the screen is turned over, so each
 * faces the edge.
 * @returns {Array<{number: number, shape: object, rect: object, scale: number, mirror: boolean}>}
 */
export function islandPlacements(stage, { compact = false, reservedRects = [], frame = null } = {}) {
  const area = frame ?? { left: 0, top: 0, width: stage.width, height: stage.height, unit: 1 };
  const key = JSON.stringify([stage.width, stage.height, compact, reservedRects, area]);
  if (!placementsCache.has(key)) {
    if (placementsCache.size >= PLACEMENTS_KEPT) placementsCache.delete(placementsCache.keys().next().value);
    placementsCache.set(key, placeIslands(stage, { compact, reservedRects, area }));
  }
  return placementsCache.get(key);
}

// Keeping islands apart takes some tens of ms: the chart asks for the same placements more
// than once per size, so the last few are kept.
const PLACEMENTS_KEPT = 8;
const placementsCache = new Map();

function placeIslands(stage, { compact, reservedRects, area }) {
  const slots = compact ? albumComposition.compactSlots : albumComposition.slots;
  const unit = area.unit;
  const cap = MAX_ISLAND_SCALE * unit;
  const width = Math.min(cap, area.width * ISLAND_PRINT_SHARE);
  const spotRect = ({ x, y }) => ({
    left: area.left + x * area.width - width / 2,
    top: area.top + y * area.height - width * 0.7,
    width,
    height: width * 1.4,
  });
  const place = (number, shape, slot) => ({
    number,
    shape,
    rect: spotRect(slot),
    mirror: compact && facesTheMiddle(shape, slot),
    cap,
  });
  const list = slots.map((slot, index) => place(index + 1, islandsData.islands[index], slot));
  if (compact) list.push(place(list.length + 1, islandsData.islet, albumComposition.isletSlot));
  const placed = list.flatMap(item => {
    const step = SCALE_STEPS.findIndex(scale =>
      keepsOff(item.shape, item.rect, { scale, mirror: item.mirror, cap }, reservedRects, unit),
    );
    return step < 0 ? [] : [{ ...item, step }];
  });
  return keepApart(placed, unit).map(({ step, ...item }) => ({ ...item, scale: SCALE_STEPS[step] }));
}

// Whether most of an island lies towards the middle of the screen from its spot: on phones the
// islands stand in one column, left and right, and one reaching for the middle would run into
// its neighbour (Davide, 25/12/2026).
function facesTheMiddle(shape, slot) {
  const xs = shape.coast.map(([x]) => x);
  const middle = (Math.min(...xs) + Math.max(...xs)) / 2;
  return slot.x < 0.5 ? middle > 0 : middle < 0;
}

// Shrinks islands, the bigger first, until every two keep open sea between them.
function keepApart(islands, unit) {
  const drawn = item =>
    coastPoints(
      item.shape,
      item.rect,
      { scale: SCALE_STEPS[item.step], mirror: item.mirror, cap: item.cap },
      unit,
    );
  const size = item => Math.min(item.rect.width, MAX_ISLAND_SCALE) * SCALE_STEPS[item.step];
  const list = islands.map(item => ({ ...item }));
  const last = SCALE_STEPS.length - 1;
  const cache = new Map();
  const coastOf = item => {
    const key = `${item.number}:${item.step}`;
    if (!cache.has(key)) cache.set(key, drawn(item));
    return cache.get(key);
  };
  for (;;) {
    const coasts = list.map(coastOf);
    let clash = null;
    for (let a = 0; a < list.length && !clash; a++)
      for (let b = a + 1; b < list.length && !clash; b++) if (!apart(coasts[a], coasts[b])) clash = [a, b];
    if (!clash) return list;
    const [a, b] = clash;
    const bigger = size(list[b]) > size(list[a]) ? b : a;
    const other = bigger === a ? b : a;
    if (list[bigger].step < last) list[bigger].step += 1;
    else if (list[other].step < last) list[other].step += 1;
    else list.splice(b, 1);
  }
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
    ({ shape, rect, scale, mirror, cap }) => islandOutline(shape, rect, { scale, mirror, cap }).bounds,
  );
}
