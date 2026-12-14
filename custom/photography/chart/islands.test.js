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
    // One print on the first phone spot, right under the title block.
    const list = islandPlacements([print(213, 207, 120, 160)], phone, { compact: true });
    expect(list).toHaveLength(4);
    expect(list.map(item => item.free)).toEqual([false, true, true, true]);
    expect(list[3].shape).toBe(islands.islet);
  });

  it('leaves the free islet out on a phone where a print hangs over its spot', () => {
    const list = islandPlacements([print(213, 207, 120, 160), print(20, 560, 120, 160)], phone, {
      compact: true,
    });
    expect(list.some(item => item.shape === islands.islet)).toBe(false);
  });
});

describe('islands keep off what is on the chart', () => {
  const outline = item => islandOutline(item.shape, item.rect, item);

  it('keeps every island at full size when nothing is in the way', () => {
    const list = islandPlacements([print(100, 300)], wide, { reservedRects: [] });
    expect(list.map(item => item.scale)).toEqual([1, 1, 1, 1, 1]);
  });

  it('shrinks a free island that would reach the menu rose, just enough to keep off it', () => {
    const whole = outline(islandPlacements([print(100, 300)], wide)[1]).bounds;
    const rose = {
      id: 'compass',
      left: 0,
      top: whole.top + whole.height * 0.9,
      width: wide.width,
      height: 100,
    };
    const item = islandPlacements([print(100, 300)], wide, { reservedRects: [rose] })[1];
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

  it('shrinks a free island around its middle, where it stands, not towards a tape', () => {
    const rect = { left: 500, top: 200, width: 200, height: 280 };
    const whole = islandOutline(islands.islands[1], rect, { free: true }).bounds;
    const half = islandOutline(islands.islands[1], rect, { free: true, scale: 0.5 }).bounds;
    expect(half.left + half.width / 2).toBeCloseTo(whole.left + whole.width / 2, 0);
    expect(half.top + half.height / 2).toBeCloseTo(whole.top + whole.height / 2, 0);
  });

  it('leaves a free island off the chart when even the smallest would cross the title block', () => {
    const intro = { id: 'intro', left: 0, top: 0, width: wide.width, height: wide.height * 0.5 };
    const list = islandPlacements([print(100, 500)], wide, { reservedRects: [intro] });
    expect(list.some(item => item.shape === islands.islands[1])).toBe(false);
    expect(list.some(item => item.shape === islands.islands[3])).toBe(false);
  });

  it('keeps an album island whole when only its edge slips under the title block', () => {
    const own = print(454, 222, 216, 252);
    const intro = { id: 'intro', left: 31, top: 27, width: 547, height: 175 };
    const item = islandPlacements([print(100, 400), own], wide, { reservedRects: [intro] })[1];
    expect(item.scale).toBe(1);
  });

  it('shrinks an album island that would pass under the next print', () => {
    const first = print(100, 400);
    const whole = outline(islandPlacements([first, print(900, 100)], wide)[0]);
    const lobe = whole.bounds;
    const second = print(lobe.left + lobe.width * 0.5, lobe.top + 5 - 300, 200, 300);
    const item = islandPlacements([first, second], wide, { reservedRects: [] })[0];
    expect(item.scale).toBeLessThan(1);
    for (const point of points(outline(item).path)) expect(inside(point, second)).toBe(false);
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
