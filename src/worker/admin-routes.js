/**
 * Admin (authenticated) write handlers.
 * JWT is verified HERE (not in the worker router): every admin handler is
 * closed by construction even if routing changes.
 */
import { jsonResponse } from './http.js';
import { verifyAccessJwt } from './access-jwt.js';
import { handleDraftRequest } from './draft-routes.js';
import { listHearts } from './hearts-routes.js';

const MESSAGE_ID_RE = /^[A-Za-z0-9-]+$/;
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * True for a write sent by a page of another site. The Access cookie travels with
 * such requests too, so without this check a page open in another tab could publish
 * or discard drafts on the admin's behalf.
 * @param {Request} request - The incoming request.
 * @returns {boolean} Whether the request must be refused.
 */
function isCrossSiteWrite(request) {
  if (SAFE_METHODS.has(request.method.toUpperCase())) return false;
  if (request.headers.get('Sec-Fetch-Site')?.toLowerCase() === 'cross-site') return true;
  const origin = request.headers.get('Origin');
  if (origin === null) return false;
  try {
    return new URL(origin).origin !== new URL(request.url).origin;
  } catch {
    return true;
  }
}
const MESSAGES_PREFIX = '_messages/';

/**
 * Handles authenticated admin API requests for managing site data and photos.
 * JWT is verified here, not in the router, so every admin handler is closed by construction.
 * @param {Request} request - The HTTP request object.
 * @param {Object} env - Cloudflare environment variables and bindings.
 * @param {Object} [deps] - The fork's `collections` (collections.js); the rest is for testing.
 * @returns {Promise<Response>} HTTP response (JSON or error).
 */
export async function handleAdminRequest(request, env, deps = {}) {
  const auth = await verifyAccessJwt(request, env, deps);
  if (!auth.ok) return jsonResponse({ error: 'UNAUTHORIZED' }, 401);
  // Checked once, before any route: every admin write, present or future, is covered.
  if (isCrossSiteWrite(request)) return jsonResponse({ error: 'CROSS_ORIGIN_FORBIDDEN' }, 403);

  const { pathname } = new URL(request.url);

  const draft = await handleDraftRequest(request, env, pathname, { collections: deps.collections });
  if (draft) return draft;

  if (pathname === '/api/admin/hearts' && request.method === 'GET') {
    // Same switch as /api/hearts: without the limiter the site has no hearts.
    if (typeof env.HEARTS_RATE_LIMITER?.limit !== 'function')
      return jsonResponse({ error: 'NOT_FOUND' }, 404);
    if (!env.PRIVATE_BUCKET) return jsonResponse({ error: 'STORAGE_UNAVAILABLE' }, 500);
    return jsonResponse({ hearts: await listHearts(env) });
  }

  const isMessageRoute = pathname === '/api/admin/messages' || pathname.startsWith('/api/admin/messages/');
  // Messages live only in the private bucket: never read the public photo bucket for them.
  if (isMessageRoute && !env.PRIVATE_BUCKET) return jsonResponse({ error: 'STORAGE_UNAVAILABLE' }, 500);

  if (pathname === '/api/admin/messages' && request.method === 'GET') {
    try {
      const messages = [];
      let cursor;
      do {
        const page = await env.PRIVATE_BUCKET.list({ prefix: MESSAGES_PREFIX, cursor, limit: 1000 });
        for (const { key } of page.objects) {
          const obj = await env.PRIVATE_BUCKET.get(key);
          if (obj)
            messages.push({ id: key.slice(MESSAGES_PREFIX.length, -'.json'.length), ...(await obj.json()) });
        }
        if (page.truncated && !page.cursor) throw new Error('R2 truncated page without cursor');
        cursor = page.truncated ? page.cursor : undefined;
      } while (cursor);
      messages.sort((a, b) => b.id.localeCompare(a.id));
      return jsonResponse({ messages });
    } catch {
      return jsonResponse({ error: 'STORAGE_ERROR' }, 503);
    }
  }

  const delMsg = pathname.match(/^\/api\/admin\/messages\/(.+)$/);
  if (delMsg && request.method === 'DELETE') {
    const id = decodeURIComponent(delMsg[1]);
    // The ID becomes part of an R2 key. Without this regex check, an ID containing
    // slashes or dots could escape _messages/ and delete arbitrary objects.
    if (!MESSAGE_ID_RE.test(id)) return jsonResponse({ error: 'INVALID_ID' }, 400);
    try {
      await env.PRIVATE_BUCKET.delete(`${MESSAGES_PREFIX}${id}.json`);
      return jsonResponse({ ok: true });
    } catch {
      return jsonResponse({ error: 'STORAGE_ERROR' }, 503);
    }
  }

  return jsonResponse({ error: 'NOT_FOUND' }, 404);
}
