// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { handleSitemapRequest } from './sitemap.js';
import { makeFakeAssets, makeFakeBucket } from './test-helpers.js';

const projects = [
  { title: 'PackLog', slug: 'packlog', summary: 'Valigie', status: 'active', featured: true, order: 1, cover: '/projects/packlog/cover.webp', technologies: ['Flutter'] },
  { title: 'Photo Portfolio', slug: 'photo-portfolio', summary: 'Portfolio', status: 'completed', featured: false, order: 2, cover: '/projects/photo-portfolio/cover.webp', technologies: ['JavaScript'] },
];
const albums = { albums: [
  { slug: 'sport', title: 'Sport', description: 'Gare', coverName: 'cover.webp' },
  { slug: 'viaggi', title: 'Viaggi', description: 'Viaggi', coverName: null },
] };

function env({ origin = 'https://portfolio.example', index = projects, albumData = albums } = {}) {
  const assets = makeFakeAssets();
  assets.fetch = async urlOrRequest => {
    const href = typeof urlOrRequest === 'string' ? urlOrRequest : (urlOrRequest.url ?? urlOrRequest.href);
    const path = new URL(href).pathname;
    if (path !== '/generated/software/projects-index.json') return new Response('not found', { status: 404 });
    return new Response(JSON.stringify(index), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
  };
  const bucket = makeFakeBucket({ '_data/albums.json': albumData, '_data/messages.json': [] });
  return { PUBLIC_SITE_ORIGIN: origin, ASSETS: assets, BUCKET: bucket };
}

const request = (method = 'GET', url = 'https://preview.workers.dev/sitemap.xml') => new Request(url, { method });

describe('handleSitemapRequest', () => {
  it.each([
    ['missing origin', null],
    ['invalid origin', 'http://localhost'],
  ])('returns non-cacheable unavailable response for %s', async (_label, origin) => {
    const config = env({ origin });
    const response = await handleSitemapRequest(request(), config);
    expect(response.status).toBe(503);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.text()).not.toContain('preview.workers.dev');
  });

  it('returns allowed methods without reading project or album catalogs', async () => {
    const config = env();
    config.ASSETS.fetch = vi.fn(config.ASSETS.fetch);
    config.BUCKET.get = vi.fn(config.BUCKET.get);
    const response = await handleSitemapRequest(request('POST'), config);
    expect(response.status).toBe(405);
    expect(response.headers.get('Allow')).toBe('GET, HEAD');
    expect(config.ASSETS.fetch).not.toHaveBeenCalled();
    expect(config.BUCKET.get).not.toHaveBeenCalled();
  });

  it('includes public static, validated Software and reachable album URLs in stable order', async () => {
    const response = await handleSitemapRequest(request(), env());
    const xml = await response.text();
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toMatch(/application\/xml;\s*charset=utf-8/i);
    expect(xml).toContain('<loc>https://portfolio.example/</loc>');
    expect(xml).toContain('<loc>https://portfolio.example/about</loc>');
    expect(xml).toContain('<loc>https://portfolio.example/software</loc>');
    expect(xml).toContain('<loc>https://portfolio.example/fotografia</loc>');
    expect(xml).toContain('<loc>https://portfolio.example/software/packlog</loc>');
    expect(xml).toContain('<loc>https://portfolio.example/software/photo-portfolio</loc>');
    expect(xml).toContain('<loc>https://portfolio.example/sport</loc>');
    expect(xml).toContain('<loc>https://portfolio.example/viaggi</loc>');
    expect(xml.indexOf('/software/packlog')).toBeLessThan(xml.indexOf('/software/photo-portfolio'));
    expect(xml.indexOf('/sport')).toBeLessThan(xml.indexOf('/viaggi'));
    for (const forbidden of ['/admin', '/api/', '/generated/', '/assets/', '/preview', '/messages']) {
      expect(xml).not.toContain(forbidden);
    }
    expect(xml.match(/<loc>/g)).toHaveLength(8);
  });

  it('accepts empty valid indexes and manifests', async () => {
    const response = await handleSitemapRequest(request(), env({ index: [], albumData: { albums: [] } }));
    expect(response.status).toBe(200);
    expect((await response.text()).match(/<loc>/g)).toHaveLength(4);
  });

  it('does not publish album slugs that collide with reserved or preview routes', async () => {
    const response = await handleSitemapRequest(request(), env({
      index: [],
      albumData: { albums: ['admin', 'api', 'assets', 'fotografia', 'generated', 'preview', 'software', 'sport'].map(slug => ({
        slug, title: slug, description: '', coverName: null,
      })) },
    }));
    const xml = await response.text();
    expect(response.status).toBe(200);
    expect(xml).toContain('<loc>https://portfolio.example/sport</loc>');
    for (const slug of ['admin', 'api', 'assets', 'generated', 'preview']) {
      expect(xml).not.toContain(`<loc>https://portfolio.example/${slug}</loc>`);
    }
    expect(xml.match(/<loc>https:\/\/portfolio\.example\/fotografia<\/loc>/g)).toHaveLength(1);
    expect(xml.match(/<loc>https:\/\/portfolio\.example\/software<\/loc>/g)).toHaveLength(1);
  });

  it('reads only the album catalog and never reads messages', async () => {
    const config = env({ index: [] });
    const readKeys = [];
    const get = config.BUCKET.get.bind(config.BUCKET);
    config.BUCKET.get = async key => { readKeys.push(key); return get(key); };
    const response = await handleSitemapRequest(request(), config);
    expect(response.status).toBe(200);
    expect(readKeys).toEqual(['_data/albums.json']);
  });

  it.each([
    ['duplicate project slugs', [projects[0], projects[0]], albums],
    ['duplicate album slugs', projects, { albums: [albums.albums[0], albums.albums[0]] }],
    ['invalid project record', [{ ...projects[0], cover: 'https://external.example/cover.webp' }], albums],
  ])('fails closed for %s instead of returning a partial sitemap', async (_label, index, albumData) => {
    const response = await handleSitemapRequest(request(), env({ index, albumData }));
    expect(response.status).toBe(503);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('fails closed for malformed or HTML-fallback project indexes', async () => {
    for (const projectResponse of [
      new Response('{broken', { headers: { 'Content-Type': 'application/json' } }),
      new Response('<html>not found</html>', { headers: { 'Content-Type': 'text/html' } }),
      new Response('unavailable', { status: 503, headers: { 'Content-Type': 'text/plain' } }),
    ]) {
      const config = env();
      config.ASSETS.fetch = async () => projectResponse.clone();
      const response = await handleSitemapRequest(request(), config);
      expect(response.status).toBe(503);
      expect(response.headers.get('Cache-Control')).toBe('no-store');
    }
  });

  it('fails closed when either complete catalog cannot be read', async () => {
    const missingAlbums = env();
    missingAlbums.BUCKET.get = async () => null;
    const missingIndex = env();
    missingIndex.ASSETS.fetch = async () => { throw new Error('private asset detail'); };
    for (const config of [missingAlbums, missingIndex]) {
      const response = await handleSitemapRequest(request(), config);
      expect(response.status).toBe(503);
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      expect(await response.text()).not.toContain('private asset detail');
    }
  });

  it('returns a bodyless HEAD response with the same successful headers', async () => {
    const response = await handleSitemapRequest(request('HEAD'), env());
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toMatch(/application\/xml/i);
    expect(await response.text()).toBe('');
  });

  it('preserves unavailable status and no-store headers for HEAD', async () => {
    const response = await handleSitemapRequest(request('HEAD'), env({ origin: null }));
    expect(response.status).toBe(503);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.text()).toBe('');
  });
});
