/**
 * Heart counts per photo: one JSON file per album in the private bucket,
 * { "<photo>": { count, lastLikedAt } }. No list of events, only the totals.
 */

export const HEARTS_PREFIX = '_hearts/';

const MAX_ATTEMPTS = 5;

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
 * Gives or takes away one heart. The write only lands if nobody changed the file since
 * it was read; otherwise it reads again, so two hearts at the same moment both count.
 * @param {R2Bucket} bucket - The private bucket.
 * @param {string} album - A published album slug.
 * @param {string} photo - A photo of that album.
 * @param {'add'|'remove'} action
 * @param {number} now - Milliseconds.
 * @returns {Promise<boolean>} false when every attempt found the file changed.
 */
export async function applyHeart(bucket, album, photo, action, now) {
  const key = `${HEARTS_PREFIX}${album}.json`;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const current = await bucket.get(key);
    let doc = {};
    if (current) {
      try {
        const parsed = await current.json();
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) doc = parsed;
      } catch {
        // A damaged file starts again from empty rather than blocking every heart.
      }
    }
    const written = await bucket.put(key, JSON.stringify(nextHearts(doc, photo, action, now)), {
      httpMetadata: { contentType: 'application/json' },
      onlyIf: current ? { etagMatches: current.etag } : { etagDoesNotMatch: '*' },
    });
    if (written) return true;
  }
  return false;
}
