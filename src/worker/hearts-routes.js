/**
 * Hearts on photos: the second unauthenticated write after the contact form.
 * Off unless the site binds HEARTS_RATE_LIMITER: without it the route does not exist.
 * Visitors never get a count back; only the dashboard reads them (listHearts).
 */
import { jsonResponse } from './http.js';
import { readBoundedBody } from './bounded-body.js';
import { applyHeart, HEARTS_PREFIX } from './hearts-store.js';
import { isPhotoName, SLUG_RE, validateAlbumsShape, validateManifestShape } from '../shared/content-rules.js';

const MAX_BODY = 1024;
const ACTIONS = new Set(['add', 'remove']);

async function readJson(bucket, key) {
  const obj = await bucket.get(key);
  if (!obj) return null;
  try {
    return await obj.json();
  } catch {
    return null;
  }
}

/** The published albums, or [] when albums.json is missing or damaged. */
async function publishedAlbums(env) {
  const doc = await readJson(env.BUCKET, '_data/albums.json');
  return validateAlbumsShape(doc).ok ? doc.albums : [];
}

/** The names in the album's published manifest. */
async function publishedNames(env, slug) {
  const manifest = await readJson(env.BUCKET, `${slug}/manifest.json`);
  return new Set(validateManifestShape(manifest).ok ? manifest.map(entry => entry.name) : []);
}

/**
 * Gives or takes away one heart: POST { album, photo, action: 'add' | 'remove' }.
 * @param {Request} request
 * @param {object} env - BUCKET (published albums), PRIVATE_BUCKET (hearts), HEARTS_RATE_LIMITER.
 * @param {{now?: () => number, wait?: (ms: number) => Promise<void>}} [deps]
 * @returns {Promise<Response>} { ok: true }, without the count.
 */
export async function handleHeartsRequest(request, env, deps = {}) {
  const limiter = env.HEARTS_RATE_LIMITER;
  if (typeof limiter?.limit !== 'function' || !env.PRIVATE_BUCKET) {
    return jsonResponse({ error: 'NOT_FOUND' }, 404);
  }
  if (request.method !== 'POST') return jsonResponse({ error: 'METHOD_NOT_ALLOWED' }, 405);

  let limitResult;
  try {
    const ip = request.headers.get('CF-Connecting-IP')?.trim() || 'anonymous';
    limitResult = await limiter.limit({ key: `hearts:${ip}` });
  } catch {
    return jsonResponse({ error: 'PROTECTION_UNAVAILABLE' }, 503);
  }
  if (limitResult?.success === false) {
    const response = jsonResponse({ error: 'RATE_LIMITED' }, 429);
    response.headers.set('Retry-After', '60');
    return response;
  }
  if (limitResult?.success !== true) return jsonResponse({ error: 'PROTECTION_UNAVAILABLE' }, 503);

  // JSON only: a page of another site cannot send it without a preflight, which fails.
  if (!/^application\/json(?:\s*;|\s*$)/i.test(request.headers.get('Content-Type') ?? '')) {
    return jsonResponse({ error: 'UNSUPPORTED_MEDIA_TYPE' }, 415);
  }

  let data;
  try {
    const bytes = await readBoundedBody(request, { maxBytes: MAX_BODY, timeoutMs: 5_000 });
    data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return jsonResponse({ error: 'INVALID_BODY' }, 400);
  }
  const { album, photo, action } = data ?? {};
  if (typeof album !== 'string' || !SLUG_RE.test(album) || !isPhotoName(photo) || !ACTIONS.has(action)) {
    return jsonResponse({ error: 'INVALID' }, 400);
  }

  // Only published photos: nobody can fill the bucket with invented keys.
  const albums = await publishedAlbums(env);
  if (!albums.some(a => a.slug === album) || !(await publishedNames(env, album)).has(photo)) {
    return jsonResponse({ error: 'NOT_FOUND' }, 404);
  }

  const now = deps.now ?? Date.now;
  const saved = await applyHeart(env.PRIVATE_BUCKET, album, photo, action, now(), { wait: deps.wait });
  if (!saved) return jsonResponse({ error: 'BUSY' }, 503);
  return jsonResponse({ ok: true });
}

/**
 * Every published photo with at least one heart, most loved first, then the latest heart.
 * Photos no longer published are left out; their counts stay in the files.
 * @param {object} env - BUCKET and PRIVATE_BUCKET.
 * @returns {Promise<Array<{album: string, albumTitle: string, photo: string, count: number, lastLikedAt: number|null}>>}
 */
export async function listHearts(env) {
  const albums = new Map((await publishedAlbums(env)).map(a => [a.slug, a.title]));
  const objects = [];
  let cursor;
  do {
    const page = await env.PRIVATE_BUCKET.list({ prefix: HEARTS_PREFIX, cursor });
    objects.push(...page.objects);
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);

  const hearts = [];
  for (const { key } of objects) {
    const album = key.slice(HEARTS_PREFIX.length, -'.json'.length);
    if (!albums.has(album)) continue;
    const doc = await readJson(env.PRIVATE_BUCKET, key);
    if (!doc || typeof doc !== 'object') continue;
    const names = await publishedNames(env, album);
    for (const [photo, entry] of Object.entries(doc)) {
      if (!names.has(photo) || !Number.isInteger(entry?.count) || entry.count < 1) continue;
      hearts.push({
        album,
        albumTitle: albums.get(album),
        photo,
        count: entry.count,
        // A date that is not a number would break the dashboard: the count stays, the date goes.
        lastLikedAt: Number.isFinite(entry.lastLikedAt) ? entry.lastLikedAt : null,
      });
    }
  }
  return hearts.sort((a, b) => b.count - a.count || (b.lastLikedAt ?? 0) - (a.lastLikedAt ?? 0));
}
