import { emit } from '../core/events.js';
import { siteConfig } from '../../config/site.config.js';
import { createHeartsClient } from './hearts.js';

function abortError() {
  return new DOMException('Album gallery mount aborted', 'AbortError');
}

/**
 * Mount the existing photo-grid and lightbox slots as one disposable gallery.
 * hearts defaults to the visitor's hearts when siteConfig.hearts is on, otherwise none.
 */
export async function mountAlbumGallery(
  container,
  {
    photos = [],
    texts,
    signal,
    lightboxContainer = document.body,
    onViewerChange,
    onPhotoOpen,
    onPhotoClose,
    hearts = siteConfig.hearts ? createHeartsClient() : null,
  } = {},
) {
  let gridHandle;
  let viewer;
  let disposed = false;
  let viewerOpen = false;

  const destroy = () => {
    if (disposed) return;
    disposed = true;
    signal?.removeEventListener('abort', onAbort);
    try {
      gridHandle?.destroy?.();
    } finally {
      viewer?.destroy?.();
    }
  };
  const onAbort = () => destroy();
  const assertActive = () => {
    if (signal?.aborted || disposed) {
      destroy();
      throw abortError();
    }
  };
  const closeViewer = () => viewer?.close?.();

  if (signal?.aborted) throw abortError();
  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    // Keep the registry dynamic: API consumers can import this adapter without
    // introducing a static cycle through custom-slots.js and default-slots.js.
    const { slot } = await import('../core/custom-slots.js');
    assertActive();
    const lightboxSlot = await slot('lightbox');
    assertActive();
    viewer = lightboxSlot.create(photos, {
      container: lightboxContainer,
      hearts,
      onClose(index) {
        if (disposed || !viewerOpen) return;
        viewerOpen = false;
        onViewerChange?.(false);
        const detail = { index, photo: photos[index] };
        emit('photo:close', detail);
        onPhotoClose?.(index, photos[index]);
      },
    });
    assertActive();

    const gridSlot = await slot('photoGrid');
    assertActive();

    const mountedGrid = await gridSlot.mount(container, {
      photos,
      texts,
      hearts,
      onPhotoClick(index, triggerEl) {
        if (disposed || !Number.isInteger(index) || index < 0 || index >= photos.length) return;
        viewer.open(index, triggerEl);
        viewerOpen = true;
        onViewerChange?.(true);
        const detail = { index, photo: photos[index] };
        emit('photo:open', detail);
        onPhotoOpen?.(index, photos[index]);
      },
    });
    if (disposed || signal?.aborted) {
      mountedGrid?.destroy?.();
      throw abortError();
    }
    gridHandle = mountedGrid;
    assertActive();
    return { destroy, closeViewer };
  } catch (error) {
    destroy();
    if (signal?.aborted || error?.name === 'AbortError') throw abortError();
    throw error;
  }
}
