// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { software } from './collection.js';

const project = (fields = {}) => ({
  slug: 'packlog',
  title: 'PackLog',
  summary: 'Le tue cose tra case e viaggi.',
  category: 'app',
  status: null,
  featured: false,
  language: 'Dart',
  technologies: ['Flutter'],
  links: { repository: 'https://github.com/davidetarsi/PackLog', store: null, product: null },
  blocks: [
    { id: 'b1', type: 'text', heading: 'Il problema', text: 'Dove ho messo le chiavi?' },
    { id: 'b2', type: 'photo', name: 'lista-k3f9a2.webp', width: 1080, height: 1900, caption: '' },
  ],
  ...fields,
});
const doc = (fields = {}) => ({
  tagline: 'Sviluppatore',
  categories: [{ slug: 'app', title: 'App' }],
  projects: [project()],
  ...fields,
});
const withProject = fields => doc({ projects: [project(fields)] });
const repeat = (n, fields = () => ({})) =>
  Array.from({ length: n }, (_, i) => project({ slug: `p${i}`, ...fields(i) }));

describe('software.validate', () => {
  it('accepts a full document and the empty one', () => {
    expect(software.validate(doc())).toEqual({ ok: true });
    expect(software.validate(software.empty)).toEqual({ ok: true });
  });

  it('accepts the limits exactly', () => {
    expect(software.validate(withProject({ title: 'x'.repeat(40), summary: 'x'.repeat(80) })).ok).toBe(true);
    expect(software.validate(doc({ projects: repeat(3, () => ({ featured: true })) })).ok).toBe(true);
  });

  it.each([
    ['not a document', null],
    ['a list', []],
    ['no projects', { ...doc(), projects: undefined }],
    ['a null project', doc({ projects: [null] })],
    ['a title too long', withProject({ title: 'x'.repeat(41) })],
    ['an empty title', withProject({ title: ' ' })],
    ['a summary too long', withProject({ summary: 'x'.repeat(81) })],
    ['an address that is not one', withProject({ slug: '../x' })],
    ['two projects with one address', doc({ projects: [project(), project()] })],
    ['a category that does not exist', withProject({ category: 'bot' })],
    ['an unknown status', withProject({ status: 'draft' })],
    ['a fourth featured project', doc({ projects: repeat(4, () => ({ featured: true })) })],
    [
      'a link without https',
      withProject({ links: { repository: 'http://x.it', store: null, product: null } }),
    ],
    [
      'a script as a link',
      withProject({ links: { repository: 'javascript:1', store: null, product: null } }),
    ],
    ['no links', withProject({ links: null })],
    ['a photo that is not WebP', withProject({ blocks: [{ ...project().blocks[1], name: 'x.svg' }] })],
    ['a photo outside its folder', withProject({ blocks: [{ ...project().blocks[1], name: '../x.webp' }] })],
    ['a photo without a size', withProject({ blocks: [{ ...project().blocks[1], width: 0 }] })],
    ['an unknown block', withProject({ blocks: [{ id: 'b', type: 'html' }] })],
    ['two blocks with one id', withProject({ blocks: [project().blocks[0], project().blocks[0]] })],
    [
      'two categories with one title',
      doc({
        categories: [
          { slug: 'app', title: 'App' },
          { slug: 'b', title: 'app ' },
        ],
      }),
    ],
    ['a tagline too long', doc({ tagline: 'x'.repeat(81) })],
  ])('refuses %s, saying why', (_, value) => {
    const result = software.validate(value);
    expect(result.ok).toBe(false);
    expect(result.error).toBeTruthy();
  });
});

describe('software.photos', () => {
  it('names every photo of every project', () => {
    expect(software.photos(doc())).toEqual([{ slug: 'packlog', name: 'lista-k3f9a2.webp' }]);
    expect(software.photos(software.empty)).toEqual([]);
  });
});

describe('software.diff', () => {
  const types = (before, after) => software.diff(before, after).map(({ type, title }) => [type, title]);

  it('says nothing when nothing changed', () => {
    expect(software.diff(doc(), doc())).toEqual([]);
  });

  it('names what changed', () => {
    const next = doc({
      tagline: 'Altro',
      categories: [
        { slug: 'app', title: 'Applicazioni' },
        { slug: 'bot', title: 'Bot' },
      ],
      projects: [project({ summary: 'Nuova' }), project({ slug: 'frequenza', title: 'Frequenza' })],
    });
    expect(types(doc(), next)).toEqual([
      ['tagline', undefined],
      ['project-changed', 'PackLog'],
      ['project-added', 'Frequenza'],
      ['category-renamed', 'Applicazioni'],
      ['category-added', 'Bot'],
    ]);
    expect(types(next, doc())).toContainEqual(['project-removed', 'Frequenza']);
    expect(types(next, doc())).toContainEqual(['category-removed', 'Bot']);
  });

  it('tells a new order from a project added on top', () => {
    const two = doc({ projects: repeat(2) });
    expect(types(two, doc({ projects: [...repeat(2)].reverse() }))).toEqual([
      ['projects-reordered', undefined],
    ]);
    expect(types(two, doc({ projects: [project(), ...repeat(2)] }))).toEqual([['project-added', 'PackLog']]);
  });
});
