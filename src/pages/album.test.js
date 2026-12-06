import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { texts } from '../../config/texts.config.js';

const mocks = vi.hoisted(() => ({
  fetchSite: vi.fn(),
  fetchAlbums: vi.fn(),
  fetchManifest: vi.fn(),
  fetchConfig: vi.fn(),
  slot: vi.fn(),
  renderSkeletons: vi.fn(),
  renderGrid: vi.fn(),
  createLightbox: vi.fn(),
  mountAlbumGallery: vi.fn(),
  renderNav: vi.fn(),
  renderFooter: vi.fn(),
}));

vi.mock('../providers/data.js', () => mocks);
vi.mock('../shared/validateConfig.js', () => ({ validateSiteConfig: vi.fn() }));
vi.mock('../components/Nav.js', () => ({ renderNav: mocks.renderNav }));
vi.mock('../components/Footer.js', () => ({ renderFooter: mocks.renderFooter }));
vi.mock('../components/PhotoGrid.js', () => ({
  renderSkeletons: mocks.renderSkeletons,
  renderGrid: mocks.renderGrid,
}));
vi.mock('../components/Lightbox.js', () => ({ createLightbox: mocks.createLightbox }));
vi.mock('../components/AlbumGallery.js', () => ({ mountAlbumGallery: mocks.mountAlbumGallery }));
vi.mock('../../config/site.config.js', () => ({
  siteConfig: { r2PublicUrl: undefined },
}));
vi.mock('../../config/albums.config.js', () => ({
  albums: [
    {
      slug: 'album-name',
      title: 'Album Title',
      description: "Descrizione breve dell'album.",
      coverName: '',
    },
  ],
}));
vi.mock('../core/custom-slots.js', () => ({ slot: mocks.slot }));

describe('album bootstrap from the build seed', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
    window.history.replaceState({}, '', '/album-name');
    document.body.innerHTML = `
      <nav id="site-nav"></nav>
      <h1 id="album-title"></h1>
      <div id="photo-grid"></div>
      <footer id="site-footer"></footer>
    `;
    mocks.fetchSite.mockResolvedValue({
      ok: true,
      data: { name: 'Runtime', bio: '', hero: null, social: {} },
    });
    mocks.fetchAlbums.mockResolvedValue({ ok: false, error: 'NOT_FOUND' });
    mocks.fetchManifest.mockResolvedValue({ ok: false, error: 'NOT_FOUND' });
    mocks.fetchConfig.mockResolvedValue({
      ok: true,
      data: { r2PublicUrl: 'https://pub-test.r2.dev' },
    });
    mocks.slot.mockImplementation(async name => {
      const defaults = await import('../core/default-slots.js');
      return defaults[name];
    });
    mocks.createLightbox.mockReturnValue({ open: vi.fn(), close: vi.fn(), destroy: vi.fn() });
    mocks.mountAlbumGallery.mockResolvedValue({ destroy: vi.fn(), closeViewer: vi.fn() });
  });

  it('recognizes the seeded album and renders the empty-album state', async () => {
    await import('./album.js');

    expect(document.getElementById('album-title').textContent).toBe('Album Title');
    expect(document.querySelector('.photo-grid__error')).not.toBeNull();
    expect(document.querySelector('#photo-grid a[href="/"]')).toBeNull();
  });

  it('shows an explicit no-image state when the manifest exists but the public URL is absent', async () => {
    vi.stubEnv('VITE_R2_PUBLIC_URL', 'https://ci.example.invalid');
    mocks.fetchConfig.mockResolvedValue({ ok: false, error: 'NOT_FOUND' });
    mocks.fetchManifest.mockResolvedValue({
      ok: true,
      data: [{ name: 'photo.webp', width: 100, height: 100 }],
    });

    await import('./album.js');

    expect(document.querySelector('.photo-grid__error').textContent).toBe(texts.album.error.noImage);
    expect(document.querySelector('#photo-grid img')).toBeNull();
  });

  it('mounts the shared gallery and reports readiness with the resolved album data', async () => {
    const { on } = await import('../core/events.js');
    const ready = vi.fn();
    const off = on('page:ready', ready);
    const photo = { name: 'photo.webp', width: 100, height: 80 };
    mocks.fetchAlbums.mockResolvedValue({
      ok: true,
      data: [{ slug: 'album-name', title: 'Titolo Album', description: '', coverName: null }],
    });
    mocks.fetchManifest.mockResolvedValue({ ok: true, data: [photo] });

    await import('./album.js');

    expect(mocks.mountAlbumGallery).toHaveBeenCalledOnce();
    expect(mocks.mountAlbumGallery.mock.calls[0][1]).toEqual(
      expect.objectContaining({
        photos: [expect.objectContaining({ name: 'photo.webp' })],
        signal: expect.any(AbortSignal),
      }),
    );
    expect(ready).toHaveBeenCalledWith(
      expect.objectContaining({ page: 'album', album: expect.objectContaining({ slug: 'album-name' }) }),
    );
    off();
  });

  it('keeps chrome and reports a failed custom photo slot without rejecting the page entry', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.fetchAlbums.mockResolvedValue({
      ok: true,
      data: [{ slug: 'album-name', title: 'Album', description: '', coverName: null }],
    });
    mocks.fetchManifest.mockResolvedValue({
      ok: true,
      data: [{ name: 'photo.webp', width: 100, height: 80 }],
    });
    mocks.mountAlbumGallery.mockRejectedValue(new Error('custom grid failed'));

    await expect(import('./album.js')).resolves.toBeDefined();

    expect(document.querySelector('#site-nav')).not.toBeNull();
    expect(document.querySelector('.photo-grid__error')?.textContent).toBeTruthy();
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it('mounts chrome before the manifest resolves and waits before page readiness', async () => {
    let resolveManifest;
    mocks.fetchManifest.mockReturnValue(
      new Promise(resolve => {
        resolveManifest = resolve;
      }),
    );
    const { on } = await import('../core/events.js');
    const ready = vi.fn();
    const off = on('page:ready', ready);
    const loadingPage = import('./album.js');

    await vi.waitFor(() => expect(mocks.renderNav).toHaveBeenCalledOnce());
    expect(ready).not.toHaveBeenCalled();
    resolveManifest({ ok: false, error: 'NOT_FOUND' });
    await loadingPage;

    expect(ready).toHaveBeenCalledWith(
      expect.objectContaining({ page: 'album', album: expect.objectContaining({ slug: 'album-name' }) }),
    );
    off();
  });
});
