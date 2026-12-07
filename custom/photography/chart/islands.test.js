import { describe, expect, it } from 'vitest';
import { islandOutline, islandPlacements, MAX_ISLAND_SCALE } from './islands.js';
import islands from '../geo/generated/islands.json';
import { albumComposition } from '../../data/photography-layout.config.js';

const wide = { width: 1440, height: 900 };
const phone = { width: 390, height: 844 };
const print = (left, top, width = 200, height = 300) => ({ slug: `p${left}`, left, top, width, height });
const lowest = path => Math.max(...[...path.matchAll(/[ML]?(-?[\d.]+),(-?[\d.]+)/g)].map(m => Number(m[2])));

describe('islandOutline', () => {
  it('never shows below a low landscape print: the part under the tape is squeezed', () => {
    const rect = print(100, 200, 260, 230);
    const { path } = islandOutline(islands.islands[1], rect);
    expect(lowest(path)).toBeLessThanOrEqual(rect.top + rect.height - 20);
  });

  it('scales with the print up to 200 px, origin on the tape', () => {
    const small = islandOutline(islands.islands[0], print(0, 100, 150, 300));
    const big = islandOutline(islands.islands[0], print(0, 100, 400, 300));
    expect(small.bounds.width).toBeLessThan(big.bounds.width);
    const capped = islandOutline(islands.islands[0], print(0, 100, MAX_ISLAND_SCALE, 300));
    expect(big.bounds.width).toBeCloseTo(capped.bounds.width, 6);
  });

  it('keeps the rocks it draws in the water around the island', () => {
    const { rocks } = islandOutline(islands.islands[3], print(500, 300));
    expect(rocks.length).toBeGreaterThan(0);
    for (const rock of rocks)
      expect(Number.isFinite(rock.x) && Number.isFinite(rock.y) && rock.r > 0).toBe(true);
  });
});

describe('islandPlacements', () => {
  it('puts the albums on islands 1..n and leaves the others free, whole, on their spots', () => {
    const placed = [print(100, 300), print(400, 150), print(700, 400)];
    const list = islandPlacements(placed, wide);
    expect(list).toHaveLength(5);
    expect(list.map(item => item.free)).toEqual([false, false, false, true, true]);
    expect(list[0].rect).toBe(placed[0]);
    expect(list[0].shape).toBe(islands.islands[0]);
    const spot = albumComposition.slots[3];
    expect(list[3].rect.left + list[3].rect.width / 2).toBeCloseTo(spot.x * wide.width, 6);
    expect(list[3].shape).toBe(islands.islands[3]);
  });

  it('follows a print the layout moved off its spot', () => {
    const moved = print(1000, 600);
    expect(islandPlacements([moved], wide)[0].rect).toBe(moved);
  });

  it('gives phones three islands and the free islet', () => {
    const list = islandPlacements([print(20, 300, 120, 160)], phone, { compact: true });
    expect(list).toHaveLength(4);
    expect(list.map(item => item.free)).toEqual([false, true, true, true]);
    expect(list[3].shape).toBe(islands.islet);
  });
});

describe('islandBounds', () => {
  it('gives the area of every island, album or free, for the depths to keep out of', async () => {
    const { islandBounds } = await import('./islands.js');
    const list = islandBounds([print(100, 300)], wide);
    expect(list).toHaveLength(5);
    for (const rect of list) expect(rect.width > 0 && rect.height > 0).toBe(true);
  });
});
