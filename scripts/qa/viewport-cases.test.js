import { describe, expect, it } from 'vitest';
import { createWideCases, createZoomCases, readOptionValues, selectQaCases } from './viewport-cases.js';
import { VISUAL_CASES } from './visual/cases.js';

const routes = [
  { path: '/', selector: 'h1' },
  { path: '/fotografia', selector: 'h1' },
  { path: '/software', selector: 'h1' },
  { path: '/contatti', selector: 'h1' },
  { path: '/qa-photo-1', selector: 'h1' },
];

describe('wide browser QA cases', () => {
  it('keeps the visual responsive matrix exact for photography and ultrawide editorial routes', () => {
    const viewport = item => `${item.viewport.width}x${item.viewport.height}`;
    for (const state of ['map', 'album']) {
      expect(
        VISUAL_CASES.filter(item => item.route === '/fotografia' && item.state === state).map(viewport),
      ).toEqual(['320x568', '390x844', '768x1024', '1440x900', '3440x1440']);
    }
    for (const route of ['/', '/software', '/contatti']) {
      expect(VISUAL_CASES.filter(item => item.route === route).map(viewport)).toEqual([
        '390x844',
        '768x1024',
        '1440x900',
        '3440x1440',
      ]);
    }
  });

  it('covers the five requested routes at each wide viewport and loads eight albums on photography', () => {
    const cases = createWideCases(routes);

    expect(cases).toHaveLength(15);
    expect(new Set(cases.map(({ routeInfo }) => routeInfo.path))).toEqual(
      new Set(routes.map(({ path }) => path)),
    );
    expect(new Set(cases.map(({ viewport }) => `${viewport.width}x${viewport.height}`))).toEqual(
      new Set(['1920x1080', '2560x1440', '3440x1440']),
    );
    expect(
      cases.filter(({ routeInfo }) => routeInfo.path === '/fotografia').map(({ scenario }) => scenario),
    ).toEqual(Array.from({ length: 3 }, () => ({ albumCount: 8, longAlbumTitles: true })));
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
    expect(
      readOptionValues(['node', 'qa.js', '--only', 'wide-home-1920x1080', '--out', '/tmp/report'], '--only'),
    ).toEqual(['wide-home-1920x1080']);
    expect(readOptionValues(['node', 'qa.js', '--out', '/tmp/report'], '--only')).toBeNull();
  });
});

describe('200% zoom browser QA cases', () => {
  it('maps common laptop screens at 200% zoom onto their CSS viewports for every route', () => {
    const cases = createZoomCases(routes);

    expect(cases).toHaveLength(10);
    expect(new Set(cases.map(({ viewport }) => `${viewport.width}x${viewport.height}`))).toEqual(
      new Set(['720x450', '640x400']),
    );
    expect(new Set(cases.map(({ routeInfo }) => routeInfo.path))).toEqual(
      new Set(routes.map(({ path }) => path)),
    );
    expect(cases.find(({ scenarioName }) => scenarioName === 'zoom200-fotografia-720x450').scenario).toEqual({
      albumCount: 8,
    });
  });
});
