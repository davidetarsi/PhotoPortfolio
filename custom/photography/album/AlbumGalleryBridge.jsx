import { useEffect, useRef, useState } from 'react';
import { mountAlbumGallery, texts } from '/src/api/index.js';
import { personalTexts } from '../../texts.it.js';

export function AlbumGalleryBridge({ photos, onViewerChange, viewerRef, viewerActive = false }) {
  const gridRef = useRef(null);
  const gridShellRef = useRef(null);
  const viewerContainerRef = useRef(null);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    let handle = null;
    const currentViewer = { closeViewer: () => handle?.closeViewer?.() };
    const updateViewer = active => {
      const shell = gridShellRef.current;
      if (shell) {
        shell.inert = active;
        if (active) shell.setAttribute('aria-hidden', 'true');
        else shell.removeAttribute('aria-hidden');
      }
      onViewerChange?.(active);
    };
    if (viewerRef) viewerRef.current = currentViewer;
    setFailed(false);

    const mounting = mountAlbumGallery(gridRef.current, {
      photos,
      texts,
      signal: controller.signal,
      lightboxContainer: viewerContainerRef.current,
      onViewerChange: updateViewer,
    });
    Promise.resolve(mounting)
      .then(mounted => {
        handle = mounted;
        if (!active) {
          mounted?.destroy?.();
          return;
        }
        currentViewer.closeViewer = () => mounted?.closeViewer?.();
      })
      .catch(error => {
        if (active && error?.name !== 'AbortError') setFailed(true);
      });

    return () => {
      active = false;
      controller.abort();
      handle?.destroy?.();
      if (viewerRef?.current === currentViewer) viewerRef.current = null;
    };
  }, [photos, onViewerChange, viewerRef, attempt]);

  return (
    <div className="album-gallery-bridge">
      <div
        className="album-gallery-bridge__grid-shell"
        ref={gridShellRef}
        inert={viewerActive}
        aria-hidden={viewerActive || undefined}
      >
        <div className="photo-grid album-gallery-bridge__grid" ref={gridRef} />
      </div>
      <div className="album-gallery-bridge__viewer" ref={viewerContainerRef} />
      {failed && (
        <p className="album-gallery-bridge__error" role="alert">
          <span>{personalTexts.photography.album.galleryError}</span>
          <button type="button" data-retry onClick={() => setAttempt(value => value + 1)}>
            {personalTexts.common.retry}
          </button>
        </p>
      )}
    </div>
  );
}
