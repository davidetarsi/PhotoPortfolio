import { describe, expect, it } from 'vitest';
import {
  editCategory,
  featuredCount,
  featuredPosition,
  freeMarkers,
  newCategory,
  removeCategory,
} from './categories.js';
import { MAX_CATEGORY_TITLE } from '../../shared/content-rules.js';
import { texts } from '../../../config/texts.config.js';
import { formatText } from '../../shared/formatText.js';

const t = texts.admin.categories;
const album = (slug, extra = {}) => ({ slug, title: slug, description: '', coverName: null, ...extra });

describe('newCategory', () => {
  it('gives the slug from the title and keeps the chosen marker', () => {
    expect(newCategory('Viaggi in Asia', 3, [])).toEqual({
      ok: true,
      category: { slug: 'viaggi-in-asia', title: 'Viaggi in Asia', marker: 3 },
    });
  });

  it('refuses an empty title', () => {
    expect(newCategory('   ', 1, [])).toEqual({ ok: false, error: t.titleInvalid });
  });

  it('refuses a slug already taken', () => {
    const existing = [{ slug: 'sport', title: 'Sport', marker: 1 }];
    expect(newCategory('Sport', 2, existing)).toEqual({
      ok: false,
      error: formatText(t.exists, { slug: 'sport' }),
    });
  });
});

describe('newCategory — limits', () => {
  const sport = { slug: 'sport', title: 'Sport', marker: 1 };

  it('refuses a title longer than the limit', () => {
    expect(newCategory('a'.repeat(MAX_CATEGORY_TITLE + 1), 2, [])).toEqual({
      ok: false,
      error: t.titleInvalid,
    });
  });

  it('refuses the title of another category even under another address', () => {
    const renamed = { slug: 'viaggi', title: 'Mare', marker: 3 };
    expect(newCategory('mare', 2, [sport, renamed])).toEqual({
      ok: false,
      error: formatText(t.titleTaken, { title: 'Mare' }),
    });
  });

  it('refuses a marker another category took meanwhile', () => {
    expect(newCategory('Viaggi', 1, [sport])).toEqual({ ok: false, error: t.markerTaken });
  });
});

describe('editCategory', () => {
  const sport = { slug: 'sport', title: 'Sport', marker: 1 };
  const viaggi = { slug: 'viaggi', title: 'Viaggi', marker: 3 };
  const eventi = { slug: 'eventi', title: 'Eventi', marker: 6 };
  const all = [sport, viaggi, eventi];

  it('changes the title only, keeping slug and marker', () => {
    expect(editCategory(sport, { title: '  Sport e mare ', marker: 1 }, all)).toEqual({
      ok: true,
      categories: [{ slug: 'sport', title: 'Sport e mare', marker: 1 }, viaggi, eventi],
    });
  });

  it('keeps its own title, in another case', () => {
    expect(editCategory(sport, { title: 'SPORT', marker: 1 }, all).ok).toBe(true);
  });

  it('refuses an empty or too long title', () => {
    expect(editCategory(sport, { title: ' ', marker: 1 }, all)).toEqual({ ok: false, error: t.titleInvalid });
    expect(editCategory(sport, { title: 'a'.repeat(MAX_CATEGORY_TITLE + 1), marker: 1 }, all)).toEqual({
      ok: false,
      error: t.titleInvalid,
    });
  });

  it('refuses the title of another category', () => {
    expect(editCategory(sport, { title: 'viaggi', marker: 1 }, all)).toEqual({
      ok: false,
      error: formatText(t.titleTaken, { title: 'Viaggi' }),
    });
  });

  it('moves to a free marker, freeing its old one', () => {
    const result = editCategory(sport, { title: 'Sport', marker: 2 }, all);
    expect(result.categories).toEqual([{ ...sport, marker: 2 }, viaggi, eventi]);
    expect(freeMarkers(result.categories)).toContain(1);
  });

  it("takes another category's marker, which gets the old one: a swap, in one list", () => {
    expect(editCategory(sport, { title: 'Sport', marker: 3 }, all)).toEqual({
      ok: true,
      categories: [{ ...sport, marker: 3 }, { ...viaggi, marker: 1 }, eventi],
    });
  });

  it('swaps also when all eight markers are in use', () => {
    const full = Array.from({ length: 8 }, (_, i) => ({
      slug: `c${i + 1}`,
      title: `C${i + 1}`,
      marker: i + 1,
    }));
    const result = editCategory(full[0], { title: 'C1', marker: 8 }, full);
    expect(result.categories.map(c => c.marker)).toEqual([8, 2, 3, 4, 5, 6, 7, 1]);
  });

  it('refuses a marker outside 1–8', () => {
    expect(editCategory(sport, { title: 'Sport', marker: 9 }, all)).toEqual({
      ok: false,
      error: t.markerTaken,
    });
  });

  it('works on the list as it is now, even if the category moved meanwhile', () => {
    const now = [viaggi, { ...sport, title: 'Sport' }, eventi];
    expect(editCategory(sport, { title: 'Sport', marker: 6 }, now).categories).toEqual([
      viaggi,
      { ...sport, marker: 6 },
      { ...eventi, marker: 1 },
    ]);
  });
});

describe('freeMarkers', () => {
  it('lists the markers not in use, in order', () => {
    expect(freeMarkers([{ marker: 1 }, { marker: 3 }])).toEqual([2, 4, 5, 6, 7, 8]);
    expect(freeMarkers([])).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});

describe('removeCategory', () => {
  it('frees its albums and keeps them featured', () => {
    const state = {
      categories: [
        { slug: 'sport', title: 'Sport', marker: 1 },
        { slug: 'viaggi', title: 'Viaggi', marker: 2 },
      ],
      albums: [album('calcio', { category: 'sport', featured: true }), album('asia', { category: 'viaggi' })],
    };
    expect(removeCategory(state, 'sport')).toEqual({
      categories: [{ slug: 'viaggi', title: 'Viaggi', marker: 2 }],
      albums: [album('calcio', { category: null, featured: true }), album('asia', { category: 'viaggi' })],
    });
  });
});

describe('featuredCount', () => {
  it('counts the albums in evidence', () => {
    expect(featuredCount([album('a', { featured: true }), album('b'), album('c', { featured: false })])).toBe(
      1,
    );
  });
});

describe('featuredPosition', () => {
  const albums = [album('a', { featured: true }), album('b'), album('c', { featured: true })];
  it("is the album's place among the featured ones, in the order of the albums", () => {
    expect(featuredPosition(albums, 'a')).toBe(1);
    expect(featuredPosition(albums, 'c')).toBe(2);
  });
  it('is null for an album that is not featured', () => {
    expect(featuredPosition(albums, 'b')).toBeNull();
    expect(featuredPosition(albums, 'nessuno')).toBeNull();
  });
});
