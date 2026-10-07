import { useCallback, useEffect, useRef, useState } from 'react';
import { PersonalDialog } from '../../ui/PersonalDialog.jsx';
import { AlbumGalleryBridge } from './AlbumGalleryBridge.jsx';
import { useAlbumContent } from './useAlbumContent.js';
import './album-overlay.css';

const statusCopy = {
  loading: 'Caricamento delle fotografie…',
  empty: 'Nessuna foto trovata in questo album.',
  not_found: 'Album non trovato.',
  error: 'Non è stato possibile caricare l’album. Controlla la connessione e riprova.',
  no_image_url: 'Le immagini non sono disponibili senza un URL pubblico R2.',
};

export function AlbumOverlay({
  slug,
  albumSource,
  r2PublicUrl,
  siteName,
  loadManifest,
  onClose,
  onNext,
  returnFocusTo,
  fallbackFocusRef,
}) {
  const content = useAlbumContent({ slug, albumSource, r2PublicUrl, loadManifest });
  const viewerRef = useRef(null);
  const [viewerActive, setViewerActive] = useState(false);
  const onViewerChange = useCallback(active => setViewerActive(active), []);
  const onEscape = useCallback(() => {
    if (viewerActive) viewerRef.current?.closeViewer?.();
    else onClose?.();
  }, [viewerActive, onClose]);
  const title = content.album?.title ?? (content.status === 'not_found' ? 'Album non trovato' : 'Album fotografico');
  useEffect(() => {
    const previousTitle = document.title;
    document.title = siteName ? `${title} — ${siteName}` : title;
    return () => { document.title = previousTitle; };
  }, [siteName, title]);

  return (
    <PersonalDialog id="photo-atlas-album" title={title} onClose={onClose} onEscape={onEscape}
      viewerActive={viewerActive} returnFocusTo={returnFocusTo} fallbackFocusRef={fallbackFocusRef}>
      <main className="album-overlay__content" data-dialog-initial-focus tabIndex={-1}>
        <div className="album-overlay__page-content" inert={viewerActive} aria-hidden={viewerActive || undefined}>
          {content.album?.description && <p className="album-overlay__description">{content.album.description}</p>}
          {content.status !== 'ready' && (
          <section className="album-overlay__status" role={content.status === 'loading' ? 'status' : 'group'}
            aria-label={statusCopy[content.status]}>
            <p>{statusCopy[content.status]}</p>
            {content.status === 'error' && <button type="button" data-retry onClick={content.retry}>Riprova</button>}
          </section>
          )}
          <nav className="album-overlay__actions" aria-label="Navigazione album">
            <a href={`/${slug}`} className="personal-action personal-action--secondary">Apri pagina album</a>
            {onNext && <button type="button" className="personal-action personal-action--secondary" onClick={onNext}>Album successivo →</button>}
          </nav>
        </div>
        {content.status === 'ready' && (
          <AlbumGalleryBridge photos={content.photos} onViewerChange={onViewerChange} viewerRef={viewerRef}
            viewerActive={viewerActive} />
        )}
      </main>
    </PersonalDialog>
  );
}
