// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { handleRobotsRequest } from './robots.js';
import { createWorker } from './create-worker.js';

const RULES = 'User-agent: *\nDisallow: /admin\nDisallow: /api/\n';
const env = (over = {}) => ({
  PUBLIC_SITE_ORIGIN: 'https://example.com',
  ASSETS: {
    fetch: async () =>
      new Response(RULES, { headers: { 'Content-Type': 'text/plain; charset=utf-8', ETag: '"file"' } }),
  },
  ...over,
});
const get = (e, method = 'GET') =>
  handleRobotsRequest(new Request('https://worker.dev/robots.txt', { method }), e);

describe('handleRobotsRequest', () => {
  it('adds the sitemap on the public origin after the rules of the file', async () => {
    const res = await get(env());
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('text/plain; charset=utf-8');
    // The ETag of the file does not describe the text with the sitemap.
    expect(res.headers.get('ETag')).toBeNull();
    expect(await res.text()).toBe(`${RULES}\nSitemap: https://example.com/sitemap.xml\n`);
  });

  it('serves the file as it is without a valid public origin', async () => {
    for (const PUBLIC_SITE_ORIGIN of [undefined, 'http://example.com']) {
      const res = await get(env({ PUBLIC_SITE_ORIGIN }));
      expect(res.status).toBe(200);
      expect(await res.text()).toBe(RULES);
    }
  });

  it('passes on a missing file, without inventing one', async () => {
    const res = await get(env({ ASSETS: { fetch: async () => new Response('no', { status: 404 }) } }));
    expect(res.status).toBe(404);
  });

  it('answers HEAD without a body', async () => {
    const res = await get(env(), 'HEAD');
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('');
  });

  it('is what the Worker answers on /robots.txt', async () => {
    const res = await createWorker().fetch(new Request('https://worker.dev/robots.txt'), env());
    expect(await res.text()).toContain('Sitemap: https://example.com/sitemap.xml');
  });
});
