import '/src/api/base.css';
import './software-pages.css';
import { createRoot } from 'react-dom/client';
import { mountSoftwareChrome } from './chrome.js';
import { fetchProjectIndex } from './project-pages.js';
import { SoftwareIndex } from './SoftwareIndex.jsx';

const root = createRoot(document.getElementById('software-root'));
let disposed = false;
let chromeHandle = null;

function onPageHide(event) {
  if (event.persisted === true || disposed) return;
  disposed = true;
  window.removeEventListener('pagehide', onPageHide);
  root.unmount();
  chromeHandle?.destroy();
  chromeHandle = null;
}

window.addEventListener('pagehide', onPageHide);

root.render(<SoftwareIndex projects={[]} status="loading" />);

async function boot() {
  const pendingChrome = mountSoftwareChrome().then((handle) => {
    if (disposed) handle.destroy();
    else chromeHandle = handle;
  }).catch(() => {});

  try {
    const projects = await fetchProjectIndex();
    await pendingChrome;
    if (disposed) return;
    root.render(<SoftwareIndex projects={projects} status={projects.length ? 'ready' : 'empty'} />);
  } catch {
    await pendingChrome;
    if (!disposed) root.render(<SoftwareIndex projects={[]} status="error" />);
  }
}

await boot();
