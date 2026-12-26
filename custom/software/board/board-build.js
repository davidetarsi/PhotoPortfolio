/**
 * How the menu of the board builds itself, from the chip that opens it: the traces, the ground
 * behind them and when each piece comes. Pure numbers, worked out on the sheet as measured, so
 * longer names or more entries do not break the drawing.
 */

const round = value => Math.round(value * 10) / 10;
const distance = ([ax, ay], [bx, by]) => Math.hypot(ax - bx, ay - by);
const lengthOf = points =>
  points.slice(1).reduce((sum, point, index) => sum + distance(points[index], point), 0);

/** Distance from the origin to the farthest corner. */
const reach = (origin, { left = 0, top = 0, width, height }) =>
  Math.max(...[left, width].flatMap(x => [top, height].map(y => distance([x, y], [origin.x, origin.y]))));

// Shares of the width of the entries: the traces that run along a space between two entries
// (from the chip's side), and the short links that cross it (with the side they bend to).
const RUNS = [
  [0.86, 0.84, 0.3, 0.27],
  [0.7, 0.68, 0.14, 0.11],
];
const LINKS = [
  [
    [0.08, 1],
    [0.4, 1],
    [0.56, -1],
    [0.95, 1],
  ],
  [
    [0.2, -1],
    [0.45, 1],
    [0.82, 1],
    [0.93, -1],
  ],
];

/**
 * @param {object} sheet
 * @param {number} sheet.width
 * @param {number} sheet.height
 * @param {Array<{left: number, top: number, width: number, height: number}>} sheet.tiles - The
 *   entries, top to bottom, in px of the sheet.
 * @param {{x: number, y: number}} sheet.origin - The middle of the chip, in px of the sheet.
 * @returns {Array<{points: number[][], main: boolean, end: boolean, start: number, span: number}>}
 *   `start` and `span` are shares of the building time; `end`: the trace ends in plain sight.
 */
export function menuTraces({ width, height, tiles, origin }) {
  const first = tiles[0];
  const last = tiles.at(-1);
  const bottom = last.top + last.height;
  const at = share => first.left + first.width * share;
  const traces = [];
  const add = (main, points, end = false) => traces.push({ main, points, end });

  tiles.slice(1).forEach((below, index) => {
    const above = tiles[index];
    const from = above.top + above.height;
    const middle = (from + below.top) / 2;
    const fromLast = tiles.length - 2 - index;
    const [a, b, c, d] = RUNS[fromLast % RUNS.length];
    add(true, [
      [at(a), last.top + 7],
      [at(a), middle + 6],
      [at(b), middle],
      [at(c), middle],
      [at(d), middle - 6],
      [at(d), from - 8],
    ]);
    for (const [share, bend] of LINKS[fromLast % LINKS.length])
      add(false, [
        [at(share), below.top + 6],
        [at(share), middle + 4],
        [at(share) + 8 * bend, middle - 4],
        [at(share) + 8 * bend, from - 6],
      ]);
  });
  // Around the entries, in the margins.
  add(true, [
    [width, bottom + 14],
    [at(0.62), bottom + 14],
    [at(0.59), bottom + 8],
    [at(0.1), bottom + 8],
    [at(0.07), bottom + 14],
    [9, bottom + 14],
    [5, bottom + 8],
    [5, first.top + 26],
    [9, first.top + 20],
    [first.left + 6, first.top + 20],
  ]);
  add(true, [
    [at(0.93), bottom - 4],
    [at(0.93), bottom + 4],
    [width - 9, bottom + 4],
    [width - 5, bottom - 2],
    [width - 5, first.top - 4],
    [width - 11, first.top - 10],
    [at(0.55), first.top - 10],
    [at(0.52), first.top - 4],
    [at(0.52), first.top + 4],
  ]);
  for (const [share, run] of [
    [0.14, 0.13],
    [0.4, 0.1],
    [0.72, 0.1],
  ])
    add(
      false,
      [
        [at(share), bottom - 6],
        [at(share), bottom + 16],
        [at(share) + 8, bottom + 24],
        [at(share + run) + 8, bottom + 24],
      ],
      true,
    );
  add(
    false,
    [
      [at(0.44), first.top + 4],
      [at(0.44), first.top - 4],
      [at(0.42), first.top - 10],
      [at(0.06), first.top - 10],
    ],
    true,
  );

  const chip = [origin.x, origin.y];
  const far = reach(origin, { top: first.top - 10, width, height });
  return traces.map(({ points, main, end }) => {
    const reversed = distance(points[0], chip) > distance(points.at(-1), chip);
    const ordered = (reversed ? [...points].reverse() : points).map(([x, y]) => [round(x), round(y)]);
    const start = Math.min(0.6, (distance(ordered[0], chip) / far) * 0.6);
    const span = Math.max(0.16, Math.min(0.95 - start, (lengthOf(ordered) / far) * 0.6));
    return { points: ordered, main, end: end && !reversed, start, span };
  });
}

const TILE = 40;

/**
 * The ground of the sheet, laid square by square behind the traces.
 * @param {{width: number, height: number, origin: {x: number, y: number}}} sheet
 * @returns {{cols: number, rows: number, cells: number[]}} For every square, row by row, how far
 *   it is from the chip: 0 the nearest, 1 the farthest.
 */
export function groundTiles({ width, height, origin }) {
  const cols = Math.max(1, Math.round(width / TILE));
  const rows = Math.max(1, Math.round(height / TILE));
  const far = Array.from({ length: cols * rows }, (_, index) => {
    const x = (((index % cols) + 0.5) * width) / cols;
    const y = ((Math.floor(index / cols) + 0.5) * height) / rows;
    return distance([x, y], [origin.x, origin.y]);
  });
  const most = Math.max(...far);
  return { cols, rows, cells: far.map(value => value / most) };
}
