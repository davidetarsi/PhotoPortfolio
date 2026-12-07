import { describe, expect, it } from 'vitest';
import { MENU_EDGE, foldAt, menuMotion, middleCrease, tornEdge } from './paper-fold.js';

describe('tornEdge', () => {
  it('draws the same torn edge for the same seed, so the menu looks the same every time', () => {
    expect(tornEdge(48271)).toBe(tornEdge(48271));
    expect(tornEdge(48271)).not.toBe(tornEdge(7));
  });

  it('keeps the edge Davide chose', () => {
    expect(MENU_EDGE).toBe(tornEdge(48271));
  });

  it('runs across the whole top, within a few pixels, then closes along the bottom', () => {
    const points = MENU_EDGE.replace(/^polygon\(|\)$/g, '').split(', ');
    expect(points).toHaveLength(93);
    expect(points.at(-2)).toBe('100% 100%');
    expect(points.at(-1)).toBe('0% 100%');
    for (const point of points.slice(0, -2)) {
      const [, y] = point.match(/% ([\d.]+)px$/);
      expect(Number(y)).toBeGreaterThanOrEqual(0.5);
      expect(Number(y)).toBeLessThan(20);
    }
  });
});

describe('foldAt', () => {
  // Layout positions, not on-screen boxes: the sheet may be mid-animation when it measures.
  const piece = (top, height) => {
    const el = document.createElement('div');
    Object.defineProperty(el, 'offsetTop', { value: top });
    Object.defineProperty(el, 'offsetHeight', { value: height });
    // On screen the folded pieces are squashed: these boxes must not be used.
    el.getBoundingClientRect = () => ({ top: top * 0.4, bottom: (top + height) * 0.4, height: height * 0.4 });
    return el;
  };

  it('turns the pieces above the crease around the crease, and marks the first one below it', () => {
    const pieces = [piece(100, 60), piece(160, 48), piece(208, 48), piece(256, 48), piece(304, 60)];
    foldAt(pieces, 2);
    expect(pieces.slice(0, 3).map(el => el.dataset.fold)).toEqual(['flap', 'flap', 'flap']);
    // Each flap piece turns around the same line: the bottom of the third piece, at 256px.
    expect(pieces.slice(0, 3).map(el => el.style.getPropertyValue('--fold-origin'))).toEqual([
      '156px',
      '96px',
      '48px',
    ]);
    expect(pieces[3].dataset.fold).toBe('crease');
    expect(pieces[4].dataset.fold).toBe('base');
  });
});

describe('middleCrease', () => {
  const piece = (top, height) => {
    const el = document.createElement('div');
    Object.defineProperty(el, 'offsetTop', { value: top });
    Object.defineProperty(el, 'offsetHeight', { value: height });
    return el;
  };

  it('folds the sheet at the join between pieces closest to its middle', () => {
    // Title 80, three links of 44, the last one taller with the bottom margin: 0–272, middle 136.
    const pieces = [piece(0, 80), piece(80, 44), piece(124, 44), piece(168, 104)];
    expect(middleCrease(pieces)).toBe(1);
  });

  it('always leaves a piece under the crease', () => {
    expect(middleCrease([piece(0, 20), piece(20, 300)])).toBe(0);
    expect(middleCrease([piece(0, 300), piece(300, 20)])).toBe(0);
  });

  it('has no crease with fewer than two pieces', () => {
    expect(middleCrease([piece(0, 80)])).toBe(-1);
  });
});

describe('menuMotion', () => {
  it('moves only when the system allows motion', () => {
    expect(menuMotion({ matchMedia: () => ({ matches: false }) })).toBe(true);
    expect(menuMotion({ matchMedia: () => ({ matches: true }) })).toBe(false);
    expect(menuMotion({})).toBe(false);
  });
});
