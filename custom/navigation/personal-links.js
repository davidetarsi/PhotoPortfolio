export const personalLinks = [
  { label: 'Software', href: '/software', matches: path => path === '/software' || path.startsWith('/software/') },
  { label: 'Fotografia', href: '/fotografia', matches: path => path === '/fotografia' },
  { label: 'About', href: '/about', matches: path => path === '/about' },
];

export function normalizedPath(pathname) {
  const withoutTrailingSlash = pathname.replace(/\/+$/, '');
  return withoutTrailingSlash || '/';
}
