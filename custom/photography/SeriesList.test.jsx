import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { SeriesList } from './SeriesList.jsx';

const originalUrl = window.location.href;
const categories = [
  { slug: 'sport', title: 'Sport', marker: 1 },
  { slug: 'viaggi', title: 'Viaggi', marker: 2 },
  { slug: 'eventi', title: 'Eventi', marker: 3 },
];
const cards = [
  { slug: 'calcio', title: 'Calcio', description: '', coverUrl: null, category: 'sport' },
  { slug: 'islanda', title: 'Islanda', description: '', coverUrl: null, category: 'viaggi' },
  { slug: 'notturne', title: 'Notturne', description: '', coverUrl: null, category: null },
];

function show(props = {}) {
  return render(
    <SeriesList
      cards={cards}
      categories={categories}
      loading={false}
      albumsError={null}
      selectedSlug={null}
      onSelect={() => false}
      dialogId="photo-atlas-album"
      {...props}
    />,
  );
}

const printTitles = () =>
  [...document.querySelectorAll('.photo-atlas__catalog-list .photo-atlas__album-title')].map(
    node => node.textContent,
  );

beforeEach(() => window.history.replaceState({}, '', '/fotografia'));
afterEach(() => {
  cleanup();
  window.history.replaceState({}, '', originalUrl);
});

describe('SeriesList filters', () => {
  it('offers All and each category with albums, as links with their address', () => {
    show();
    const nav = screen.getByRole('navigation', { name: 'Filtra le serie per categoria' });
    const links = within(nav).getAllByRole('link');
    expect(links.map(link => link.textContent)).toEqual(['Tutte', 'Sport', 'Viaggi']);
    expect(links.map(link => link.getAttribute('href'))).toEqual([
      '/fotografia',
      '/fotografia?categoria=sport',
      '/fotografia?categoria=viaggi',
    ]);
    expect(links[0].getAttribute('aria-current')).toBe('true');
    expect(links[1].getAttribute('aria-current')).toBeNull();
    expect(links[1].querySelector('.photo-category-mark[data-marker="1"]')).not.toBeNull();
  });

  it('shows only the chosen category and marks its filter as current', async () => {
    show();
    await act(async () => screen.getByRole('link', { name: 'Sport' }).click());
    expect(window.location.search).toBe('?categoria=sport');
    expect(printTitles()).toEqual(['Calcio']);
    expect(screen.getByRole('link', { name: 'Sport' }).getAttribute('aria-current')).toBe('true');
    expect(screen.getByRole('link', { name: 'Tutte' }).getAttribute('aria-current')).toBeNull();
  });

  it('opens on the filter of the address', () => {
    window.history.replaceState({}, '', '/fotografia?categoria=viaggi');
    show();
    expect(printTitles()).toEqual(['Islanda']);
  });

  it('marks each catalogue print with its category symbol, name kept for screen readers', () => {
    show();
    const print = document.querySelector('[data-atlas-print="calcio"]');
    const mark = print.querySelector('.photo-category-mark');
    expect(mark.dataset.marker).toBe('1');
    expect(within(mark).getByText('Sport').className).toContain('photo-category-mark__label--hidden');
    expect(document.querySelector('[data-atlas-print="notturne"] .photo-category-mark')).toBeNull();
  });

  it('has no filters when no album has a category', () => {
    show({ cards: cards.map(card => ({ ...card, category: null })) });
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(printTitles()).toEqual(['Calcio', 'Islanda', 'Notturne']);
  });

  it('names the category of each print to screen readers', () => {
    show();
    expect(screen.getByRole('link', { name: 'Apri album Calcio, Sport' })).not.toBeNull();
    expect(screen.getByRole('link', { name: 'Apri album Notturne' })).not.toBeNull();
  });

  it('shows no "Apri album" under the prints: the whole sheet is the link', () => {
    show();
    expect(document.querySelectorAll('.photo-atlas__catalog-list .photo-atlas__album-cta')).toHaveLength(0);
    // The link keeps its name for screen readers.
    expect(screen.getByRole('link', { name: 'Apri album Islanda, Viaggi' })).not.toBeNull();
  });

  it('tells screen readers how many series the filter shows', async () => {
    show();
    const status = screen.getByRole('status');
    expect(status.textContent).toBe('Tutte: 3 serie');
    await act(async () => screen.getByRole('link', { name: 'Sport' }).click());
    expect(status.textContent).toBe('Sport: 1 serie');
  });
});

describe('SeriesList layout', () => {
  it('lays the albums out like Keep, keeping their order in the list', () => {
    const original = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class {
      constructor(callback) {
        this.callback = callback;
      }
      observe() {
        this.callback([]);
      }
      disconnect() {}
    };
    try {
      show();
      expect(document.querySelector('.photo-atlas__catalog-list').hasAttribute('data-masonry')).toBe(true);
      expect(printTitles()).toEqual(['Calcio', 'Islanda', 'Notturne']);
    } finally {
      globalThis.ResizeObserver = original;
    }
  });
});
