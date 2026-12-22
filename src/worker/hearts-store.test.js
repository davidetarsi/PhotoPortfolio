import { describe, expect, it } from 'vitest';
import { applyHeart, HEARTS_PREFIX, movedHearts, nextHearts } from './hearts-store.js';
import { makeFakeBucket } from './test-helpers.js';

const key = `${HEARTS_PREFIX}sport.json`;
const read = async bucket => JSON.parse(bucket.store.get(key).text);

describe('nextHearts', () => {
  it('starts a photo at one heart, dated now', () => {
    expect(nextHearts({}, 'a.webp', 'add', 100)).toEqual({ 'a.webp': { count: 1, lastLikedAt: 100 } });
  });

  it('adds a heart and moves the date of the last one', () => {
    const doc = { 'a.webp': { count: 2, lastLikedAt: 100 } };
    expect(nextHearts(doc, 'a.webp', 'add', 200)).toEqual({ 'a.webp': { count: 3, lastLikedAt: 200 } });
  });

  it('takes a heart away and keeps the date of the last one given', () => {
    const doc = { 'a.webp': { count: 2, lastLikedAt: 100 } };
    expect(nextHearts(doc, 'a.webp', 'remove', 200)).toEqual({ 'a.webp': { count: 1, lastLikedAt: 100 } });
  });

  it('drops the photo when its last heart goes', () => {
    const doc = { 'a.webp': { count: 1, lastLikedAt: 100 }, 'b.webp': { count: 1, lastLikedAt: 50 } };
    expect(nextHearts(doc, 'a.webp', 'remove', 200)).toEqual({ 'b.webp': { count: 1, lastLikedAt: 50 } });
  });

  it('never goes below zero for a photo without hearts', () => {
    expect(nextHearts({}, 'a.webp', 'remove', 200)).toEqual({});
  });
});

describe('movedHearts', () => {
  it('gives a replacement the hearts of the photo it replaces, adding to any it has', () => {
    const doc = {
      'a.webp': { count: 2, lastLikedAt: 5 },
      'b.webp': { count: 1, lastLikedAt: 9 },
      'x.webp': { count: 4, lastLikedAt: 1 },
    };
    expect(movedHearts(doc, [{ from: 'a.webp', to: 'b.webp' }])).toEqual({
      'b.webp': { count: 3, lastLikedAt: 9 },
      'x.webp': { count: 4, lastLikedAt: 1 },
    });
  });

  it('changes nothing for a photo without hearts', () => {
    const doc = { 'x.webp': { count: 4, lastLikedAt: 1 } };
    expect(movedHearts(doc, [{ from: 'a.webp', to: 'b.webp' }])).toEqual(doc);
  });
});

describe('applyHeart', () => {
  it('creates the album file on the first heart', async () => {
    const bucket = makeFakeBucket();
    expect(await applyHeart(bucket, 'sport', 'a.webp', 'add', 100)).toBe(true);
    expect(await read(bucket)).toEqual({ 'a.webp': { count: 1, lastLikedAt: 100 } });
  });

  it('keeps both hearts when someone else writes between the read and the write', async () => {
    const bucket = makeFakeBucket();
    const put = bucket.put.bind(bucket);
    let raced = false;
    bucket.put = async (k, value, opts) => {
      if (!raced) {
        raced = true;
        // Another visitor's heart lands first.
        await put(k, JSON.stringify({ 'a.webp': { count: 1, lastLikedAt: 50 } }));
      }
      return put(k, value, opts);
    };
    expect(await applyHeart(bucket, 'sport', 'a.webp', 'add', 100)).toBe(true);
    expect(await read(bucket)).toEqual({ 'a.webp': { count: 2, lastLikedAt: 100 } });
  });

  it('gives up after five refused writes', async () => {
    const bucket = makeFakeBucket();
    let puts = 0;
    bucket.put = async () => {
      puts += 1;
      return null;
    };
    expect(await applyHeart(bucket, 'sport', 'a.webp', 'add', 100, { wait: async () => {} })).toBe(false);
    expect(puts).toBe(5);
  });

  it('tries again, after a pause, when R2 refuses a second write to the same file within a second', async () => {
    const bucket = makeFakeBucket();
    const put = bucket.put.bind(bucket);
    let thrown = false;
    bucket.put = async (...args) => {
      if (!thrown) {
        thrown = true;
        // R2 allows about one write per second to a key, and throws past it.
        throw new Error('put: Reduce your rate of requests (10058)');
      }
      return put(...args);
    };
    const waits = [];
    const wait = async ms => waits.push(ms);
    expect(await applyHeart(bucket, 'sport', 'a.webp', 'add', 100, { wait })).toBe(true);
    expect(await read(bucket)).toEqual({ 'a.webp': { count: 1, lastLikedAt: 100 } });
    expect(waits).toHaveLength(1);
    expect(waits[0]).toBeGreaterThanOrEqual(300);
    expect(waits[0]).toBeLessThanOrEqual(1200);
  });

  it('pauses between attempts, not before the first one', async () => {
    const bucket = makeFakeBucket();
    bucket.put = async () => null;
    const waits = [];
    await applyHeart(bucket, 'sport', 'a.webp', 'add', 100, { wait: async ms => waits.push(ms) });
    expect(waits).toHaveLength(4);
  });
});

describe('applyHeart on files it cannot use', () => {
  it('keeps a damaged file aside before starting again from empty', async () => {
    const bucket = makeFakeBucket({ [key]: '{not json' });
    expect(await applyHeart(bucket, 'sport', 'a.webp', 'add', 100)).toBe(true);
    expect(bucket.store.get(`${HEARTS_PREFIX}sport.damaged-100.json`).text).toBe('{not json');
    expect(await read(bucket)).toEqual({ 'a.webp': { count: 1, lastLikedAt: 100 } });
  });

  it('does not write when there is no heart to take away', async () => {
    const bucket = makeFakeBucket({ [key]: { 'b.webp': { count: 1, lastLikedAt: 50 } } });
    const { etag } = bucket.store.get(key);
    let puts = 0;
    const put = bucket.put.bind(bucket);
    bucket.put = async (...args) => {
      puts += 1;
      return put(...args);
    };
    expect(await applyHeart(bucket, 'sport', 'a.webp', 'remove', 100)).toBe(true);
    expect(puts).toBe(0);
    expect(bucket.store.get(key).etag).toBe(etag);
  });

  it('does not create the album file to take a heart away', async () => {
    const bucket = makeFakeBucket();
    expect(await applyHeart(bucket, 'sport', 'a.webp', 'remove', 100)).toBe(true);
    expect(bucket.store.has(key)).toBe(false);
  });
});

describe('makeFakeBucket conditional writes', () => {
  it('refuses a write against an old etag', async () => {
    const bucket = makeFakeBucket({ [key]: '{}' });
    const { etag } = await bucket.get(key);
    expect(await bucket.put(key, '{"x":1}', { onlyIf: { etagMatches: etag } })).not.toBeNull();
    expect(await bucket.put(key, '{"x":2}', { onlyIf: { etagMatches: etag } })).toBeNull();
    expect(bucket.store.get(key).text).toBe('{"x":1}');
  });

  it('refuses to create a key that already exists', async () => {
    const bucket = makeFakeBucket({ [key]: '{}' });
    expect(await bucket.put(key, '{"x":1}', { onlyIf: { etagDoesNotMatch: '*' } })).toBeNull();
  });
});
