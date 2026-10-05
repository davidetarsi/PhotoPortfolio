import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';

const api = vi.hoisted(() => ({
  fetchSite: vi.fn(), fetchAlbums: vi.fn(), fetchConfig: vi.fn(),
  slot: vi.fn(), destroy: vi.fn(),
}));

vi.mock('/src/api/index.js', () => ({
  fetchSite: api.fetchSite,
  fetchAlbums: api.fetchAlbums,
  fetchConfig: api.fetchConfig,
  slot: api.slot,
  resolveSiteContent: () => ({ name: 'Davide Tarsi', bio: 'Fotografo', heroUrl: '/hero.webp' }),
  resolveAlbums: (result, fallback) => result.ok ? result.data : result.error === 'NOT_FOUND' ? fallback : null,
  albumsToCards: albums => albums.map(a => ({ slug: a.slug, title: a.title, description: a.description, coverUrl: null })),
  siteConfig: { name: 'Davide Tarsi', bio: 'Fotografo', heroUrl: null, r2PublicUrl: 'https://photos.example.test' },
  texts: {},
}));

const pagehide = persisted => {
  const event = new Event('pagehide');
  Object.defineProperty(event, 'persisted', { value: persisted });
  window.dispatchEvent(event);
};

let originalShowModal;
let originalClose;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.resetModules();
  vi.clearAllMocks();
  originalShowModal = HTMLDialogElement.prototype.showModal;
  originalClose = HTMLDialogElement.prototype.close;
  HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function close() { this.removeAttribute('open'); };
  document.body.innerHTML = '<header id="site-nav"></header><main id="photography-root"></main><footer id="site-footer"></footer>';
  api.fetchSite.mockResolvedValue({ ok: false, error: 'NOT_FOUND' });
  api.fetchAlbums.mockResolvedValue({ ok: true, data: [
    { slug: 'sport', title: 'Sport', description: '' },
    { slug: 'around-the-world', title: 'Around the world', description: 'Viaggio' },
  ] });
  api.fetchConfig.mockResolvedValue({ ok: false, error: 'NOT_FOUND' });
  api.slot.mockResolvedValue({ mount: () => ({ destroy: api.destroy }) });
});

afterEach(async () => {
  await act(async () => pagehide(false));
  HTMLDialogElement.prototype.showModal = originalShowModal;
  HTMLDialogElement.prototype.close = originalClose;
  document.body.replaceChildren();
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

describe('photography entry', () => {
  it('keeps the menu and identity available while the photography APIs are pending', async () => {
    let resolveSite;
    api.fetchSite.mockReturnValue(new Promise(resolve => { resolveSite = resolve; }));
    const boot = import('./entry.jsx');
    let initialText = '';
    try {
      await vi.waitFor(() => {
        initialText = document.body.textContent;
        expect(initialText).toMatch(/caricamento/i);
        expect(document.querySelector('[data-compass-menu]')?.textContent).toContain('Menu');
        expect(document.querySelector('.photo-atlas__brand')?.textContent).toBe('Davide Tarsi');
      }, { timeout: 1000 });
    } finally {
      resolveSite({ ok: false, error: 'NOT_FOUND' });
      await act(async () => { await boot; });
    }
    expect(initialText).toMatch(/caricamento/i);
  });

  it('mounts the same atlas and footer chrome, then cleans up on a real leave', async () => {
    await act(async () => { await import('./entry.jsx'); });
    expect(document.querySelector('#photo-atlas-series-title')).toBeNull();
    await act(async () => document.querySelectorAll('.photo-atlas__select')[1].click());
    expect(document.querySelector('#photo-atlas-series-title')?.textContent).toBe('Around the world');
    expect(document.querySelector('.photo-atlas__panel-cta')?.getAttribute('href')).toBe('/around-the-world');
    expect(document.querySelector('a.photo-atlas__album[href="/sport"]')).not.toBeNull();
    expect(api.slot.mock.calls.map(call => call[0])).toEqual(['footer']);
    pagehide(true);
    expect(api.destroy).not.toHaveBeenCalled();
    await act(async () => pagehide(false));
    expect(document.getElementById('photography-root').childElementCount).toBe(0);
    expect(api.destroy).toHaveBeenCalledTimes(1);
  });

  it('keeps menu and identity when a photography API rejects', async () => {
    api.fetchAlbums.mockRejectedValue(new Error('offline'));
    await act(async () => { await import('./entry.jsx'); });
    expect(document.querySelector('[data-compass-menu]')?.textContent).toContain('Menu');
    expect(document.querySelector('.photo-atlas__brand')?.textContent).toBe('Davide Tarsi');
    expect(document.body.textContent).toContain('Impossibile caricare le serie fotografiche.');
  });

  it('keeps identity and chrome when album data is unavailable', async () => {
    api.fetchAlbums.mockResolvedValue({ ok: false, error: 'NETWORK' });
    await act(async () => { await import('./entry.jsx'); });
    expect(document.body.textContent).toContain('Davide Tarsi');
    expect(document.body.textContent).toContain('Impossibile caricare le serie fotografiche.');
    expect(api.slot).toHaveBeenCalledTimes(1);
  });
});
