import { expandCollection } from './customPages.js';

export const SITEMAP_PATHS_FILE = 'sitemap-paths.json';

/**
 * The public pages known at build time: home, about, the fork's single pages and every
 * entry of its collections. The Worker adds the albums, which live in R2, and serves
 * /sitemap.xml: a fork gets its own pages in the sitemap without Worker code.
 * @param {Array<object>} pages - Validated custom pages (validateCustomPages).
 * @returns {Promise<{paths: string[], reserved: string[]}>} Sorted paths, and the first
 *   segments taken by custom pages, which no album may shadow.
 */
export async function sitemapPaths(pages = []) {
  const paths = new Set(['/', '/about']);
  const reserved = new Set();
  for (const page of pages) {
    const segment = page.path.split('/')[1];
    if (segment) reserved.add(segment);
    if (page.kind === 'collection') {
      const entries = typeof page.entries === 'function' ? await page.entries() : page.entries;
      for (const { url } of expandCollection(page, entries)) paths.add(url);
    } else {
      paths.add(page.path);
    }
  }
  return { paths: [...paths].sort(), reserved: [...reserved].sort() };
}

/** Emits sitemap-paths.json next to the pages, at build time only. */
export function sitemapPathsPlugin(pages) {
  return {
    name: 'sitemap-paths',
    apply: 'build',
    async generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: SITEMAP_PATHS_FILE,
        source: `${JSON.stringify(await sitemapPaths(pages), null, 2)}\n`,
      });
    },
  };
}
