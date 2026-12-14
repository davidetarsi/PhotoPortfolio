import { CATEGORY_MARKERS, MAX_CATEGORY_TITLE, SLUG_RE, slugifyTitle } from '../../shared/content-rules.js';
import { formatText } from '../../shared/formatText.js';
import { texts } from '../../../config/texts.config.js';
import { adminConfig } from '../../../config/admin.config.js';

const t = texts.admin.categories;

/**
 * Checks the title of a new category and gives its address (slug), which never changes after.
 * @param {string} title
 * @param {number} marker - One of freeMarkers(categories).
 * @param {Array<{slug: string}>} categories - The draft's categories.
 * @returns {{ok: true, category: {slug: string, title: string, marker: number}} | {ok: false, error: string}}
 */
export function newCategory(title, marker, categories) {
  const trimmed = String(title).trim();
  const slug = slugifyTitle(trimmed);
  if (!trimmed || trimmed.length > MAX_CATEGORY_TITLE || !SLUG_RE.test(slug))
    return { ok: false, error: t.titleInvalid };
  if (categories.some(category => category.slug === slug))
    return { ok: false, error: formatText(t.exists, { slug }) };
  const taken = sameTitle(trimmed, categories);
  if (taken) return { ok: false, error: formatText(t.titleTaken, { title: taken.title }) };
  // The list may have changed while the form was open (another tab, a refetch).
  if (!freeMarkers(categories).includes(marker)) return { ok: false, error: t.markerTaken };
  return { ok: true, category: { slug, title: trimmed, marker } };
}

/**
 * Checks a new title and marker for a category; its address (slug) stays. A marker used by
 * another category is swapped: that one takes the old marker, so markers stay unique.
 * @param {{slug: string}} category
 * @param {{title: string, marker: number}} values
 * @param {Array<{slug: string, title: string, marker: number}>} categories - The draft's categories, as they are now.
 * @returns {{ok: true, categories: Array} | {ok: false, error: string}}
 */
export function editCategory(category, { title, marker }, categories) {
  const trimmed = String(title).trim();
  if (!trimmed || trimmed.length > MAX_CATEGORY_TITLE) return { ok: false, error: t.titleInvalid };
  const current = categories.find(other => other.slug === category.slug);
  if (!current || !Number.isInteger(marker) || marker < 1 || marker > CATEGORY_MARKERS)
    return { ok: false, error: t.markerTaken };
  const others = categories.filter(other => other.slug !== category.slug);
  const taken = sameTitle(trimmed, others);
  if (taken) return { ok: false, error: formatText(t.titleTaken, { title: taken.title }) };
  return {
    ok: true,
    categories: categories.map(other => {
      if (other.slug === category.slug) return { ...other, title: trimmed, marker };
      if (other.marker === marker) return { ...other, marker: current.marker };
      return other;
    }),
  };
}

// Two titles that read the same on the site ("Sport", "sport ") would give two equal filters.
function sameTitle(title, categories) {
  const key = slugifyTitle(title);
  return categories.find(category => slugifyTitle(category.title) === key);
}

/** The markers no category uses yet, in order. */
export function freeMarkers(categories) {
  const used = new Set(categories.map(category => category.marker));
  return Array.from({ length: CATEGORY_MARKERS }, (_, i) => i + 1).filter(marker => !used.has(marker));
}

/** Deletes a category: its albums stay, with no category, and keep their featured flag. */
export function removeCategory({ albums, categories }, slug) {
  return {
    categories: categories.filter(category => category.slug !== slug),
    albums: albums.map(album => (album.category === slug ? { ...album, category: null } : album)),
  };
}

/** How many albums are featured. */
export function featuredCount(albums) {
  return albums.filter(album => album.featured === true).length;
}

/**
 * A featured album's place among the featured ones, in the order of the albums (the order
 * the site's pages show them in), from 1; null when the album is not featured.
 * @returns {number|null}
 */
export function featuredPosition(albums, slug) {
  const index = albums.filter(album => album.featured === true).findIndex(album => album.slug === slug);
  return index === -1 ? null : index + 1;
}

/** Whether this site manages categories from the dashboard (config/admin.config.js). */
export function categoriesEnabled() {
  return adminConfig.categories === true;
}

/**
 * How many featured albums the site's pages show on phones, when it sets one
 * (adminConfig.featuredOnPhones); null otherwise, and the dashboard says nothing.
 * @returns {number|null}
 */
export function featuredOnPhones() {
  const n = adminConfig.featuredOnPhones;
  return Number.isInteger(n) && n > 0 ? n : null;
}
