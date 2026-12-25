import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { validatePublicSiteOrigin } from '../src/shared/public-site-origin.js';
import { readProjectPageEntries } from './software/project-pages-node.js';

// The chart's share image (npm run og:build), versioned by its bytes: Telegram and WhatsApp
// keep link images by URL, so a new picture gets a new address and is fetched again.
const shareImageVersion = createHash('sha256')
  // From this file, not from the working directory: the isolated QA build runs elsewhere.
  .update(readFileSync(path.join(import.meta.dirname, '../public/og/carta-nautica.jpg')))
  .digest('hex')
  .slice(0, 10);
// With the site's address the build only takes a path without a query, or a full https URL:
// the full URL then, as the page head would write it anyway.
const siteOrigin = validatePublicSiteOrigin(process.env.PUBLIC_SITE_ORIGIN);
const shareImage = `${siteOrigin ?? ''}/og/carta-nautica.jpg?v=${shareImageVersion}`;

export default [
  // The chart's share image; the Worker fills their title and description with the name and
  // bio from the dashboard (wrangler.json, assets.run_worker_first).
  { path: '/fotografia', html: 'custom/pages/fotografia.html', image: shareImage },
  { path: '/software', html: 'custom/pages/software.html' },
  { path: '/contatti', html: 'custom/pages/contatti.html', image: shareImage },
  {
    path: '/software/:slug',
    html: 'custom/pages/software-project.html',
    entries: readProjectPageEntries,
  },
];
