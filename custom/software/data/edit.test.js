// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { software } from './collection.js';
import {
  addBlock,
  addCategory,
  addProject,
  categoryProblem,
  projectProblem,
  removeCategory,
  removeProject,
  renameCategory,
  slugFor,
  textBlock,
  updateBlocks,
  updateProject,
} from './edit.js';

const start = addProject(addCategory(software.empty, 'App'), 'PackLog');
const valid = doc => {
  expect(software.validate(doc)).toEqual({ ok: true });
  return doc;
};

describe('slugFor', () => {
  it.each([
    ['PackLog', 'packlog'],
    ['Perché no?', 'perche-no'],
    ['  Il  template ', 'il-template'],
    ['C++ / Rust', 'c-rust'],
    ['!!!', ''],
  ])('%s → %s', (title, slug) => expect(slugFor(title)).toBe(slug));
});

describe('projects', () => {
  it('adds one at the end, empty and valid', () => {
    const doc = valid(addProject(start, 'Il template'));
    expect(doc.projects.map(p => p.slug)).toEqual(['packlog', 'il-template']);
    expect(doc.projects[1]).toMatchObject({ category: null, featured: false, blocks: [] });
  });

  it('refuses a title that gives no address, one taken, one too long', () => {
    expect(projectProblem('!!!', start)).toBe('invalid');
    expect(projectProblem('packlog', start)).toBe('taken');
    expect(projectProblem('x'.repeat(41), start)).toBe('tooLong');
    expect(projectProblem('Nuovo', start)).toBeNull();
  });

  it('keeps the address when the title changes, and the document when the project is gone', () => {
    expect(valid(updateProject(start, 'packlog', { title: 'PackLog 2' })).projects[0].slug).toBe('packlog');
    expect(updateProject(start, 'gone', { title: 'x' })).toBe(start);
    expect(updateBlocks(start, 'gone', () => [])).toBe(start);
    expect(removeProject(start, 'packlog').projects).toEqual([]);
  });

  it('adds blocks with an id of their own', () => {
    const doc = valid(addBlock(addBlock(start, 'packlog', textBlock()), 'packlog', textBlock()));
    expect(new Set(doc.projects[0].blocks.map(b => b.id)).size).toBe(2);
  });
});

describe('categories', () => {
  it('renames without changing the address, and refuses a title in use', () => {
    expect(valid(renameCategory(start, 'app', 'Applicazioni')).categories).toEqual([
      { slug: 'app', title: 'Applicazioni' },
    ]);
    expect(categoryProblem(' app ', start.categories)).toBe('taken');
    expect(categoryProblem('App', start.categories, 'app')).toBeNull();
    // Renamed away from its address: a new one with the old title gets another address.
    const renamed = renameCategory(start, 'app', 'Applicazioni');
    expect(valid(addCategory(renamed, 'App')).categories.map(c => c.slug)).toEqual(['app', 'app-2']);
  });

  it('leaves the projects of a deleted category without one', () => {
    const doc = valid(removeCategory(updateProject(start, 'packlog', { category: 'app' }), 'app'));
    expect(doc.projects[0].category).toBeNull();
  });
});
