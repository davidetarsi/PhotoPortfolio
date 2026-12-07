// @vitest-environment node
import { describe, expect, it } from 'vitest';
import worker from '../worker.js';
import { makeFakeAssets, makeFakeBucket } from './test-helpers.js';

const archiveHtml = `<html><head>
<title>Archivio — Seed</title>
<meta name="description" content="Seed bio">
<meta property="og:title" content="Archivio — Seed">
<meta property="og:description" content="Seed bio">
<meta property="og:image" content="https://portfolio.example/og/archive.jpg">
</head><body><h1>Seed</h1></body></html>`;
const heads = {
  '/archive': {
    file: '/archive.html',
    title: 'Archivio — {{SITE_NAME}}',
    description: '{{SITE_BIO}}',
    ogTitle: 'Archivio — {{SITE_NAME}}',
    ogDescription: '{{SITE_BIO}}',
  },
};
const site = { name: 'Davide & co', bio: 'Foto "di mare"', hero: null };

const run = (path, { bucket = { '_site/site.json': site }, pages = {} } = {}) =>
  worker.fetch(new Request(`https://example.com${path}`), {
    ASSETS: makeFakeAssets({
      '/page-heads.json': JSON.stringify(heads),
      '/archive.html': archiveHtml,
      ...pages,
    }),
    BUCKET: makeFakeBucket(bucket),
    R2_PUBLIC_URL: 'https://photos.example.com',
    PUBLIC_SITE_ORIGIN: 'https://portfolio.example',
  });

describe('pages whose head follows the dashboard', () => {
  it('writes the saved name and bio in the title and the descriptions, escaped', async () => {
    const res = await run('/archive');
    const body = await res.text();
    expect(res.status).toBe(200);
    expect(body).toContain('<title>Archivio — Davide &amp; co</title>');
    expect(body).toContain('<meta name="description" content="Foto &quot;di mare&quot;">');
    expect(body).toContain('<meta property="og:title" content="Archivio — Davide &amp; co">');
    expect(body).toContain('<meta property="og:description" content="Foto &quot;di mare&quot;">');
    expect(body).toContain('<meta property="og:image" content="https://portfolio.example/og/archive.jpg">');
    expect(body).toContain('<h1>Seed</h1>');
    expect(res.headers.get('Cache-Control')).toBe('no-cache');
  });

  it('removes the descriptions when the saved bio is empty', async () => {
    const body = await (
      await run('/archive', { bucket: { '_site/site.json': { ...site, bio: '' } } })
    ).text();
    expect(body).not.toContain('name="description"');
    expect(body).not.toContain('og:description');
  });

  it('serves the page as built without a valid site.json', async () => {
    for (const bucket of [{}, { '_site/site.json': { name: '' } }]) {
      expect(await (await run('/archive', { bucket })).text()).toBe(archiveHtml);
    }
  });

  it('leaves other paths to the album pages when page-heads.json is missing or malformed', async () => {
    const res = await run('/sport', {
      pages: { '/page-heads.json': 'not json', '/album.html': '<html><head></head></html>' },
    });
    expect(await res.text()).toBe('<html><head></head></html>');
  });

  it('ignores a page entry whose file is not a built page', async () => {
    const bad = { '/archive': { ...heads['/archive'], file: 'https://evil.example/x.html' } };
    const res = await run('/archive', {
      pages: { '/page-heads.json': JSON.stringify(bad), '/album.html': 'ALBUM' },
    });
    expect(await res.text()).toBe('ALBUM');
  });
});
