import { personalTexts } from '../texts.it.js';

export const personalLinks = [
  { label: personalTexts.nav.software, href: '/software', matches: path => path === '/software' || path.startsWith('/software/') },
  { label: personalTexts.nav.photography, href: '/fotografia', matches: path => path === '/fotografia' },
  { label: personalTexts.nav.about, href: '/about', matches: path => path === '/about' },
];

export function normalizedPath(pathname) {
  const withoutTrailingSlash = pathname.replace(/\/+$/, '');
  return withoutTrailingSlash || '/';
}
