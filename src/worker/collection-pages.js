/**
 * The pages of a collection (docs/dashboard-extensions.md): one built file served at several
 * addresses, each with the title, description and photo of the published document, which
 * changes without a deploy.
 */
import { photoUrl } from '../providers/r2.js';
import { validateSiteShape } from '../shared/content-rules.js';
import { absolutePublicUrl, validatePublicSiteOrigin } from '../shared/public-site-origin.js';
import { PUBLISHED, readJson } from './draft-store.js';
import { rewriteHead } from './page-meta.js';

const SLUG = '[a-z0-9][a-z0-9-]*';
const owns = ({ pagePaths = [] }, pathname) =>
  pagePaths.some(path => new RegExp(`^${path.replace(':slug', SLUG)}$`).test(pathname));

/**
 * The pages of the published document that are at the collection's own addresses; nothing
 * published yet counts as the empty document. Null when the document cannot be read or its
 * rules refuse it: nothing can be said about its pages then.
 */
async function readPages(bucket, collection) {
  try {
    const doc = (await readJson(bucket, PUBLISHED.collection(collection.name))) ?? collection.empty;
    if (!collection.validate(doc).ok) return null;
    return collection.pages(doc).filter(({ path }) => owns(collection, path));
  } catch {
    return null;
  }
}

async function readSite(bucket) {
  try {
    const site = await readJson(bucket, PUBLISHED.site);
    return validateSiteShape(site).ok ? site : { name: '', bio: '' };
  } catch {
    return { name: '', bio: '' };
  }
}

/**
 * Serves a page of a collection. Any doubt about the data gives the page as built: a storage
 * error never becomes a 404. The Worker sees the first address only when wrangler's
 * `assets.run_worker_first` lists it, as Cloudflare finds a built file for it.
 * @param {object} env - Worker environment with ASSETS, BUCKET, R2_PUBLIC_URL, PUBLIC_SITE_ORIGIN.
 * @param {URL} url - URL of the request.
 * @param {string} pathname - Its path, without a trailing slash.
 * @param {Array} collections - The fork's collections (collections.js).
 * @returns {Promise<Response|null>} null when no collection owns the path.
 */
export async function serveCollectionPage(env, url, pathname, collections) {
  const collection = collections.find(item => owns(item, pathname));
  if (!collection) return null;
  const asset = await env.ASSETS.fetch(new URL(collection.pageFile, url));
  if (!asset.ok) return asset;

  const headers = new Headers(asset.headers);
  // The dashboard's preview may show a page not published yet: it reads the draft itself.
  if (url.searchParams.get('preview') === '1') {
    headers.set('X-Robots-Tag', 'noindex');
    return new Response(asset.body, { status: asset.status, headers });
  }

  const [pages, site] = await Promise.all([readPages(env.BUCKET, collection), readSite(env.BUCKET)]);
  if (!pages) return asset;
  // As the album pages: rewritten on every visit, so no validators.
  headers.set('Cache-Control', 'no-cache');
  headers.delete('Content-Length');
  headers.delete('ETag');
  const html = await asset.text();
  const page = pages.find(({ path }) => path === pathname);
  if (!page) return new Response(html, { status: 404, headers });

  let origin;
  try {
    origin = validatePublicSiteOrigin(env.PUBLIC_SITE_ORIGIN);
  } catch {
    origin = null;
  }
  const { title, description, photo } = page;
  const meta = {
    title: site.name ? `${title} — ${site.name}` : title,
    description: description || site.bio,
    // undefined: the image of the built page stays.
    image: photo
      ? (photoUrl(env.R2_PUBLIC_URL, `_collections/${collection.name}/${photo.slug}`, photo.name) ??
        undefined)
      : undefined,
    canonical: origin ? absolutePublicUrl(pathname, origin) : '',
  };
  return new Response(rewriteHead(html, meta), { status: 200, headers });
}

/**
 * The addresses of every collection's pages, for the sitemap. A document that cannot be read
 * adds none: the rest of the sitemap stays.
 * @returns {Promise<string[]>}
 */
export async function collectionPagePaths(bucket, collections) {
  const lists = await Promise.all(
    collections.filter(({ pages }) => pages).map(collection => readPages(bucket, collection)),
  );
  return lists.flatMap(pages => pages ?? []).map(({ path }) => path);
}
