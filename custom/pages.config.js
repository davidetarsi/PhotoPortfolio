import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { validatePublicSiteOrigin } from '../src/shared/public-site-origin.js';

// With the site's address the build only takes a path without a query, or a full https URL:
// the full URL then, as the page head would write it anyway.
const siteOrigin = validatePublicSiteOrigin(process.env.PUBLIC_SITE_ORIGIN);

/**
 * The address of a share image (npm run og:build), versioned by its bytes: Telegram and WhatsApp
 * keep link images by URL, so a new picture gets a new address and is fetched again.
 * @param {string} name - A file of public/og/.
 */
function shareImage(name) {
  const version = createHash('sha256')
    // From this file, not from the working directory: the isolated QA build runs elsewhere.
    .update(readFileSync(path.join(import.meta.dirname, '../public/og', name)))
    .digest('hex')
    .slice(0, 10);
  return `${siteOrigin ?? ''}/og/${name}?v=${version}`;
}
const chart = shareImage('carta-nautica.jpg');

// The Worker fills title and description from the dashboard (wrangler.json,
// assets.run_worker_first), and serves /software/<project> with the page of the board
// (pagePaths in software/data/collection.js).
export default [
  {
    path: '/fotografia',
    html: 'custom/pages/fotografia.html',
    image: chart,
    // Only for who arrives from the passage: public/passage-hold.js lifts it for everyone else.
    renderBlocking: true,
  },
  {
    path: '/software',
    html: 'custom/pages/software.html',
    image: shareImage('scheda-software.jpg'),
    // The board is drawn by the first run of the script: without this the change of page from
    // the passage shows an empty page for a moment.
    renderBlocking: true,
  },
  { path: '/contatti', html: 'custom/pages/contatti.html', image: chart },
];
