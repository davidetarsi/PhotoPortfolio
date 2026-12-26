import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ARRIVAL_KEY, leaveArrival, takeArrival } from './arrival.js';
import { makeSoftwareFixture } from '../../../scripts/qa/software-fixtures.js';

const data = {
  site: { name: 'Davide Tarsi', links: [] },
  r2PublicUrl: 'https://photos.test',
  projects: { ok: true, doc: makeSoftwareFixture({ count: 2 }).doc },
};
beforeEach(() => vi.useFakeTimers({ now: new Date('2026-12-26T10:00:00Z') }));
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  sessionStorage.clear();
});

describe('what the photography page leaves for the software page', () => {
  it('is read once', () => {
    leaveArrival(data);
    expect(takeArrival()).toEqual(data);
    expect(takeArrival()).toBeNull();
  });

  it('is too old after ten seconds', () => {
    leaveArrival(data);
    vi.advanceTimersByTime(10_001);
    expect(takeArrival()).toBeNull();
    expect(sessionStorage.getItem(ARRIVAL_KEY)).toBeNull();
  });

  it.each([
    ['broken', '{"at":'],
    ['not an arrival', '"x"'],
    [
      'without projects',
      JSON.stringify({ at: Date.parse('2026-12-26T10:00:00Z'), data: { site: { name: 'x' } } }),
    ],
    [
      'refused by the rules of the projects',
      JSON.stringify({
        at: Date.parse('2026-12-26T10:00:00Z'),
        data: { ...data, projects: { ok: true, doc: { tagline: 3 } } },
      }),
    ],
  ])('is nothing when it is %s', (_name, stored) => {
    sessionStorage.setItem(ARRIVAL_KEY, stored);
    expect(takeArrival()).toBeNull();
  });

  it('is nothing where the storage is closed', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    expect(() => leaveArrival(data)).not.toThrow();
    expect(takeArrival()).toBeNull();
  });
});
