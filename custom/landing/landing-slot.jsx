import { flushSync } from 'react-dom';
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
    let site = identityFallback;
    let projects = [];
    let status = 'loading';

    const render = () => {
      if (destroyed) return;
      root.render(<SoftwareHome site={site} projects={projects} status={status} />);
    };

    flushSync(() => {
      root.render(<SoftwareHome site={identityFallback} projects={[]} status="loading" />);
    });

    Promise.resolve(data).then(
      result => {
        site = result?.site ?? identityFallback;
        render();
      },
      () => {
        site = identityFallback;
        render();
      },
    );

    let projectIndex;
    try {
      projectIndex = fetchProjectIndex();
    } catch (error) {
      projectIndex = Promise.reject(error);
    }
    Promise.resolve(projectIndex).then(
      index => {
        projects = selectFeaturedProjects(index);
        status = projects.length > 0 ? 'ready' : 'empty';
        render();
      },
      () => {
        projects = [];
        status = 'error';
        render();
      },
    );

    return {
      destroy() {
        if (destroyed) return;
        destroyed = true;
        root.unmount();
      },
    };
  },
};
