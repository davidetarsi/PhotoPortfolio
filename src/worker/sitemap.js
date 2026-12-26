import { RESERVED_SLUGS, validateAlbumsShape } from '../shared/content-rules.js';
import { collectionPagePaths } from './collection-pages.js';
import { absolutePublicUrl, validatePublicSiteOrigin } from '../shared/public-site-origin.js';

const PATHS_FILE = '/sitemap-paths.json';
const PATH_RE = /^\/(?:[a-z0-9][a-z0-9-]*(?:\/[a-z0-9][a-z0-9-]*)*)?$/;
const SEGMENT_RE = /^[a-z0-9][a-z0-9-]*$/;

function response(request, body, status, headers) {
  return new Response(request.method === 'HEAD' ? null : body, { status, headers });
}

function unavailable(request) {
  return response(request, 'Sitemap unavailable', 503, {
    'Cache-Control': 'no-store',
    'Content-Type': 'text/plain; charset=utf-8',
  });
}

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

// The pages known at build time (src/build/sitemapPaths.js), checked again here:
// a malformed file must not put arbitrary text in the sitemap.
async function readBuildPaths(request, assets) {
  if (!assets || typeof assets.fetch !== 'function') throw new Error('unavailable');
  const assetResponse = await assets.fetch(new URL(PATHS_FILE, request.url));
  if (!assetResponse?.ok) throw new Error('unavailable');
  const data = await assetResponse.json();
  const valid =
    Array.isArray(data?.paths) &&
    data.paths.every(path => typeof path === 'string' && PATH_RE.test(path)) &&
    Array.isArray(data?.reserved) &&
    data.reserved.every(segment => typeof segment === 'string' && SEGMENT_RE.test(segment));
  if (!valid) throw new Error('unavailable');
  return data;
}

async function readAlbums(bucket) {
  if (!bucket || typeof bucket.get !== 'function') throw new Error('unavailable');
  const object = await bucket.get('_data/albums.json');
  if (!object || typeof object.json !== 'function') throw new Error('unavailable');
  const data = await object.json();
  if (!validateAlbumsShape(data).ok) throw new Error('unavailable');
  return data.albums;
}

function serializeSitemap(origin, buildPaths, collectionPaths, albums) {
  const paths = new Set([...buildPaths.paths, ...collectionPaths].sort());
  const taken = new Set([...RESERVED_SLUGS, ...buildPaths.reserved]);
  for (const { slug } of [...albums].sort((left, right) => left.slug.localeCompare(right.slug, 'en'))) {
    if (!taken.has(slug)) paths.add(`/${slug}`);
  }
  const entries = [...paths]
    .map(path => `  <url><loc>${escapeXml(absolutePublicUrl(path, origin))}</loc></url>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

/**
 * Serves /sitemap.xml: the pages listed at build time, those of the fork's
 * collections and the albums in R2.
 * Opt-in: without a valid PUBLIC_SITE_ORIGIN it answers 503, since a sitemap needs
 * absolute URLs on the public domain.
 * @param {Request} request
 * @param {{PUBLIC_SITE_ORIGIN?: unknown, ASSETS: Fetcher, BUCKET: R2Bucket}} env
 * @param {{collections?: Array}} [options] - The fork's collections (collections.js).
 * @returns {Promise<Response>}
 */
export async function handleSitemapRequest(request, env, { collections = [] } = {}) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return response(request, 'Method Not Allowed', 405, {
      Allow: 'GET, HEAD',
      'Cache-Control': 'no-store',
      'Content-Type': 'text/plain; charset=utf-8',
    });
  }

  let origin;
  try {
    origin = validatePublicSiteOrigin(env.PUBLIC_SITE_ORIGIN);
  } catch {
    return unavailable(request);
  }
  if (!origin) return unavailable(request);

  try {
    const [buildPaths, albums, collectionPaths] = await Promise.all([
      readBuildPaths(request, env.ASSETS),
      readAlbums(env.BUCKET),
      collectionPagePaths(env.BUCKET, collections),
    ]);
    return response(request, serializeSitemap(origin, buildPaths, collectionPaths, albums), 200, {
      'Cache-Control': 'public, max-age=0, must-revalidate',
      'Content-Type': 'application/xml; charset=utf-8',
    });
  } catch {
    return unavailable(request);
  }
}
