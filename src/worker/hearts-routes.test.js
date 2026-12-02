// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { handleHeartsRequest, listHearts } from './hearts-routes.js';
import { makeFakeBucket } from './test-helpers.js';

const NOW = 1_800_000_000_000;
const ALBUMS = {
  albums: [
    { slug: 'sport', title: 'Sport', description: '', coverName: null },
    { slug: 'viaggi', title: 'Viaggi', description: '', coverName: null },
  ],
};
const manifest = (...names) => names.map(name => ({ name, width: 3, height: 2 }));

const makeEnv = (over = {}) => ({
  BUCKET: makeFakeBucket({
    '_data/albums.json': ALBUMS,
    'sport/manifest.json': manifest('a.webp'),
    'viaggi/manifest.json': manifest('v.webp'),
  }),
  PRIVATE_BUCKET: makeFakeBucket(),
  HEARTS_RATE_LIMITER: { limit: vi.fn(async () => ({ success: true })) },
  ...over,
});

const post = (env, body, { method = 'POST', headers = {}, deps } = {}) =>
  handleHeartsRequest(
    new Request('https://x.dev/api/hearts', {
      method,
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.7', ...headers },
      ...(method === 'POST' ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}),
    }),
    env,
    { now: () => NOW, wait: async () => {}, ...deps },
  );

const VALID = { album: 'sport', photo: 'a.webp', action: 'add' };
const nothingWritten = env => expect(env.PRIVATE_BUCKET.store.size).toBe(0);

describe('handleHeartsRequest', () => {
  it('is not there when the site has no rate limiter for hearts', async () => {
    const env = makeEnv({ HEARTS_RATE_LIMITER: undefined });
    expect((await post(env, VALID)).status).toBe(404);
    nothingWritten(env);
  });

  it('accepts only POST', async () => {
    expect((await post(makeEnv(), undefined, { method: 'GET' })).status).toBe(405);
  });

  it('counts the requests of each address and refuses past the limit', async () => {
    const env = makeEnv();
    env.HEARTS_RATE_LIMITER.limit.mockResolvedValueOnce({ success: false });
    expect((await post(env, VALID)).status).toBe(429);
    expect(env.HEARTS_RATE_LIMITER.limit.mock.calls[0][0].key).toContain('203.0.113.7');
    nothingWritten(env);
  });

  it('wants JSON, so a page of another site cannot send hearts without asking first', async () => {
    const env = makeEnv();
    expect((await post(env, VALID, { headers: { 'Content-Type': 'text/plain' } })).status).toBe(415);
    nothingWritten(env);
  });

  it.each([
    ['broken JSON', '{"album":'],
    ['an unknown action', { ...VALID, action: 'love' }],
    ['a photo name that leaves the album', { ...VALID, photo: '../x' }],
    ['an album that is not a slug', { ...VALID, album: 'Sport/..' }],
    ['a body over 1 KB', { ...VALID, padding: 'x'.repeat(2000) }],
  ])('refuses %s with 400', async (_case, body) => {
    const env = makeEnv();
    expect((await post(env, body)).status).toBe(400);
    nothingWritten(env);
  });

  it.each([
    ['an album that is not published', { ...VALID, album: 'notte' }],
    ['a photo that is not in the album', { ...VALID, photo: 'b.webp' }],
  ])('refuses %s with 404', async (_case, body) => {
    const env = makeEnv();
    expect((await post(env, body)).status).toBe(404);
    nothingWritten(env);
  });

  it('saves the heart and keeps the count to itself', async () => {
    const env = makeEnv();
    const res = await post(env, VALID);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(JSON.parse(env.PRIVATE_BUCKET.store.get('_hearts/sport.json').text)).toEqual({
      'a.webp': { count: 1, lastLikedAt: NOW },
    });
  });

  it('answers 503 when the file kept changing under every attempt', async () => {
    const env = makeEnv();
    env.PRIVATE_BUCKET.put = async () => null;
    expect((await post(env, VALID)).status).toBe(503);
  });
});

describe('listHearts', () => {
  it('lists the published photos with hearts, most loved first, then the latest heart', async () => {
    const env = makeEnv({
      PRIVATE_BUCKET: makeFakeBucket({
        '_hearts/sport.json': {
          'a.webp': { count: 2, lastLikedAt: 10 },
          'gone.webp': { count: 9, lastLikedAt: 99 },
        },
        '_hearts/viaggi.json': { 'v.webp': { count: 2, lastLikedAt: 20 } },
        '_hearts/notte.json': { 'n.webp': { count: 5, lastLikedAt: 30 } },
      }),
    });
    expect(await listHearts(env)).toEqual([
      { album: 'viaggi', albumTitle: 'Viaggi', photo: 'v.webp', count: 2, lastLikedAt: 20 },
      { album: 'sport', albumTitle: 'Sport', photo: 'a.webp', count: 2, lastLikedAt: 10 },
    ]);
  });

  it('is empty before the first heart', async () => {
    expect(await listHearts(makeEnv())).toEqual([]);
  });

  it('keeps the count but drops a date that is not a date', async () => {
    const env = makeEnv({
      PRIVATE_BUCKET: makeFakeBucket({
        '_hearts/sport.json': { 'a.webp': { count: 2, lastLikedAt: 'ieri' } },
      }),
    });
    expect(await listHearts(env)).toEqual([
      { album: 'sport', albumTitle: 'Sport', photo: 'a.webp', count: 2, lastLikedAt: null },
    ]);
  });
});
