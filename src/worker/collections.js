/**
 * Collections: content a fork adds from custom/, each one a JSON document with its photos,
 * saved in the draft and published together with the albums (docs/dashboard-extensions.md).
 * The template declares none.
 */
import { RESERVED_SLUGS, SLUG_RE } from '../shared/content-rules.js';

const FUNCTIONS = ['validate', 'photos', 'diff'];
const PAGE_FIELDS = ['pageFile', 'pagePaths', 'pages'];
const PAGE_FILE_RE = /^\/[a-z0-9][a-z0-9-]*\.html$/;
const PAGE_PATH_RE = /^\/([a-z0-9][a-z0-9-]*)(?:\/:slug)?$/;

// The public pages of a collection, optional as a whole (collection-pages.js).
function checkPages(collection) {
  const { name, pageFile, pagePaths, pages } = collection;
  if (PAGE_FIELDS.every(field => collection[field] === undefined)) return;
  if (PAGE_FIELDS.some(field => collection[field] === undefined) || typeof pages !== 'function')
    throw new Error(`createWorker: collection "${name}" needs pageFile, pagePaths and pages() together`);
  if (!PAGE_FILE_RE.test(pageFile))
    throw new Error(`createWorker: the pageFile of "${name}" must be a built page, like "/recipes.html"`);
  const valid = path => {
    const segment = typeof path === 'string' && path.match(PAGE_PATH_RE)?.[1];
    return Boolean(segment) && !RESERVED_SLUGS.includes(segment);
  };
  if (!Array.isArray(pagePaths) || pagePaths.length === 0 || !pagePaths.every(valid))
    throw new Error(`createWorker: the pagePaths of "${name}" must be like "/recipes" or "/recipes/:slug"`);
}

/**
 * Checks the collections given to createWorker(): a mistake stops the Worker at start-up,
 * with its reason, instead of failing at the first publication.
 * @param {Array<{name: string, empty: object, validate: Function, photos: Function, diff: Function}>} collections
 * @returns {Array} The same collections.
 */
export function checkCollections(collections) {
  if (!Array.isArray(collections)) throw new Error('createWorker: collections must be an array');
  const names = new Set();
  for (const collection of collections) {
    const name = collection?.name;
    if (typeof name !== 'string' || !SLUG_RE.test(name))
      throw new Error(`createWorker: invalid collection name ${JSON.stringify(name)}`);
    if (names.has(name)) throw new Error(`createWorker: collection "${name}" is declared twice`);
    names.add(name);
    for (const fn of FUNCTIONS) {
      if (typeof collection[fn] !== 'function')
        throw new Error(`createWorker: collection "${name}" needs a ${fn}() function`);
    }
    if (!collection.validate(collection.empty).ok)
      throw new Error(`createWorker: the empty document of "${name}" is not valid`);
    checkPages(collection);
  }
  return collections;
}

/** The collection with this name, or null. */
export const findCollection = (collections, name) =>
  collections.find(collection => collection.name === name) ?? null;

/**
 * The photos a document names, or null when the collection's rules refuse the document
 * (saved under older ones): nothing can be said about its photos then.
 * @returns {Array<{slug: string, name: string}>|null}
 */
export const photosOf = ({ validate, photos }, doc) => (validate(doc).ok ? photos(doc) : null);
