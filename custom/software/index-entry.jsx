import '/src/api/base.css';
import './software-pages.css';
import { mountSoftwareChrome } from './chrome.js';
import { fetchProjectIndex } from './project-pages.js';
import { SoftwareIndex } from './SoftwareIndex.jsx';
import { startReactPage } from '../page-shell.js';

const { owner, render } = startReactPage('software-index', document.getElementById('software-root'));
render(<SoftwareIndex projects={[]} status="loading" />);

async function boot() {
  // The page stays usable without its chrome: a failed nav or footer is only reported.
  const chrome = owner.track(mountSoftwareChrome());
  try {
    const projects = await fetchProjectIndex();
    await chrome;
    render(<SoftwareIndex projects={projects} status={projects.length ? 'ready' : 'empty'} />);
  } catch {
    await chrome;
    render(<SoftwareIndex projects={[]} status="error" />);
  }
}

await boot();
