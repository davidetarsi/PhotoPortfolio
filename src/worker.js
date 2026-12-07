import { handleDataRequest } from './worker/data-routes.js';
import { handleAdminRequest } from './worker/admin-routes.js';
import { handleContactRequest } from './worker/contact-routes.js';
import { handleHeartsRequest } from './worker/hearts-routes.js';
import { serveAlbumPage } from './worker/album-page.js';
import { servePageWithLiveHead } from './worker/page-heads.js';
import { handleSitemapRequest } from './worker/sitemap.js';
import { TEMPLATE_ROUTES } from './shared/content-rules.js';
import { jsonResponse } from './worker/http.js';
import { applySecurityHeaders } from './shared/securityHeaders.js';

const ALBUM_SLUG_RE = /^\/[a-z0-9][a-z0-9-]*$/;

async function dispatch(request, env) {
  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/$/, '') || '/';

  // API routes first: they must never match the album slug regex.
  if (pathname.startsWith('/api/data/')) return handleDataRequest(request, env);
  if (pathname.startsWith('/api/admin/')) return handleAdminRequest(request, env);
  if (pathname === '/api/contact') return handleContactRequest(request, env);
  if (pathname === '/api/hearts') return handleHeartsRequest(request, env);
  if (pathname === '/sitemap.xml') return handleSitemapRequest(request, env);

  const page = TEMPLATE_ROUTES.pages[pathname];
  if (page) return env.ASSETS.fetch(new URL(page, url));
  const customPage = await servePageWithLiveHead(env, url, pathname);
  if (customPage) return customPage;
  if (ALBUM_SLUG_RE.test(pathname)) return serveAlbumPage(env, url, pathname.slice(1));
  return env.ASSETS.fetch(request);
}

export default {
  async fetch(request, env) {
    let response;
    try {
      response = await dispatch(request, env);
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
