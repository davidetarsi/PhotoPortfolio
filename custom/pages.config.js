import { readProjectPageEntries } from './software/project-pages-node.js';

export default [
  { path: '/fotografia', html: 'custom/pages/fotografia.html' },
  { path: '/software', html: 'custom/pages/software.html' },
  { path: '/contatti', html: 'custom/pages/contatti.html' },
  {
    path: '/software/:slug',
    html: 'custom/pages/software-project.html',
    entries: readProjectPageEntries,
  },
];
