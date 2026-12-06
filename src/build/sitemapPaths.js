import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expandCollection } from './customPages.js';

export const SITEMAP_PATHS_FILE = 'sitemap-paths.json';

/**
 * The single pages that public/_redirects sends elsewhere: they must not be in the sitemap.
 * Rewrites (status 200), wildcards and placeholders are not a single page, so they stay.
 * A path with a trailing slash also covers the same path without it.
 * @param {string|undefined} file - The content of public/_redirects.
 * @returns {Set<string>}
 */
export function redirectedPaths(file) {
  const paths = new Set();
  for (const line of (file ?? '').split('\n')) {
    const [source, destination, status = '301'] = line.trim().split(/\s+/);
    if (!source?.startsWith('/') || !destination || !/^3\d\d$/.test(status)) continue;
    if (/[*:]/.test(source)) continue;
    paths.add(source);
    if (source.length > 1 && source.endsWith('/')) paths.add(source.slice(0, -1));
  }
  return paths;
}

/**
 * The public pages known at build time: home, about, the fork's single pages and every
 * entry of its collections, less those public/_redirects sends elsewhere. The Worker adds
 * the albums, which live in R2, and serves /sitemap.xml: a fork gets its own pages in the
 * sitemap without Worker code.
 * @param {Array<object>} pages - Validated custom pages (validateCustomPages).
 * @param {{redirects?: string}} [options] - The content of public/_redirects.
 * @returns {Promise<{paths: string[], reserved: string[]}>} Sorted paths, and the first
 *   segments taken by custom pages, which no album may shadow.
 */
export async function sitemapPaths(pages = [], { redirects } = {}) {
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
  for (const path of redirectedPaths(redirects)) paths.delete(path);
  return { paths: [...paths].sort(), reserved: [...reserved].sort() };
}

/** Emits sitemap-paths.json next to the pages, at build time only. */
export function sitemapPathsPlugin(pages) {
  let publicDir = resolve('public');
  return {
    name: 'sitemap-paths',
    apply: 'build',
    configResolved(config) {
      if (config.publicDir) publicDir = config.publicDir;
    },
    async generateBundle() {
      const file = resolve(publicDir, '_redirects');
      const redirects = existsSync(file) ? readFileSync(file, 'utf8') : undefined;
      this.emitFile({
        type: 'asset',
        fileName: SITEMAP_PATHS_FILE,
        source: `${JSON.stringify(await sitemapPaths(pages, { redirects }), null, 2)}\n`,
      });
    },
  };
}
