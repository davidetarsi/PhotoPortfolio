import { collectionPhotoUrl, fetchCollection, linkKind } from '/src/api/index.js';
import { loadSiteContext } from '../../site-context.js';
import { LIMITS, software } from './collection.js';

/**
 * What the page shows: the published projects, or the draft in the dashboard's preview. Never
 * rejects. Nothing published yet counts as no projects, not as an error.
 * @returns {Promise<{
 *   site: object,
 *   r2PublicUrl: string,
 *   projects: {ok: true, doc: object} | {ok: false, error: string},
 * }>}
 */
export async function loadSoftware() {
  const [{ site, r2PublicUrl }, response] = await Promise.all([
    loadSiteContext(),
    Promise.resolve()
      .then(() => fetchCollection(software.name, software.validate))
      .catch(() => ({ ok: false, error: 'NETWORK' })),
  ]);
  return { site, r2PublicUrl, projects: projectsFrom(response) };
}

function projectsFrom(response) {
  if (response.ok) return { ok: true, doc: response.data };
  if (response.error === 'NOT_FOUND') return { ok: true, doc: software.empty };
  return { ok: false, error: response.error };
}

/** The projects on the big chips of the board, in the order of the list. */
export function featuredProjects(doc) {
  return doc.projects.filter(({ featured }) => featured).slice(0, LIMITS.featured);
}

/** The code of a project, when it is on GitHub for everyone to read. */
export const isOpenSource = project =>
  Boolean(project.links.repository) && linkKind(project.links.repository) === 'github';

/**
 * The line at the foot of a chip.
 * @returns {string} 'App · Open source', either half alone, or ''.
 */
export function kicker(project, categories) {
  const category = categories.find(({ slug }) => slug === project.category)?.title;
  return [category, isOpenSource(project) && 'Open source'].filter(Boolean).join(' · ');
}

// GitHub's own colours (github-linguist).
const LANGUAGE_COLORS = new Map([
  ['dart', '#00b4ab'],
  ['javascript', '#f1e05a'],
  ['typescript', '#3178c6'],
  ['python', '#3572a5'],
  ['kotlin', '#a97bff'],
  ['swift', '#f05138'],
  ['html', '#e34c26'],
  ['css', '#663399'],
  ['shell', '#89e051'],
  ['go', '#00add8'],
]);

/** @returns {string | null} null for a language without a known colour. */
export function languageColor(name) {
  return LANGUAGE_COLORS.get(name.trim().toLowerCase()) ?? null;
}

export function projectPhotoUrl(r2PublicUrl, slug, name) {
  return collectionPhotoUrl(r2PublicUrl, software.name, slug, name);
}
