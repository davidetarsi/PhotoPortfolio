// Addresses shared before the categories existed: /sport, /viaggi and /eventi were albums.
// Once such an album is gone and its category exists, the address leads to the catalogue
// filtered on that category instead of "album not found".
export const legacyAlbumRedirects = Object.freeze({ sport: 'sport', viaggi: 'viaggi', eventi: 'eventi' });

export function legacyRedirectTarget(slug, albums, categories) {
  if (!slug || !Object.hasOwn(legacyAlbumRedirects, slug) || !Array.isArray(albums)) return null;
  if (albums.some(album => album.slug === slug)) return null;
  const category = legacyAlbumRedirects[slug];
  if (!(categories ?? []).some(item => item.slug === category)) return null;
  return `/fotografia?categoria=${encodeURIComponent(category)}`;
}
