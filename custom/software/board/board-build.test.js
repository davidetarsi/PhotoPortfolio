import { describe, expect, it } from 'vitest';
import { groundTiles, menuTraces } from './board-build.js';

// The sheet as the CSS lays it out: title and "Chiudi" in the first 66 px, then the entries.
function sheet(width, { entries = 3, entryHeight = 48 } = {}) {
  const side = width <= 600 ? 23 : 35;
  const tiles = Array.from({ length: entries }, (_, index) => ({
    left: side,
    top: 90 + index * (entryHeight + 16),
    width: width - 2 * side,
    height: entryHeight,
  }));
  const last = tiles.at(-1);
  return { width, height: last.top + last.height + 34, tiles, origin: { x: width * 0.67, y: 239 } };
}
const HEADER_BOTTOM = 66;
const length = points =>
  points.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - points[i][0], y - points[i][1]), 0);

describe('menuTraces', () => {
  it.each([
    [320, {}],
    [390, {}],
    [640, {}],
    [390, { entries: 5 }],
    [390, { entries: 1 }],
    [320, { entryHeight: 70 }],
  ])('stays under the title and inside the sheet, %i px wide %j', (width, options) => {
    const size = sheet(width, options);
    const traces = menuTraces(size);
    expect(traces.length).toBeGreaterThan(4);
    for (const { points } of traces) {
      expect(length(points)).toBeGreaterThan(10);
      for (const [x, y] of points) {
        expect(y).toBeGreaterThan(HEADER_BOTTOM + 4);
        expect(y).toBeLessThanOrEqual(size.height);
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(width);
      }
    }
  });

  it('runs in the spaces between the entries, where it can be seen', () => {
    const size = sheet(390);
    const inGap = menuTraces(size).filter(({ points }) =>
      points.some(([, y], i) => i > 0 && y === points[i - 1][1] && y > 138 && y < 154),
    );
    expect(inGap.length).toBeGreaterThan(0);
  });

  it('starts every trace from its end nearest to the chip, the nearest first', () => {
    const size = sheet(390);
    const from = ([x, y]) => Math.hypot(x - size.origin.x, y - size.origin.y);
    const traces = menuTraces(size);
    for (const { points, start, span } of traces) {
      expect(from(points[0])).toBeLessThanOrEqual(from(points.at(-1)));
      expect(start).toBeGreaterThanOrEqual(0);
      expect(start + span).toBeLessThanOrEqual(1);
    }
    const byDistance = [...traces].sort((a, b) => from(a.points[0]) - from(b.points[0]));
    expect(byDistance[0].start).toBeLessThanOrEqual(byDistance.at(-1).start);
  });
});

describe('groundTiles', () => {
  it('covers the sheet with squares, the nearest to the chip first', () => {
    const { cols, rows, cells } = groundTiles({ width: 390, height: 300, origin: { x: 262, y: 239 } });
    expect(cells).toHaveLength(cols * rows);
    expect(390 / cols / (300 / rows)).toBeGreaterThan(0.75);
    expect(390 / cols / (300 / rows)).toBeLessThan(1.33);
    expect(Math.min(...cells)).toBeLessThan(0.1);
    expect(Math.max(...cells)).toBe(1);
    expect(cells[0]).toBe(1);
  });
});
