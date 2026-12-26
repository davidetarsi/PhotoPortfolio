import { describe, expect, it } from 'vitest';
import { navigationItems } from './personal-links.js';

describe('navigationItems', () => {
  it('marks the current section, ignoring a trailing slash, and software project pages as Software', () => {
    const current = pathname =>
      navigationItems(pathname)
        .filter(item => item.current)
        .map(item => item.href);
    expect(current('/fotografia/')).toEqual(['/fotografia']);
    expect(current('/software/packlog')).toEqual(['/software']);
    expect(current('/')).toEqual([]);
    expect(navigationItems('/fotografia').map(item => item.href)).toEqual([
      '/software',
      '/fotografia',
      '/contatti',
    ]);
    expect(navigationItems('/fotografia').at(-1).label).toBe('Contatti');
    expect(current('/contatti/')).toEqual(['/contatti']);
  });

  it('gives every section its link', () => {
    expect(navigationItems('/contatti').map(item => [item.href, item.disabled])).toEqual([
      ['/software', false],
      ['/fotografia', false],
      ['/contatti', false],
    ]);
  });
});
