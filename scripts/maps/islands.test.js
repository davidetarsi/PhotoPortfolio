// @vitest-environment node
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { generateIslands } from './islands.js';

const naturalEarthLand = JSON.parse(
  gunzipSync(readFileSync(new URL('./data/ne_10m_land.geojson.gz', import.meta.url))).toString(),
);
const data = generateIslands({ naturalEarthLand });

function inside([x, y], ring) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
const span = coast => ({
  minX: Math.min(...coast.map(([x]) => x)),
  maxX: Math.max(...coast.map(([x]) => x)),
  minY: Math.min(...coast.map(([, y]) => y)),
  maxY: Math.max(...coast.map(([, y]) => y)),
});

describe('the five islands', () => {
  it('gives five islands and an islet, each with a detailed coast', () => {
    expect(data.schemaVersion).toBe(1);
    expect(data.islands).toHaveLength(5);
    for (const island of [...data.islands, data.islet])
      expect(island.coast.length).toBeGreaterThanOrEqual(100);
  });

  it('is the same at every run', () => {
    expect(generateIslands({ naturalEarthLand })).toEqual(data);
  });

  it('keeps every rock in the water and out from under the print', () => {
    for (const island of [...data.islands, data.islet]) {
      for (const rock of island.rocks) {
        expect(inside(rock.at, island.coast)).toBe(false);
        const [x, y] = rock.at;
        expect(Math.abs(x) < 0.52 && y > -0.03).toBe(false);
      }
    }
  });

  it('shows each island as approved: above, on one side, on both', () => {
    const [one, two, three, four, five] = data.islands.map(island => span(island.coast));
    // 1: only above, within the print's width.
    const oneAbove = data.islands[0].coast.filter(([, y]) => y < 0);
    expect(Math.max(...oneAbove.map(([x]) => Math.abs(x)))).toBeLessThanOrEqual(0.5);
    // 2: out on the right only.
    expect(two.maxX).toBeGreaterThan(0.6);
    expect(two.minX).toBeGreaterThan(-0.5);
    // 3: with its tape under the gulf (as approved), its western lobe reaches far out on the left.
    expect(three.minX).toBeLessThan(-1);
    // 4: out on the left, and the highest above the tape.
    expect(four.minX).toBeLessThan(-0.5);
    expect(four.minY).toBe(Math.min(one.minY, two.minY, three.minY, four.minY, five.minY));
    // 5: out on both sides, long and low.
    expect(five.minX).toBeLessThan(-0.5);
    expect(five.maxX).toBeGreaterThan(0.5);
    expect(five.maxX - five.minX).toBeGreaterThan(2 * (five.maxY - five.minY));
  });

  it('tapes the third island on the land under its gulf', () => {
    expect(inside([0, 0.01], data.islands[2].coast)).toBe(true);
  });
});
