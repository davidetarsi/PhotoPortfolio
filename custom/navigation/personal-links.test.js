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

  it('keeps Software in the list but without a link, until its pages are ready', () => {
    const items = navigationItems('/fotografia');
    expect(items[0]).toMatchObject({ label: 'Software', disabled: true });
    expect(items.slice(1).map(item => item.disabled)).toEqual([false, false]);
  });
});
