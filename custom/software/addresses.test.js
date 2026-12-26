import { afterEach, describe, expect, it } from 'vitest';
import { keepPreview, parseProjectSlug, projectHref } from './addresses.js';

const originalUrl = window.location.href;
afterEach(() => window.history.replaceState({}, '', originalUrl));

describe('software addresses', () => {
  it('gives the board and every project their address', () => {
    expect(projectHref(null)).toBe('/software');
    expect(projectHref('packlog')).toBe('/software/packlog');
  });

  it('stays in the preview, so a reload still reads the draft', () => {
    window.history.replaceState({}, '', '/software?preview=1');
    expect(projectHref('packlog')).toBe('/software/packlog?preview=1');
    expect(projectHref(null)).toBe('/software?preview=1');
    expect(keepPreview('/software?categoria=app')).toBe('/software?categoria=app&preview=1');
  });

  it('reads the project from its address only', () => {
    expect(parseProjectSlug('/software/packlog')).toBe('packlog');
    expect(parseProjectSlug('/software/packlog/')).toBe('packlog');
    for (const path of ['/software', '/software/', '/packlog', '/software/a/b', '/software/A', null])
      expect(parseProjectSlug(path)).toBeNull();
  });
});
