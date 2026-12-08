import { personalTexts } from '../texts.it.js';

export const personalLinks = [
  {
    label: personalTexts.nav.software,
    href: '/software',
    // Shown, but not a link until the software pages are ready (Davide, 08/12/2026).
    disabled: true,
    matches: path => path === '/software' || path.startsWith('/software/'),
  },
  { label: personalTexts.nav.photography, href: '/fotografia', matches: path => path === '/fotografia' },
  { label: personalTexts.nav.contact, href: '/contatti', matches: path => path === '/contatti' },
];

/**
 * The navigation entries for a page, each with `current` set when it is that page:
 * the one list both the top navigation and the photography menu render.
 * @param {string} pathname - location.pathname of the page.
 * A disabled entry is drawn without its address, so it reads as text and cannot be followed.
 * @returns {Array<{label: string, href: string, current: boolean, disabled: boolean}>}
 */
export function navigationItems(pathname) {
  const path = normalizedPath(pathname);
  return personalLinks.map(({ label, href, matches, disabled = false }) => ({
    label,
    href,
    current: matches(path),
    disabled,
  }));
}

export function normalizedPath(pathname) {
  const withoutTrailingSlash = pathname.replace(/\/+$/, '');
  return withoutTrailingSlash || '/';
}
