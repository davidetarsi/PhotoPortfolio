import { readProjectPageEntries } from './software/project-pages-node.js';

export default [
  // The chart's share image (npm run og:build); the Worker fills their title and description
  // with the name and bio from the dashboard (wrangler.json, assets.run_worker_first).
  { path: '/fotografia', html: 'custom/pages/fotografia.html', image: '/og/carta-nautica.jpg' },
  { path: '/software', html: 'custom/pages/software.html' },
  { path: '/contatti', html: 'custom/pages/contatti.html', image: '/og/carta-nautica.jpg' },
  {
    path: '/software/:slug',
    html: 'custom/pages/software-project.html',
    entries: readProjectPageEntries,
  },
];
