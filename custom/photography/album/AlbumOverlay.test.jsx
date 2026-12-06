import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

const mocks = vi.hoisted(() => ({ useAlbumContent: vi.fn(), bridgeProps: null }));
vi.mock('./useAlbumContent.js', () => ({ useAlbumContent: mocks.useAlbumContent }));
vi.mock('./AlbumGalleryBridge.jsx', () => ({
  AlbumGalleryBridge: props => {
    mocks.bridgeProps = props;
    return <div data-gallery-bridge />;
  },
}));

import { AlbumOverlay } from './AlbumOverlay.jsx';

let host;
let root;
let close;
let showModal;
let closeDialog;
let originalScrollTo;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  showModal = HTMLDialogElement.prototype.showModal;
  closeDialog = HTMLDialogElement.prototype.close;
  originalScrollTo = window.scrollTo;
  window.scrollTo = vi.fn();
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute('open');
  };
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  close = vi.fn();
  mocks.bridgeProps = null;
  mocks.useAlbumContent.mockReturnValue({
    status: 'ready',
    album: { slug: 'qa-a', title: 'Album A', description: '<img>' },
    photos: [{ name: 'one.webp' }],
    retry: vi.fn(),
  });
});

afterEach(async () => {
  await act(async () => root.unmount());
  HTMLDialogElement.prototype.showModal = showModal;
  HTMLDialogElement.prototype.close = closeDialog;
  window.scrollTo = originalScrollTo;
  host.remove();
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

function render() {
  return act(async () =>
    root.render(
      <AlbumOverlay
        slug="qa-a"
        albumSource={{ ok: true, data: [] }}
        r2PublicUrl="https://images.example.test"
        siteName="Davide Tarsi"
        onClose={close}
      />,
    ),
  );
}

describe('AlbumOverlay', () => {
  it('mantiene un unico dialogo, testo non HTML e chiude prima il viewer con Escape', async () => {
    await render();
    const dialog = document.querySelector('dialog#photo-atlas-album');
    const viewer = vi.fn();
    mocks.bridgeProps.viewerRef.current = { closeViewer: viewer };
    await act(async () => mocks.bridgeProps.onViewerChange(true));
    expect(document.querySelectorAll('dialog[open]')).toHaveLength(1);
    expect(dialog.querySelector('.personal-dialog__header').hasAttribute('inert')).toBe(true);
    expect(dialog.dataset.viewerActive).toBe('true');
    expect(mocks.bridgeProps.viewerActive).toBe(true);
    expect(dialog.querySelector('.album-overlay__page-content').hasAttribute('inert')).toBe(true);
    expect(dialog.querySelector('img')).toBeNull();
    expect(dialog.querySelector('[data-gallery-bridge]')).not.toBeNull();

    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(viewer).toHaveBeenCalledOnce();
    expect(close).not.toHaveBeenCalled();
    await act(async () => mocks.bridgeProps.onViewerChange(false));
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(close).toHaveBeenCalledOnce();
  });

  it.each(['loading', 'empty', 'not_found', 'error', 'no_image_url'])(
    'mantiene chiusura e link canonico nello stato %s',
    async status => {
      mocks.useAlbumContent.mockReturnValue({
        status,
        album: { slug: 'qa-a', title: 'Album A', description: '' },
        photos: [],
        error: 'network',
        retry: vi.fn(),
      });
      await render();
      const dialog = document.querySelector('dialog#photo-atlas-album');
      expect(dialog.querySelector('[data-dialog-close]')?.getAttribute('aria-label')).toBe('Chiudi album');
      expect(dialog.querySelector('[data-dialog-close] [aria-hidden="true"]')?.textContent).toBe('×');
      expect(dialog.querySelector('.album-overlay__actions')).toBeNull();
      if (status === 'error') expect(dialog.querySelector('button[data-retry]')).not.toBeNull();
    },
  );

  it('mostra una sola azione di chiusura e preserva il titolo della pagina al teardown', async () => {
    document.title = 'Album — Davide Tarsi';
    await render();
    expect(document.querySelectorAll('#photo-atlas-album [data-dialog-close]')).toHaveLength(1);
    expect(document.querySelector('#photo-atlas-album [data-dialog-close]').getAttribute('aria-label')).toBe(
      'Chiudi album',
    );
    expect(document.querySelector('#photo-atlas-album a[href="/qa-a"]')).toBeNull();
    expect(document.querySelector('#photo-atlas-album button:not([data-dialog-close])')).toBeNull();
    await act(async () => root.unmount());
    expect(document.title).toBe('Davide Tarsi');
    root = createRoot(host);
  });

  it('opens on the album at once: its title and photo-shaped placeholders while the photos load', async () => {
    mocks.useAlbumContent.mockReturnValue({
      status: 'loading',
      album: { slug: 'qa-a', title: 'Album A', description: 'Neve' },
      photos: [],
      retry: vi.fn(),
    });
    await render();
    const dialog = document.querySelector('dialog#photo-atlas-album');
    expect(dialog.querySelector('h2, h1')?.textContent).toContain('Album A');
    expect(dialog.querySelectorAll('.album-overlay__skeleton').length).toBeGreaterThan(0);
    expect(dialog.querySelector('.album-overlay__skeletons').getAttribute('aria-hidden')).toBe('true');
    // The words stay for screen readers only, without a visible loading page.
    const status = dialog.querySelector('[role="status"]');
    expect(status.textContent).toBe('Caricamento delle fotografie…');
    expect(status.classList.contains('album-overlay__announce')).toBe(true);
  });
});
