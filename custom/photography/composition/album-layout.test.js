import { describe, expect, it } from 'vitest';
import { chartCards, layoutAlbumPrints } from './album-layout.js';
import { albumComposition as siteComposition } from '../../data/photography-layout.config.js';

const cards = Array.from({ length: 8 }, (_, index) => ({
  slug: `qa-${index + 1}`,
  title: `Album ${index + 1}`,
}));
const sizes = cards.map(({ slug }) => ({ slug, width: 160, height: 180 }));
const composition = {
  maxVisible: 3,
  slots: [
    { x: 0.2, y: 0.4 },
    { x: 0.7, y: 0.3 },
    { x: 0.6, y: 0.8 },
  ],
  gap: 8,
  focusMargin: 4,
};

describe('layoutAlbumPrints', () => {
  it('partitions without growing the chart or losing albums', () => {
    const out = layoutAlbumPrints(cards, { width: 1200, height: 900 }, sizes, composition);

    expect(out.placed.map(({ slug }) => slug)).toEqual(['qa-1', 'qa-2', 'qa-3']);
    expect(out.unplaced).toEqual(['qa-4', 'qa-5', 'qa-6', 'qa-7', 'qa-8']);

    const small = layoutAlbumPrints(cards, { width: 100, height: 80 }, sizes, composition);
    expect(small.placed).toEqual([]);
    expect(small.unplaced).toHaveLength(8);
  });

  it('keeps all cards unplaced when configuration or stage is invalid', () => {
    expect(layoutAlbumPrints(cards, { width: 0, height: 80 }, sizes, composition)).toEqual({
      placed: [],
      unplaced: cards.map(({ slug }) => slug),
    });
    expect(
      layoutAlbumPrints(cards, { width: 1200, height: 900 }, sizes, {
        ...composition,
        maxVisible: 4,
      }),
    ).toEqual({ placed: [], unplaced: cards.map(({ slug }) => slug) });
  });

  it('rejects missing sizes and invalid slots without losing candidates', () => {
    const out = layoutAlbumPrints(cards, { width: 1200, height: 900 }, sizes.slice(1), {
      ...composition,
      slots: [{ x: Number.NaN, y: 0.5 }, { x: 1.2, y: 0.5 }, ...composition.slots.slice(2)],
    });

    expect(out.placed).toEqual([]);
    expect(out.unplaced).toEqual(cards.map(({ slug }) => slug));
  });

  it('fails closed for null slot entries and treats null measurements as missing', () => {
    expect(
      layoutAlbumPrints(cards.slice(0, 1), { width: 390, height: 844 }, sizes, {
        maxVisible: 1,
        slots: [null],
        gap: 8,
        focusMargin: 4,
      }),
    ).toEqual({ placed: [], unplaced: ['qa-1'] });

    expect(layoutAlbumPrints(cards.slice(0, 1), { width: 1200, height: 900 }, [null], composition)).toEqual({
      placed: [],
      unplaced: ['qa-1'],
    });
  });

  it('avoids reserved regions, adjacent placements, and focus-margin collisions', () => {
    const out = layoutAlbumPrints(
      cards.slice(0, 3),
      { width: 800, height: 600 },
      sizes,
      {
        maxVisible: 3,
        slots: [
          { x: 0.7, y: 0.5 },
          { x: 0.7, y: 0.5 },
          { x: 0.7, y: 0.5 },
        ],
        gap: 8,
        focusMargin: 4,
      },
      { reservedRects: [{ left: 0, top: 0, width: 400, height: 600 }] },
    );

    expect(out.placed).toHaveLength(1);
    expect(out.unplaced).toHaveLength(2);
    const rect = out.placed[0].rect;
    expect(rect.left - 4).toBeGreaterThanOrEqual(400 + 8);
    expect(rect.left + rect.width + 4).toBeLessThanOrEqual(800);
  });

  it('fails closed when a reserved rectangle is invalid', () => {
    const out = layoutAlbumPrints(cards, { width: 1200, height: 900 }, sizes, composition, {
      reservedRects: [{ left: Number.NaN, top: 0, width: 100, height: 100 }],
    });

    expect(out.placed).toEqual([]);
    expect(out.unplaced).toHaveLength(cards.length);
  });

  it('is deterministic and does not mutate frozen inputs', () => {
    const frozenCards = Object.freeze(cards.map(card => Object.freeze({ ...card })));
    const frozenSizes = Object.freeze(sizes.map(size => Object.freeze({ ...size })));
    const frozenConfig = Object.freeze({
      ...composition,
      slots: Object.freeze(composition.slots.map(slot => Object.freeze({ ...slot }))),
    });
    const first = layoutAlbumPrints(frozenCards, { width: 1200, height: 900 }, frozenSizes, frozenConfig);
    const second = layoutAlbumPrints(frozenCards, { width: 1200, height: 900 }, frozenSizes, frozenConfig);

    expect(second).toEqual(first);
    expect(frozenCards.map(({ slug }) => slug)).toEqual(cards.map(({ slug }) => slug));
  });
});

describe('chartCards', () => {
  const albums = Array.from({ length: 8 }, (_, index) => ({ slug: `a${index + 1}`, featured: false }));
  const featuring = (...numbers) =>
    albums.map(card => ({ ...card, featured: numbers.includes(Number(card.slug.slice(1))) }));
  const slugs = list => list.map(({ slug }) => slug);

  it('without featured albums shows the first three', () => {
    expect(slugs(chartCards(albums, siteComposition))).toEqual(['a1', 'a2', 'a3']);
  });

  it('shows only the featured albums, in the given order', () => {
    expect(slugs(chartCards(featuring(6, 2), siteComposition))).toEqual(['a2', 'a6']);
  });

  it('shows at most five featured albums', () => {
    expect(slugs(chartCards(featuring(1, 2, 3, 5, 6, 7), siteComposition))).toEqual([
      'a1',
      'a2',
      'a3',
      'a5',
      'a6',
    ]);
  });

  it('accepts a missing list', () => {
    expect(chartCards(null, siteComposition)).toEqual([]);
  });

  it('takes both limits from the composition settings', () => {
    const settings = { maxVisible: 2, fallbackVisible: 1 };
    expect(slugs(chartCards(albums, settings))).toEqual(['a1']);
    expect(slugs(chartCards(featuring(1, 2, 3), settings))).toEqual(['a1', 'a2']);
  });
});
