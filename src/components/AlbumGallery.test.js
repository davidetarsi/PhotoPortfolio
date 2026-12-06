import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ slot: vi.fn(), emit: vi.fn() }));
vi.mock('../core/custom-slots.js', () => ({ slot: mocks.slot }));
vi.mock('../core/events.js', () => ({ emit: mocks.emit }));
// Hearts off, whatever this site's config says: one test below passes them explicitly.
vi.mock('../../config/site.config.js', async importOriginal => {
  const actual = await importOriginal();
  return { siteConfig: { ...actual.siteConfig, hearts: false } };
});

import { mountAlbumGallery } from './AlbumGallery.js';

const photos = [{ name: 'demo.webp', gridUrl: '/grid.webp', fullUrl: '/full.webp' }];

describe('mountAlbumGallery', () => {
  let container;
  let viewerContainer;
  let viewer;
  let viewerOptions;
  let grid;
  let gridContext;

  beforeEach(() => {
    vi.clearAllMocks();
    container = document.createElement('div');
    viewerContainer = document.createElement('div');
    viewer = { open: vi.fn(), close: vi.fn(), destroy: vi.fn() };
    viewerOptions = null;
    grid = { destroy: vi.fn() };
    gridContext = null;
    mocks.slot.mockImplementation(async name =>
      name === 'lightbox'
        ? {
            create: vi.fn((_, options) => {
              viewerOptions = options;
              return viewer;
            }),
          }
        : {
            mount: vi.fn((_, context) => {
              gridContext = context;
              return grid;
            }),
          },
    );
  });

  afterEach(() => {
    container.remove();
    viewerContainer.remove();
  });

  it('monta e smonta griglia e visualizzatore condividendo eventi foto una volta', async () => {
    const onViewerChange = vi.fn();
    const handle = await mountAlbumGallery(container, {
      photos,
      texts: {},
      lightboxContainer: viewerContainer,
      onViewerChange,
    });

    gridContext.onPhotoClick(0, document.createElement('figure'));
    expect(viewer.open).toHaveBeenCalledOnce();
    expect(onViewerChange).toHaveBeenCalledWith(true);
    expect(mocks.emit).toHaveBeenCalledWith('photo:open', { index: 0, photo: photos[0] });

    handle.closeViewer();
    viewerOptions.onClose(0);
    expect(onViewerChange).toHaveBeenLastCalledWith(false);
    expect(mocks.emit).toHaveBeenCalledWith('photo:close', { index: 0, photo: photos[0] });
    handle.destroy();
    handle.destroy();
    expect(grid.destroy).toHaveBeenCalledOnce();
    expect(viewer.destroy).toHaveBeenCalledOnce();
  });

  it('rifiuta un mount abortito mentre attende il registro senza montare slot', async () => {
    let resolveLightbox;
    mocks.slot.mockReturnValueOnce(
      new Promise(resolve => {
        resolveLightbox = resolve;
      }),
    );
    const controller = new AbortController();
    const mounting = mountAlbumGallery(container, { photos, signal: controller.signal });
    controller.abort();
    resolveLightbox({ create: vi.fn(() => viewer) });

    await expect(mounting).rejects.toMatchObject({ name: 'AbortError' });
    expect(viewer.destroy).not.toHaveBeenCalled();
    expect(mocks.emit).not.toHaveBeenCalled();
  });

  it('distrugge viewer parziale quando abort avviene durante la risoluzione della griglia', async () => {
    let resolveGrid;
    mocks.slot.mockImplementation(name =>
      name === 'lightbox'
        ? Promise.resolve({
            create: vi.fn((_, options) => {
              viewerOptions = options;
              return viewer;
            }),
          })
        : new Promise(resolve => {
            resolveGrid = resolve;
          }),
    );
    const controller = new AbortController();
    const mounting = mountAlbumGallery(container, { photos, signal: controller.signal });
    await vi.waitFor(() => expect(resolveGrid).toBeTypeOf('function'));
    controller.abort();
    resolveGrid({ mount: vi.fn(() => grid) });

    await expect(mounting).rejects.toMatchObject({ name: 'AbortError' });
    expect(viewer.destroy).toHaveBeenCalledOnce();
    expect(grid.destroy).not.toHaveBeenCalled();
  });

  it('ignora indici foto fuori intervallo e non apre un viewer vuoto', async () => {
    const handle = await mountAlbumGallery(container, { photos: [] });
    gridContext.onPhotoClick(0, document.createElement('figure'));
    expect(viewer.open).not.toHaveBeenCalled();
    handle.destroy();
  });

  it('passes the hearts to the viewer', async () => {
    const hearts = { isLiked: vi.fn(), toggle: vi.fn() };
    await mountAlbumGallery(container, { photos, texts: {}, hearts });
    expect(viewerOptions.hearts).toBe(hearts);
  });

  it('gives the grid the same hearts as the viewer, so both show the same heart', async () => {
    const hearts = { isLiked: vi.fn(), toggle: vi.fn() };
    await mountAlbumGallery(container, { photos, texts: {}, hearts });
    expect(gridContext.hearts).toBe(hearts);
  });

  it('gives the viewer no hearts while the site has them off', async () => {
    await mountAlbumGallery(container, { photos, texts: {} });
    expect(viewerOptions.hearts).toBeNull();
  });
});
