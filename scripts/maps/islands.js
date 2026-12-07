/**
 * The five islands of the photography chart and the phone's islet (design 07/12/2026).
 * Each album in evidence is taped on its island; these shapes are generated once and saved
 * in custom/photography/geo/generated/islands.json (build-islands.js).
 *
 * Coordinates are in print widths, with the origin on the tape (the middle of the print's top
 * edge) and y pointing down. The shapes were approved on a reference print of 190 × 270 px.
 */

/** The reference print the shapes were drawn and approved on, in px. */
const PRINT = { width: 190, height: 270 };

/**
 * [box in reference px: x0, y0, x1, y1 around the print (0..190, 0..270)], seed, bays, and for
 * three of them a real island from Natural Earth (a point inside it, [longitude, latitude]).
 */
const DESIGNS = [
  { box: [35, -58, 160, 110], seed: 11, bays: 1 },
  { box: [45, -72, 290, 185], seed: 23, bays: 2 },
  // Margarita: the tape on the land strip under its northern gulf, towards the right.
  { box: [-60, -46, 245, 225], seed: 37, bays: 3, real: [-63.95, 11.03], tapeUnderGulf: true },
  // Vava'u.
  { box: [-105, -98, 150, 165], seed: 41, bays: 2, real: [-174.0, -18.65] },
  // Upolu.
  { box: [-35, -42, 255, 92], seed: 53, bays: 1, real: [-171.75, -13.9] },
];
/** The phone's islet: the first island's shape, smaller. */
const ISLET_SCALE = 0.4;

function random(seed) {
  let state = seed % 2147483647 || 1;
  return () => ((state = (state * 16807) % 2147483647) - 1) / 2147483646;
}

function inside([x, y], ring) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

function distance([px, py], ring) {
  let best = Infinity;
  for (let i = 0; i < ring.length; i += 1) {
    const [ax, ay] = ring[i];
    const [bx, by] = ring[(i + 1) % ring.length];
    const dx = bx - ax;
    const dy = by - ay;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(px - ax - t * dx, py - ay - t * dy));
  }
  return best;
}

// An invented outline: a wobbly ellipse in the box, with bays biting in and a few points.
function inventedOutline({ box, seed, bays }) {
  const rand = random(seed);
  const [x0, y0, x1, y1] = box;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const rx = (x1 - x0) / 2;
  const ry = (y1 - y0) / 2;
  const n = 18;
  const bayAt = Array.from({ length: bays }, () => Math.floor(rand() * n));
  const phase = rand() * 6;
  const points = [];
  for (let i = 0; i < n; i += 1) {
    const t = (i / n) * Math.PI * 2;
    let k = 0.82 + 0.18 * Math.sin(3 * t + phase) + (rand() - 0.5) * 0.28;
    if (bayAt.includes(i)) k *= 0.55 + rand() * 0.15;
    else if (rand() < 0.18) k *= 1.12;
    points.push([cx + Math.cos(t) * rx * k, cy + Math.sin(t) * ry * k]);
  }
  return points;
}

// A real outline: equirectangular at the island's latitude, fitted in the box, top aligned.
function realOutline(ring, [x0, y0, x1, y1]) {
  const lat0 = (ring.reduce((sum, [, lat]) => sum + lat, 0) / ring.length) * (Math.PI / 180);
  const points = ring.slice(0, -1).map(([lon, lat]) => [lon * Math.cos(lat0), -lat]);
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const w = Math.max(...xs) - minX;
  const h = Math.max(...ys) - minY;
  const k = Math.min((x1 - x0) / w, (y1 - y0) / h);
  const ox = x0 + (x1 - x0 - w * k) / 2;
  return points.map(([x, y]) => [ox + (x - minX) * k, y0 + (y - minY) * k]);
}

// The island moved so its tape point sits on the land strip under the northern gulf: lower
// and further right than the bay's deepest point, so the whole gulf shows above the print.
function tapeUnderGulf(points) {
  const xs = points.map(([x]) => x);
  const x0 = Math.min(...xs);
  const w = Math.max(...xs) - x0;
  const edgeAt = (x, pick) => {
    let best = null;
    for (let i = 0; i < points.length; i += 1) {
      const [ax, ay] = points[i];
      const [bx, by] = points[(i + 1) % points.length];
      if ((ax - x) * (bx - x) <= 0 && ax !== bx) {
        const y = ay + ((by - ay) * (x - ax)) / (bx - ax);
        best = best === null ? y : pick(best, y);
      }
    }
    return best;
  };
  let deep = { x: 0, y: -Infinity };
  for (let f = 0.35; f <= 0.75; f += 0.01) {
    const x = x0 + w * f;
    const y = edgeAt(x, Math.min);
    if (y > deep.y) deep = { x, y };
  }
  const ax = deep.x + w * 0.14;
  const top = edgeAt(ax, Math.min);
  const anchor = [ax, top + (edgeAt(ax, Math.max) - top) * 0.6];
  return points.map(([x, y]) => [x - anchor[0] + PRINT.width / 2, y - anchor[1]]);
}

// A rougher coast: midpoint displacement, the same at every run.
function roughen(points, seed, levels, amplitude) {
  const rand = random(seed);
  let current = points;
  let amp = amplitude;
  for (let level = 0; level < levels; level += 1) {
    const next = [];
    for (let i = 0; i < current.length; i += 1) {
      const [ax, ay] = current[i];
      const [bx, by] = current[(i + 1) % current.length];
      const dx = bx - ax;
      const dy = by - ay;
      const len = Math.hypot(dx, dy) || 1;
      const off = (rand() - 0.5) * 2 * amp * len;
      next.push([ax, ay], [(ax + bx) / 2 - (dy / len) * off, (ay + by) / 2 + (dx / len) * off]);
    }
    current = next;
    amp *= 0.62;
  }
  return current;
}

// Never below the print, whatever the shape: the bottom edge stays covered.
const keepAbovePrintBottom = points => points.map(([x, y]) => [x, Math.min(y, PRINT.height - 20)]);

// Rocks in the water near the coast, never on the land or under the print.
function rocks(design, coast) {
  const rand = random(design.seed * 7 + 1);
  const [x0, y0, x1] = design.box;
  const found = [];
  for (let tries = 0; found.length < 4 && tries < 400; tries += 1) {
    const at = [x0 - 30 + rand() * (x1 - x0 + 60), y0 - 30 + rand() * (PRINT.height * 0.7 - y0 + 30)];
    const underPrint = at[0] > -6 && at[0] < PRINT.width + 6 && at[1] > -6;
    const gap = distance(at, coast);
    if (inside(at, coast) || underPrint || gap < 9 || gap > 34) continue;
    if (found.some(rock => Math.hypot(rock.at[0] - at[0], rock.at[1] - at[1]) < 14)) continue;
    found.push({ at, size: 2.5 + rand() * 4.5, cross: rand() < 0.35 });
  }
  return found;
}

function findRing(naturalEarthLand, point) {
  for (const feature of naturalEarthLand.features) {
    const polygons =
      feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
    for (const polygon of polygons) if (inside(point, polygon[0])) return polygon[0];
  }
  throw new Error(`no Natural Earth island at ${point.join(', ')}`);
}

const round = value => Math.round(value * 10000) / 10000;
// Reference px → print widths, origin on the tape.
const toPrintWidths = ([x, y]) => [round((x - PRINT.width / 2) / PRINT.width), round(y / PRINT.width)];

function island(design, naturalEarthLand) {
  let outline = design.real
    ? realOutline(findRing(naturalEarthLand, design.real), design.box)
    : inventedOutline(design);
  if (design.tapeUnderGulf) outline = tapeUnderGulf(outline);
  const base = keepAbovePrintBottom(outline);
  const coast = keepAbovePrintBottom(
    design.real ? roughen(base, design.seed + 100, 2, 0.12) : roughen(base, design.seed + 100, 5, 0.32),
  );
  return {
    coast: coast.map(toPrintWidths),
    rocks: rocks(design, coast).map(rock => ({
      at: toPrintWidths(rock.at),
      size: round(rock.size / PRINT.width),
      cross: rock.cross,
    })),
  };
}

/**
 * @param {{naturalEarthLand: {features: Array<object>}}} sources - ne_10m_land as GeoJSON.
 * @returns {{schemaVersion: 1, islands: Array<{coast: number[][], rocks: Array<{at: number[], size: number, cross: boolean}>}>, islet: object}}
 */
export function generateIslands({ naturalEarthLand }) {
  const islands = DESIGNS.map(design => island(design, naturalEarthLand));
  const first = islands[0];
  const scale = ([x, y]) => [round(x * ISLET_SCALE), round(y * ISLET_SCALE)];
  return {
    schemaVersion: 1,
    islands,
    islet: {
      coast: first.coast.map(scale),
      rocks: first.rocks.map(rock => ({ ...rock, at: scale(rock.at), size: round(rock.size * ISLET_SCALE) })),
    },
  };
}
