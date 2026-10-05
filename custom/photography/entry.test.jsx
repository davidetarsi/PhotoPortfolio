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
  siteConfig: { r2PublicUrl: 'https://photos.example.test' },
  texts: {},
}));

const pagehide = persisted => {
  const event = new Event('pagehide');
  Object.defineProperty(event, 'persisted', { value: persisted });
  window.dispatchEvent(event);
};

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.resetModules();
  vi.clearAllMocks();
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
  document.body.replaceChildren();
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

describe('photography entry', () => {
  it('announces loading while the photography APIs are pending', async () => {
    let resolveSite;
    api.fetchSite.mockReturnValue(new Promise(resolve => { resolveSite = resolve; }));
    let boot;
    await act(async () => { boot = import('./entry.jsx'); });
    let initialText = '';
    try {
      await vi.waitFor(() => {
        initialText = document.body.textContent;
        expect(initialText).toMatch(/caricamento/i);
      }, { timeout: 1000 });
    } finally {
      resolveSite({ ok: false, error: 'NOT_FOUND' });
      await boot;
    }
    expect(initialText).toMatch(/caricamento/i);
  });

  it('mounts album and template chrome, then cleans up on a real leave', async () => {
    await act(async () => { await import('./entry.jsx'); });
    expect(document.querySelector('#photo-atlas-series-title')?.textContent).toBe('Sport');
    await act(async () => document.querySelectorAll('.photo-atlas__select')[1].click());
    expect(document.querySelector('.photo-atlas__panel-cta')?.getAttribute('href')).toBe('/around-the-world');
    expect(document.querySelector('a.photo-atlas__album[href="/sport"]')).not.toBeNull();
    expect(api.slot.mock.calls.map(call => call[0])).toEqual(['nav', 'footer']);
    pagehide(true);
    expect(api.destroy).not.toHaveBeenCalled();
    await act(async () => pagehide(false));
    expect(document.getElementById('photography-root').childElementCount).toBe(0);
    expect(api.destroy).toHaveBeenCalledTimes(2);
  });

  it('keeps identity and chrome when album data is unavailable', async () => {
    api.fetchAlbums.mockResolvedValue({ ok: false, error: 'NETWORK' });
    await act(async () => { await import('./entry.jsx'); });
    expect(document.body.textContent).toContain('Davide Tarsi');
    expect(document.body.textContent).toContain('Impossibile caricare le serie fotografiche.');
    expect(api.slot).toHaveBeenCalledTimes(2);
  });
});
