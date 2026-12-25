/**
 * What publishing the draft would change on the site, as a list the dashboard can count
 * and show. Pure: works on the states loaded by loadStates() in draft-store.js.
 */

// Same content, whatever the order of an object's keys (arrays keep their order).
const canonical = value => {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map(key => [key, canonical(value[key])]),
    );
  }
  return value;
};
const same = (a, b) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
const names = manifest => manifest.map(entry => entry.name);

/**
 * @param {{site: object|null, albums: Array, manifests: Map<string, Array>}} published
 * @param {{site: object|null, albums: Array, manifests: Map<string, Array>}} effective
 * @param {Array} [collections] - The fork's collections: each lists its own changes, which
 *   carry the collection's name.
 * @returns {Array<{type: string, slug?: string, title?: string, count?: number, collection?: string}>} Changes,
 *   site first, then albums in the draft's order, then removed albums. Album changes carry
 *   the album's title, so the dashboard can name it as the site does.
 */
export function diffDraft(published, effective, collections = []) {
  const changes = [];
  if (!same(published.site, effective.site)) changes.push({ type: 'site' });

  const before = new Map(published.albums.map(album => [album.slug, album]));
  const after = new Map(effective.albums.map(album => [album.slug, album]));

  const keptBefore = published.albums.map(a => a.slug).filter(slug => after.has(slug));
  const keptAfter = effective.albums.map(a => a.slug).filter(slug => before.has(slug));
  if (!same(keptBefore, keptAfter)) changes.push({ type: 'albums-reordered' });

  for (const album of effective.albums) {
    const { slug, title } = album;
    if (!before.has(slug)) {
      changes.push({ type: 'album-added', slug, title });
    } else if (!same(before.get(slug), album)) {
      changes.push({ type: 'album-changed', slug, title });
    }
    const oldNames = names(published.manifests.get(slug) ?? []);
    const newNames = names(effective.manifests.get(slug) ?? []);
    const added = newNames.filter(name => !oldNames.includes(name)).length;
    const removed = oldNames.filter(name => !newNames.includes(name)).length;
    if (added) changes.push({ type: 'photos-added', slug, title, count: added });
    if (removed) changes.push({ type: 'photos-removed', slug, title, count: removed });
    const keptOld = oldNames.filter(name => newNames.includes(name));
    const keptNew = newNames.filter(name => oldNames.includes(name));
    if (!same(keptOld, keptNew)) changes.push({ type: 'photos-reordered', slug, title });
  }

  for (const album of published.albums) {
    if (!after.has(album.slug)) changes.push({ type: 'album-removed', slug: album.slug, title: album.title });
  }
  changes.push(...diffCategories(published.categories ?? [], effective.categories ?? []));
  for (const { name, validate, diff } of collections) {
    const old = published.collections.get(name);
    const next = effective.collections.get(name);
    if (same(old, next)) continue;
    // A difference the collection cannot read or does not name is still a change to publish.
    const found = validate(old).ok && validate(next).ok ? diff(old, next) : [];
    for (const change of found.length ? found : [{ type: 'changed' }])
      changes.push({ ...change, collection: name });
  }
  return changes;
}

// Categories added, removed, renamed, with a new marker, and a new order of those kept.
function diffCategories(published, effective) {
  const changes = [];
  const before = new Map(published.map(category => [category.slug, category]));
  const after = new Map(effective.map(category => [category.slug, category]));
  const keptBefore = published.map(c => c.slug).filter(slug => after.has(slug));
  const keptAfter = effective.map(c => c.slug).filter(slug => before.has(slug));
  if (!same(keptBefore, keptAfter)) changes.push({ type: 'categories-reordered' });
  for (const category of effective) {
    const { slug, title } = category;
    if (!before.has(slug)) changes.push({ type: 'category-added', slug, title });
    else {
      const old = before.get(slug);
      if (old.title !== title) changes.push({ type: 'category-renamed', slug, from: old.title, title });
      if (old.marker !== category.marker) changes.push({ type: 'category-marker-changed', slug, title });
    }
  }
  for (const { slug, title } of published) {
    if (!after.has(slug)) changes.push({ type: 'category-removed', slug, title });
  }
  return changes;
}
