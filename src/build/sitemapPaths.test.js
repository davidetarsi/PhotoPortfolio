import { describe, expect, it } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { redirectedPaths, sitemapPaths, sitemapPathsPlugin } from './sitemapPaths.js';
import { validateCustomPages } from './customPages.js';

describe('sitemapPaths', () => {
  it('lists home and about without custom pages', async () => {
    expect(await sitemapPaths()).toEqual({ paths: ['/', '/about'], reserved: [] });
  });

  it('adds single pages and every collection entry, and reserves their first segment', async () => {
    const pages = validateCustomPages(
      [
        { path: '/software', html: 'custom/pages/software.html' },
        {
          path: '/software/:slug',
          html: 'custom/pages/project.html',
          entries: async () => [
            { slug: 'packlog', title: 'PackLog' },
            { slug: 'atlas', title: 'Atlas' },
          ],
        },
        { path: '/contacts', html: 'custom/pages/contacts.html' },
      ],
      { fileExists: () => true },
    );
    expect(await sitemapPaths(pages)).toEqual({
      paths: ['/', '/about', '/contacts', '/software', '/software/atlas', '/software/packlog'],
      reserved: ['contacts', 'software'],
    });
  });

  it('leaves out the pages that _redirects sends elsewhere', async () => {
    const pages = validateCustomPages([{ path: '/contacts', html: 'custom/pages/contacts.html' }], {
      fileExists: () => true,
    });
    const redirects = '/ /photos 302\n/about /contacts 302\n';
    expect((await sitemapPaths(pages, { redirects })).paths).toEqual(['/contacts']);
  });
});

describe('redirectedPaths', () => {
  it('reads the exact paths that redirect, with or without a status', () => {
    const file = [
      '# The home opens the photos for now.',
      '',
      '/ /photos 302',
      '/about   /contacts',
      '/old/ https://example.com/new 301',
    ].join('\n');
    expect([...redirectedPaths(file)].sort()).toEqual(['/', '/about', '/old', '/old/']);
  });

  it('ignores rewrites, wildcards and placeholders, which are no single page', () => {
    const file = ['/shop /store 200', '/blog/* /news/:splat 301', '/u/:id /users/:id 302'].join('\n');
    expect([...redirectedPaths(file)]).toEqual([]);
  });

  it('is empty without a file', () => {
    expect([...redirectedPaths(undefined)]).toEqual([]);
  });
});

describe('sitemapPathsPlugin', () => {
  it('reads _redirects from the public folder of the build', async () => {
    const publicDir = mkdtempSync(join(tmpdir(), 'sitemap-public-'));
    writeFileSync(join(publicDir, '_redirects'), '/about /contacts 302\n');
    const plugin = sitemapPathsPlugin([]);
    plugin.configResolved({ publicDir });
    const emitted = [];
    await plugin.generateBundle.call({ emitFile: file => emitted.push(file) });
    expect(JSON.parse(emitted[0].source).paths).toEqual(['/']);
  });
});
