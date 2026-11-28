import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';

const lifecycle = vi.hoisted(() => ({ start: null }));

const mocks = vi.hoisted(() => ({
  fetchProjectIndex: vi.fn(),
  fetchProjectDetail: vi.fn(),
  slot: vi.fn(),
  destroy: vi.fn(),
}));

vi.mock('./project-pages.js', () => ({
  fetchProjectIndex: mocks.fetchProjectIndex,
  fetchProjectDetail: mocks.fetchProjectDetail,
  primaryProjectAction: project =>
    project?.productUrl ? { href: project.productUrl, label: 'Apri il progetto' } : null,
}));

vi.mock('/src/api/index.js', () => ({
  // The real page lifecycle, fresh for every test (see beforeEach): these tests check what it cleans up.
  startPage: name => lifecycle.start(name),
  fetchSite: vi.fn(async () => ({ ok: false, error: 'NOT_FOUND' })),
  fetchConfig: vi.fn(async () => ({ ok: false, error: 'NOT_FOUND' })),
  resolveSiteContent: () => ({ name: 'Davide Tarsi', bio: 'Sviluppatore software' }),
  siteConfig: { r2PublicUrl: '' },
  slot: mocks.slot,
  texts: {},
  slugFromPath: (pattern, pathname) => {
    if (pattern !== '/software/:slug') return null;
    const match = pathname.match(/^\/software\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/);
    return match?.[1] ?? null;
  },
}));

const project = {
  slug: 'packlog',
  title: 'PackLog',
  summary: 'Liste bagagli condivise.',
  cover: '/projects/packlog/cover.webp',
  technologies: ['Flutter'],
  bodyHtml: '<p>Case study</p>',
  productUrl: 'https://packlog.example',
};

function pagehide(persisted = false) {
  const event = new Event('pagehide');
  Object.defineProperty(event, 'persisted', { value: persisted });
  window.dispatchEvent(event);
}

async function load(entry) {
  await act(async () => {
    await import(entry);
  });
}

function deferred() {
  let resolve;
  const promise = new Promise(done => {
    resolve = done;
  });
  return { promise, resolve };
}

beforeEach(async () => {
  lifecycle.start = (await vi.importActual('/src/core/page.js')).createPageLifecycle();
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.resetModules();
  vi.clearAllMocks();
  document.body.innerHTML =
    '<header id="site-nav"></header><main id="software-root"></main><footer id="site-footer"></footer>';
  mocks.fetchProjectIndex.mockResolvedValue([]);
  mocks.fetchProjectDetail.mockResolvedValue(project);
  mocks.slot.mockResolvedValue({
    mount: (_root, { site }) => {
      _root.textContent = site.name;
      return { destroy: mocks.destroy };
    },
  });
  window.history.replaceState({}, '', '/software');
});

afterEach(async () => {
  await act(async () => pagehide(false));
  document.head.querySelector('meta[name="robots"]')?.remove();
  document.body.replaceChildren();
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

describe('Software page entrypoints', () => {
  it('renders the index and empty state while mounting template chrome', async () => {
    await load('./index-entry.jsx');
    expect(document.querySelector('#software-root h1')?.textContent).toBe('Progetti software');
    expect(document.querySelector('#software-root [role="status"]')).not.toBeNull();
    expect(mocks.slot.mock.calls.map(([name]) => name)).toEqual(['nav', 'footer']);
    expect(document.querySelector('#site-nav').textContent).toBe('Davide Tarsi');
  });

  it('renders fetched index projects in the ready state', async () => {
    mocks.fetchProjectIndex.mockResolvedValue([project]);
    await load('./index-entry.jsx');
    expect(document.querySelector('#software-root [data-project-card] h2')?.textContent).toBe('PackLog');
    expect(document.querySelector('#software-root [role="status"]')).toBeNull();
  });

  it('renders index loading before project data and chrome resolve, then replaces it', async () => {
    const projectRequest = deferred();
    const chromeRequest = deferred();
    mocks.fetchProjectIndex.mockReturnValue(projectRequest.promise);
    mocks.slot.mockReturnValue(chromeRequest.promise);

    let pendingImport;
    await act(async () => {
      pendingImport = import('./index-entry.jsx');
      await Promise.resolve();
    });
    expect(document.querySelector('#software-root [role="status"]')?.textContent).toMatch(
      /caricamento dei progetti/i,
    );
    expect(document.querySelector('#software-root [data-project-card]')).toBeNull();

    projectRequest.resolve([project]);
    chromeRequest.resolve({ mount: () => ({ destroy: mocks.destroy }) });
    await act(async () => {
      await pendingImport;
    });
    expect(document.querySelector('#software-root [data-project-card] h2')?.textContent).toBe('PackLog');
  });

  it('does not remount the index or leak chrome when its pending response arrives after disposal', async () => {
    const projectRequest = deferred();
    const chromeRequest = deferred();
    mocks.fetchProjectIndex.mockReturnValue(projectRequest.promise);
    mocks.slot.mockReturnValue(chromeRequest.promise);

    let pendingImport;
    await act(async () => {
      pendingImport = import('./index-entry.jsx');
      await Promise.resolve();
    });
    expect(document.querySelector('#software-root [role="status"]')).not.toBeNull();

    await act(async () => pagehide(false));
    expect(document.getElementById('software-root').childElementCount).toBe(0);
    projectRequest.resolve([project]);
    chromeRequest.resolve({ mount: () => ({ destroy: mocks.destroy }) });
    await act(async () => {
      await pendingImport;
    });

    expect(document.getElementById('software-root').childElementCount).toBe(0);
    expect(mocks.destroy).toHaveBeenCalledTimes(2);
  });

  it('keeps the shell operable if loading the index fails', async () => {
    mocks.fetchProjectIndex.mockRejectedValue(new Error('offline'));
    await load('./index-entry.jsx');
    expect(document.querySelector('#software-root [role="alert"]')).not.toBeNull();
    expect(mocks.slot).toHaveBeenCalledTimes(2);
  });

  it('loads a known detail slug and cleans React, listeners and chrome once on pagehide', async () => {
    window.history.replaceState({}, '', '/software/packlog');
    const removeListener = vi.spyOn(window, 'removeEventListener');
    await load('./project-entry.jsx');
    expect(mocks.fetchProjectDetail).toHaveBeenCalledWith('packlog');
    expect(document.querySelector('#software-root h1')?.textContent).toBe('PackLog');

    pagehide(true);
    expect(mocks.destroy).not.toHaveBeenCalled();
    await act(async () => pagehide(false));
    await act(async () => pagehide(false));

    expect(document.getElementById('software-root').childElementCount).toBe(0);
    expect(mocks.destroy).toHaveBeenCalledTimes(2);
    expect(removeListener.mock.calls.some(([type]) => type === 'pagehide')).toBe(true);
    removeListener.mockRestore();
  });

  it('renders detail loading before project data and chrome resolve, without stale actions', async () => {
    window.history.replaceState({}, '', '/software/packlog');
    const projectRequest = deferred();
    const chromeRequest = deferred();
    mocks.fetchProjectDetail.mockReturnValue(projectRequest.promise);
    mocks.slot.mockReturnValue(chromeRequest.promise);

    let pendingImport;
    await act(async () => {
      pendingImport = import('./project-entry.jsx');
      await Promise.resolve();
    });
    expect(document.querySelector('#software-root [role="status"] h1')?.textContent).toBe(
      'Caricamento del progetto',
    );
    expect(document.querySelector('#software-root a[href^="https://"]')).toBeNull();

    projectRequest.resolve(project);
    chromeRequest.resolve({ mount: () => ({ destroy: mocks.destroy }) });
    await act(async () => {
      await pendingImport;
    });
    expect(document.querySelector('#software-root h1')?.textContent).toBe('PackLog');
  });

  it('does not remount the detail or alter robots when its pending response arrives after disposal', async () => {
    window.history.replaceState({}, '', '/software/packlog');
    const projectRequest = deferred();
    const chromeRequest = deferred();
    mocks.fetchProjectDetail.mockReturnValue(projectRequest.promise);
    mocks.slot.mockReturnValue(chromeRequest.promise);

    let pendingImport;
    await act(async () => {
      pendingImport = import('./project-entry.jsx');
      await Promise.resolve();
    });
    expect(document.querySelector('#software-root [role="status"]')).not.toBeNull();

    await act(async () => pagehide(false));
    expect(document.getElementById('software-root').childElementCount).toBe(0);
    projectRequest.resolve(project);
    chromeRequest.resolve({ mount: () => ({ destroy: mocks.destroy }) });
    await act(async () => {
      await pendingImport;
    });

    expect(document.getElementById('software-root').childElementCount).toBe(0);
    expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
    expect(mocks.destroy).toHaveBeenCalledTimes(2);
  });

  it('marks an invalid or missing detail path noindex and shows not found', async () => {
    window.history.replaceState({}, '', '/software/packlog/extra');
    await load('./project-entry.jsx');
    expect(mocks.fetchProjectDetail).not.toHaveBeenCalled();
    expect(document.querySelector('#software-root [role="status"]')?.textContent).toMatch(
      /progetto non trovato/i,
    );
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex');
  });

  it('marks an HTTP 404 detail noindex', async () => {
    window.history.replaceState({}, '', '/software/packlog');
    mocks.fetchProjectDetail.mockRejectedValue(
      Object.assign(new Error('Software project unavailable'), { status: 404 }),
    );
    await load('./project-entry.jsx');
    expect(document.querySelector('#software-root [role="status"]')?.textContent).toMatch(
      /progetto non trovato/i,
    );
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex');
  });

  it('shows an error for a server failure without marking the page noindex', async () => {
    window.history.replaceState({}, '', '/software/packlog');
    mocks.fetchProjectDetail.mockRejectedValue(
      Object.assign(new Error('Software project unavailable'), { status: 503 }),
    );
    await load('./project-entry.jsx');
    expect(document.querySelector('#software-root [role="alert"]')?.textContent).toMatch(
      /temporaneamente non disponibile/i,
    );
    expect(document.querySelector('#software-root [role="status"]')).toBeNull();
    expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
  });

  it('shows an error for an offline detail without marking the page noindex', async () => {
    window.history.replaceState({}, '', '/software/packlog');
    mocks.fetchProjectDetail.mockRejectedValue(new Error('Software project unavailable'));
    await load('./project-entry.jsx');
    expect(document.querySelector('#software-root [role="alert"]')).not.toBeNull();
    expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
  });
});
