// @vitest-environment node
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { makeFakeAssets, makeFakeBucket } from '../src/worker/test-helpers.js';
import { makeSoftwareFixture } from '../scripts/qa/software-fixtures.js';
import worker from './worker.js';

// The shell as the build leaves it: the placeholders filled, the image of the board added.
const BUILT = readFileSync(path.join(import.meta.dirname, 'pages/software.html'), 'utf8')
  .replaceAll('{{SITE_NAME}}', 'Davide Tarsi')
  .replaceAll('{{SITE_BIO}}', 'Bio')
  .replace('</head>', '<meta property="og:image" content="https://site.test/og/board.jpg" /></head>');
const site = { name: 'Davide Tarsi', bio: 'Fotografo.', hero: null };

function setup({ projects = makeSoftwareFixture({ count: 6 }).doc, ...env } = {}) {
  const all = {
    ASSETS: makeFakeAssets({
      '/software.html': BUILT,
      '/page-heads.json': '{}',
      '/sitemap-paths.json': JSON.stringify({ paths: ['/fotografia', '/software'], reserved: ['software'] }),
    }),
    BUCKET: makeFakeBucket({
      '_site/site.json': site,
      '_data/albums.json': { albums: [] },
      ...(projects === null ? {} : { '_collections/software.json': projects }),
    }),
    PRIVATE_BUCKET: makeFakeBucket(),
    R2_PUBLIC_URL: 'https://photos.test',
    PUBLIC_SITE_ORIGIN: 'https://davidetarsi.com',
    ...env,
  };
  return url => worker.fetch(new Request(`https://worker.test${url}`), all);
}
const meta = (html, key) => html.match(new RegExp(`(?:name|property)="${key}" content="([^"]*)"`))?.[1];

describe('the software pages on the Worker of the site', () => {
  it('gives a project its title, its line, its first photo and its address', async () => {
    const response = await setup()('/software/valigia');
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain('<title>Valigia — Davide Tarsi</title>');
    expect(meta(html, 'og:description')).toBe('Le tue cose tra case e viaggi, senza dimenticare niente.');
    expect(meta(html, 'og:image')).toBe('https://photos.test/_collections/software/valigia/insieme.webp');
    expect(meta(html, 'og:url')).toBe('https://davidetarsi.com/software/valigia');
  });

  it('describes the board with its own line, and keeps the picture of the board', async () => {
    const get = setup();
    const board = await (await get('/software')).text();
    expect(board).toContain('<title>Software — Davide Tarsi</title>');
    expect(meta(board, 'description')).toBe('Sviluppatore · app e strumenti web.');
    expect(meta(board, 'og:image')).toBe('https://site.test/og/board.jpg');
    const noPhoto = await (await get('/software/semi')).text();
    expect(meta(noPhoto, 'og:image')).toBe('https://site.test/og/board.jpg');
  });

  it('answers 404 for a project that is not there, 200 when the projects cannot be read', async () => {
    expect((await setup()('/software/none')).status).toBe(404);
    expect((await setup({ projects: null })('/software')).status).toBe(200);
    expect((await setup({ projects: null })('/software/valigia')).status).toBe(404);
    const refused = setup({ projects: { tagline: 3 } });
    expect((await refused('/software')).status).toBe(200);
    expect((await refused('/software/valigia')).status).toBe(200);
  });

  it('keeps the security headers of the site on these pages', async () => {
    const get = setup();
    for (const url of ['/software', '/software/valigia', '/software/none', '/software?preview=1']) {
      const csp = (await get(url)).headers.get('Content-Security-Policy');
      expect(csp, url).toContain("style-src 'self'");
      expect(csp, url).toContain('https://photos.test');
    }
  });

  it('lists the board once and every project in the sitemap', async () => {
    const xml = await (await setup()('/sitemap.xml')).text();
    expect(xml.match(/<loc>[^<]*\/software<\/loc>/g)).toHaveLength(1);
    expect(xml).toContain('<loc>https://davidetarsi.com/software/valigia</loc>');
    expect(xml).toContain('<loc>https://davidetarsi.com/software/semi</loc>');
  });
});
