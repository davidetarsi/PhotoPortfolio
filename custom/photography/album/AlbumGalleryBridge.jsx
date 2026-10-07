import { useEffect, useRef, useState } from 'react';
import { mountAlbumGallery } from '/src/api/index.js';

export function AlbumGalleryBridge({ photos, onViewerChange, viewerRef, viewerActive = false }) {
  const gridRef = useRef(null);
  const viewerContainerRef = useRef(null);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    let handle = null;
    const currentViewer = { closeViewer: () => handle?.closeViewer?.() };
    if (viewerRef) viewerRef.current = currentViewer;
    setFailed(false);

    const mounting = mountAlbumGallery(gridRef.current, {
      photos,
      signal: controller.signal,
      lightboxContainer: viewerContainerRef.current,
      onViewerChange,
    });
    Promise.resolve(mounting).then(mounted => {
      handle = mounted;
      if (!active) {
        mounted?.destroy?.();
        return;
      }
      currentViewer.closeViewer = () => mounted?.closeViewer?.();
    }).catch(error => {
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
      <div className="album-gallery-bridge__grid-shell" inert={viewerActive} aria-hidden={viewerActive || undefined}>
        <div className="photo-grid album-gallery-bridge__grid" ref={gridRef} />
      </div>
      <div className="album-gallery-bridge__viewer" ref={viewerContainerRef} />
      {failed && (
        <p className="album-gallery-bridge__error" role="alert">
          <span>Non è stato possibile caricare le fotografie.</span>
          <button type="button" data-retry onClick={() => setAttempt(value => value + 1)}>Riprova</button>
        </p>
      )}
    </div>
  );
}
