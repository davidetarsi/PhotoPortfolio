import { describe, expect, it } from 'vitest';
import { featuredCount, freeMarkers, newCategory, removeCategory, renameCategory } from './categories.js';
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

describe('renameCategory', () => {
  const sport = { slug: 'sport', title: 'Sport', marker: 1 };
  const viaggi = { slug: 'viaggi', title: 'Viaggi', marker: 3 };

  it('changes the title only', () => {
    expect(renameCategory(sport, '  Sport e mare ', [sport, viaggi])).toEqual({
      ok: true,
      category: { slug: 'sport', title: 'Sport e mare', marker: 1 },
    });
  });

  it('keeps its own title, in another case', () => {
    expect(renameCategory(sport, 'SPORT', [sport, viaggi]).ok).toBe(true);
  });

  it('refuses an empty or too long title', () => {
    expect(renameCategory(sport, ' ', [sport])).toEqual({ ok: false, error: t.titleInvalid });
    expect(renameCategory(sport, 'a'.repeat(MAX_CATEGORY_TITLE + 1), [sport])).toEqual({
      ok: false,
      error: t.titleInvalid,
    });
  });

  it('refuses the title of another category', () => {
    expect(renameCategory(sport, 'viaggi', [sport, viaggi])).toEqual({
      ok: false,
      error: formatText(t.titleTaken, { title: 'Viaggi' }),
    });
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
