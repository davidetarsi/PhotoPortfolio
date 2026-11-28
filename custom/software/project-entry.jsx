import '/src/api/base.css';
import './software-pages.css';
import { slugFromPath } from '/src/api/index.js';
import { mountSoftwareChrome } from './chrome.js';
import { fetchProjectDetail } from './project-pages.js';
import { SoftwareProject } from './SoftwareProject.jsx';
import { startReactPage } from '../page-shell.js';

const { owner, render } = startReactPage('software-project', document.getElementById('software-root'));

function setNoindex(enabled) {
  let robots = document.head.querySelector('meta[name="robots"]');
  if (!enabled) {
    robots?.remove();
    return;
  }
  if (!robots) {
    robots = document.createElement('meta');
    robots.name = 'robots';
    document.head.append(robots);
  }
  robots.content = 'noindex';
}

render(<SoftwareProject project={null} status="loading" />);

async function boot() {
  const chrome = owner.track(mountSoftwareChrome());
  const slug = slugFromPath('/software/:slug', window.location.pathname);
  if (!slug) {
    setNoindex(true);
    await chrome;
    render(<SoftwareProject project={null} status="not-found" />);
    return;
  }

  try {
    const project = await fetchProjectDetail(slug);
    await chrome;
    if (owner.destroyed) return;
    setNoindex(false);
    render(<SoftwareProject project={project} status="ready" />);
  } catch (error) {
    await chrome;
    if (owner.destroyed) return;
    const notFound = error?.status === 404 || error?.code === 'INVALID_SLUG';
    setNoindex(notFound);
    render(<SoftwareProject project={null} status={notFound ? 'not-found' : 'error'} />);
  }
}

await boot();
