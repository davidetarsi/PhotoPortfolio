// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { checkCollections } from './collections.js';
import { createWorker } from './create-worker.js';
import { makeFakeAssets, makeFakeBucket } from './test-helpers.js';

const BUILT = `<html><head>
<title>Recipes</title>
<meta name="description" content="Built description" />
<meta property="og:title" content="Recipes" />
<meta property="og:description" content="Built description" />
<meta property="og:image" content="https://example.com/og/built.jpg" />
</head><body></body></html>`;

const recipes = {
  name: 'recipes',
  empty: { items: [] },
  validate: doc => (Array.isArray(doc?.items) ? { ok: true } : { ok: false, error: 'items: not an array' }),
  photos: () => [],
  diff: () => [],
  pageFile: '/recipes.html',
  pagePaths: ['/recipes', '/recipes/:slug'],
  pages: doc => [
    { path: '/recipes', title: 'Recipes', description: 'All of them', photo: null },
    ...doc.items.map(({ slug, title, description = '', photo = null }) => ({
      path: `/recipes/${slug}`,
      title,
      description,
      photo: photo && { slug, name: photo },
    })),
  ],
};
const SITE = { name: 'Site', bio: 'My bio', hero: null };
const DOC = {
  items: [
    { slug: 'bread', title: 'Bread & "salt"', description: 'Slow', photo: 'a.webp' },
    { slug: 'soup', title: 'Soup' },
  ],
};

function setup({ files = {}, env = {}, collection = recipes } = {}) {
  const ASSETS = makeFakeAssets({ '/recipes.html': BUILT, '/page-heads.json': '{}' });
  const BUCKET = makeFakeBucket({ '_site/site.json': SITE, '_collections/recipes.json': DOC, ...files });
  const all = {
    ASSETS,
    BUCKET,
    PRIVATE_BUCKET: makeFakeBucket(),
    R2_PUBLIC_URL: 'https://photos.test',
    PUBLIC_SITE_ORIGIN: 'https://example.com',
    ...env,
  };
  const worker = createWorker({ collections: [collection] });
  return { env: all, get: path => worker.fetch(new Request(`https://worker.test${path}`), all) };
}
const meta = (html, key) => html.match(new RegExp(`(?:name|property)="${key}" content="([^"]*)"`))?.[1];

describe('the pages of a collection', () => {
  it('fills title, description, image and address of a page from the published document', async () => {
    const res = await setup().get('/recipes/bread');
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('<title>Bread &amp; &quot;salt&quot; — Site</title>');
    expect(meta(html, 'og:title')).toBe('Bread &amp; &quot;salt&quot; — Site');
    expect(meta(html, 'description')).toBe('Slow');
    expect(meta(html, 'og:description')).toBe('Slow');
    expect(meta(html, 'og:image')).toBe('https://photos.test/_collections/recipes/bread/a.webp');
    expect(meta(html, 'og:url')).toBe('https://example.com/recipes/bread');
    expect(html).toContain('<link rel="canonical" href="https://example.com/recipes/bread">');
    expect(res.headers.get('Cache-Control')).toBe('no-cache');
    expect(res.headers.get('ETag')).toBeNull();
  });

  it('keeps the built image when the page has no photo, and uses the bio without a description', async () => {
    const html = await (await setup().get('/recipes/soup')).text();
    expect(meta(html, 'og:image')).toBe('https://example.com/og/built.jpg');
    expect(meta(html, 'description')).toBe('My bio');
  });

  it('keeps the built image when the photos have no public address', async () => {
    const html = await (await setup({ env: { R2_PUBLIC_URL: undefined } }).get('/recipes/bread')).text();
    expect(meta(html, 'og:image')).toBe('https://example.com/og/built.jpg');
  });

  it('writes only the title when the site has no name yet', async () => {
    const html = await (await setup({ files: { '_site/site.json': '{broken' } }).get('/recipes/soup')).text();
    expect(html).toContain('<title>Soup</title>');
  });

  it('answers 404 with the page for an address the document does not have', async () => {
    const res = await setup().get('/recipes/none');
    expect(res.status).toBe(404);
    expect(await res.text()).toContain('<title>Recipes</title>');
  });

  it('reads nothing published as the empty document', async () => {
    const site = setup();
    site.env.BUCKET.store.delete('_collections/recipes.json');
    expect((await site.get('/recipes')).status).toBe(200);
    expect((await site.get('/recipes/bread')).status).toBe(404);
  });

  it.each([
    ['broken JSON', { files: { '_collections/recipes.json': '{broken' } }],
    ['a document its rules refuse', { files: { '_collections/recipes.json': { items: 1 } } }],
    ['a failing bucket', { env: { BUCKET: { get: () => Promise.reject(new Error('down')) } } }],
    [
      'pages() that throws',
      {
        collection: {
          ...recipes,
          pages: () => {
            throw new Error('bug');
          },
        },
      },
    ],
  ])('serves the page as built, 200, on %s', async (_, options) => {
    for (const path of ['/recipes', '/recipes/bread']) {
      const res = await setup(options).get(path);
      expect(res.status).toBe(200);
      expect(await res.text()).toBe(BUILT);
    }
  });

  it('serves the preview as built and out of search engines, also for a page not published', async () => {
    const res = await setup().get('/recipes/none?preview=1');
    expect(res.status).toBe(200);
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex');
    expect(await res.text()).toBe(BUILT);
  });

  it('serves an address with a trailing slash like the one without', async () => {
    expect(await (await setup().get('/recipes/soup/')).text()).toContain('<title>Soup — Site</title>');
  });

  it('leaves alone the paths no collection owns', async () => {
    const { get, env } = setup();
    await get('/recipes/a/b');
    await get('/recipes/UPPER');
    expect(env.ASSETS.calls).not.toContain('/recipes.html');
  });

  it('lists in the sitemap the pages of the document, only at its own paths', async () => {
    const collection = {
      ...recipes,
      pages: doc => [...recipes.pages(doc), { path: '/other', title: 'X', description: '', photo: null }],
    };
    const { get, env } = setup({ files: { '_data/albums.json': { albums: [] } }, collection });
    env.ASSETS = {
      fetch: async () => Response.json({ paths: ['/', '/recipes'], reserved: ['recipes'] }),
    };
    const locs = async () =>
      [...(await (await get('/sitemap.xml')).text()).matchAll(/<loc>([^<]+)/g)].map(m => m[1]);
    expect(await locs()).toEqual([
      'https://example.com/',
      'https://example.com/recipes',
      'https://example.com/recipes/bread',
      'https://example.com/recipes/soup',
    ]);
    await env.BUCKET.put('_collections/recipes.json', '{broken');
    expect(await locs()).toEqual(['https://example.com/', 'https://example.com/recipes']);
  });
});

describe('checkCollections', () => {
  it.each([
    ['only some of the fields', { pages: undefined }, /pageFile, pagePaths and pages/],
    ['a page file that is not a built page', { pageFile: 'recipes.html' }, /pageFile/],
    ['no paths', { pagePaths: [] }, /pagePaths/],
    ['a path of three segments', { pagePaths: ['/recipes/a/:slug'] }, /pagePaths/],
    ['a path the template uses', { pagePaths: ['/admin'] }, /pagePaths/],
  ])('refuses %s', (_, over, message) => {
    expect(() => checkCollections([{ ...recipes, ...over }])).toThrow(message);
  });
});
