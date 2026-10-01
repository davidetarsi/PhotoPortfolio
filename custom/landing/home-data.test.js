import { describe, expect, it } from 'vitest';
import { selectFeaturedProjects } from './home-data.js';

describe('selectFeaturedProjects', () => {
  it('returns an empty list for an empty or invalid index', () => {
    expect(selectFeaturedProjects([])).toEqual([]);
    expect(selectFeaturedProjects(null)).toEqual([]);
    expect(selectFeaturedProjects({ projects: [] })).toEqual([]);
  });

  it('keeps only explicitly featured projects in their original order without mutating the index', () => {
    const index = [
      { slug: 'archived', featured: true, status: 'archived' },
      { slug: 'hidden', featured: false },
      { slug: 'current', featured: true },
      { slug: 'missing-flag' },
    ];
    const before = structuredClone(index);

    expect(selectFeaturedProjects(index).map(project => project.slug)).toEqual(['archived', 'current']);
    expect(index).toEqual(before);
  });

  it('limits the result to four projects by default', () => {
    const index = ['a', 'b', 'c', 'd', 'e'].map(slug => ({ slug, featured: true }));

    expect(selectFeaturedProjects(index).map(project => project.slug)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('accepts a custom non-negative integer limit', () => {
    const index = ['a', 'b', 'c'].map(slug => ({ slug, featured: true }));

    expect(selectFeaturedProjects(index, 2).map(project => project.slug)).toEqual(['a', 'b']);
    expect(selectFeaturedProjects(index, 0)).toEqual([]);
  });
});
