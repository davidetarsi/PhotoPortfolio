import { describe, expect, it } from 'vitest';
import { overlaps, sameRects } from './rects.js';

describe('sameRects', () => {
  const a = [{ slug: 'x', left: 0, top: 0, width: 10, height: 10 }];
  it('ignores sub-tolerance noise and catches real moves, lengths and identities', () => {
    expect(sameRects(a, [{ slug: 'x', left: 0.04, top: 0, width: 10, height: 10 }])).toBe(true);
    expect(sameRects(a, [{ slug: 'x', left: 1, top: 0, width: 10, height: 10 }])).toBe(false);
    expect(sameRects(a, [])).toBe(false);
    const bySlug = { sameIdentity: (p, n) => p.slug === n.slug };
    expect(sameRects(a, [{ slug: 'y', left: 0, top: 0, width: 10, height: 10 }], bySlug)).toBe(false);
  });
});

describe('overlaps', () => {
  it('accepts edges or sizes and treats touching rectangles as apart', () => {
    expect(
      overlaps({ left: 0, top: 0, right: 10, bottom: 10 }, { left: 5, top: 5, width: 10, height: 10 }),
    ).toBe(true);
    expect(
      overlaps({ left: 0, top: 0, right: 10, bottom: 10 }, { left: 10, top: 0, width: 5, height: 5 }),
    ).toBe(false);
  });
});
