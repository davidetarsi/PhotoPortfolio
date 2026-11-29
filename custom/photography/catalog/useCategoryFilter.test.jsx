import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useCategoryFilter } from './useCategoryFilter.js';

const originalUrl = window.location.href;
const categories = [
  { slug: 'sport', title: 'Sport', marker: 1 },
  { slug: 'viaggi', title: 'Viaggi', marker: 2 },
  { slug: 'eventi', title: 'Eventi', marker: 3 },
];
const cards = [
  { slug: 'calcio', title: 'Calcio', category: 'sport' },
  { slug: 'islanda', title: 'Islanda', category: 'viaggi' },
  { slug: 'notturne', title: 'Notturne', category: null },
];

function click(overrides = {}) {
  return { button: 0, defaultPrevented: false, preventDefault: vi.fn(), ...overrides };
}

function start(url) {
  window.history.replaceState({}, '', url);
  return renderHook(() => useCategoryFilter(categories, cards));
}

beforeEach(() => window.history.replaceState({}, '', '/fotografia'));
afterEach(() => {
  window.history.replaceState({}, '', originalUrl);
  vi.restoreAllMocks();
});

describe('useCategoryFilter', () => {
  it('reads ?categoria= on load', () => {
    const { result } = start('/fotografia?categoria=viaggi');
    expect(result.current.active).toBe('viaggi');
    expect(result.current.filteredCards.map(card => card.slug)).toEqual(['islanda']);
  });

  it.each([
    ['unknown', '/fotografia?categoria=nautica'],
    ['empty', '/fotografia?categoria='],
    ['empty-category', '/fotografia?categoria=eventi'],
  ])('unknown, empty or empty-category value means all (%s)', (_name, url) => {
    const { result } = start(url);
    expect(result.current.active).toBeNull();
    expect(result.current.filteredCards).toEqual(cards);
  });

  it('shows only the categories that have albums, in their order', () => {
    const { result } = start('/fotografia');
    expect(result.current.visibleCategories.map(category => category.slug)).toEqual(['sport', 'viaggi']);
  });

  it('shows albums without a category only under All', () => {
    const { result } = start('/fotografia?categoria=sport');
    expect(result.current.filteredCards.map(card => card.slug)).toEqual(['calcio']);
    act(() => result.current.select(null, click()));
    expect(result.current.filteredCards.map(card => card.slug)).toContain('notturne');
  });

  it('gives each filter its address', () => {
    const { result } = start('/fotografia');
    expect(result.current.hrefFor(null)).toBe('/fotografia');
    expect(result.current.hrefFor('sport')).toBe('/fotografia?categoria=sport');
  });

  it('select updates the URL without reload; Back restores the previous filter', async () => {
    const push = vi.spyOn(window.history, 'pushState');
    const { result } = start('/fotografia');
    const event = click();
    act(() => result.current.select('sport', event));
    expect(event.preventDefault).toHaveBeenCalled();
    expect(push).toHaveBeenCalledTimes(1);
    expect(window.location.pathname + window.location.search).toBe('/fotografia?categoria=sport');
    expect(result.current.active).toBe('sport');

    act(() => result.current.select('viaggi', click()));
    expect(result.current.active).toBe('viaggi');
    await act(async () => {
      window.history.back();
      await new Promise(resolve => window.setTimeout(resolve, 0));
    });
    await vi.waitFor(() => expect(window.location.search).toBe('?categoria=sport'));
    expect(result.current.active).toBe('sport');
  });

  it('does not push a new entry when the filter is already active', () => {
    const push = vi.spyOn(window.history, 'pushState');
    const { result } = start('/fotografia?categoria=sport');
    const event = click();
    act(() => result.current.select('sport', event));
    expect(event.preventDefault).toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it.each([['metaKey'], ['ctrlKey'], ['shiftKey'], ['altKey']])('modified clicks stay native (%s)', key => {
    const push = vi.spyOn(window.history, 'pushState');
    const { result } = start('/fotografia');
    const event = click({ [key]: true });
    act(() => result.current.select('sport', event));
    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    expect(result.current.active).toBeNull();
  });

  it('keeps the filter while an album address is in front of it', async () => {
    const { result } = start('/fotografia?categoria=sport');
    act(() => {
      window.history.pushState({}, '', '/calcio');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(result.current.active).toBe('sport');
  });

  it('after a reload on an album, starts from the filter the album was opened from', () => {
    window.history.replaceState(
      {
        photographyAlbum: {
          slug: 'calcio',
          originUrl: `${window.location.origin}/fotografia?categoria=sport`,
        },
      },
      '',
      '/calcio',
    );
    const { result } = renderHook(() => useCategoryFilter(categories, cards));
    expect(result.current.active).toBe('sport');
  });

  it('ignores a return address that is not the photography page', () => {
    window.history.replaceState(
      {
        photographyAlbum: { slug: 'calcio', originUrl: 'https://elsewhere.test/fotografia?categoria=sport' },
      },
      '',
      '/calcio',
    );
    const { result } = renderHook(() => useCategoryFilter(categories, cards));
    expect(result.current.active).toBeNull();
  });
});
