import { describe, expect, it } from 'vitest';
import { validateProjectMeta } from './project-schema.js';

const valid = {
  title: 'PackLog',
  slug: 'packlog',
  summary: 'Organizza i bagagli.',
  status: 'active',
  featured: true,
  order: 10,
  cover: '/projects/packlog/cover.webp',
  technologies: ['Flutter'],
};

describe('validateProjectMeta', () => {
  it('normalizes a valid project without requiring a repository', () => {
    expect(validateProjectMeta(valid, 'packlog.md')).toEqual(valid);
  });

  it.each(['title', 'slug', 'summary', 'status', 'featured', 'order', 'cover', 'technologies'])(
    'rejects missing required field %s with its source file',
    field => {
      const project = { ...valid };
      delete project[field];
      expect(() => validateProjectMeta(project, 'packlog.md')).toThrow(new RegExp(`packlog\\.md.*${field}`));
    },
  );

  it('rejects unsupported status values', () => {
    expect(() => validateProjectMeta({ ...valid, status: 'paused' }, 'packlog.md')).toThrow(
      /packlog\.md.*status/,
    );
  });

  it('requires featured to be boolean and order to be a nonnegative integer', () => {
    expect(() => validateProjectMeta({ ...valid, featured: 'true' }, 'packlog.md')).toThrow(/featured/);
    expect(() => validateProjectMeta({ ...valid, order: 1.5 }, 'packlog.md')).toThrow(/order/);
    expect(() => validateProjectMeta({ ...valid, order: -1 }, 'packlog.md')).toThrow(/order/);
  });

  it('requires the slug to be safe and to match the filename', () => {
    expect(() => validateProjectMeta({ ...valid, slug: 'other' }, 'packlog.md')).toThrow(/packlog\.md.*slug/);
    expect(() => validateProjectMeta({ ...valid, slug: '../other' }, 'packlog.md')).toThrow(/slug/);
  });

  it.each(['software', 'about', 'fotografia', 'admin', 'album', 'api', 'assets', 'index'])(
    'rejects reserved slug %s',
    slug => {
      expect(() => validateProjectMeta({ ...valid, slug }, `${slug}.md`)).toThrow(/slug/);
    },
  );

  it.each([
    'https://example.com/cover.webp',
    '/projects/other/cover.webp',
    '/projects/packlog/../cover.webp',
    '/projects/packlog/cover..webp',
    '/projects/packlog/cover.webp?size=large',
    '/projects/packlog/cover.gif',
  ])('rejects unsafe cover %s', cover => {
    expect(() => validateProjectMeta({ ...valid, cover }, 'packlog.md')).toThrow(/packlog\.md.*cover/);
  });

  it.each(['javascript:alert(1)', 'http://example.com/demo', 'https://user:pass@example.com/demo'])(
    'rejects unsafe optional product URL %s',
    productUrl => {
      expect(() => validateProjectMeta({ ...valid, productUrl }, 'packlog.md')).toThrow(
        /packlog\.md.*productUrl/,
      );
    },
  );

  it.each([
    'https://github.com/owner',
    'https://github.com/owner/repo/extra',
    'https://github.com/owner/%2F',
    'https://github.com/owner/repo%2Fextra',
    'https://github.com//owner/repo',
    'https://github.com/-owner/repo',
    'https://github.com/owner/repo/name',
    'https://github.com/owner/repo?tab=readme',
    'https://github.com/owner/repo#readme',
    'https://user:pass@github.com/owner/repo',
    'https://gitlab.com/owner/repo',
  ])('rejects noncanonical repository URL %s', repositoryUrl => {
    expect(() => validateProjectMeta({ ...valid, repositoryUrl }, 'packlog.md')).toThrow(
      /packlog\.md.*repositoryUrl/,
    );
  });

  it('accepts canonical GitHub owner and repository names with supported punctuation', () => {
    expect(
      validateProjectMeta(
        { ...valid, repositoryUrl: 'https://github.com/octocat/Hello-World_2.0' },
        'packlog.md',
      ),
    ).toHaveProperty('repositoryUrl', 'https://github.com/octocat/Hello-World_2.0');
  });

  it.each(['2024-02-30', '2024-2-01', 'not-a-date'])('rejects invalid ISO date %s', startedAt => {
    expect(() => validateProjectMeta({ ...valid, startedAt }, 'packlog.md')).toThrow(
      /packlog\.md.*startedAt/,
    );
  });

  it('rejects unknown fields and leaves the caller input unchanged', () => {
    const project = { ...valid, technologies: ['Flutter'], extra: 'nope' };
    const before = structuredClone(project);
    expect(() => validateProjectMeta(project, 'packlog.md')).toThrow(/packlog\.md.*extra/);
    expect(project).toEqual(before);
  });
});
