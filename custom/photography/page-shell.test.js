import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { photographyArrival, photographyFontKey } from './arrival.js';

const page = readFileSync('custom/pages/fotografia.html', 'utf8');

describe('photography page shell', () => {
  it('mounts photography without the global navigation shell or reserved nav height', () => {
    expect(page).not.toMatch(/<header\b/);
    expect(page).toMatch(/<main\b[^>]*id="photography-root"/);
    expect(page).not.toMatch(/<main\b[^>]*class="page-main"[^>]*id="photography-root"/);
    expect(page).toContain(
      '<div id="site-footer" class="personal-theme" data-personal-theme="photography"></div>',
    );
    expect(page.indexOf('id="photography-root"')).toBeLessThan(page.indexOf('id="site-footer"'));
  });

  describe('waiting for the chart that unrolled', () => {
    const hold = readFileSync('public/passage-hold.js', 'utf8');
    const run = () => {
      document.head.innerHTML = '<script type="module" blocking="render" src="/a.js"></script>';
      new Function(hold)();
      return document.querySelectorAll('script[blocking]').length;
    };
    afterEach(() => {
      sessionStorage.clear();
      document.head.replaceChildren();
    });

    it('runs before anything is drawn', () => {
      expect(page.indexOf('<script src="/passage-hold.js"></script>')).toBeGreaterThan(-1);
      expect(page.indexOf('/passage-hold.js')).toBeLessThan(page.indexOf('id="photography-root"'));
    });

    it('keeps the wait when the software page left the chart', () => {
      sessionStorage.setItem(photographyArrival.key, '{}');
      expect(run()).toBe(1);
    });

    it('asks at once for the fonts the software page had in', () => {
      const face = (family, weight) => ({
        family,
        weight,
        style: 'normal',
        unicodeRange: 'U+0-FF',
        load: vi.fn(async () => {}),
      });
      const faces = [face('Caveat', '700'), face('Caveat', '500')];
      Object.defineProperty(document, 'fonts', { value: faces, configurable: true });
      sessionStorage.setItem(
        photographyArrival.key,
        JSON.stringify({ data: { fonts: [photographyFontKey(faces[0])] } }),
      );
      run();
      delete document.fonts;
      expect(faces.map(({ load }) => load.mock.calls.length)).toEqual([1, 0]);
    });

    it('lifts it on every other visit', () => {
      expect(run()).toBe(0);
    });
  });
});
