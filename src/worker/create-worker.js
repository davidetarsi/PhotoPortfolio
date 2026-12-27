import { handleDataRequest } from './data-routes.js';
import { handleAdminRequest } from './admin-routes.js';
import { handleContactRequest } from './contact-routes.js';
import { handleHeartsRequest } from './hearts-routes.js';
import { serveAlbumPage } from './album-page.js';
import { serveCollectionPage } from './collection-pages.js';
import { servePageWithLiveHead } from './page-heads.js';
import { handleSitemapRequest } from './sitemap.js';
import { handleRobotsRequest } from './robots.js';
import { jsonResponse } from './http.js';
import { checkCollections } from './collections.js';
import { TEMPLATE_ROUTES } from '../shared/content-rules.js';
import { applySecurityHeaders } from '../shared/securityHeaders.js';

const ALBUM_SLUG_RE = /^\/[a-z0-9][a-z0-9-]*$/;

async function dispatch(request, env, collections) {
  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/$/, '') || '/';

  // API routes first: they must never match the album slug regex.
  if (pathname.startsWith('/api/data/')) return handleDataRequest(request, env, { collections });
  if (pathname.startsWith('/api/admin/')) return handleAdminRequest(request, env, { collections });
  if (pathname === '/api/contact') return handleContactRequest(request, env);
  if (pathname === '/api/hearts') return handleHeartsRequest(request, env);
  if (pathname === '/sitemap.xml') return handleSitemapRequest(request, env, { collections });
  if (pathname === '/robots.txt') return handleRobotsRequest(request, env);

  const page = TEMPLATE_ROUTES.pages[pathname];
  if (page) return env.ASSETS.fetch(new URL(page, url));
  const collectionPage = await serveCollectionPage(env, url, pathname, collections);
  if (collectionPage) return collectionPage;
  const customPage = await servePageWithLiveHead(env, url, pathname);
  if (customPage) return customPage;
  if (ALBUM_SLUG_RE.test(pathname)) return serveAlbumPage(env, url, pathname.slice(1));
  return env.ASSETS.fetch(request);
}

/**
 * The site's Worker. A fork that adds its own collections has its own entry point,
 * custom/worker.js, and names it as `main` in wrangler.json (docs/dashboard-extensions.md):
 * the Worker's bundler cannot look for an optional file by itself.
 * @param {{collections?: Array}} [options] - See collections.js.
 * @returns {{fetch: Function}}
 */
export function createWorker({ collections = [] } = {}) {
  checkCollections(collections);
  return {
    async fetch(request, env) {
      let response;
      try {
        response = await dispatch(request, env, collections);
      } catch {
        response = jsonResponse({ error: 'INTERNAL_ERROR' }, 500);
      }
      try {
        return applySecurityHeaders(response, env, new URL(request.url).pathname);
      } catch {
        return applySecurityHeaders(jsonResponse({ error: 'INTERNAL_ERROR' }, 500));
      }
    },
  };
}
