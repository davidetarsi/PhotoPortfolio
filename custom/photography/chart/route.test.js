import { describe, expect, it } from 'vitest';
import { rhumbLines, routePath, routePoints } from './route.js';

const stage = { width: 600, height: 400 };

describe('pencil route', () => {
  it('runs from island spot to island spot, in order, whatever the prints do', () => {
    expect(
      routePoints(
        [
          { x: 0.1, y: 0.25 },
          { x: 0.5, y: 0.5 },
        ],
        stage,
      ),
    ).toEqual([
      { x: 60, y: 100 },
      { x: 300, y: 200 },
    ]);
  });

  it('skips spots that are not finite', () => {
    expect(routePoints([{ x: Number.NaN, y: 0 }], stage)).toEqual([]);
  });

  it('draws no line for zero or one album', () => {
    expect(routePath([], stage)).toBe('');
    expect(routePath([{ x: 1, y: 1 }], stage)).toBe('');
  });

  it('bends each leg downwards, one cubic per pair of albums', () => {
    expect(
      routePath(
        [
          { x: 0, y: 0 },
          { x: 100, y: 50 },
        ],
        stage,
      ),
    ).toBe('M0 0C40 48 60 98 100 50');
    const five = Array.from({ length: 5 }, (_, i) => ({ x: i * 10, y: 0 }));
    expect(routePath(five, stage).match(/C/g)).toHaveLength(4);
  });
});

describe('rhumb lines', () => {
  it('draws 32 lines from the centre, one major every four, long enough to leave the stage', () => {
    const lines = rhumbLines({ x: 50, y: 50 }, { width: 100, height: 100 });
    expect(lines).toHaveLength(32);
    expect(lines.filter(line => line.major)).toHaveLength(8);
    for (const line of lines) {
      expect(line.x1).toBe(50);
      expect(line.y1).toBe(50);
      expect(Math.hypot(line.x2 - 50, line.y2 - 50)).toBeGreaterThanOrEqual(Math.hypot(100, 100));
    }
  });
});
