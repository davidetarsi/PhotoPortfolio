// What this site adds to the dashboard: the Software part (docs/design/progetti-dashboard.md).
import { software } from './software/data/collection.js';
import { CategoriesScreen } from './software/dashboard/CategoriesScreen.jsx';
import { ProjectScreen } from './software/dashboard/ProjectScreen.jsx';
import { ProjectsScreen } from './software/dashboard/ProjectsScreen.jsx';
import { SoftwareSitePanel } from './software/dashboard/SoftwareSitePanel.jsx';
import { t } from './software/dashboard/texts.it.js';

const CHIP = 'M7 7h10v10H7zM10 7V4M14 7V4M10 20v-3M14 20v-3M7 10H4M7 14H4M20 10h-3M20 14h-3';
const TAG = 'M4 11.5V4h7.5l8.5 8.5-7.5 7.5L4 11.5zM8 8h.01';

export default {
  mainLabel: t.photography,
  areas: [
    {
      id: 'software',
      label: t.area,
      collection: software.name,
      sections: [
        { path: '/software', label: t.projects, icon: CHIP },
        { path: '/software/categories', label: t.categories, icon: TAG },
      ],
      // A project's address has a segment of its own: none can be called "categories".
      routes: [
        { path: 'software', element: <ProjectsScreen /> },
        { path: 'software/categories', element: <CategoriesScreen /> },
        { path: 'software/project/:slug', element: <ProjectScreen /> },
      ],
      sitePanel: <SoftwareSitePanel />,
      describeChange: ({ type, title }) => t.changes[type]?.(title),
      // No previewPath: the public page reads these data from part 2 on.
    },
  ],
};
