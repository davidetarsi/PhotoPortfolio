import { RESERVED_SLUGS, validateAlbumsShape } from '../shared/content-rules.js';
import { absolutePublicUrl, validatePublicSiteOrigin } from '../shared/public-site-origin.js';
import { validateProjectMeta } from '../../custom/software/project-schema.js';

const PROJECT_INDEX_PATH = '/generated/software/projects-index.json';
const PUBLIC_STATIC_PATHS = ['/', '/about', '/software', '/fotografia'];
const RESERVED_ALBUM_SLUGS = new Set([
  ...RESERVED_SLUGS,
  'software',
  'fotografia',
  'generated',
  'preview',
  'previews',
  'sitemap',
]);

function unavailable(request) {
  return response(request, 'Sitemap unavailable', 503, {
    'Cache-Control': 'no-store',
    'Content-Type': 'text/plain; charset=utf-8',
  });
}

function response(request, body, status, headers) {
  return new Response(request.method === 'HEAD' ? null : body, { status, headers });
}

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

async function readProjectIndex(request, assets) {
  if (!assets || typeof assets.fetch !== 'function') throw new Error('unavailable');
  const assetResponse = await assets.fetch(new URL(PROJECT_INDEX_PATH, request.url));
  if (!assetResponse?.ok) throw new Error('unavailable');
  const contentType = assetResponse.headers?.get?.('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (contentType !== 'application/json') throw new Error('unavailable');

  const rawProjects = await assetResponse.json();
  if (!Array.isArray(rawProjects)) throw new Error('unavailable');
  const seen = new Set();
  return rawProjects.map(project => {
    const slug = typeof project?.slug === 'string' ? project.slug : 'unknown';
    const validated = validateProjectMeta(project, `${slug}.md`);
    if (seen.has(validated.slug)) throw new Error('unavailable');
    seen.add(validated.slug);
    return validated;
  });
}

async function readAlbums(bucket) {
  if (!bucket || typeof bucket.get !== 'function') throw new Error('unavailable');
  const object = await bucket.get('_data/albums.json');
  if (!object || typeof object.json !== 'function') throw new Error('unavailable');
  const data = await object.json();
  if (!validateAlbumsShape(data).ok) throw new Error('unavailable');
  return data.albums;
}

function serializeSitemap(origin, projects, albums) {
  const paths = new Set(PUBLIC_STATIC_PATHS);
  for (const { slug } of [...projects].sort((left, right) => left.slug.localeCompare(right.slug, 'en'))) {
    paths.add(`/software/${slug}`);
  }
  for (const { slug } of [...albums].sort((left, right) => left.slug.localeCompare(right.slug, 'en'))) {
    if (!RESERVED_ALBUM_SLUGS.has(slug)) paths.add(`/${slug}`);
  }

  const entries = [...paths].map(path => `  <url><loc>${escapeXml(absolutePublicUrl(path, origin))}</loc></url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

/** @param {Request} request @param {{PUBLIC_SITE_ORIGIN?: unknown, ASSETS: Fetcher, BUCKET: R2Bucket}} env */
export async function handleSitemapRequest(request, env) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return response(request, 'Method Not Allowed', 405, {
      'Allow': 'GET, HEAD',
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
    const [projects, albums] = await Promise.all([
      readProjectIndex(request, env.ASSETS),
      readAlbums(env.BUCKET),
    ]);
    const xml = serializeSitemap(origin, projects, albums);
    return response(request, xml, 200, {
      'Cache-Control': 'public, max-age=0, must-revalidate',
      'Content-Type': 'application/xml; charset=utf-8',
    });
  } catch {
    return unavailable(request);
  }
}
