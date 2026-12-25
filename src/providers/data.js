/**
 * Runtime content reads: site, albums, manifests, and config.
 * Every function returns a result object, never throws. Callers decide asymmetric
 * fallback behavior for each case (e.g., use build config if fetch fails).
 */
import {
  validateSiteShape,
  validateAlbumsShape,
  validateManifestShape,
  validateConfigShape,
} from '../shared/content-rules.js';
import { isPreview, startPreviewBridge } from '../core/preview-mode.js';
import { photoUrl } from './r2.js';

/**
 * Fetches and validates JSON from a URL.
 * @param {string} url - Endpoint URL.
 * @param {Function} validate - Validation function returning {ok: boolean, error?: string}.
 * @returns {Promise<{ok: true, data: any} | {ok: false, error: string}>} Result object.
 */
async function fetchValidated(url, validate) {
  let res;
  try {
    res = await fetch(url);
  } catch {
    return { ok: false, error: 'NETWORK' };
  }
  if (res.status === 404) return { ok: false, error: 'NOT_FOUND' };
  if (!res.ok) return { ok: false, error: 'UNKNOWN' };
  let data;
  try {
    data = await res.json();
  } catch {
    return { ok: false, error: 'MALFORMED' };
  }
  if (!validate(data).ok) return { ok: false, error: 'MALFORMED' };
  return { ok: true, data };
}

// Preview mode (`?preview=1`, the dashboard's iframe): every page — template or custom/ —
// reads its data through this module, so this is where the draft replaces the published
// data. The draft routes are behind Cloudflare Access: without the dashboard's sign-in
// they fail, and the preview bridge says the preview is unavailable.
const PREVIEW = isPreview();
let draftRequest;
const fetchDraft = () => {
  draftRequest ??= fetchValidated('/api/admin/draft', data =>
    data && typeof data === 'object' && Array.isArray(data.albums) ? { ok: true } : { ok: false },
  );
  return draftRequest;
};
if (PREVIEW) startPreviewBridge({ draft: fetchDraft });

/** Where preview photos come from: the draft's waiting photos first, then the public ones. */
export const PREVIEW_PHOTO_BASE = '/api/admin/preview/photo';

/**
 * Fetches site metadata (name, bio, hero, links, texts).
 * @returns {Promise<{ok: true, data: object} | {ok: false, error: string}>} Site data or error.
 */
export async function fetchSite() {
  if (!PREVIEW) return fetchValidated('/api/data/site', validateSiteShape);
  const res = await fetchDraft();
  if (!res.ok) return res;
  if (res.data.site === null) return { ok: false, error: 'NOT_FOUND' };
  return validateSiteShape(res.data.site).ok
    ? { ok: true, data: res.data.site }
    : { ok: false, error: 'MALFORMED' };
}

/**
 * Fetches the albums with their categories (albums.json; the draft in preview mode).
 * @returns {Promise<{ok: true, data: {albums: Array, categories: Array}} | {ok: false, error: string}>}
 */
export async function fetchAlbumCollection() {
  if (PREVIEW) {
    const res = await fetchDraft();
    if (!res.ok) return res;
    const collection = { albums: res.data.albums, categories: res.data.categories ?? [] };
    return validateAlbumsShape(collection).ok
      ? { ok: true, data: collection }
      : { ok: false, error: 'MALFORMED' };
  }
  const res = await fetchValidated('/api/data/albums', validateAlbumsShape);
  return res.ok
    ? { ok: true, data: { albums: res.data.albums, categories: res.data.categories ?? [] } }
    : res;
}

/**
 * Fetches the albums collection.
 * @returns {Promise<{ok: true, data: Array} | {ok: false, error: string}>} Albums array or error.
 */
export async function fetchAlbums() {
  const res = await fetchAlbumCollection();
  return res.ok ? { ok: true, data: res.data.albums } : res;
}

/**
 * Fetches the document of a collection of the fork (docs/dashboard-extensions.md): the
 * published one, or the draft in preview mode.
 * @param {string} name - The collection's name.
 * @param {(doc: any) => {ok: boolean}} validate - The collection's own rules.
 * @returns {Promise<{ok: true, data: any} | {ok: false, error: string}>} NOT_FOUND before the first publication.
 */
export function fetchCollection(name, validate) {
  return fetchValidated(`/api/${PREVIEW ? 'admin/draft' : 'data'}/collections/${name}`, validate);
}

/**
 * The address of a collection's photo; in preview mode also of one not published yet.
 * @param {string|null|undefined} r2PublicUrl - From fetchConfig().
 * @param {string} collection - The collection's name.
 * @param {string} slug - The item the photo belongs to.
 * @param {string} name - The photo's file name.
 * @returns {string|null} null when the photos have no public address.
 */
export function collectionPhotoUrl(r2PublicUrl, collection, slug, name) {
  return PREVIEW
    ? photoUrl(
        `${globalThis.location.origin}${PREVIEW_PHOTO_BASE}`,
        `collections/${collection}/${slug}`,
        name,
      )
    : photoUrl(r2PublicUrl, `_collections/${collection}/${slug}`, name);
}

/**
 * Fetches the photo manifest for an album.
 * @param {string} slug - Album slug.
 * @returns {Promise<{ok: true, data: Array} | {ok: false, error: string}>} Photo array or error.
 */
export function fetchManifest(slug) {
  const base = PREVIEW ? '/api/admin/draft/albums' : '/api/data/albums';
  return fetchValidated(`${base}/${slug}/manifest`, validateManifestShape);
}

/**
 * Fetches runtime configuration (R2 URL, Turnstile sitekey). In preview mode photos are
 * served by the Worker, so that photos not yet published show too.
 * @returns {Promise<{ok: true, data: object} | {ok: false, error: string}>} Config or error.
 */
export async function fetchConfig() {
  const res = await fetchValidated('/api/data/config', validateConfigShape);
  if (!PREVIEW || !res.ok) return res;
  return {
    ok: true,
    data: { ...res.data, r2PublicUrl: `${globalThis.location.origin}${PREVIEW_PHOTO_BASE}` },
  };
}
