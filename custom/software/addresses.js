import { isPreview } from '/src/api/index.js';

/** The page of the projects. */
export const SOFTWARE_HOME = '/software';

/**
 * In the dashboard's preview every address of the page stays in the preview, so a reload after
 * a save still reads the draft.
 * @param {string} href
 * @returns {string}
 */
export function keepPreview(href) {
  if (!isPreview()) return href;
  return `${href}${href.includes('?') ? '&' : '?'}preview=1`;
}

/**
 * @param {string | null} slug - null for the board.
 * @returns {string}
 */
export function projectHref(slug) {
  return keepPreview(slug ? `${SOFTWARE_HOME}/${slug}` : SOFTWARE_HOME);
}

/**
 * @param {string} pathname
 * @returns {string | null} The project of an address, null when it is not one.
 */
export function parseProjectSlug(pathname) {
  return (
    (typeof pathname === 'string' && /^\/software\/([a-z0-9][a-z0-9-]*)\/?$/.exec(pathname)?.[1]) || null
  );
}

/** Projects open over the board, each on its own address. */
export const projectAddress = Object.freeze({
  stateKey: 'softwareProject',
  home: SOFTWARE_HOME,
  pathFor: projectHref,
  parseSlug: parseProjectSlug,
});
