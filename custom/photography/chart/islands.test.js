import { describe, expect, it } from 'vitest';
import { islandOutline, islandPlacements, MAX_ISLAND_SCALE } from './islands.js';
import islands from '../geo/generated/islands.json';
import { albumComposition } from '../../data/photography-layout.config.js';

const wide = { width: 1440, height: 900 };
const phone = { width: 390, height: 844 };
const print = (left, top, width = 200, height = 300) => ({ slug: `p${left}`, left, top, width, height });
const points = path =>
  [...path.matchAll(/[ML]?(-?[\d.]+),(-?[\d.]+)/g)].map(m => [Number(m[1]), Number(m[2])]);
const inside = ([x, y], rect) =>
  x > rect.left && x < rect.left + rect.width && y > rect.top && y < rect.top + rect.height;

describe('islandOutline', () => {
  it('scales with its spot up to 200 px', () => {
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

  it('shrinks around its middle, where it stands', () => {
    const rect = { left: 500, top: 200, width: 200, height: 280 };
    const whole = islandOutline(islands.islands[1], rect).bounds;
    const half = islandOutline(islands.islands[1], rect, { scale: 0.5 }).bounds;
    expect(half.left + half.width / 2).toBeCloseTo(whole.left + whole.width / 2, 0);
    expect(half.top + half.height / 2).toBeCloseTo(whole.top + whole.height / 2, 0);
  });
});

describe('islandPlacements', () => {
  it('puts the five islands on their spots, whole, with no album needed', () => {
    const list = islandPlacements(wide);
    expect(list).toHaveLength(5);
    list.forEach((item, index) => {
      const spot = albumComposition.slots[index];
      expect(item.number).toBe(index + 1);
      expect(item.shape).toBe(islands.islands[index]);
      expect(item.rect.left + item.rect.width / 2).toBeCloseTo(spot.x * wide.width, 6);
      expect(item.rect.top + item.rect.height / 2).toBeCloseTo(spot.y * wide.height, 6);
    });
  });

  it('gives phones their three islands and the islet, always', () => {
    const list = islandPlacements(phone, { compact: true });
    expect(list.map(item => item.shape)).toEqual([...islands.islands.slice(0, 3), islands.islet]);
  });
});

describe('islands keep off what is on the chart', () => {
  const outline = item => islandOutline(item.shape, item.rect, item);

  it('keeps every island at full size when nothing is in the way', () => {
    expect(islandPlacements(wide, { reservedRects: [] }).map(item => item.scale)).toEqual([1, 1, 1, 1, 1]);
  });

  it('shrinks an island that would reach the menu rose, just enough to keep off it', () => {
    const whole = outline(islandPlacements(wide)[1]).bounds;
    const rose = {
      id: 'compass',
      left: 0,
      top: whole.top + whole.height * 0.9,
      width: wide.width,
      height: 100,
    };
    const item = islandPlacements(wide, { reservedRects: [rose] }).find(island => island.number === 2);
    expect(item.number).toBe(2);
    expect(item.scale).toBeLessThan(1);
    for (const point of points(outline(item).path)) expect(inside(point, rose)).toBe(false);
    // One step bigger would reach it (with the few px kept clear).
    const near = { left: rose.left - 4, top: rose.top - 4, width: rose.width + 8, height: rose.height + 8 };
    const bigger = outline({ ...item, scale: item.scale + 0.1 });
    expect(
      [...points(bigger.path), ...bigger.rocks.map(rock => [rock.x, rock.y])].some(point =>
        inside(point, near),
      ),
    ).toBe(true);
  });

  it('leaves an island off the chart when even the smallest would cross the title block', () => {
    const intro = { id: 'intro', left: 0, top: 0, width: wide.width, height: wide.height * 0.5 };
    const list = islandPlacements(wide, { reservedRects: [intro] });
    expect(list.some(item => item.shape === islands.islands[1])).toBe(false);
    expect(list.some(item => item.shape === islands.islands[3])).toBe(false);
  });
});

describe('islandBounds', () => {
  it('gives the area of every island, for the depths to keep out of', async () => {
    const { islandBounds } = await import('./islands.js');
    const list = islandBounds(wide);
    expect(list).toHaveLength(5);
    for (const rect of list) expect(rect.width > 0 && rect.height > 0).toBe(true);
  });
});
