import { useState } from 'react';
import { ActionLink } from '../ui/ActionLink.jsx';
import { EditorialPanel } from '../ui/EditorialPanel.jsx';

export function AlbumSheet({ card, index, count, onNext }) {
  const [failedPreview, setFailedPreview] = useState(null);
  const previewKey = `${card.slug}:${card.coverUrl ?? ''}`;
  if (failedPreview !== null && failedPreview !== previewKey) setFailedPreview(null);
  const previewUrl = card.coverUrl && failedPreview !== previewKey ? card.coverUrl : null;

  return (
    <EditorialPanel
      className={`photo-atlas__panel${previewUrl ? '' : ' photo-atlas__panel--without-image'}`}
      id="photo-atlas-series-panel"
      labelledBy="photo-atlas-series-title"
    >
      {previewUrl && (
        <img className="photo-atlas__panel-image" src={previewUrl} alt={`Anteprima della serie ${card.title}`}
          onError={() => setFailedPreview(previewKey)} />
      )}
      <div className="photo-atlas__panel-copy">
        <p className="photo-atlas__panel-eyebrow">Giornale di bordo · Serie {String(index + 1).padStart(2, '0')}</p>
        <h2 id="photo-atlas-series-title">{card.title}</h2>
        <p className="photo-atlas__panel-description">
          {card.description || "Apri l'album per vedere le fotografie della serie."}
        </p>
        {!previewUrl && <p className="photo-atlas__preview-fallback">Copertina non disponibile</p>}
        <div className="photo-atlas__panel-actions">
          <ActionLink className="photo-atlas__panel-cta" variant="primary" href={`/${card.slug}`}>Apri l'album</ActionLink>
          {count > 1 && (
            <button className="photo-atlas__next personal-action personal-action--secondary" type="button" onClick={onNext}>
              Prossima serie →
            </button>
          )}
        </div>
      </div>
      <span className="photo-atlas__logbook-stamp" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
    </EditorialPanel>
  );
}
