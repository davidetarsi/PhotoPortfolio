import { describe, expect, it } from 'vitest';
import { sitemapPaths } from './sitemapPaths.js';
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
});
