import { describe, expect, it } from 'vitest';
import { featuredCount, freeMarkers, newCategory, removeCategory } from './categories.js';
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
