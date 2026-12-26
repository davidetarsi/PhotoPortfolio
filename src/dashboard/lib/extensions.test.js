import { describe, expect, it } from 'vitest';
import { areaAt, dashboardExtensions, MAIN_AREA } from './extensions.js';

const area = {
  id: 'recipes',
  label: 'Recipes',
  sections: [{ path: '/recipes', label: 'All', icon: 'M4 4h7' }],
  routes: [{ path: 'recipes', element: null }],
};
const load = config => dashboardExtensions({ default: { mainLabel: 'Photos', areas: [area], ...config } });

describe('dashboardExtensions', () => {
  it('adds nothing without custom/dashboard.jsx', () => {
    expect(dashboardExtensions(undefined)).toEqual({ mainLabel: null, areas: [] });
  });

  it('takes the areas as declared', () => {
    expect(load()).toEqual({ mainLabel: 'Photos', areas: [area] });
  });

  it.each([
    ['no default export', () => dashboardExtensions({}), /export default/],
    ['no name for the photography part', () => load({ mainLabel: '' }), /mainLabel/],
    ['an id the dashboard uses', () => load({ areas: [{ ...area, id: 'site' }] }), /used by the dashboard/],
    ['two areas with one id', () => load({ areas: [area, area] }), /declared twice/],
    ['no sections', () => load({ areas: [{ ...area, sections: [] }] }), /at least one section/],
    [
      'an address outside the area',
      () => load({ areas: [{ ...area, routes: [{ path: 'album/:slug' }] }] }),
      /must start with "\/recipes"/,
    ],
  ])('says what is wrong with %s', (_, run, message) => {
    expect(run).toThrow(message);
  });
});

describe('areaAt', () => {
  it.each([
    ['/', MAIN_AREA],
    ['/album/notte', MAIN_AREA],
    ['/categories', MAIN_AREA],
    ['/recipes', 'recipes'],
    ['/recipes/item/soup', 'recipes'],
    ['/recipes-old', null],
    ['/site', null],
    ['/messages', null],
  ])('%s → %s', (path, expected) => {
    expect(areaAt(path, [area])).toBe(expected);
  });
});
