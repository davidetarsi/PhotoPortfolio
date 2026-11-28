import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StrictMode, act } from 'react';
import { createRoot } from 'react-dom/client';

const mocks = vi.hoisted(() => ({ mountAlbumGallery: vi.fn() }));
vi.mock('/src/api/index.js', async importOriginal => ({
  ...(await importOriginal()),
  mountAlbumGallery: mocks.mountAlbumGallery,
}));

import { AlbumGalleryBridge } from './AlbumGalleryBridge.jsx';

let host;
let root;
const photos = [{ name: 'one.webp', gridUrl: '/one.webp', fullUrl: '/one.webp' }];

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

describe('AlbumGalleryBridge', () => {
  it('aborta subito e distrugge un handle arrivato dopo l’unmount', async () => {
    let resolveMount;
    const handle = { destroy: vi.fn(), closeViewer: vi.fn() };
    mocks.mountAlbumGallery.mockReturnValue(
      new Promise(resolve => {
        resolveMount = resolve;
      }),
    );
    await act(async () => root.render(<AlbumGalleryBridge photos={photos} viewerRef={{ current: null }} />));
    await vi.waitFor(() => expect(resolveMount).toBeTypeOf('function'));
    const signal = mocks.mountAlbumGallery.mock.calls[0][1].signal;
    expect(mocks.mountAlbumGallery.mock.calls[0][1].texts).toEqual(expect.any(Object));
    expect(mocks.mountAlbumGallery.mock.calls[0][1].lightboxContainer).toBe(
      host.querySelector('.album-gallery-bridge__viewer'),
    );
    await act(async () => root.unmount());
    expect(signal.aborted).toBe(true);
    await act(async () => resolveMount(handle));
    expect(handle.destroy).toHaveBeenCalledOnce();
  });

  it('in StrictMode abortisce il primo effetto e conserva il mount corrente', async () => {
    mocks.mountAlbumGallery.mockResolvedValue({ destroy: vi.fn(), closeViewer: vi.fn() });
    await act(async () =>
      root.render(
        <StrictMode>
          <AlbumGalleryBridge photos={photos} viewerRef={{ current: null }} />
        </StrictMode>,
      ),
    );
    await vi.waitFor(() => expect(mocks.mountAlbumGallery).toHaveBeenCalledTimes(2));
    expect(mocks.mountAlbumGallery.mock.calls[0][1].signal.aborted).toBe(true);
    expect(mocks.mountAlbumGallery.mock.calls[1][1].signal.aborted).toBe(false);
  });

  it('rende inattiva e nascosta la griglia quando il viewer è aperto', async () => {
    mocks.mountAlbumGallery.mockResolvedValue({ destroy: vi.fn(), closeViewer: vi.fn() });
    await act(async () =>
      root.render(<AlbumGalleryBridge photos={photos} viewerRef={{ current: null }} viewerActive />),
    );
    const shell = host.querySelector('.album-gallery-bridge__grid-shell');
    expect(shell.hasAttribute('inert')).toBe(true);
    expect(shell.getAttribute('aria-hidden')).toBe('true');
  });

  it('mostra un errore reale e permette il retry del solo bridge', async () => {
    mocks.mountAlbumGallery
      .mockRejectedValueOnce(new Error('slot failed'))
      .mockResolvedValue({ destroy: vi.fn(), closeViewer: vi.fn() });
    await act(async () => root.render(<AlbumGalleryBridge photos={photos} viewerRef={{ current: null }} />));
    await vi.waitFor(() => expect(host.textContent).toMatch(/riprova/i));
    await act(async () => host.querySelector('button').click());
    await vi.waitFor(() => expect(mocks.mountAlbumGallery).toHaveBeenCalledTimes(2));
    await vi.waitFor(() => expect(host.textContent).not.toMatch(/riprova/i));
  });
});
