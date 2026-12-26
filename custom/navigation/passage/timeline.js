/**
 * The passage from the photography page to the board, as numbers: given the time, where traces,
 * tiles and chips are. Everything leaves from the chip of the menu, where the compass rose is,
 * and grows outwards; at the end what is drawn is the board itself (docs/design/pagina-software.md).
 */

/** How long the whole passage lasts, in ms. Then the page changes. */
export const PASSAGE_MS = 2200;
/** From here the traces cool down to the colour of the board, all together, in COOLING_MS. */
export const COOLING_AT = 1650;
export const COOLING_MS = 500;

const TRACES = { from: 80, during: 1350 };
const TILES = { from: 220, during: 1150, fade: 70 };
const CHIPS = { from: 350, during: 1150 };
const TITLE_AT = 1350;
const MENU_AT = 200;
/** How much the traces of the background shine; those of the chips shine in full. */
const BACKGROUND_GLOW = 0.42;
const MAX_COLUMNS = 48;

const clamp = (min, value, max) => Math.min(max, Math.max(min, value));
const middle = ({ left, top, width, height }) => [left + width / 2, top + height / 2];

/** The same scattering at every visit: a small seeded generator. */
function scatter(seed) {
  let state = seed;
  return () => ((state = (state * 16807) % 2147483647) / 2147483647) * 0.09 - 0.045;
}

/**
 * Everything the passage draws on a board, with its times.
 * @param {ReturnType<import('../../software/board/layout.js').boardLayout>} layout
 * @param {object} drawing - board/generated/traces.json.
 * @returns {{
 *   origin: {x: number, y: number},
 *   traces: Array<{points: number[][], length: number, width: number, strength: number, start: number, span: number}>,
 *   tiles: Array<{left: number, top: number, width: number, height: number, at: number}>,
 *   pieces: Record<string, {at: number}>,
 * }} Points and tiles in px of the stage, times in ms.
 */
export function passagePlan(layout, drawing) {
  const { stage, background, chips, title, menu } = layout;
  const [x0, y0] = middle({ ...menu, width: menu.height });
  const far = ([x, y]) => Math.hypot(x - x0, y - y0);
  const radius = Math.max(...[0, stage.width].flatMap(x => [0, stage.height].map(y => far([x, y]))));
  const share = point => clamp(0, far(point) / radius, 1);
  const inside = ([x, y]) => x >= 0 && x <= stage.width && y >= 0 && y <= stage.height;
  const { traces, fans } = drawing[background.drawing];

  const place = (points, { left, top, scale }, strength) => {
    const placed = points.map(([x, y]) => [left + x * scale, top + y * scale]);
    if (!placed.some(inside)) return null;
    if (far(placed.at(-1)) < far(placed[0])) placed.reverse();
    const length = placed
      .slice(1)
      .reduce((sum, [x, y], i) => sum + Math.hypot(x - placed[i][0], y - placed[i][1]), 0);
    return {
      points: placed,
      length,
      width: 1.7 * scale,
      strength,
      start: TRACES.from + 0.85 * share(placed[0]) * TRACES.during,
      span: clamp(0.2, (length / radius) * 1.1, 0.42) * TRACES.during,
    };
  };

  const small = background.drawing === 'phone' ? 28 : 36;
  const cols = clamp(1, Math.round(stage.width / small), MAX_COLUMNS);
  const rows = Math.max(1, Math.round(stage.height / (stage.width / cols)));
  const random = scatter(5);
  const tiles = Array.from({ length: cols * rows }, (_, index) => {
    const width = stage.width / cols;
    const height = stage.height / rows;
    const left = (index % cols) * width;
    const top = Math.floor(index / cols) * height;
    const d = clamp(0, share([left + width / 2, top + height / 2]) + random(), 1);
    return { left, top, width, height, at: TILES.from + d * TILES.during };
  });

  const mounts = point => ({ at: CHIPS.from + share(point) * CHIPS.during });
  return {
    origin: { x: x0, y: y0 },
    traces: [
      ...traces.map(({ points }) => place(points, background, BACKGROUND_GLOW)),
      ...chips.flatMap(chip => fans[chip.ref].map(({ points }) => place(points, chip, 1))),
    ].filter(Boolean),
    tiles,
    pieces: {
      ...Object.fromEntries(chips.map(chip => [chip.ref, mounts(middle(chip))])),
      title: { at: TITLE_AT },
      menu: { at: MENU_AT },
      all: mounts([title.left, menu.top + menu.height / 2]),
    },
  };
}

/** @returns {{drawn: number, glow: number}} The share of the trace drawn, and how bright it is. */
export function traceAt({ start, span, strength }, t) {
  return {
    drawn: clamp(0, (t - start) / span, 1),
    glow: strength * clamp(0, 1 - (t - COOLING_AT) / COOLING_MS, 1),
  };
}

/** @returns {number} How opaque a tile of the board is, from 0 to 1. */
export function tileAt({ at }, t) {
  return clamp(0, (t - at) / TILES.fade, 1);
}

/** @returns {boolean} Whether a piece of the board has started mounting. */
export function chipAt({ at }, t) {
  return t >= at;
}
