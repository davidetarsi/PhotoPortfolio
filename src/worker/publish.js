/**
 * One step of "Publish": brings the draft onto the public site.
 * Each call recomputes what is left from the buckets themselves, so an interrupted
 * publication resumes with the next call and repeating a step does no harm. Order:
 * check → copy new photos → note what to delete → manifests → collections → albums.json
 * → site.json → delete → close.
 *
 * The dashboard must not save the draft or upload photos while a publication runs:
 * the close removes the draft files that existed when the last step started.
 */
import {
  PUBLISHED,
  DRAFT,
  STAGING,
  listKeys,
  deletePrefix,
  readJson,
  writeJson,
  loadStates,
  hasDraft,
} from './draft-store.js';
import { photosOf } from './collections.js';
import { moveHearts } from './hearts-store.js';

/** Photos copied per call: keeps each request well inside the Worker's limits. */
export const PHOTOS_PER_STEP = 25;

/**
 * Problems that would publish a broken site: photos listed in a manifest that exist
 * nowhere, covers that are not in their album, a hero photo that is not in its album.
 * @returns {Array<{slug: string, name: string, reason: string}>}
 */
function findProblems(effective, isAvailable) {
  const problems = [];
  const inAlbum = (slug, name) => (effective.manifests.get(slug) ?? []).some(entry => entry.name === name);
  for (const album of effective.albums) {
    for (const entry of effective.manifests.get(album.slug) ?? []) {
      if (!isAvailable(album.slug, entry.name))
        problems.push({ slug: album.slug, name: entry.name, reason: 'PHOTO_MISSING' });
    }
    if (album.coverName && !inAlbum(album.slug, album.coverName)) {
      problems.push({ slug: album.slug, name: album.coverName, reason: 'COVER_NOT_IN_ALBUM' });
    }
  }
  const hero = effective.site?.hero;
  if (
    hero &&
    !(effective.albums.some(album => album.slug === hero.album) && inAlbum(hero.album, hero.name))
  ) {
    problems.push({ slug: hero.album, name: hero.name, reason: 'HERO_NOT_IN_ALBUM' });
  }
  return problems;
}

/**
 * The same check for the fork's collections: a document its rules refuse (saved under older
 * ones), photos that exist nowhere.
 * @returns {Array<{collection: string, slug?: string, name?: string, reason: string}>}
 */
function findCollectionProblems(collections, effective, isAvailable) {
  return collections.flatMap(({ name: collection, validate, photos }) => {
    const doc = effective.collections.get(collection);
    const check = validate(doc);
    if (!check.ok) return [{ collection, reason: 'DOCUMENT_INVALID', message: check.error }];
    return photos(doc)
      .filter(({ slug, name }) => !isAvailable(collection, slug, name))
      .map(({ slug, name }) => ({ collection, slug, name, reason: 'PHOTO_MISSING' }));
  });
}

/** The public keys of every photo the collections' documents name. */
const collectionPhotoKeys = (collections, state) =>
  collections.flatMap(collection =>
    (photosOf(collection, state.collections.get(collection.name)) ?? []).map(({ slug, name }) =>
      PUBLISHED.collectionPhoto(collection.name, slug, name),
    ),
  );

/**
 * What the site will no longer use: every file of a removed album, and the photos taken
 * out of a kept album. Computed from the published manifests, so files that were never
 * in a manifest are never touched.
 * @returns {{prefixes: string[], keys: string[]}}
 */
function findDeletions(published, effective) {
  const kept = new Set(effective.albums.map(album => album.slug));
  const prefixes = published.albums.filter(album => !kept.has(album.slug)).map(album => `${album.slug}/`);
  const keys = [];
  for (const album of effective.albums) {
    const wanted = new Set((effective.manifests.get(album.slug) ?? []).map(entry => entry.name));
    for (const entry of published.manifests.get(album.slug) ?? []) {
      if (!wanted.has(entry.name)) keys.push(PUBLISHED.photo(album.slug, entry.name));
    }
  }
  return { prefixes, keys };
}

/**
 * The hearts to move at this publication: from each published photo a replacement stands
 * for to that replacement, unless the old photo stays in the album.
 * @returns {Array<{from: string, to: string}>}
 */
function heartMoves(publishedEntries = [], effectiveEntries = []) {
  const published = new Set(publishedEntries.map(entry => entry.name));
  const kept = new Set(effectiveEntries.map(entry => entry.name));
  return effectiveEntries.flatMap(entry =>
    (entry.replaces ?? [])
      .filter(name => published.has(name) && !kept.has(name))
      .map(name => ({ from: name, to: entry.name })),
  );
}

/**
 * The albums with the size of their cover, read from the manifest: the public page knows
 * the cover's shape before the image loads, and the size always matches the photo.
 * @returns {Array} New album objects; one without a cover in its album has no size.
 */
function withCoverSizes(effective) {
  return effective.albums.map(({ coverWidth, coverHeight, ...album }) => {
    const cover =
      album.coverName &&
      (effective.manifests.get(album.slug) ?? []).find(entry => entry.name === album.coverName);
    if (!cover) return album;
    const side = value => Math.max(1, Math.round(value));
    return { ...album, coverWidth: side(cover.width), coverHeight: side(cover.height) };
  });
}

/**
 * Runs one step of the publication.
 * @param {object} env - Worker env with BUCKET and PRIVATE_BUCKET.
 * @param {{photosPerStep?: number, collections?: Array}} [options]
 * @returns {Promise<{done: boolean, copied: number, remaining: number} | {problems: Array}>}
 *   `problems` when the draft cannot be published as it is: the site has not been changed
 *   (photos copied by an earlier batch are tracked in draft/copied.json).
 */
export async function publishStep(env, { photosPerStep = PHOTOS_PER_STEP, collections = [] } = {}) {
  if (!(await hasDraft(env))) return { done: true, copied: 0, remaining: 0 };

  // What the draft holds now: the close removes exactly these, never files saved later.
  const draftKeys = await listKeys(env.PRIVATE_BUCKET, DRAFT.prefix);
  const stagedKeys = await listKeys(env.PRIVATE_BUCKET, STAGING.prefix);
  const staged = new Set(stagedKeys);

  const { published, effective, draft } = await loadStates(env, collections);
  const publicKeys = new Set();
  for (const album of effective.albums) {
    for (const key of await listKeys(env.BUCKET, `${album.slug}/`)) publicKeys.add(key);
  }
  for (const { name } of collections) {
    for (const key of await listKeys(env.BUCKET, PUBLISHED.collectionPhotos(name))) publicKeys.add(key);
  }
  const isPublic = (slug, name) => publicKeys.has(PUBLISHED.photo(slug, name));
  const isStaged = (slug, name) => staged.has(STAGING.photo(slug, name));

  const problems = [
    ...findProblems(effective, (slug, name) => isPublic(slug, name) || isStaged(slug, name)),
    ...findCollectionProblems(
      collections,
      effective,
      (...photo) =>
        publicKeys.has(PUBLISHED.collectionPhoto(...photo)) || staged.has(STAGING.collectionPhoto(...photo)),
    ),
  ];
  if (problems.length > 0) return { problems };

  // 1. New photos: a waiting photo always wins over a public file with the same name
  //    (a leftover of an interrupted publication, or of an older photo). Each is removed
  //    from the waiting area once copied, so a repeated step does not copy it again.
  const toCopy = [];
  for (const album of effective.albums) {
    for (const entry of effective.manifests.get(album.slug) ?? []) {
      if (isStaged(album.slug, entry.name))
        toCopy.push({
          photo: { slug: album.slug, name: entry.name },
          from: STAGING.photo(album.slug, entry.name),
          to: PUBLISHED.photo(album.slug, entry.name),
        });
    }
  }
  for (const { name: collection, photos } of collections) {
    const seen = new Set(); // a document may show the same photo twice
    for (const { slug, name } of photos(effective.collections.get(collection))) {
      const from = STAGING.collectionPhoto(collection, slug, name);
      if (!staged.has(from) || seen.has(from)) continue;
      seen.add(from);
      toCopy.push({
        photo: { collection, slug, name },
        from,
        to: PUBLISHED.collectionPhoto(collection, slug, name),
      });
    }
  }
  const batch = toCopy.slice(0, photosPerStep);
  const copiedNote = (await readJson(env.PRIVATE_BUCKET, DRAFT.copied)) ?? [];
  for (const { photo, from, to } of batch) {
    const obj = await env.PRIVATE_BUCKET.get(from);
    // Removed since the listing (a discard, a deleted photo): let the next call re-check.
    if (!obj) return { problems: [{ ...photo, reason: 'PHOTO_MISSING' }] };
    await env.BUCKET.put(to, obj.body, {
      httpMetadata: { contentType: 'image/webp' },
    });
    copiedNote.push(to);
    await writeJson(env.PRIVATE_BUCKET, DRAFT.copied, [...new Set(copiedNote)]);
    await env.PRIVATE_BUCKET.delete(from);
  }
  if (toCopy.length > batch.length) {
    return { done: false, copied: batch.length, remaining: toCopy.length - batch.length };
  }

  // 2. Note what to delete BEFORE overwriting the manifests that tell us: if this call
  //    stops half-way, the next one still knows (the note survives until the close).
  const earlier = (await readJson(env.PRIVATE_BUCKET, DRAFT.cleanup)) ?? { prefixes: [], keys: [] };
  const found = findDeletions(published, effective);
  // An earlier note may name something the draft wants again: never delete that.
  const kept = new Set(effective.albums.map(album => `${album.slug}/`));
  const wanted = new Set([
    ...effective.albums.flatMap(album =>
      (effective.manifests.get(album.slug) ?? []).map(entry => PUBLISHED.photo(album.slug, entry.name)),
    ),
    ...collectionPhotoKeys(collections, effective),
  ]);
  // Photos copied by an earlier step that the draft has dropped since: never published, remove.
  const copiedBefore = (await readJson(env.PRIVATE_BUCKET, DRAFT.copied)) ?? [];
  const deletions = {
    prefixes: [...new Set([...earlier.prefixes, ...found.prefixes])].filter(prefix => !kept.has(prefix)),
    // A collection's photos go one by one, from what its published document named: never a prefix.
    keys: [
      ...new Set([
        ...earlier.keys,
        ...found.keys,
        ...collectionPhotoKeys(collections, published),
        ...copiedBefore,
      ]),
    ].filter(key => !wanted.has(key)),
  };
  await writeJson(env.PRIVATE_BUCKET, DRAFT.cleanup, deletions);

  // 3. Hearts follow replaced photos, before the manifests drop the old names: a repeated
  //    step finds nothing left to move. Then manifests, the album list, the site: the list
  //    never names an album whose photos are not in place yet.
  for (const album of effective.albums) {
    const moves = heartMoves(published.manifests.get(album.slug), effective.manifests.get(album.slug));
    if (moves.length) await moveHearts(env.PRIVATE_BUCKET, album.slug, moves);
  }
  for (const album of effective.albums) {
    const isNew =
      !published.albums.some(old => old.slug === album.slug) &&
      !publicKeys.has(PUBLISHED.manifest(album.slug));
    // A new album without photos still gets its (empty) manifest.
    if (draft.manifests.has(album.slug) || isNew) {
      const entries = (effective.manifests.get(album.slug) ?? []).map(({ replaces, ...entry }) => entry);
      await writeJson(env.BUCKET, PUBLISHED.manifest(album.slug), entries);
    }
  }
  for (const { name } of collections) {
    if (draft.collections.has(name))
      await writeJson(env.BUCKET, PUBLISHED.collection(name), effective.collections.get(name));
  }
  const albums = withCoverSizes(effective);
  // Rewritten also when only a cover size is missing or out of date (a list published
  // before sizes existed, a cover photo replaced).
  if (draft.albums || JSON.stringify(albums) !== JSON.stringify(published.albums)) {
    // Without categories albums.json keeps its old shape, for forks that do not use them.
    const { categories } = effective;
    await writeJson(env.BUCKET, PUBLISHED.albums, categories.length ? { albums, categories } : { albums });
  }
  if (draft.site) await writeJson(env.BUCKET, PUBLISHED.site, effective.site);

  // 4. Delete what the site no longer uses.
  for (const prefix of deletions.prefixes) await deletePrefix(env.BUCKET, prefix);
  for (let i = 0; i < deletions.keys.length; i += 1000)
    await env.BUCKET.delete(deletions.keys.slice(i, i + 1000));

  // 5. Close: remove the draft files this step started from, and the notes it wrote.
  const closing = [...new Set([...draftKeys, ...stagedKeys, DRAFT.cleanup, DRAFT.copied])];
  for (let i = 0; i < closing.length; i += 1000) await env.PRIVATE_BUCKET.delete(closing.slice(i, i + 1000));
  return { done: true, copied: batch.length, remaining: 0 };
}
