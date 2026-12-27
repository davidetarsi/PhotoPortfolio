import { absolutePublicUrl, validatePublicSiteOrigin } from '../shared/public-site-origin.js';

function publicOrigin(env) {
  try {
    return validatePublicSiteOrigin(env.PUBLIC_SITE_ORIGIN);
  } catch {
    return null;
  }
}

/**
 * Serves /robots.txt: the rules of public/robots.txt, plus the address of the sitemap.
 * The address must be absolute, so the line is there only with a valid PUBLIC_SITE_ORIGIN;
 * without it the file is served as it is. It needs `/robots.txt` in wrangler's
 * `assets.run_worker_first`, as Cloudflare finds a built file for it.
 * @param {Request} request
 * @param {{PUBLIC_SITE_ORIGIN?: unknown, ASSETS: Fetcher}} env
 * @returns {Promise<Response>}
 */
export async function handleRobotsRequest(request, env) {
  const origin = publicOrigin(env);
  if (!origin || (request.method !== 'GET' && request.method !== 'HEAD')) return env.ASSETS.fetch(request);

  const file = await env.ASSETS.fetch(new URL('/robots.txt', request.url));
  if (!file.ok) return file;
  const body = `${(await file.text()).trimEnd()}\n\nSitemap: ${absolutePublicUrl('/sitemap.xml', origin)}\n`;
  return new Response(request.method === 'HEAD' ? null : body, {
    headers: {
      'Cache-Control': 'public, max-age=0, must-revalidate',
      'Content-Type': 'text/plain; charset=utf-8',
    },
  });
}
