// src/worker/admin-routes.test.js
// @vitest-environment node
import { describe, it, expect, beforeEach } from 'vitest';
import worker from '../worker.js';
import { handleAdminRequest } from './admin-routes.js';
import { _resetJwksCache } from './access-jwt.js';
import { makeFakeBucket, makeFakeAssets, makeJwtTestKit } from './test-helpers.js';

const ENV_VARS = { ACCESS_TEAM_DOMAIN: 'team.cloudflareaccess.com', ACCESS_AUD: 'aud-123' };
const NOW = 1_800_000_000_000;
const SITE = { name: 'Davide', bio: '', hero: null, social: {} };
const ALBUMS = { albums: [{ slug: 'sport', title: 'Sport', description: '', coverName: null }] };

let kit, deps, token;
beforeEach(async () => {
  _resetJwksCache();
  kit = await makeJwtTestKit();
  deps = { fetchJwks: kit.fetchJwks, now: () => NOW };
  token = await kit.signToken({
    aud: ['aud-123'],
    iss: 'https://team.cloudflareaccess.com',
    exp: Math.floor(NOW / 1000) + 3600,
    iat: Math.floor(NOW / 1000),
  });
});

const makeEnv = (initial = {}, messages = {}) => ({
  ...ENV_VARS,
  ASSETS: makeFakeAssets(),
  BUCKET: makeFakeBucket(initial),
  PRIVATE_BUCKET: makeFakeBucket(messages),
  HEARTS_RATE_LIMITER: { limit: async () => ({ success: true }) },
});
const call = (env, method, path, body, headers = {}) =>
  handleAdminRequest(
    new Request(`https://x.dev${path}`, {
      method,
      headers: { 'Cf-Access-Jwt-Assertion': token, 'Content-Type': 'application/json', ...headers },
      ...(body !== undefined ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}),
    }),
    env,
    deps,
  );

describe('cross-origin writes', () => {
  it.each([
    ['POST', '/api/admin/publish', { Origin: 'https://evil.test' }],
    ['PUT', '/api/admin/draft/site', { Origin: 'https://evil.test' }],
    ['DELETE', '/api/admin/draft', { 'Sec-Fetch-Site': 'cross-site' }],
    ['DELETE', '/api/admin/messages/abc', { Origin: 'null' }],
  ])('403 for %s %s from another site, before touching storage', async (method, path, headers) => {
    const env = makeEnv({}, { '_messages/abc.json': { name: 'Eva' } });
    const res = await call(env, method, path, method === 'PUT' ? SITE : undefined, headers);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'CROSS_ORIGIN_FORBIDDEN' });
    expect(env.PRIVATE_BUCKET.store.has('_messages/abc.json')).toBe(true);
  });

  it('accepts writes from the same origin and reads from anywhere', async () => {
    const env = makeEnv({}, { '_messages/abc.json': { name: 'Eva' } });
    expect(
      (
        await call(env, 'PUT', '/api/admin/draft/site', SITE, {
          Origin: 'https://x.dev',
          'Sec-Fetch-Site': 'same-origin',
        })
      ).status,
    ).toBe(200);
    expect(
      (await call(env, 'GET', '/api/admin/messages', undefined, { Origin: 'https://evil.test' })).status,
    ).toBe(200);
  });
});

describe('auth gate', () => {
  it('401 senza token; 401 con token invalido', async () => {
    const env = makeEnv();
    const noTok = await handleAdminRequest(
      new Request('https://x.dev/api/admin/site', { method: 'PUT', body: '{}' }),
      env,
      deps,
    );
    expect(noTok.status).toBe(401);
    const bad = await handleAdminRequest(
      new Request('https://x.dev/api/admin/site', {
        method: 'PUT',
        body: '{}',
        headers: { 'Cf-Access-Jwt-Assertion': 'x.y.z' },
      }),
      env,
      deps,
    );
    expect(bad.status).toBe(401);
  });

  it('il worker instrada /api/admin/* verso il gate (401 senza token)', async () => {
    const res = await worker.fetch(
      new Request('https://x.dev/api/admin/site', { method: 'PUT', body: '{}' }),
      makeEnv(),
    );
    expect(res.status).toBe(401);
  });

  it('rifiuta mutazioni autenticate con origine o fetch site cross-site prima di storage', async () => {
    const env = makeEnv();
    const origin = await call(env, 'PUT', '/api/admin/site', SITE, { Origin: 'https://evil.example' });
    const fetchSite = await call(env, 'PUT', '/api/admin/site', SITE, { 'Sec-Fetch-Site': 'cross-site' });
    expect(origin.status).toBe(403);
    expect(fetchSite.status).toBe(403);
    expect(env.BUCKET.store.has('_site/site.json')).toBe(false);
  });

  it('consente il bearer JWT da CLI senza Origin esplicito', async () => {
    const env = makeEnv({}, { '_messages/2026-01-01T00-00-00-000Z-aaa.json': { name: 'Mario' } });
    expect((await call(env, 'DELETE', '/api/admin/messages/2026-01-01T00-00-00-000Z-aaa')).status).toBe(200);
  });
});

describe('old direct-write routes', () => {
  it('return 404 and leave both buckets untouched', async () => {
    const env = makeEnv(
      {
        '_site/site.json': SITE,
        '_data/albums.json': ALBUMS,
        'sport/manifest.json': [{ name: 'old.webp', width: 10, height: 20 }],
        'sport/old.webp': 'IMAGE',
      },
      { '_messages/example.json': { name: 'Mario' } },
    );
    const publicBefore = new Map(env.BUCKET.store);
    const privateBefore = new Map(env.PRIVATE_BUCKET.store);
    const oldWrites = [
      ['PUT', '/api/admin/site', SITE],
      ['PUT', '/api/admin/albums', ALBUMS],
      ['PUT', '/api/admin/albums/sport/manifest', []],
      ['PUT', '/api/admin/albums/sport/photos/new.webp', new Uint8Array([1])],
      ['DELETE', '/api/admin/albums/sport/photos/old.webp'],
      ['DELETE', '/api/admin/albums/sport'],
    ];

    const responses = [];
    for (const [method, path, body] of oldWrites) {
      const headers = body instanceof Uint8Array ? { 'Content-Type': 'image/webp' } : {};
      responses.push(await call(env, method, path, body, headers));
    }

    expect.soft(responses.map(response => response.status)).toEqual(oldWrites.map(() => 404));
    expect(env.BUCKET.store).toEqual(publicBefore);
    expect(env.PRIVATE_BUCKET.store).toEqual(privateBefore);
  });
});

describe('messaggi', () => {
  const M1 = { name: 'Mario', email: 'm@e.it', message: 'Primo', receivedAt: 1000 };
  const M2 = { name: 'Lucia', email: 'l@e.it', message: 'Secondo', receivedAt: 2000 };

  it('elenca i messaggi del bucket privato, dal piu recente', async () => {
    const env = makeEnv(
      {},
      {
        '_messages/2026-01-01T00-00-00-000Z-aaa.json': M1,
        '_messages/2026-02-01T00-00-00-000Z-bbb.json': M2,
      },
    );
    const res = await call(env, 'GET', '/api/admin/messages');
    expect(res.status).toBe(200);
    const { messages } = await res.json();
    expect(messages.map(m => m.name)).toEqual(['Lucia', 'Mario']);
    expect(messages[0].id).toBe('2026-02-01T00-00-00-000Z-bbb');
  });

  it('elenca anche oltre i 1000 oggetti di una pagina di R2', async () => {
    const many = {};
    for (let i = 0; i < 1001; i++) {
      many[`_messages/2026-01-01T00-00-00-${String(i).padStart(4, '0')}Z-aaa.json`] = {
        ...M1,
        receivedAt: i,
      };
    }
    const { messages } = await (await call(makeEnv({}, many), 'GET', '/api/admin/messages')).json();
    expect(messages).toHaveLength(1001);
    expect(messages[0].receivedAt).toBe(1000);
  });

  it('non legge i vecchi messaggi rimasti nel bucket pubblico', async () => {
    const env = makeEnv({ '_messages/2026-01-01T00-00-00-000Z-aaa.json': M1 });
    const { messages } = await (await call(env, 'GET', '/api/admin/messages')).json();
    expect(messages).toEqual([]);
  });

  it('elenco vuoto quando non ce ne sono', async () => {
    const res = await call(makeEnv(), 'GET', '/api/admin/messages');
    expect((await res.json()).messages).toEqual([]);
  });

  it('non tira dentro oggetti che non sono messaggi', async () => {
    const env = makeEnv({}, { 'altro/x.json': SITE, '_messages/2026-01-01T00-00-00-000Z-aaa.json': M1 });
    const { messages } = await (await call(env, 'GET', '/api/admin/messages')).json();
    expect(messages).toHaveLength(1);
  });

  it('cancella un messaggio dal bucket privato', async () => {
    const env = makeEnv({}, { '_messages/2026-01-01T00-00-00-000Z-aaa.json': M1 });
    const res = await call(env, 'DELETE', '/api/admin/messages/2026-01-01T00-00-00-000Z-aaa');
    expect(res.status).toBe(200);
    expect(env.PRIVATE_BUCKET.store.size).toBe(0);
  });

  it('never lists or deletes messages in the public photo bucket', async () => {
    const key = '_messages/2026-01-01T00-00-00-000Z-aaa.json';
    const env = makeEnv();
    await env.BUCKET.put(key, JSON.stringify(M1));
    await env.PRIVATE_BUCKET.put(key, JSON.stringify(M2));
    const listed = await call(env, 'GET', '/api/admin/messages');
    expect((await listed.json()).messages[0].name).toBe('Lucia');
    await call(env, 'DELETE', '/api/admin/messages/2026-01-01T00-00-00-000Z-aaa');
    expect(env.BUCKET.store.has(key)).toBe(true);
    expect(env.PRIVATE_BUCKET.store.has(key)).toBe(false);
  });

  it('fails closed if the private messages binding is missing', async () => {
    const env = makeEnv();
    delete env.PRIVATE_BUCKET;
    expect((await call(env, 'GET', '/api/admin/messages')).status).toBe(500);
    expect((await call(env, 'DELETE', '/api/admin/messages/2026-01-01T00-00-00-000Z-aaa')).status).toBe(500);
    expect(env.BUCKET.store.size).toBe(0);
  });

  it('paginates private message listings beyond the first R2 page', async () => {
    const initial = Object.fromEntries(
      Array.from({ length: 1203 }, (_, i) => [
        `_messages/2026-01-01T00-00-00-000Z-${String(i).padStart(4, '0')}.json`,
        M1,
      ]),
    );
    const res = await call(makeEnv({}, initial), 'GET', '/api/admin/messages');
    expect((await res.json()).messages).toHaveLength(1203);
  });

  it('returns sanitized storage errors for private listing and deletion failures', async () => {
    const listEnv = makeEnv();
    listEnv.PRIVATE_BUCKET.list = async () => {
      throw new Error('private R2 details');
    };
    const listed = await call(listEnv, 'GET', '/api/admin/messages');
    expect(listed.status).toBe(503);
    expect(await listed.json()).toEqual({ error: 'STORAGE_ERROR' });

    const deleteEnv = makeEnv();
    deleteEnv.PRIVATE_BUCKET.delete = async () => {
      throw new Error('private R2 details');
    };
    const deleted = await call(deleteEnv, 'DELETE', '/api/admin/messages/2026-01-01T00-00-00-000Z-aaa');
    expect(deleted.status).toBe(503);
    expect(await deleted.json()).toEqual({ error: 'STORAGE_ERROR' });
  });

  it('un id con una barra non puo uscire da _messages/', async () => {
    const env = makeEnv({}, { 'altro/x.json': SITE });
    const res = await call(env, 'DELETE', '/api/admin/messages/..%2Faltro%2Fx.json');
    expect(res.status).toBe(400);
    expect(env.PRIVATE_BUCKET.store.has('altro/x.json')).toBe(true);
  });

  it('senza bucket privato risponde 500, senza leggere quello pubblico', async () => {
    const env = {
      ...makeEnv({ '_messages/2026-01-01T00-00-00-000Z-aaa.json': M1 }),
      PRIVATE_BUCKET: undefined,
    };
    const res = await call(env, 'GET', '/api/admin/messages');
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'STORAGE_UNAVAILABLE' });
  });

  it('senza token di Access non si elencano i messaggi', async () => {
    const env = makeEnv({}, { '_messages/2026-01-01T00-00-00-000Z-aaa.json': M1 });
    const res = await handleAdminRequest(
      new Request('https://x.dev/api/admin/messages', { method: 'GET' }),
      env,
      deps,
    );
    expect(res.status).toBe(401);
  });
});

describe('GET /api/admin/hearts', () => {
  it('lists the hearts of the published photos', async () => {
    const env = makeEnv(
      { '_data/albums.json': ALBUMS, 'sport/manifest.json': [{ name: 'a.webp', width: 3, height: 2 }] },
      { '_hearts/sport.json': { 'a.webp': { count: 3, lastLikedAt: 42 } } },
    );
    const res = await call(env, 'GET', '/api/admin/hearts');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      hearts: [{ album: 'sport', albumTitle: 'Sport', photo: 'a.webp', count: 3, lastLikedAt: 42 }],
    });
  });

  it('is empty before the first heart', async () => {
    const env = makeEnv({ '_data/albums.json': ALBUMS });
    expect(await (await call(env, 'GET', '/api/admin/hearts')).json()).toEqual({ hearts: [] });
  });

  it('is not there when the site has hearts off', async () => {
    const env = { ...makeEnv({ '_data/albums.json': ALBUMS }), HEARTS_RATE_LIMITER: undefined };
    expect((await call(env, 'GET', '/api/admin/hearts')).status).toBe(404);
  });
});
