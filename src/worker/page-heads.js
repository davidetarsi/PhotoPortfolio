import { validateSiteShape } from '../shared/content-rules.js';
import { rewriteHeadTexts } from './page-meta.js';

/** Written by the build (src/build/pageHeads.js). */
const HEADS_FILE = '/page-heads.json';
const FILE_RE = /^\/[a-z0-9][a-z0-9-]*(?:\/[a-z0-9][a-z0-9-]*)?\.html$/;
const TEXT_FIELDS = ['title', 'ogTitle', 'description', 'ogDescription'];

function validEntry(entry) {
  return (
    entry !== null &&
    typeof entry === 'object' &&
    typeof entry.file === 'string' &&
    FILE_RE.test(entry.file) &&
    TEXT_FIELDS.every(field => entry[field] === undefined || typeof entry[field] === 'string')
  );
}

async function readHeadEntry(env, url, pathname) {
  try {
    const response = await env.ASSETS.fetch(new URL(HEADS_FILE, url));
    if (!response.ok) return null;
    const heads = await response.json();
    const entry = Object.hasOwn(heads ?? {}, pathname) ? heads[pathname] : null;
    return validEntry(entry) ? entry : null;
  } catch {
    return null;
  }
}

async function readSite(bucket) {
  try {
    const obj = await bucket.get('_site/site.json');
    const site = obj ? await obj.json() : null;
    return validateSiteShape(site).ok ? site : null;
  } catch {
    return null;
  }
}

const fill = (template, site) =>
  template.replaceAll('{{SITE_NAME}}', () => site.name).replaceAll('{{SITE_BIO}}', () => site.bio);

/**
 * Serves a custom page whose head is written with the name or the bio (page-heads.json),
 * filled with the ones saved from the dashboard. The Worker sees the page only when
 * wrangler's `assets.run_worker_first` lists its path; otherwise Cloudflare serves it as built.
 * Any doubt about the data → the page as built.
 *
 * @returns {Promise<Response|null>} null when the path is not such a page.
 */
export async function servePageWithLiveHead(env, url, pathname) {
  const entry = await readHeadEntry(env, url, pathname);
  if (!entry) return null;
  const asset = await env.ASSETS.fetch(new URL(entry.file, url));
  if (!asset.ok) return asset;
  const site = await readSite(env.BUCKET);
  if (!site) return asset;

  const texts = {};
  for (const field of TEXT_FIELDS) if (entry[field] !== undefined) texts[field] = fill(entry[field], site);
  const headers = new Headers(asset.headers);
  // As the album pages: rewritten on every visit, so no validators.
  headers.set('Cache-Control', 'no-cache');
  headers.delete('Content-Length');
  headers.delete('ETag');
  return new Response(rewriteHeadTexts(await asset.text(), texts), { status: 200, headers });
}
