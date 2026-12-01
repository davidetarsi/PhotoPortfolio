import { describe, expect, it } from 'vitest';
import { backTarget, MAIN_PAGE } from './back-target.js';

const origin = 'https://davidetarsi.com';

describe('backTarget', () => {
  it('goes back when the visitor came from a page of the site', () => {
    expect(
      backTarget({ referrer: `${origin}/fotografia?categoria=sport`, origin, historyLength: 3 }),
    ).toEqual({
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
    expect(backTarget({ referrer, origin, historyLength: 3 })).toEqual({ kind: 'link', href: '/fotografia' });
  });

  it('leads to the main page in a new tab opened from the site, which has nothing to go back to', () => {
    expect(backTarget({ referrer: `${origin}/fotografia`, origin, historyLength: 1 })).toEqual({
      kind: 'link',
      href: '/fotografia',
    });
  });

  it('names the main page once', () => {
    expect(MAIN_PAGE).toBe('/fotografia');
  });
});
