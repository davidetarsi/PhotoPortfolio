import { describe, expect, it, vi } from 'vitest';
import { createHeartsClient } from './hearts.js';

function memoryStorage() {
  const data = new Map();
  return {
    getItem: key => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
  };
}

const brokenStorage = {
  getItem() {
    throw new Error('blocked');
  },
  setItem() {
    throw new Error('blocked');
  },
};

const answering = (status = 200) => vi.fn(async () => new Response('{"ok":true}', { status }));
const sent = fetch => JSON.parse(fetch.mock.calls.at(-1)[1].body);

describe('createHeartsClient', () => {
  it('gives a heart and remembers it', async () => {
    const fetch = answering();
    const storage = memoryStorage();
    const hearts = createHeartsClient({ fetch, storage });
    expect(await hearts.toggle('sport', 'a.webp')).toBe(true);
    expect(fetch.mock.calls[0][0]).toBe('/api/hearts');
    expect(fetch.mock.calls[0][1]).toMatchObject({
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    expect(sent(fetch)).toEqual({ album: 'sport', photo: 'a.webp', action: 'add' });
    expect(JSON.parse(storage.getItem('hearts:v1'))).toEqual(['sport/a.webp']);
    expect(hearts.isLiked('sport', 'a.webp')).toBe(true);
  });

  it('takes the heart away on the second tap', async () => {
    const fetch = answering();
    const storage = memoryStorage();
    const hearts = createHeartsClient({ fetch, storage });
    await hearts.toggle('sport', 'a.webp');
    expect(await hearts.toggle('sport', 'a.webp')).toBe(false);
    expect(sent(fetch).action).toBe('remove');
    expect(JSON.parse(storage.getItem('hearts:v1'))).toEqual([]);
  });

  it('does not count the same heart twice from two open tabs', async () => {
    const fetch = answering();
    const storage = memoryStorage();
    const firstTab = createHeartsClient({ fetch, storage });
    const secondTab = createHeartsClient({ fetch, storage });
    await firstTab.toggle('sport', 'a.webp');
    expect(secondTab.isLiked('sport', 'a.webp')).toBe(true);
    expect(await secondTab.toggle('sport', 'a.webp')).toBe(false);
    expect(sent(fetch).action).toBe('remove');
  });

  it('reads the hearts a previous visit saved', () => {
    const storage = memoryStorage();
    storage.setItem('hearts:v1', JSON.stringify(['sport/a.webp']));
    const hearts = createHeartsClient({ fetch: answering(), storage });
    expect(hearts.isLiked('sport', 'a.webp')).toBe(true);
    expect(hearts.isLiked('sport', 'b.webp')).toBe(false);
  });

  it.each([
    ['the network is down', vi.fn(async () => Promise.reject(new TypeError('offline')))],
    ['the worker refuses', answering(503)],
  ])('stays as it was when %s', async (_case, fetch) => {
    const storage = memoryStorage();
    const hearts = createHeartsClient({ fetch, storage });
    expect(await hearts.toggle('sport', 'a.webp')).toBe(false);
    expect(hearts.isLiked('sport', 'a.webp')).toBe(false);
    expect(storage.getItem('hearts:v1')).toBeNull();
  });

  it('works without storage, only it does not remember', async () => {
    const hearts = createHeartsClient({ fetch: answering(), storage: brokenStorage });
    expect(await hearts.toggle('sport', 'a.webp')).toBe(true);
    expect(
      createHeartsClient({ fetch: answering(), storage: brokenStorage }).isLiked('sport', 'a.webp'),
    ).toBe(false);
  });

  it('ignores a saved value that is not a list', () => {
    const storage = memoryStorage();
    storage.setItem('hearts:v1', '{"x":1}');
    expect(createHeartsClient({ fetch: answering(), storage }).isLiked('x', '1')).toBe(false);
  });

  it('tells its listeners when a heart is saved, so every view of the photo follows', async () => {
    const hearts = createHeartsClient({ fetch: answering(), storage: memoryStorage() });
    const heard = [];
    const stop = hearts.subscribe(change => heard.push(change));
    await hearts.toggle('sport', 'a.webp');
    expect(heard).toEqual([{ album: 'sport', photo: 'a.webp', liked: true }]);
    stop();
    await hearts.toggle('sport', 'a.webp');
    expect(heard).toHaveLength(1);
  });

  it('tells nobody when the heart could not be saved', async () => {
    const hearts = createHeartsClient({ fetch: answering(503), storage: memoryStorage() });
    const heard = [];
    hearts.subscribe(change => heard.push(change));
    await hearts.toggle('sport', 'a.webp');
    expect(heard).toEqual([]);
  });
});
