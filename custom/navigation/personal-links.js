import { personalTexts } from '../texts.it.js';

export const personalLinks = [
  {
    label: personalTexts.nav.software,
    href: '/software',
    matches: path => path === '/software' || path.startsWith('/software/'),
  },
  { label: personalTexts.nav.photography, href: '/fotografia', matches: path => path === '/fotografia' },
  { label: personalTexts.nav.contact, href: '/contatti', matches: path => path === '/contatti' },
];

/**
 * The navigation entries for a page, each with `current` set when it is that page:
 * the one list both the top navigation and the photography menu render.
 * @param {string} pathname - location.pathname of the page.
 * @returns {Array<{label: string, href: string, current: boolean}>}
 */
export function navigationItems(pathname) {
  const path = normalizedPath(pathname);
  return personalLinks.map(({ label, href, matches }) => ({ label, href, current: matches(path) }));
}

export function normalizedPath(pathname) {
  const withoutTrailingSlash = pathname.replace(/\/+$/, '');
  return withoutTrailingSlash || '/';
}
