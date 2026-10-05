import '/src/api/base.css';
import './software-pages.css';
import { createRoot } from 'react-dom/client';
import { slugFromPath } from '/src/api/index.js';
import { mountSoftwareChrome } from './chrome.js';
import { fetchProjectDetail } from './project-pages.js';
import { SoftwareProject } from './SoftwareProject.jsx';

const root = createRoot(document.getElementById('software-root'));
let disposed = false;
let chromeHandle = null;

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

function onPageHide(event) {
  if (event.persisted === true || disposed) return;
  disposed = true;
  window.removeEventListener('pagehide', onPageHide);
  root.unmount();
  chromeHandle?.destroy();
  chromeHandle = null;
}

window.addEventListener('pagehide', onPageHide);

root.render(<SoftwareProject project={null} status="loading" />);

async function boot() {
  const pendingChrome = mountSoftwareChrome().then((handle) => {
    if (disposed) handle.destroy();
    else chromeHandle = handle;
  }).catch(() => {});

  const slug = slugFromPath('/software/:slug', window.location.pathname);
  if (!slug) {
    setNoindex(true);
    await pendingChrome;
    if (!disposed) root.render(<SoftwareProject project={null} status="not-found" />);
    return;
  }

  try {
    const project = await fetchProjectDetail(slug);
    await pendingChrome;
    if (disposed) return;
    setNoindex(false);
    root.render(<SoftwareProject project={project} status="ready" />);
  } catch (error) {
    await pendingChrome;
    if (disposed) return;
    const notFound = error?.status === 404 || error?.code === 'INVALID_SLUG';
    setNoindex(notFound);
    root.render(<SoftwareProject project={null} status={notFound ? 'not-found' : 'error'} />);
  }
}

await boot();
