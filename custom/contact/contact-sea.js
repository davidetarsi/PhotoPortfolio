import { islands } from '../photography/geo/generated/islands.json';

/**
 * The sea behind the contact page (anteprima approvata il 08/12/2026): the chart's open sea
 * with its grid, a few depths and free islands, one drawing for wide screens and one for
 * phones. Decoration only: hidden from screen readers, the same at every visit.
 */

const SVG = 'http://www.w3.org/2000/svg';

/** Each drawing: its box (sliced to the page), grid, depths and islands at [x, y, width, tilt]. */
const LAYOUTS = {
  wide: {
    width: 1200,
    height: 760,
    depths: 18,
    islands: [
      [4, 770, 570, 560, -4],
      [1, -60, 40, 200, 10],
    ],
  },
  narrow: { width: 390, height: 900, depths: 8, islands: [[1, 240, 650, 200, -8]] },
};
const GRID_START = { x: 120, y: 100 };
const GRID_STEP = 160;
const DEPTH_SEED = 4711;
/** Least distance between two depths, in px of the drawing. */
const DEPTH_GAP = 60;

// Park–Miller, as in paper/torn.js: the same numbers in every browser.
function random(seed) {
  let state = seed % 2147483647 || 1;
  return () => ((state = (state * 16807) % 2147483647) - 1) / 2147483646;
}

const round = value => Math.round(value * 10) / 10;

function node(tag, attrs = {}, text) {
  const el = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, String(value));
  if (text !== undefined) el.textContent = text;
  return el;
}

// An island of islands.json drawn `width` px wide, its corner at (x, y), turned by `tilt`.
function island(index, x, y, width, tilt) {
  const { coast, rocks } = islands[index];
  const xs = coast.map(([px]) => px);
  const ys = coast.map(([, py]) => py);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const k = width / Math.max(Math.max(...xs) - left, Math.max(...ys) - top);
  const at = ([px, py]) => [round((px - left) * k), round((py - top) * k)];
  const d = `M${coast.map(point => at(point).join(',')).join('L')}Z`;
  const group = node('g', { 'data-island': index + 1, transform: `translate(${x} ${y}) rotate(${tilt})` });
  group.append(
    node('path', { class: 'contact-sea__shallow', d }),
    node('path', { class: 'contact-sea__land', d }),
  );
  for (const rock of rocks) {
    const [rx, ry] = at(rock.at);
    group.append(
      rock.cross
        ? node('path', { class: 'contact-sea__awash', d: `M${rx - 4},${ry}h8M${rx},${ry - 4}v8` })
        : node('circle', {
            class: 'contact-sea__rock',
            cx: rx,
            cy: ry,
            r: Math.max(round(rock.size * k), 3),
          }),
    );
  }
  return group;
}

/**
 * One drawing of the sea.
 * @param {'wide'|'narrow'} kind
 * @returns {SVGSVGElement}
 */
export function contactSea(kind) {
  const layout = LAYOUTS[kind];
  const { width, height } = layout;
  const svg = node('svg', {
    class: 'contact-sea',
    'data-contact-sea': kind,
    viewBox: `0 0 ${width} ${height}`,
    preserveAspectRatio: 'xMidYMid slice',
    'aria-hidden': 'true',
    focusable: 'false',
  });
  const grid = node('g', { class: 'contact-sea__grid' });
  for (let x = GRID_START.x; x < width; x += GRID_STEP)
    grid.append(node('line', { x1: x, y1: 0, x2: x, y2: height }));
  for (let y = GRID_START.y; y < height; y += GRID_STEP)
    grid.append(node('line', { x1: 0, y1: y, x2: width, y2: y }));
  const rand = random(DEPTH_SEED);
  const depths = node('g', { class: 'contact-sea__depths' });
  const placed = [];
  // A spot too close to a depth already written is dropped: fewer numbers, none overlapping.
  for (let i = 0; i < layout.depths * 4 && placed.length < layout.depths; i += 1) {
    const x = Math.round(rand() * (width - 40) + 10);
    const y = Math.round(rand() * (height - 30) + 20);
    const value = Math.round(700 + rand() * 600);
    if (placed.some(([px, py]) => Math.hypot(x - px, y - py) < DEPTH_GAP)) continue;
    placed.push([x, y]);
    depths.append(node('text', { 'data-depth': '', x, y }, value));
  }
  svg.append(grid, depths, ...layout.islands.map(args => island(...args)));
  return svg;
}
