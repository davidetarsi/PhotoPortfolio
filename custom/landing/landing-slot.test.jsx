import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SoftwareHome } from './SoftwareHome.jsx';

const mocks = vi.hoisted(() => ({ createRoot: vi.fn(), fetchProjectIndex: vi.fn() }));

vi.mock('react-dom/client', () => ({ createRoot: mocks.createRoot }));
vi.mock('../software/project-pages.js', async importOriginal => {
  const actual = await importOriginal();
  return { ...actual, fetchProjectIndex: mocks.fetchProjectIndex };
});
vi.mock('/src/api/index.js', () => ({
  siteConfig: { name: 'Davide Tarsi', bio: 'Sviluppatore software e fotografo.' },
}));

import landingSlot from './landing-slot.jsx';

const site = { name: 'Davide live', heroUrl: '/hero.webp' };
const baseProject = {
  slug: 'packlog',
  title: 'PackLog',
  summary: 'Liste condivise.',
  featured: true,
  technologies: ['Flutter'],
};

let roots;

function elementFor(root, call = -1) {
  return root.render.mock.calls.at(call)?.[0];
}

async function flushPromises() {
  await Promise.resolve();
  await Promise.resolve();
}

beforeEach(() => {
  roots = [];
  mocks.fetchProjectIndex.mockReset();
  mocks.createRoot.mockReset();
  mocks.createRoot.mockImplementation(container => {
    const root = { render: vi.fn(), unmount: vi.fn() };
    roots.push({ container, root });
    return root;
  });
});

describe('landing slot', () => {
  it('renders loading immediately and independently applies resolved template data and featured projects', async () => {
    mocks.fetchProjectIndex.mockResolvedValue([baseProject, { ...baseProject, slug: 'second' }]);
    const data = Promise.resolve({
      site,
      albums: [],
      albumsError: null,
      r2PublicUrl: 'https://photos.example',
    });
    const container = document.createElement('div');
    const handle = landingSlot.mount(container, { data });
    const root = roots[0].root;

    expect(handle.destroy).toEqual(expect.any(Function));
    expect(root.render).toHaveBeenCalledTimes(1);
    expect(elementFor(root)).toMatchObject({
      type: SoftwareHome,
      props: { site: { name: 'Davide Tarsi' }, projects: [], status: 'loading' },
    });
    expect(mocks.fetchProjectIndex).toHaveBeenCalledTimes(1);

    await flushPromises();
    const ready = elementFor(root);
    expect(root.render).toHaveBeenCalledTimes(3);
    expect(elementFor(root, 1).props).toMatchObject({ site, projects: [], status: 'loading' });
    expect(ready.type).toBe(SoftwareHome);
    expect(ready.props.site).toEqual(site);
    expect(ready.props.projects.map(project => project.slug)).toEqual(['packlog', 'second']);
    expect(ready.props.status).toBe('ready');
  });

  it('renders ready Software as soon as its index resolves while template data is still pending', async () => {
    let resolveData;
    mocks.fetchProjectIndex.mockResolvedValue([baseProject]);
    const data = new Promise(resolve => {
      resolveData = resolve;
    });
    const handle = landingSlot.mount(document.createElement('div'), { data });
    const root = roots[0].root;

    await flushPromises();
    expect(elementFor(root).props).toMatchObject({
      site: { name: 'Davide Tarsi' },
      projects: [baseProject],
      status: 'ready',
    });

    resolveData({ site });
    await flushPromises();
    expect(elementFor(root).props.site).toEqual(site);
    expect(elementFor(root).props.projects).toEqual([baseProject]);
    expect(elementFor(root).props.status).toBe('ready');
    handle.destroy();
  });

  it('updates site identity while the Software index is pending, then renders its result', async () => {
    let resolveProjects;
    mocks.fetchProjectIndex.mockReturnValue(
      new Promise(resolve => {
        resolveProjects = resolve;
      }),
    );
    const handle = landingSlot.mount(document.createElement('div'), { data: Promise.resolve({ site }) });
    const root = roots[0].root;

    await flushPromises();
    expect(elementFor(root).props).toMatchObject({ site, projects: [], status: 'loading' });

    resolveProjects([baseProject]);
    await flushPromises();
    expect(elementFor(root).props).toMatchObject({ site, projects: [baseProject], status: 'ready' });
    handle.destroy();
  });

  it('does not render a late site update after destroy follows the first Software render', async () => {
    let resolveData;
    mocks.fetchProjectIndex.mockResolvedValue([baseProject]);
    const data = new Promise(resolve => {
      resolveData = resolve;
    });
    const handle = landingSlot.mount(document.createElement('div'), { data });
    const root = roots[0].root;

    await flushPromises();
    expect(root.render).toHaveBeenCalledTimes(2);
    expect(elementFor(root).props.status).toBe('ready');

    handle.destroy();
    resolveData({ site });
    await flushPromises();
    expect(root.render).toHaveBeenCalledTimes(2);
    expect(root.unmount).toHaveBeenCalledTimes(1);
  });

  it('shows a real empty state when the Software index has no projects', async () => {
    mocks.fetchProjectIndex.mockResolvedValue([]);
    const handle = landingSlot.mount(document.createElement('div'), { data: Promise.resolve({ site }) });
    await flushPromises();
    expect(elementFor(roots[0].root).props).toMatchObject({ site, projects: [], status: 'empty' });
    handle.destroy();
  });

  it('keeps the Photography link surface when the Software index request fails', async () => {
    mocks.fetchProjectIndex.mockRejectedValue(new Error('offline'));
    const handle = landingSlot.mount(document.createElement('div'), { data: Promise.resolve({ site }) });
    await flushPromises();
    expect(elementFor(roots[0].root).props).toMatchObject({ site, projects: [], status: 'error' });
    handle.destroy();
  });

  it('uses public site identity when template data rejects', async () => {
    mocks.fetchProjectIndex.mockResolvedValue([]);
    const handle = landingSlot.mount(document.createElement('div'), {
      data: Promise.reject(new Error('site offline')),
    });
    await flushPromises();
    const result = elementFor(roots[0].root);
    expect(result.type).toBe(SoftwareHome);
    expect(result.props).toMatchObject({ site: { name: 'Davide Tarsi' }, projects: [], status: 'empty' });
    handle.destroy();
  });

  it('unmounts once and ignores both late promise results after destroy', async () => {
    let resolveData;
    let resolveProjects;
    const data = new Promise(resolve => {
      resolveData = resolve;
    });
    mocks.fetchProjectIndex.mockReturnValue(
      new Promise(resolve => {
        resolveProjects = resolve;
      }),
    );
    const handle = landingSlot.mount(document.createElement('div'), { data });
    const root = roots[0].root;
    expect(root.render).toHaveBeenCalledTimes(1);

    handle.destroy();
    handle.destroy();
    expect(root.unmount).toHaveBeenCalledTimes(1);
    resolveData({ site });
    resolveProjects([baseProject]);
    await flushPromises();

    expect(root.render).toHaveBeenCalledTimes(1);
  });
});
