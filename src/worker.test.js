// Il router principale non aveva test: le singole rotte sì, ma non la
// decisione di quale gestore le riceve. È lì che vive l'ordine dei rami,
// e un ramo nel posto sbagliato non fallisce — serve la pagina sbagliata.
import { describe, it, expect } from 'vitest';
import worker from './worker.js';
import { makeFakeAssets, makeFakeBucket } from './worker/test-helpers.js';

const env = () => ({
  ASSETS: makeFakeAssets(),
  BUCKET: makeFakeBucket(),
  R2_PUBLIC_URL: 'https://photos.example',
  TURNSTILE_SITEKEY: 'stage-sitekey',
});
const get = path => worker.fetch(new Request(`https://x.dev${path}`), env());

describe('routing', () => {
  it('/about rimanda per sempre alla pagina contatti, anteprima compresa', async () => {
    const res = await get('/about?preview=1');
    expect(res.status).toBe(301);
    expect(res.headers.get('Location')).toBe('https://x.dev/contatti?preview=1');
  });

  it('/contatti serve la sua pagina, non un redirect', async () => {
    const res = await get('/contatti');
    expect(res.status).toBe(200);
  });

  it('uno slug album resta uno slug album', async () => {
    const res = await get('/sport');
    expect(res.status).toBe(200);
  });

  it('le API non cadono nella regex degli album', async () => {
    // /api/contact accetta solo POST: se il router lo mandasse alla
    // regex degli album risponderebbe 200 con una pagina HTML.
    const res = await get('/api/contact');
    expect(res.status).toBe(405);
  });

  it('aggiunge header di sicurezza a HTML e JSON mantenendo cache e tipo contenuto', async () => {
    const html = await get('/contatti');
    expect(html.headers.get('Content-Security-Policy')).toContain('https://photos.example');
    expect(html.headers.get('Content-Security-Policy')).toContain('https://challenges.cloudflare.com');
    expect(html.headers.get('Content-Type')).toBe('text/html');
    const json = await get('/api/contact');
    expect(json.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(json.headers.get('Cache-Control')).toBe('no-store');
    expect(json.headers.get('Content-Type')).toMatch(/application\/json/);
  });

  it('restituisce un errore Worker sanificato con header se Assets fallisce', async () => {
    const broken = env();
    broken.ASSETS.fetch = async () => {
      throw new Error('secret response detail');
    };
    const response = await worker.fetch(new Request('https://x.dev/broken'), broken);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'INTERNAL_ERROR' });
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('Content-Security-Policy')).toContain("default-src 'self'");
  });

  it('mantiene status e cache asset anche quando Assets non trova una pagina', async () => {
    const missing = env();
    missing.ASSETS.fetch = async () =>
      new Response('not found', {
        status: 404,
        headers: { 'Content-Type': 'text/html', 'Cache-Control': 'public, max-age=45' },
      });
    const response = await worker.fetch(new Request('https://x.dev/missing'), missing);
    expect(response.status).toBe(404);
    expect(await response.text()).toBe('not found');
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=45');
    expect(response.headers.get('Content-Security-Policy')).toContain('https://photos.example');
  });

  it('serve sitemap completa con origine configurata e header di sicurezza', async () => {
    const config = env();
    config.PUBLIC_SITE_ORIGIN = 'https://portfolio.example';
    config.BUCKET = makeFakeBucket({ '_data/albums.json': { albums: [] } });
    config.ASSETS = {
      async fetch(url) {
        expect(new URL(url).pathname).toBe('/sitemap-paths.json');
        return new Response(
          JSON.stringify({
            paths: ['/', '/about', '/fotografia', '/software'],
            reserved: ['fotografia', 'software'],
          }),
          { headers: { 'Content-Type': 'application/json' } },
        );
      },
    };
    const response = await worker.fetch(new Request('https://preview.workers.dev/sitemap.xml'), config);
    const body = await response.text();
    expect(response.status).toBe(200);
    expect(body).toContain('<loc>https://portfolio.example/fotografia</loc>');
    expect(body).not.toContain('preview.workers.dev');
    expect(response.headers.get('Content-Security-Policy')).toContain("default-src 'self'");
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(response.headers.get('Content-Type')).toMatch(/application\/xml/i);
  });

  it('risponde 503 non cacheabile per configurazione origine invalida senza leak', async () => {
    const config = env();
    config.PUBLIC_SITE_ORIGIN = 'https://user:password@staging.pages.dev/path';
    const response = await worker.fetch(new Request('https://preview.workers.dev/sitemap.xml'), config);
    expect(response.status).toBe(503);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.text()).not.toContain('password');
  });
});
