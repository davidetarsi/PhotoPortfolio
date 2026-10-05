import { useState } from 'react';
import { ActionLink } from '../ui/ActionLink.jsx';

export function AlbumPrint({ card, selected, onSelect }) {
  const [failedUrl, setFailedUrl] = useState(null);
  const visibleUrl = card.coverUrl && card.coverUrl !== failedUrl ? card.coverUrl : null;

  return (
    <article className="photo-atlas__marker photo-atlas__card">
      <button
        className="personal-selection photo-atlas__select"
        type="button"
        aria-haspopup="dialog"
        aria-expanded={selected}
        aria-controls={selected ? 'photo-atlas-series-panel' : undefined}
        onClick={onSelect}
      >
        {visibleUrl ? (
          <img
            className="photo-atlas__cover"
            src={visibleUrl}
            alt={`Copertina della serie ${card.title}${card.description ? `: ${card.description}` : ''}`}
            loading="lazy"
            onError={() => setFailedUrl(card.coverUrl)}
          />
        ) : (
          <span className="photo-atlas__cover-fallback">Copertina non disponibile</span>
        )}
        <span className="photo-atlas__album-title">{card.title}</span>
        {card.description && <span className="photo-atlas__album-description">{card.description}</span>}
      </button>
      <ActionLink className="photo-atlas__album" variant="text" href={`/${card.slug}`} aria-label={`Apri album ${card.title}`}>
        Apri album →
      </ActionLink>
    </article>
  );
}
