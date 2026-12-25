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

describe('the route on the phone sheet', () => {
  it('runs through the spots of the sheet, not of the stage, and sags with it', () => {
    const frame = { left: 15, top: 0, width: 382, height: 716, unit: 382 / 412 };
    const points = routePoints(
      [
        { x: 0.5, y: 0.5 },
        { x: 0.25, y: 1 },
      ],
      { width: 412, height: 900 },
      frame,
    );
    expect(points).toEqual([
      { x: 206, y: 358 },
      { x: 110.5, y: 716 },
    ]);
    expect(routePath(points, { width: 412, height: 900 }, frame)).toContain(
      `${Math.round((358 + 716 * 0.12) * 10) / 10}`,
    );
  });
});
