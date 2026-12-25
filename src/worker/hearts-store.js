/**
 * Heart counts per photo: one JSON file per album in the private bucket,
 * { "<photo>": { count, lastLikedAt } }. No list of events, only the totals.
 */

export const HEARTS_PREFIX = '_hearts/';

const MAX_ATTEMPTS = 5;
// R2 takes about one write per second to the same key and throws past it: wait a random
// 300–1200 ms before trying again, so hearts arriving together do not collide again.
const PAUSE_MIN_MS = 300;
const PAUSE_SPREAD_MS = 900;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

/**
 * The album's hearts after one heart is given or taken away. Pure: returns a new object.
 * lastLikedAt moves only when a heart is given; a photo whose last heart goes is dropped.
 * @param {Record<string, {count: number, lastLikedAt: number}>} doc
 * @param {string} photo
 * @param {'add'|'remove'} action
 * @param {number} now - Milliseconds.
 * @returns {Record<string, {count: number, lastLikedAt: number}>}
 */
export function nextHearts(doc, photo, action, now) {
  const next = { ...doc };
  const entry = doc[photo];
  if (action === 'add') {
    next[photo] = { count: (entry?.count ?? 0) + 1, lastLikedAt: now };
  } else if (entry) {
    if (entry.count > 1) next[photo] = { ...entry, count: entry.count - 1 };
    else delete next[photo];
  }
  return next;
}

/**
 * The album's hearts after photos were replaced: each replacement gets the hearts of the
 * photo it replaces (added to any it has, with the later date). Pure: returns a new object.
 * @param {Record<string, {count: number, lastLikedAt: number}>} doc
 * @param {Array<{from: string, to: string}>} moves
 * @returns {Record<string, {count: number, lastLikedAt: number}>}
 */
export function movedHearts(doc, moves) {
  const next = { ...doc };
  for (const { from, to } of moves) {
    const old = next[from];
    if (!old) continue;
    const kept = next[to];
    next[to] = {
      count: (kept?.count ?? 0) + old.count,
      lastLikedAt: Math.max(kept?.lastLikedAt ?? 0, old.lastLikedAt ?? 0),
    };
    delete next[from];
  }
  return next;
}

/**
 * Moves hearts from replaced photos to their replacements, with the same care as a heart:
 * the write lands only if nobody changed the file since it was read.
 * @param {R2Bucket} bucket - The private bucket.
 * @param {string} album - A published album slug.
 * @param {Array<{from: string, to: string}>} moves
 * @param {{wait?: (ms: number) => Promise<void>}} [deps] - The pause between attempts, for tests.
 * @returns {Promise<boolean>} false when every attempt found the file changed or busy.
 */
export async function moveHearts(bucket, album, moves, { wait = pause } = {}) {
  const key = `${HEARTS_PREFIX}${album}.json`;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    if (attempt > 0) await wait(PAUSE_MIN_MS + Math.round(Math.random() * PAUSE_SPREAD_MS));
    try {
      const current = await bucket.get(key);
      if (!current) return true;
      let doc;
      try {
        doc = JSON.parse(await current.text());
      } catch {
        return true; // A damaged file is set aside by the next heart, not here.
      }
      if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return true;
      const next = movedHearts(doc, moves);
      if (JSON.stringify(next) === JSON.stringify(doc)) return true;
      const written = await bucket.put(key, JSON.stringify(next), {
        httpMetadata: { contentType: 'application/json' },
        onlyIf: { etagMatches: current.etag },
      });
      if (written) return true;
    } catch {
      // Too many writes to this file in the last second: the next attempt waits first.
    }
  }
  return false;
}

/**
 * Gives or takes away one heart. The write only lands if nobody changed the file since
 * it was read; otherwise it reads again, so two hearts at the same moment both count.
 * @param {R2Bucket} bucket - The private bucket.
 * @param {string} album - A published album slug.
 * @param {string} photo - A photo of that album.
 * @param {'add'|'remove'} action
 * @param {number} now - Milliseconds.
 * @param {{wait?: (ms: number) => Promise<void>}} [deps] - The pause between attempts, for tests.
 * @returns {Promise<boolean>} false when every attempt found the file changed or busy.
 */
export async function applyHeart(bucket, album, photo, action, now, { wait = pause } = {}) {
  const key = `${HEARTS_PREFIX}${album}.json`;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    if (attempt > 0) await wait(PAUSE_MIN_MS + Math.round(Math.random() * PAUSE_SPREAD_MS));
    try {
      if (await writeOnce(bucket, key, photo, action, now)) return true;
    } catch {
      // Too many writes to this file in the last second: the next attempt waits first.
    }
  }
  return false;
}

async function writeOnce(bucket, key, photo, action, now) {
  const current = await bucket.get(key);
  let doc = {};
  if (current) {
    const text = await current.text();
    try {
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) doc = parsed;
      else throw new Error('not an object');
    } catch {
      // A damaged file is kept aside, then starts again from empty rather than blocking every heart.
      await bucket.put(key.replace(/\.json$/, `.damaged-${now}.json`), text, {
        httpMetadata: { contentType: 'application/json' },
      });
    }
  }
  // Nothing to take away: the file stays as it is.
  if (action === 'remove' && !doc[photo]) return true;
  const written = await bucket.put(key, JSON.stringify(nextHearts(doc, photo, action, now)), {
    httpMetadata: { contentType: 'application/json' },
    onlyIf: current ? { etagMatches: current.etag } : { etagDoesNotMatch: '*' },
  });
  return Boolean(written);
}
