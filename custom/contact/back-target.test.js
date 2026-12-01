import { describe, expect, it } from 'vitest';
import { backTarget, MAIN_PAGE } from './back-target.js';

const origin = 'https://davidetarsi.com';

describe('backTarget', () => {
  it('goes back when the visitor came from a page of the site', () => {
    expect(backTarget({ referrer: `${origin}/fotografia?categoria=sport`, origin })).toEqual({
      kind: 'history',
    });
  });

  it.each([
    ['no referrer', ''],
    ['another site', 'https://google.com/'],
    ['the dashboard', `${origin}/admin`],
    ['the page itself, reloaded', `${origin}/contatti`],
    ['an unreadable referrer', 'not-a-url'],
  ])('with %s leads to the main page', (_case, referrer) => {
    expect(backTarget({ referrer, origin })).toEqual({ kind: 'link', href: '/fotografia' });
  });

  it('names the main page once', () => {
    expect(MAIN_PAGE).toBe('/fotografia');
  });
});
