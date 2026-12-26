// @vitest-environment node
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const html = readFileSync(path.join(import.meta.dirname, '../pages/software.html'), 'utf8');

describe('the shell of the software page', () => {
  it('has the board, whose menu is part of the page, then the footer of the site in the software colours', () => {
    expect(html).toContain('<main id="software-root"></main>');
    expect(html).not.toMatch(/site-nav/);
    expect(html).toContain(
      '<div id="site-footer" class="personal-theme" data-personal-theme="software"></div>',
    );
    expect(html.indexOf('id="software-root"')).toBeLessThan(html.indexOf('id="site-footer"'));
    expect(html).toContain('<script type="module" src="/custom/software/entry.jsx"></script>');
  });

  it('waits on a dark page, not on a white one', () => {
    expect(html).toContain('<meta name="color-scheme" content="dark" />');
  });

  it('has the tags the Worker fills for every project', () => {
    for (const tag of ['og:title', 'og:description', 'og:type'])
      expect(html).toContain(`<meta property="${tag}"`);
    expect(html).toContain('<meta name="description"');
  });

  it('has no style and no script written in the page', () => {
    expect(html).not.toMatch(/\sstyle=|<style|<script(?![^>]*\ssrc=)/);
  });
});
