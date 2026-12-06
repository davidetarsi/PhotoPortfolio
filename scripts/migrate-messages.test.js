import { describe, it, expect } from 'vitest';
import { migrateMessages } from './migrate-messages.js';

function memoryBucket(initial = {}, { corruptPut = false } = {}) {
  const store = new Map(Object.entries(initial));
  return {
    store,
    async list(prefix) {
      return [...store.keys()].filter(key => key.startsWith(prefix));
    },
    async get(key) {
      return store.has(key) ? { body: store.get(key), contentType: 'application/json' } : null;
    },
    async put(key, body) {
      store.set(key, corruptPut ? `${body}x` : body);
    },
    async delete(key) {
      store.delete(key);
    },
  };
}

const MESSAGES = {
  '_messages/2026-01-01-aaaaaa.json': '{"name":"Mario"}',
  '_messages/2026-01-02-bbbbbb.json': '{"name":"Lucia"}',
  '_site/site.json': '{"name":"Sito"}',
  'album/photo.webp': 'bytes',
};

describe('migrateMessages', () => {
  it('without --copy only lists, and changes nothing', async () => {
    const source = memoryBucket(MESSAGES);
    const target = memoryBucket();
    const report = await migrateMessages({ source, target });
    expect(report).toEqual({ found: 2, copied: 0, verified: 0, deleted: 0, failed: [] });
    expect(target.store.size).toBe(0);
    expect(source.store.size).toBe(4);
  });

  it('copies and verifies only the messages, leaving the public copies without --delete-source', async () => {
    const source = memoryBucket(MESSAGES);
    const target = memoryBucket();
    const report = await migrateMessages({ source, target, copy: true });
    expect(report).toMatchObject({ found: 2, copied: 2, verified: 2, deleted: 0 });
    expect([...target.store.keys()].sort()).toEqual([
      '_messages/2026-01-01-aaaaaa.json',
      '_messages/2026-01-02-bbbbbb.json',
    ]);
    expect(source.store.size).toBe(4);
  });

  it('deletes the public copies only after every copy is verified', async () => {
    const source = memoryBucket(MESSAGES);
    const target = memoryBucket();
    const report = await migrateMessages({ source, target, copy: true, deleteSource: true });
    expect(report.deleted).toBe(2);
    expect([...source.store.keys()].sort()).toEqual(['_site/site.json', 'album/photo.webp']);
    expect(target.store.get('_messages/2026-01-01-aaaaaa.json')).toBe('{"name":"Mario"}');
  });

  it('keeps every public copy when one copy does not match', async () => {
    const source = memoryBucket(MESSAGES);
    const target = memoryBucket({}, { corruptPut: true });
    const report = await migrateMessages({ source, target, copy: true, deleteSource: true });
    expect(report.failed).toHaveLength(2);
    expect(report.deleted).toBe(0);
    expect(source.store.size).toBe(4);
  });

  it('refuses --delete-source without --copy', async () => {
    await expect(
      migrateMessages({ source: memoryBucket(), target: memoryBucket(), deleteSource: true }),
    ).rejects.toThrow('--delete-source requires --copy');
  });
});
