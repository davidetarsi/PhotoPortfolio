import { createRoot } from 'react-dom/client';
import { siteConfig } from '/src/api/index.js';
import { fetchProjectIndex } from '../software/project-pages.js';
import { selectFeaturedProjects } from './home-data.js';
import SoftwareHome from './SoftwareHome.jsx';

const identityFallback = { ...siteConfig, heroUrl: null };

export default {
  mount(container, { data }) {
    const root = createRoot(container);
    let destroyed = false;

    root.render(<SoftwareHome site={identityFallback} projects={[]} status="loading" />);

    Promise.allSettled([Promise.resolve(data), fetchProjectIndex()]).then(([dataResult, projectsResult]) => {
      if (destroyed) return;

      const site = dataResult.status === 'fulfilled' && dataResult.value?.site
        ? dataResult.value.site
        : identityFallback;
      const projects = projectsResult.status === 'fulfilled'
        ? selectFeaturedProjects(projectsResult.value)
        : [];
      const status = projectsResult.status === 'rejected'
        ? 'error'
        : projects.length > 0 ? 'ready' : 'empty';

      root.render(<SoftwareHome site={site} projects={projects} status={status} />);
    });

    return {
      destroy() {
        if (destroyed) return;
        destroyed = true;
        root.unmount();
      },
    };
  },
};
