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
    const roomy = { width: 1920, height: 1080 };
    expect(islandPlacements(roomy, { reservedRects: [] }).map(item => item.scale)).toEqual([1, 1, 1, 1, 1]);
  });

  it('shrinks an island that would come too close to another, only that one', () => {
    // At 1440×900 the shallow water of the first two islands would meet: the bigger one shrinks.
    expect(islandPlacements(wide, { reservedRects: [] }).map(item => item.scale)).toEqual([1, 0.9, 1, 1, 1]);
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

describe('islands never touch each other', () => {
  // Their far shallow water is 34 px wide (17 px out from the coast): two coasts closer than
  // this would merge into one island (Davide, 25/12/2026).
  const SEA_BETWEEN = 34;
  const coast = item => points(islandOutline(item.shape, item.rect, item).path);
  const inPolygon = ([x, y], polygon) => {
    let hit = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const [xi, yi] = polygon[i];
      const [xj, yj] = polygon[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  };
  const toSegment = ([px, py], [ax, ay], [bx, by]) => {
    const dx = bx - ax;
    const dy = by - ay;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(px - ax - t * dx, py - ay - t * dy);
  };
  const toCoast = (point, polygon) =>
    Math.min(...polygon.map((a, i) => toSegment(point, a, polygon[(i + 1) % polygon.length])));
  const gap = (a, b) =>
    a.some(p => inPolygon(p, b)) || b.some(p => inPolygon(p, a))
      ? -1
      : Math.min(...a.map(p => toCoast(p, b)), ...b.map(p => toCoast(p, a)));

  const stages = [
    ...[
      [320, 568],
      [360, 640],
      [390, 844],
      [412, 800],
      [412, 915],
      [448, 840],
      [600, 960],
      [800, 540],
    ].map(([width, height]) => ({ width, height, compact: true })),
    ...[
      [768, 1024],
      [1024, 768],
      [1280, 800],
      [1440, 900],
      [1920, 1080],
    ].map(([width, height]) => ({ width, height, compact: false })),
  ];

  it.each(stages)('keeps open sea between every two islands at $width×$height', ({ compact, ...stage }) => {
    const coasts = islandPlacements(stage, { compact }).map(coast);
    for (let a = 0; a < coasts.length; a++)
      for (let b = a + 1; b < coasts.length; b++)
        expect(gap(coasts[a], coasts[b]), `islands ${a + 1} and ${b + 1}`).toBeGreaterThanOrEqual(
          SEA_BETWEEN,
        );
  });
});

describe('phones keep their islands', () => {
  it.each([
    [360, 640],
    [390, 844],
    [412, 915],
    [448, 840],
  ])('keeps the three album islands on the chart, at least half size, at %i×%i', (width, height) => {
    const list = islandPlacements({ width, height }, { compact: true });
    const albums = list.filter(item => item.shape !== islands.islet);
    expect(albums.map(item => item.number)).toEqual([1, 2, 3]);
    for (const item of albums) expect(item.scale, `island ${item.number}`).toBeGreaterThanOrEqual(0.5);
  });

  it('turns an island over when it would reach for the middle of the screen', () => {
    const list = islandPlacements(phone, { compact: true });
    const [right, left] = list;
    const middle = phone.width / 2;
    const box = item => islandOutline(item.shape, item.rect, item).bounds;
    // The second island stands on the left: most of it now lies left of its spot.
    const second = box(left);
    expect(second.left + second.width / 2).toBeLessThan(left.rect.left + left.rect.width / 2);
    expect(box(right).left + box(right).width / 2).toBeGreaterThan(middle - 40);
  });
});

describe('the phone sheet (docs/design/carta-telefono-fissa.md)', () => {
  const sheetAt = (stage, unit, left = 0) => ({ left, top: 0, width: 412 * unit, height: 772 * unit, unit });
  const title = unit => [
    { id: 'intro', left: 16 * unit, top: 16 * unit, width: 320 * unit, height: 104 * unit },
  ];
  const drawn = (stage, frame) =>
    islandPlacements(stage, {
      compact: true,
      frame,
      reservedRects: title(frame.unit).map(r => ({ ...r, left: r.left + frame.left })),
    }).map(item => ({ item, outline: islandOutline(item.shape, item.rect, item) }));
  const reference = drawn({ width: 412, height: 772 }, sheetAt(null, 1));

  it.each([
    ['a longer phone', { width: 430, height: 932 }, 430 / 412, 0],
    ['a bigger phone', { width: 600, height: 1200 }, 600 / 412, 0],
    ['a stubbier phone', { width: 412, height: 717 }, 717 / 772, (412 - 412 * (717 / 772)) / 2],
  ])('draws the same islands on the same spots of the sheet on %s', (_, stage, unit, left) => {
    const frame = sheetAt(stage, unit, left);
    const islandsHere = drawn(stage, frame);
    expect(islandsHere.map(({ item }) => [item.number, item.scale, item.mirror])).toEqual(
      reference.map(({ item }) => [item.number, item.scale, item.mirror]),
    );
    islandsHere.forEach(({ outline }, index) => {
      const want = reference[index].outline.bounds;
      expect(outline.bounds.left).toBeCloseTo(left + want.left * unit, 0);
      expect(outline.bounds.top).toBeCloseTo(want.top * unit, 0);
      expect(outline.bounds.width).toBeCloseTo(want.width * unit, 0);
    });
  });
});
