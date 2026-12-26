// The software projects as one document: the rules the dashboard and the Worker share
// (docs/design/progetti-dashboard.md, docs/dashboard-extensions.md). Bundled in both, so it
// imports only pages.js, which imports nothing.
import { softwarePages } from './pages.js';

export const LIMITS = Object.freeze({
  title: 40, // must fit on a chip of the board
  summary: 80, // three lines on a chip
  tagline: 80,
  language: 30,
  technologies: 12,
  technology: 40,
  blocks: 40,
  heading: 80,
  text: 3000,
  caption: 200,
  featured: 3, // the big chips of the board
  categories: 8,
  categoryTitle: 60,
});
/** null: nothing to say; the others are written next to the project's name. */
export const STATUSES = Object.freeze([null, 'upcoming', 'personal']);
export const LINKS = Object.freeze(['repository', 'store', 'product']);

const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;
const PHOTO_RE = /^[a-z0-9][a-z0-9._-]*\.webp$/;

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = (value, max) => typeof value === 'string' && value.length <= max;
const isSize = value => Number.isInteger(value) && value > 0;
/** Two titles that read the same would give two equal filters. */
export const sameTitle = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Whether a link can be saved: a whole https address. */
export function isHttpsUrl(value) {
  if (typeof value !== 'string' || /\s/.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}

class Refused extends Error {}
const check = (condition, message) => {
  if (!condition) throw new Refused(message);
};
const checkUnique = (values, message) => check(new Set(values).size === values.length, message);

function checkCategories(categories) {
  check(Array.isArray(categories) && categories.length <= LIMITS.categories, 'categorie non valide');
  for (const category of categories) {
    check(isObject(category) && SLUG_RE.test(category.slug), 'categoria senza indirizzo');
    check(
      isText(category.title, LIMITS.categoryTitle) && category.title.trim(),
      `${category.slug}: titolo della categoria non valido`,
    );
  }
  checkUnique(
    categories.map(({ slug }) => slug),
    'due categorie con lo stesso indirizzo',
  );
  checkUnique(
    categories.map(({ title }) => title.trim().toLowerCase()),
    'due categorie con lo stesso titolo',
  );
}

function checkBlock(block, slug) {
  check(isObject(block) && typeof block.id === 'string' && block.id, `${slug}: blocco non valido`);
  if (block.type === 'text') {
    check(isText(block.heading, LIMITS.heading), `${slug}: titolo di un blocco non valido`);
    check(isText(block.text, LIMITS.text), `${slug}: testo di un blocco non valido`);
    return;
  }
  check(block.type === 'photo', `${slug}: tipo di blocco sconosciuto`);
  check(typeof block.name === 'string' && PHOTO_RE.test(block.name), `${slug}: foto non valida`);
  check(isSize(block.width) && isSize(block.height), `${slug}: misure di una foto non valide`);
  check(isText(block.caption, LIMITS.caption), `${slug}: didascalia non valida`);
}

function checkProject(project, categories) {
  check(isObject(project) && SLUG_RE.test(project.slug), 'progetto senza indirizzo');
  const { slug, technologies, links, blocks } = project;
  check(isText(project.title, LIMITS.title) && project.title.trim(), `${slug}: titolo non valido`);
  check(isText(project.summary, LIMITS.summary), `${slug}: riga breve non valida`);
  check(project.category === null || categories.has(project.category), `${slug}: categoria inesistente`);
  check(STATUSES.includes(project.status), `${slug}: stato sconosciuto`);
  check(typeof project.featured === 'boolean', `${slug}: evidenza non valida`);
  check(isText(project.language, LIMITS.language), `${slug}: linguaggio non valido`);
  check(
    Array.isArray(technologies) &&
      technologies.length <= LIMITS.technologies &&
      technologies.every(item => isText(item, LIMITS.technology) && item.trim()),
    `${slug}: tecnologie non valide`,
  );
  check(
    isObject(links) && LINKS.every(kind => links[kind] === null || isHttpsUrl(links[kind])),
    `${slug}: i link devono iniziare con https://`,
  );
  check(Array.isArray(blocks) && blocks.length <= LIMITS.blocks, `${slug}: blocchi non validi`);
  for (const block of blocks) checkBlock(block, slug);
  checkUnique(
    blocks.map(({ id }) => id),
    `${slug}: due blocchi uguali`,
  );
}

function validate(doc) {
  try {
    check(isObject(doc), 'documento non valido');
    check(isText(doc.tagline, LIMITS.tagline), 'riga sotto il nome non valida');
    checkCategories(doc.categories);
    check(Array.isArray(doc.projects), 'progetti non validi');
    const categories = new Set(doc.categories.map(({ slug }) => slug));
    for (const project of doc.projects) checkProject(project, categories);
    checkUnique(
      doc.projects.map(({ slug }) => slug),
      'due progetti con lo stesso indirizzo',
    );
    check(
      doc.projects.filter(({ featured }) => featured).length <= LIMITS.featured,
      `al massimo ${LIMITS.featured} progetti in evidenza`,
    );
    return { ok: true };
  } catch (error) {
    if (error instanceof Refused) return { ok: false, error: error.message };
    throw error;
  }
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// What changed between two lists of { slug, title }: changed and added in the new order,
// then removed, then a new order of those kept.
function diffList(before, after, { added, changed, removed, reordered }) {
  const old = new Map(before.map(item => [item.slug, item]));
  const next = new Map(after.map(item => [item.slug, item]));
  const changes = [];
  for (const item of after) {
    const { slug, title } = item;
    if (!old.has(slug)) changes.push({ type: added, slug, title });
    else if (!same(old.get(slug), item)) changes.push({ type: changed, slug, title });
  }
  for (const { slug, title } of before) if (!next.has(slug)) changes.push({ type: removed, slug, title });
  const kept = (list, other) => list.map(({ slug }) => slug).filter(slug => other.has(slug));
  if (!same(kept(before, next), kept(after, old))) changes.push({ type: reordered });
  return changes;
}

export const software = {
  name: 'software',
  empty: { tagline: '', categories: [], projects: [] },
  validate,
  pageFile: '/software.html',
  pagePaths: ['/software', '/software/:slug'],
  pages: softwarePages,
  photos: doc =>
    doc.projects.flatMap(({ slug, blocks }) =>
      blocks.filter(({ type }) => type === 'photo').map(({ name }) => ({ slug, name })),
    ),
  diff: (before, after) => [
    ...(before.tagline === after.tagline ? [] : [{ type: 'tagline' }]),
    ...diffList(before.projects, after.projects, {
      added: 'project-added',
      changed: 'project-changed',
      removed: 'project-removed',
      reordered: 'projects-reordered',
    }),
    ...diffList(before.categories, after.categories, {
      added: 'category-added',
      changed: 'category-renamed',
      removed: 'category-removed',
      reordered: 'categories-reordered',
    }),
  ],
};
