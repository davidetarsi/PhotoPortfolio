import { describe, expect, it } from 'vitest';
import { legacyAlbumRedirects, legacyRedirectTarget } from './legacy-album-redirects.js';

const sport = { slug: 'sport', title: 'Sport', marker: 1 };

describe('legacyRedirectTarget', () => {
  it('maps the three old section addresses to their categories', () => {
    expect(legacyAlbumRedirects).toEqual({ sport: 'sport', viaggi: 'viaggi', eventi: 'eventi' });
    expect(Object.isFrozen(legacyAlbumRedirects)).toBe(true);
  });

  it('leads an old address to its filtered catalogue once the album is gone', () => {
    expect(legacyRedirectTarget('sport', [{ slug: 'calcio' }], [sport])).toBe('/fotografia?categoria=sport');
  });

  it('keeps an album that still has the old address', () => {
    expect(legacyRedirectTarget('sport', [{ slug: 'sport' }], [sport])).toBeNull();
  });

  it('does nothing when the category does not exist', () => {
    expect(legacyRedirectTarget('sport', [], [])).toBeNull();
  });

  it('does nothing for addresses that were never sections', () => {
    expect(legacyRedirectTarget('calcio', [], [{ slug: 'calcio', title: 'Calcio', marker: 2 }])).toBeNull();
    expect(legacyRedirectTarget('constructor', [], [])).toBeNull();
    expect(legacyRedirectTarget(null, [], [sport])).toBeNull();
  });

  it('does nothing when the albums could not be loaded', () => {
    expect(legacyRedirectTarget('sport', null, [sport])).toBeNull();
  });
});
