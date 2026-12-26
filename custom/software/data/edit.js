// Changes to the software document: pure functions, from a document to the next one.
// Something that is no longer there leaves the document as it is.
import { LIMITS, sameTitle } from './collection.js';

/** The address a title gives: lowercase, without accents, words joined by dashes. */
export const slugFor = title =>
  String(title)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** Why a new project cannot have this title: 'invalid', 'tooLong', 'taken', or null. */
export function projectProblem(title, { projects }) {
  const slug = slugFor(title);
  if (!slug) return 'invalid';
  if (title.trim().length > LIMITS.title) return 'tooLong';
  return projects.some(project => project.slug === slug) ? 'taken' : null;
}

/** Adds a project at the end; its address never changes after. */
export const addProject = (doc, title) => ({
  ...doc,
  projects: [
    ...doc.projects,
    {
      slug: slugFor(title),
      title: title.trim(),
      summary: '',
      category: null,
      status: null,
      featured: false,
      language: '',
      technologies: [],
      links: { repository: null, store: null, product: null },
      blocks: [],
    },
  ],
});

const changeProject = (doc, slug, change) =>
  doc.projects.some(project => project.slug === slug)
    ? {
        ...doc,
        projects: doc.projects.map(project => (project.slug === slug ? change(project) : project)),
      }
    : doc;

/** `fields`: the new values, or a function of the project that gives them. */
export const updateProject = (doc, slug, fields) =>
  changeProject(doc, slug, project => ({
    ...project,
    ...(typeof fields === 'function' ? fields(project) : fields),
  }));

export const removeProject = (doc, slug) => ({
  ...doc,
  projects: doc.projects.filter(project => project.slug !== slug),
});

export const updateBlocks = (doc, slug, change) =>
  changeProject(doc, slug, project => ({ ...project, blocks: change(project.blocks) }));

export const addBlock = (doc, slug, block) => updateBlocks(doc, slug, blocks => [...blocks, block]);

export const textBlock = () => ({ id: crypto.randomUUID(), type: 'text', heading: '', text: '' });
export const photoBlock = photo => ({ id: crypto.randomUUID(), type: 'photo', ...photo, caption: '' });

/**
 * Why a category cannot have this title: 'invalid', 'tooLong', 'taken', or null.
 * @param {string} [own] - The address of the category being renamed.
 */
export function categoryProblem(title, categories, own) {
  if (!slugFor(title)) return 'invalid';
  if (title.trim().length > LIMITS.categoryTitle) return 'tooLong';
  return categories.some(category => category.slug !== own && sameTitle(category.title, title))
    ? 'taken'
    : null;
}

export function addCategory(doc, title) {
  // An address can be taken by a category renamed since: the title is free, the address is not.
  const taken = new Set(doc.categories.map(({ slug }) => slug));
  const base = slugFor(title);
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
  return { ...doc, categories: [...doc.categories, { slug, title: title.trim() }] };
}

export const renameCategory = (doc, slug, title) => ({
  ...doc,
  categories: doc.categories.map(category =>
    category.slug === slug ? { ...category, title: title.trim() } : category,
  ),
});

/** Deletes a category: its projects stay, without one. */
export const removeCategory = (doc, slug) => ({
  ...doc,
  categories: doc.categories.filter(category => category.slug !== slug),
  projects: doc.projects.map(project =>
    project.category === slug ? { ...project, category: null } : project,
  ),
});
