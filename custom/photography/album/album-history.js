import { RESERVED_SLUGS, SLUG_RE } from '/src/shared/content-rules.js';
import { createOverlayHistory } from '../../navigation/overlay/overlay-history.js';

export function parseAlbumSlug(pathname) {
  const match = typeof pathname === 'string' ? /^\/([a-z0-9][a-z0-9-]*)\/?$/.exec(pathname) : null;
  const slug = match?.[1] ?? null;
  return slug &&
    SLUG_RE.test(slug) &&
    !RESERVED_SLUGS.includes(slug) &&
    !['software', 'fotografia'].includes(slug)
    ? slug
    : null;
}

/** Albums open over the chart, each on its own address: /<slug>. */
export const albumAddress = Object.freeze({
  stateKey: 'photographyAlbum',
  home: '/fotografia',
  pathFor: slug => (slug ? `/${slug}` : '/fotografia'),
  parseSlug: parseAlbumSlug,
});

export function createAlbumHistory(options) {
  return createOverlayHistory({ ...options, ...albumAddress });
}
