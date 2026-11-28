import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const indexShell = readFileSync('custom/pages/software.html', 'utf8');
const projectShell = readFileSync('custom/pages/software-project.html', 'utf8');
const photoShell = readFileSync('custom/pages/fotografia.html', 'utf8');
const aboutShell = readFileSync('about.html', 'utf8');
const albumShell = readFileSync('album.html', 'utf8');
const indexEntry = readFileSync('custom/software/index-entry.jsx', 'utf8');
const projectEntry = readFileSync('custom/software/project-entry.jsx', 'utf8');

describe('Software static page shells', () => {
  it('provides the index with site metadata, viewport, social card and a React root', () => {
    expect(indexShell).toMatch(/<html lang="{{SITE_LANG}}">/);
    expect(indexShell).toMatch(
      /<meta name="viewport" content="width=device-width, initial-scale=1\.0"\s*\/>/,
    );
    expect(indexShell).toContain('<title>Software — {{SITE_NAME}}</title>');
    expect(indexShell).toContain('<meta name="description" content="{{SITE_BIO}}" />');
    expect(indexShell).toContain('<meta property="og:type" content="website" />');
    expect(indexShell).toContain('<meta property="og:image" content="{{SITE_IMAGE}}" />');
    expect(indexShell).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(indexShell).toMatch(/<main[^>]+id="software-root"/);
    expect(indexShell).not.toMatch(/{{PAGE_[A-Z]+}}/);
  });

  it('provides the detail with every F3 metadata placeholder and canonical URL', () => {
    expect(projectShell).toMatch(/<html lang="{{SITE_LANG}}">/);
    expect(projectShell).toContain('<title>{{PAGE_TITLE}} — {{SITE_NAME}}</title>');
    expect(projectShell).toContain('<meta name="description" content="{{PAGE_DESCRIPTION}}" />');
    expect(projectShell).toContain('<meta property="og:type" content="article" />');
    expect(projectShell).toContain('<meta property="og:title" content="{{PAGE_TITLE}}" />');
    expect(projectShell).toContain('<meta property="og:description" content="{{PAGE_DESCRIPTION}}" />');
    expect(projectShell).toContain('<meta property="og:image" content="{{PAGE_IMAGE}}" />');
    expect(projectShell).toContain('<meta property="og:url" content="{{PAGE_URL}}" />');
    expect(projectShell).toContain('<link rel="canonical" href="{{PAGE_URL}}" />');
    for (const placeholder of ['PAGE_TITLE', 'PAGE_DESCRIPTION', 'PAGE_IMAGE', 'PAGE_URL', 'PAGE_SLUG']) {
      expect(projectShell).toContain(`{{${placeholder}}}`);
    }
    expect(projectShell).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(projectShell).toMatch(/<main[^>]+id="software-root"/);
  });

  it('uses external module scripts, imports CSS in the entrypoints and contains no inline script or style', () => {
    expect(indexShell).toContain('<script type="module" src="/custom/software/index-entry.jsx"></script>');
    expect(projectShell).toContain(
      '<script type="module" src="/custom/software/project-entry.jsx"></script>',
    );
    for (const shell of [indexShell, projectShell]) {
      expect(shell).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/i);
      expect(shell).not.toMatch(/<style\b/i);
    }
    expect(indexEntry).toContain("import './software-pages.css';");
    expect(projectEntry).toContain("import './software-pages.css';");
  });

  it('mounts the footer renderer inside a neutral slot instead of nesting contentinfo landmarks', () => {
    expect(indexShell).toMatch(/<div id="site-footer"><\/div>/);
    expect(projectShell).toMatch(/<div id="site-footer"><\/div>/);
    expect(photoShell).toMatch(/<div id="site-footer"><\/div>/);
    expect(aboutShell).toMatch(/<div id="site-footer"><\/div>/);
    expect(albumShell).toMatch(/<div id="site-footer"><\/div>/);
  });

  it('copies the photography page font links exactly', () => {
    const fontLinks = html =>
      html.match(
        /<link rel="preconnect" href="https:\/\/fonts\.[^>]+>|<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^"]+">/g,
      );
    expect(fontLinks(indexShell)).toEqual(fontLinks(photoShell));
    expect(fontLinks(projectShell)).toEqual(fontLinks(photoShell));
  });
});
