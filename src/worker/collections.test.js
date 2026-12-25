// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createWorker } from './create-worker.js';
import { diffDraft } from './draft-diff.js';
import { handleDataRequest } from './data-routes.js';
import { handleDraftRequest } from './draft-routes.js';
import { publishStep } from './publish.js';
import { makeFakeAssets, makeFakeBucket } from './test-helpers.js';

// A made-up collection: recipes, each with its photos.
const recipes = {
  name: 'recipes',
  empty: { items: [] },
  validate: doc => (Array.isArray(doc?.items) ? { ok: true } : { ok: false, error: 'items: not an array' }),
  photos: doc => doc.items.flatMap(({ slug, photos }) => photos.map(name => ({ slug, name }))),
  diff: (before, after) =>
    after.items
      .filter(item => !before.items.some(old => old.slug === item.slug))
      .map(({ slug }) => ({ type: 'recipe-added', slug, title: slug })),
};
const collections = [recipes];
const doc = (...items) => ({ items: items.map(([slug, ...photos]) => ({ slug, photos })) });

const published = () => ({
  '_site/site.json': { name: 'Site', bio: '', hero: null },
  '_data/albums.json': {
    albums: [{ slug: 'recipes', title: 'Same name', description: '', coverName: null }],
  },
  'recipes/manifest.json': [{ name: 'a.webp', width: 4, height: 3 }],
  'recipes/a.webp': 'ALBUM',
  '_collections/recipes.json': doc(['bread', 'a.webp', 'b.webp']),
  '_collections/recipes/bread/a.webp': 'A',
  '_collections/recipes/bread/b.webp': 'B',
});
const makeEnv = (privateFiles = {}, publicFiles = published()) => ({
  BUCKET: makeFakeBucket(publicFiles),
  PRIVATE_BUCKET: makeFakeBucket(privateFiles),
});
const text = (bucket, key) => bucket.store.get(key)?.text;
const call = (env, method, path, { body, type = 'application/json' } = {}) => {
  const url = `https://site.test/api/admin/${path}`;
  const request = new Request(url, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': type },
    body: body === undefined || typeof body === 'string' ? body : JSON.stringify(body),
  });
  return handleDraftRequest(request, env, new URL(url).pathname, { collections });
};

describe('createWorker', () => {
  it.each([
    ['a missing function', [{ ...recipes, photos: undefined }], /"recipes" needs a photos\(\)/],
    ['an invalid name', [{ ...recipes, name: '../x' }], /invalid collection name/],
    ['two with one name', [recipes, recipes], /declared twice/],
    ['an empty document its rules refuse', [{ ...recipes, empty: {} }], /empty document/],
  ])('stops at start-up with %s', (_, list, message) => {
    expect(() => createWorker({ collections: list })).toThrow(message);
  });

  it('keeps the admin routes of a collection behind the sign-in, and the published one public', async () => {
    const worker = createWorker({ collections });
    const env = { ...makeEnv(), ASSETS: makeFakeAssets() };
    const get = path => worker.fetch(new Request(`https://site.test${path}`), env);
    expect((await get('/api/admin/draft/collections/recipes')).status).toBe(401);
    const res = await get('/api/data/collections/recipes');
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect((await res.json()).items[0].slug).toBe('bread');
  });
});

describe('public data', () => {
  const get = (path, options) =>
    handleDataRequest(new Request(`https://site.test${path}`), makeEnv(), options);
  it('answers 404 for a collection not declared, even when its file exists', async () => {
    expect((await get('/api/data/collections/recipes')).status).toBe(404);
    expect((await get('/api/data/collections/other', { collections })).status).toBe(404);
  });
});

describe('the draft of a collection', () => {
  it('reads the draft, else the published document, else the empty one', async () => {
    const env = makeEnv();
    const read = async () => (await call(env, 'GET', 'draft/collections/recipes')).json();
    expect(await read()).toEqual(doc(['bread', 'a.webp', 'b.webp']));
    expect((await call(env, 'PUT', 'draft/collections/recipes', { body: doc(['soup']) })).status).toBe(200);
    expect(await read()).toEqual(doc(['soup']));
    expect(await (await call(makeEnv({}, {}), 'GET', 'draft/collections/recipes')).json()).toEqual(
      recipes.empty,
    );
  });

  it('refuses a document its rules refuse, with the reason', async () => {
    const env = makeEnv();
    const res = await call(env, 'PUT', 'draft/collections/recipes', { body: { items: 'x' } });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'items: not an array' });
    expect(env.PRIVATE_BUCKET.store.size).toBe(0);
  });

  it('answers an error, never an empty document, when the stored one cannot be read', async () => {
    const env = makeEnv({}, { '_collections/recipes.json': '{broken' });
    expect((await call(env, 'GET', 'draft/collections/recipes')).status).toBe(500);
  });

  it('answers 404 for a collection not declared', async () => {
    for (const path of ['draft/collections/other', 'staging/collections/other/bread/a.webp'])
      expect((await call(makeEnv(), 'GET', path)).status).toBe(404);
  });
});

describe('photos waiting to be published', () => {
  const put = (env, path) =>
    call(env, 'PUT', `staging/collections/recipes/${path}`, { body: 'N', type: 'image/webp' });

  it('keeps them apart from an album with the same address', async () => {
    const env = makeEnv();
    expect((await put(env, 'bread/new.webp')).status).toBe(200);
    expect([...env.PRIVATE_BUCKET.store.keys()]).toEqual(['staging/_collections/recipes/bread/new.webp']);
    const preview = name => call(env, 'GET', `preview/photo/collections/recipes/bread/${name}`);
    expect(await (await preview('new.webp')).text()).toBe('N');
    expect(await (await preview('a.webp')).text()).toBe('A');
    expect((await preview('none.webp')).status).toBe(404);
  });

  it('refuses the name of a published photo, and names that are not photos', async () => {
    const env = makeEnv();
    expect((await put(env, 'bread/a.webp')).status).toBe(409);
    expect((await put(env, 'bread/x.svg')).status).toBe(400);
    expect((await put(env, 'bread/..%2Fa.webp')).status).toBe(400);
  });
});

describe('publishing', () => {
  const draft = {
    'draft/collections/recipes.json': doc(['bread', 'a.webp', 'n.webp'], ['soup', 's.webp']),
    'staging/_collections/recipes/bread/n.webp': 'N',
    'staging/_collections/recipes/soup/s.webp': 'S',
  };

  it('copies new photos in steps, then the document, then removes the photos no longer named', async () => {
    const env = makeEnv(draft);
    const step = () => publishStep(env, { photosPerStep: 1, collections });
    expect(await step()).toEqual({ done: false, copied: 1, remaining: 1 });
    // Nothing visible changes until every photo is in place.
    expect(JSON.parse(text(env.BUCKET, '_collections/recipes.json')).items).toHaveLength(1);
    expect(await step()).toMatchObject({ done: true });
    expect(JSON.parse(text(env.BUCKET, '_collections/recipes.json')).items).toHaveLength(2);
    expect(text(env.BUCKET, '_collections/recipes/bread/n.webp')).toBe('N');
    expect(text(env.BUCKET, '_collections/recipes/soup/s.webp')).toBe('S');
    expect(text(env.BUCKET, '_collections/recipes/bread/a.webp')).toBe('A');
    expect(env.BUCKET.store.has('_collections/recipes/bread/b.webp')).toBe(false);
    expect(env.PRIVATE_BUCKET.store.size).toBe(0);
    // The album called like the collection is untouched.
    expect(text(env.BUCKET, 'recipes/a.webp')).toBe('ALBUM');
  });

  it('leaves the collection alone when an album called like it is removed', async () => {
    const env = makeEnv({ 'draft/albums.json': { albums: [] } });
    expect(await publishStep(env, { collections })).toMatchObject({ done: true });
    expect(env.BUCKET.store.has('recipes/a.webp')).toBe(false);
    expect(text(env.BUCKET, '_collections/recipes/bread/a.webp')).toBe('A');
    expect(env.BUCKET.store.has('_collections/recipes.json')).toBe(true);
  });

  it('changes nothing when a photo is missing or the document breaks the rules', async () => {
    const missing = makeEnv({ 'draft/collections/recipes.json': doc(['bread', 'gone.webp']) });
    expect(await publishStep(missing, { collections })).toEqual({
      problems: [{ collection: 'recipes', slug: 'bread', name: 'gone.webp', reason: 'PHOTO_MISSING' }],
    });
    const invalid = makeEnv({ 'draft/collections/recipes.json': { old: true } });
    expect((await publishStep(invalid, { collections })).problems[0]).toMatchObject({
      collection: 'recipes',
      reason: 'DOCUMENT_INVALID',
    });
    for (const env of [missing, invalid]) {
      expect(env.BUCKET.store.size).toBe(Object.keys(published()).length);
      expect(JSON.parse(text(env.BUCKET, '_collections/recipes.json'))).toEqual(
        published()['_collections/recipes.json'],
      );
    }
  });

  it('can replace a published document that today’s rules refuse', async () => {
    const env = makeEnv(
      { 'draft/collections/recipes.json': doc(['soup']) },
      { ...published(), '_collections/recipes.json': { old: true } },
    );
    expect(await publishStep(env, { collections })).toMatchObject({ done: true });
    expect(JSON.parse(text(env.BUCKET, '_collections/recipes.json'))).toEqual(doc(['soup']));
  });

  it('discarding after an interruption removes the copies, never the published photos', async () => {
    const env = makeEnv(draft);
    await publishStep(env, { photosPerStep: 1, collections });
    // A copy noted twice: one is published by now (as after a resumed publication).
    const copied = JSON.parse(text(env.PRIVATE_BUCKET, 'draft/copied.json'));
    await env.PRIVATE_BUCKET.put(
      'draft/copied.json',
      JSON.stringify([...copied, '_collections/recipes/bread/a.webp']),
    );
    expect((await call(env, 'DELETE', 'draft')).status).toBe(200);
    expect(env.BUCKET.store.has('_collections/recipes/bread/n.webp')).toBe(false);
    expect(text(env.BUCKET, '_collections/recipes/bread/a.webp')).toBe('A');
    expect(env.PRIVATE_BUCKET.store.size).toBe(0);
  });
});

describe('what would change', () => {
  const state = value => ({
    site: null,
    albums: [],
    categories: [],
    manifests: new Map(),
    collections: new Map([['recipes', value]]),
  });
  const diff = (before, after) => diffDraft(state(before), state(after), collections);

  it('lists the collection’s own changes under its name', () => {
    expect(diff(doc(), doc(['soup']))).toEqual([
      { type: 'recipe-added', slug: 'soup', title: 'soup', collection: 'recipes' },
    ]);
    expect(diff(doc(['soup']), doc(['soup']))).toEqual([]);
  });

  it('still says something changed when the collection cannot name it', () => {
    const changed = [{ type: 'changed', collection: 'recipes' }];
    expect(diff(doc(['soup']), doc(['soup', 'x.webp']))).toEqual(changed);
    expect(diff({ old: true }, doc(['soup']))).toEqual(changed);
  });
});
