import { describe, expect, it } from 'vitest';
import { createWideCases, readOptionValues, selectQaCases } from './viewport-cases.js';

const routes = [
  { path: '/', selector: 'h1' },
  { path: '/fotografia', selector: 'h1' },
  { path: '/software', selector: 'h1' },
  { path: '/about', selector: 'h1' },
  { path: '/qa-photo-1', selector: 'h1' },
];

describe('wide browser QA cases', () => {
  it('covers the five requested routes at each wide viewport and loads eight albums on photography', () => {
    const cases = createWideCases(routes);

    expect(cases).toHaveLength(15);
    expect(new Set(cases.map(({ routeInfo }) => routeInfo.path))).toEqual(new Set(routes.map(({ path }) => path)));
    expect(new Set(cases.map(({ viewport }) => `${viewport.width}x${viewport.height}`))).toEqual(
      new Set(['1920x1080', '2560x1440', '3440x1440']),
    );
    expect(cases.filter(({ routeInfo }) => routeInfo.path === '/fotografia').map(({ scenario }) => scenario))
      .toEqual(Array.from({ length: 3 }, () => ({ albumCount: 8, longAlbumTitles: true })));
  });

  it('selects matching scenario names and rejects filters with no matches', () => {
    const cases = createWideCases(routes);
    const selected = selectQaCases(cases, ['wide-fotografia-1920x1080']);

    expect(selected).toHaveLength(1);
    expect(selected[0].routeInfo.path).toBe('/fotografia');
    expect(() => selectQaCases(cases, ['wide-does-not-exist'])).toThrow(/matched no QA scenarios/);
    expect(() => selectQaCases(cases, [])).toThrow(/requires at least one/);
  });

  it('stops --only values at the next option', () => {
    expect(readOptionValues(['node', 'qa.js', '--only', 'wide-home-1920x1080', '--out', '/tmp/report'], '--only'))
      .toEqual(['wide-home-1920x1080']);
    expect(readOptionValues(['node', 'qa.js', '--out', '/tmp/report'], '--only')).toBeNull();
  });
});
