import { makePhotographyFixtures } from './qa/photography-fixtures.js';
import { createSitePreviewServer } from './qa/site-preview-server.js';
import { makeSoftwareFixture } from './qa/software-fixtures.js';

const NO_CACHE_PATHS = ['/api/', '/__demo-images/'];
function json(response, status, body) {
  const bytes = Buffer.from(JSON.stringify(body));
  response.statusCode = status;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('Content-Length', String(bytes.length));
  response.end(bytes);
}

export function createPhotographyFixturePlugin(fixtures) {
  if (!fixtures?.manifests || !fixtures?.images) throw new TypeError('photography fixtures are required');
  return {
    name: 'photography-local-demo',
    apply: 'serve',
    enforce: 'pre',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const pathname = new URL(request.url ?? '/', 'http://127.0.0.1').pathname;
        if (NO_CACHE_PATHS.some(prefix => pathname.startsWith(prefix))) {
          response.setHeader('Cache-Control', 'no-store');
          response.setHeader('X-Robots-Tag', 'noindex, nofollow');
        }
        const method = (request.method ?? 'GET').toUpperCase();
        if (
          pathname === '/api/data/site' ||
          pathname === '/api/data/albums' ||
          pathname === '/api/data/config' ||
          pathname === '/api/data/collections/software' ||
          /^\/api\/data\/albums\/[a-z0-9][a-z0-9-]*\/manifest$/.test(pathname)
        ) {
          if (method !== 'GET' && method !== 'HEAD') {
            response.setHeader('Allow', 'GET, HEAD');
            json(response, 405, { error: 'METHOD_NOT_ALLOWED' });
            return;
          }
          let value;
          if (pathname === '/api/data/site') value = fixtures.site;
          else if (pathname === '/api/data/albums') value = fixtures.albums;
          else if (pathname === '/api/data/collections/software') {
            if (!fixtures.software) {
              json(response, 404, { error: 'NOT_FOUND' });
              return;
            }
            value = fixtures.software.doc;
          } else if (pathname === '/api/data/config')
            value = {
              ...fixtures.config,
              r2PublicUrl: `http://127.0.0.1:${server.config.server.port}/__demo-images`,
            };
          else {
            const slug = pathname.split('/')[4];
            if (!fixtures.manifests.has(slug) || fixtures.manifests.get(slug) === null) {
              json(response, 404, { error: 'NOT_FOUND' });
              return;
            }
            value = fixtures.manifests.get(slug);
          }
          const bytes = Buffer.from(JSON.stringify(value));
          response.statusCode = 200;
          response.setHeader('Content-Type', 'application/json; charset=utf-8');
          response.setHeader('Content-Length', String(bytes.length));
          response.end(method === 'HEAD' ? undefined : bytes);
          return;
        }
        if (pathname.startsWith('/api/') || pathname.startsWith('/__demo-images/')) {
          const image = fixtures.images.get(pathname) ?? fixtures.software?.images.get(pathname);
          if (image && method === 'GET') {
            response.statusCode = 200;
            response.setHeader('Content-Type', image.contentType);
            response.setHeader('Content-Length', String(image.bytes.length));
            response.end(image.bytes);
          } else json(response, 404, { error: 'NOT_FOUND' });
          return;
        }
        next();
      });
    },
  };
}

/** The site on this computer with synthetic albums and projects. */
export async function createPhotographyPreviewServer({
  root,
  port = 0,
  count = 8,
  software = {},
  createServerImpl,
} = {}) {
  const fixtures = { ...makePhotographyFixtures(count), software: makeSoftwareFixture(software) };
  return createSitePreviewServer({
    root,
    port,
    createServerImpl,
    extraPlugins: [createPhotographyFixturePlugin(fixtures)],
  });
}
