import { describe, expect, it } from 'vitest';
import { applyHeart, HEARTS_PREFIX, nextHearts } from './hearts-store.js';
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
    expect(await applyHeart(bucket, 'sport', 'a.webp', 'add', 100)).toBe(false);
    expect(puts).toBe(5);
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
