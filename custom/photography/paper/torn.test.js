import { describe, expect, it } from 'vitest';
import { seedOf, tiltOf, tornOutline } from './torn.js';

const points = outline =>
  [...outline.matchAll(/([\d.]+)% ([\d.]+)%/g)].map(m => [Number(m[1]), Number(m[2])]);
const inset = outline => Math.max(...points(outline).map(([x, y]) => Math.min(x, y, 100 - x, 100 - y)));

describe('torn paper', () => {
  it('gives the same outline for the same seed and a different one for another', () => {
    expect(tornOutline(seedOf('sport'))).toBe(tornOutline(seedOf('sport')));
    expect(tornOutline(seedOf('sport'))).not.toBe(tornOutline(seedOf('around-the-world')));
  });

  it('draws a polygon around all four sides', () => {
    const outline = tornOutline(7);
    expect(outline).toMatch(/^polygon\(/);
    expect(points(outline)).toHaveLength(96);
  });

  it('keeps every point inside the box, closer to the edge with a smaller amplitude', () => {
    for (const [x, y] of points(tornOutline(7))) {
      for (const value of [x, y]) {
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(100);
      }
    }
    for (const seed of [1, 7, 311, 48271, seedOf('x'.repeat(80))]) {
      expect(inset(tornOutline(seed))).toBeLessThanOrEqual(2.6);
      expect(inset(tornOutline(seed, 0.4))).toBeLessThanOrEqual(1.04);
    }
  });

  it('tilts between -3 and 3 degrees', () => {
    for (const slug of ['a', 'sport', 'around-the-world', 'x'.repeat(80)]) {
      expect(Math.abs(tiltOf(seedOf(slug)))).toBeLessThanOrEqual(3);
    }
  });

  it('seeds with a positive integer, also for the empty string', () => {
    expect(Number.isInteger(seedOf(''))).toBe(true);
    expect(seedOf('')).toBeGreaterThan(0);
    expect(seedOf('sport')).toBe(seedOf('sport'));
  });
});
