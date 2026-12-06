import { useCallback, useEffect, useRef, useState } from 'react';
import { PersonalDialog } from '../../ui/PersonalDialog.jsx';
import { AlbumGalleryBridge } from './AlbumGalleryBridge.jsx';
import { useAlbumContent } from './useAlbumContent.js';
import './album-overlay.css';
import { personalTexts } from '../../texts.it.js';

const t = personalTexts.photography.album;
// Shapes of the placeholders while the photos load: a mix, like a real album.
const SKELETON_RATIOS = ['4 / 5', '3 / 2', '2 / 3', '4 / 3', '3 / 4', '16 / 9'];

export function AlbumOverlay({
  slug,
  albumSource,
  r2PublicUrl,
  loading = false,
  siteName,
  loadManifest,
  onClose,
  returnFocusTo,
  fallbackFocusRef,
}) {
  const content = useAlbumContent({ slug, albumSource, r2PublicUrl, loading, loadManifest });
  const viewerRef = useRef(null);
  const [viewerActive, setViewerActive] = useState(false);
  const onViewerChange = useCallback(active => setViewerActive(active), []);
  const onEscape = useCallback(() => {
    if (viewerActive) viewerRef.current?.closeViewer?.();
    else onClose?.();
  }, [viewerActive, onClose]);
  const title = content.album?.title ?? (content.status === 'not_found' ? t.notFoundTitle : t.titleFallback);
  useEffect(() => {
    const previousTitle = document.title;
    document.title = siteName ? `${title} — ${siteName}` : title;
    return () => {
      document.title = siteName || previousTitle;
    };
  }, [siteName, title]);

  return (
    <PersonalDialog
      id="photo-atlas-album"
      title={title}
      onClose={onClose}
      onEscape={onEscape}
      viewerActive={viewerActive}
      returnFocusTo={returnFocusTo}
      fallbackFocusRef={fallbackFocusRef}
      closeLabel={t.close}
      closeIcon="×"
    >
      <main className="album-overlay__content" data-dialog-initial-focus tabIndex={-1}>
        <div
          className="album-overlay__page-content"
          inert={viewerActive}
          aria-hidden={viewerActive || undefined}
        >
          {content.album?.description && (
            <p className="album-overlay__description">{content.album.description}</p>
          )}
          {content.status === 'loading' && (
            <>
              <p className="album-overlay__announce" role="status">
                {t.status.loading}
              </p>
              <div className="album-overlay__skeletons" aria-hidden="true">
                {SKELETON_RATIOS.map((ratio, index) => (
                  <div key={index} className="album-overlay__skeleton" style={{ aspectRatio: ratio }} />
                ))}
              </div>
            </>
          )}
          {content.status !== 'ready' && content.status !== 'loading' && (
            <section className="album-overlay__status" role="group" aria-label={t.status[content.status]}>
              <p>{t.status[content.status]}</p>
              {content.status === 'error' && (
                <button type="button" data-retry onClick={content.retry}>
                  {personalTexts.common.retry}
                </button>
              )}
            </section>
          )}
        </div>
        {content.status === 'ready' && (
          <AlbumGalleryBridge
            photos={content.photos}
            onViewerChange={onViewerChange}
            viewerRef={viewerRef}
            viewerActive={viewerActive}
          />
        )}
      </main>
    </PersonalDialog>
  );
}
