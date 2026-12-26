import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { softwareArrival } from '../../software/data/arrival.js';
import { photographyArrival } from '../../photography/arrival.js';
import { makeSoftwareFixture } from '../../../scripts/qa/software-fixtures.js';
import geometry from '../../photography/geo/generated/open-sea.json';

const NOW = '2026-12-26T10:00:00Z';
const site = { name: 'Davide Tarsi', links: [] };
const software = {
  site,
  r2PublicUrl: 'https://photos.test',
  projects: { ok: true, doc: makeSoftwareFixture({ count: 2 }).doc },
};
const photography = {
  site,
  r2PublicUrl: 'https://photos.test',
  collection: { albums: [{ slug: 'sport', title: 'Sport' }], categories: [] },
  geometry,
};
beforeEach(() => vi.useFakeTimers({ now: new Date(NOW) }));
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  sessionStorage.clear();
});

describe.each([
  ['software', softwareArrival, software, { ...software, projects: { ok: true, doc: { tagline: 3 } } }],
  ['photography', photographyArrival, photography, { ...photography, geometry: { version: 1 } }],
])('what the passage leaves for the %s page', (_page, arrival, data, refused) => {
  it('is read once', () => {
    arrival.leave(data);
    expect(arrival.take()).toEqual(data);
    expect(arrival.take()).toBeNull();
  });

  it('is too old after ten seconds', () => {
    arrival.leave(data);
    vi.advanceTimersByTime(10_001);
    expect(arrival.take()).toBeNull();
    expect(sessionStorage.length).toBe(0);
  });

  it.each([
    ['broken', '{"at":'],
    ['not an arrival', '"x"'],
    ['without its content', JSON.stringify({ at: Date.parse(NOW), data: { site } })],
    ['refused by the rules of its content', JSON.stringify({ at: Date.parse(NOW), data: refused })],
  ])('is nothing when it is %s', (_name, stored) => {
    sessionStorage.setItem(arrival.key, stored);
    expect(arrival.take()).toBeNull();
  });

  it('is nothing where the storage is closed', () => {
    for (const method of ['getItem', 'setItem'])
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new DOMException('denied', 'SecurityError');
      });
    expect(() => arrival.leave(data)).not.toThrow();
    expect(arrival.take()).toBeNull();
  });
});

it('keeps what is left for one page away from the other', () => {
  photographyArrival.leave(photography);
  expect(softwareArrival.take()).toBeNull();
  expect(photographyArrival.take()).toEqual(photography);
});
