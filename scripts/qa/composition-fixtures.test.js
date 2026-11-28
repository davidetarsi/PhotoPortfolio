import { describe, expect, it } from 'vitest';
import { makeCompositionFixtures } from './composition-fixtures.js';
import { albumComposition } from '../../custom/data/photography-layout.config.js';
import { layoutAlbumPrints } from '../../custom/photography/composition/album-layout.js';

describe('photography composition QA fixtures', () => {
  it('returns stable valid default, collision and edge layouts and a deliberately invalid variant', () => {
    for (const mode of ['default', 'collision', 'edge']) {
      const fixture = makeCompositionFixtures(mode);
      expect(fixture.slots).toHaveLength(3);
      expect(fixture.maxVisible).toBe(3);
    }
    expect(makeCompositionFixtures('invalid').slots[0].x).toBeGreaterThan(1);
    expect(() => makeCompositionFixtures('unknown')).toThrow();
  });

  it('keeps the collision scenario recoverable through the complete ordered catalogue', () => {
    const cards = Array.from({ length: 8 }, (_, i) => ({ slug: `album-${i}` }));
    const rects = cards.slice(0, 3).map(({ slug }) => ({ slug, width: 140, height: 100 }));
    const result = layoutAlbumPrints(
      cards,
      { width: 1000, height: 700 },
      rects,
      makeCompositionFixtures('collision'),
    );
    expect(result.placed.length).toBeLessThanOrEqual(3);
    expect([...result.placed.map(item => item.slug), ...result.unplaced]).toEqual(
      cards.map(card => card.slug),
    );
    expect(
      layoutAlbumPrints(cards, { width: 1000, height: 700 }, rects, albumComposition).unplaced,
    ).toHaveLength(5);
  });
});
