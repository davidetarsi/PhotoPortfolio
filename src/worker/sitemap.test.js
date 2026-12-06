// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { handleSitemapRequest } from './sitemap.js';
import { makeFakeBucket } from './test-helpers.js';

const PATHS = { paths: ['/', '/about', '/software', '/software/packlog'], reserved: ['software'] };
const ALBUMS = {
  albums: [
    { slug: 'sport', title: 'Sport', description: '', coverName: null },
    { slug: 'software', title: 'Shadowed', description: '', coverName: null },
    { slug: 'admin', title: 'Reserved', description: '', coverName: null },
  ],
};

function assets(body, { ok = true } = {}) {
  return {
    fetch: async () =>
      new Response(JSON.stringify(body), {
        status: ok ? 200 : 404,
        headers: { 'Content-Type': 'application/json' },
      }),
  };
}
const env = (over = {}) => ({
  PUBLIC_SITE_ORIGIN: 'https://example.com',
  ASSETS: assets(PATHS),
  BUCKET: makeFakeBucket({ '_data/albums.json': ALBUMS }),
  ...over,
});
const get = (e, method = 'GET') =>
  handleSitemapRequest(new Request('https://worker.dev/sitemap.xml', { method }), e);

describe('handleSitemapRequest', () => {
  it('lists the build pages and the albums on the public origin, skipping shadowed and reserved slugs', async () => {
    const res = await get(env());
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('application/xml; charset=utf-8');
    const locs = [...(await res.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
    expect(locs).toEqual([
      'https://example.com/',
      'https://example.com/about',
      'https://example.com/software',
      'https://example.com/software/packlog',
      'https://example.com/sport',
    ]);
  });

  it('is opt-in: 503 without a valid public origin', async () => {
    expect((await get(env({ PUBLIC_SITE_ORIGIN: undefined }))).status).toBe(503);
    expect((await get(env({ PUBLIC_SITE_ORIGIN: 'http://example.com' }))).status).toBe(503);
  });

  it('answers 503 rather than a partial sitemap when a source is missing or malformed', async () => {
    expect((await get(env({ ASSETS: assets(PATHS, { ok: false }) }))).status).toBe(503);
    expect((await get(env({ ASSETS: assets({ paths: ['/<script>'], reserved: [] }) }))).status).toBe(503);
    expect((await get(env({ BUCKET: makeFakeBucket() }))).status).toBe(503);
  });

  it('answers HEAD without a body and refuses other methods', async () => {
    const head = await get(env(), 'HEAD');
    expect(head.status).toBe(200);
    expect(await head.text()).toBe('');
    expect((await get(env(), 'POST')).status).toBe(405);
  });
});
