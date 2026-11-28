import { useState } from 'react';
import { personalTexts } from '../texts.it.js';

const t = personalTexts.photography.print;

export function AlbumPrint({ card, probe = false, style, selected = false, onSelect, dialogId = 'photo-atlas-album' }) {
  const [failedUrl, setFailedUrl] = useState(null);
  const visibleUrl = card.coverUrl && card.coverUrl !== failedUrl ? card.coverUrl : null;

  return (
    <article className="photo-atlas__marker photo-atlas__card" data-layout-probe={probe ? card.slug : undefined}
      data-atlas-print={probe ? undefined : card.slug} style={style}>
      <a className="photo-atlas__print-link" href={`/${card.slug}`} aria-label={t.openLabel(card.title)}
        aria-haspopup={onSelect ? 'dialog' : undefined} aria-controls={onSelect ? dialogId : undefined}
        aria-expanded={onSelect ? selected : undefined}
        onClick={onSelect ? event => onSelect(card.slug, event) : undefined}>
        {visibleUrl ? (
          <img
            className="photo-atlas__cover"
            src={visibleUrl}
            alt={t.coverAlt(card.title, card.description)}
            loading="lazy"
            onError={() => setFailedUrl(card.coverUrl)}
          />
        ) : (
          <span className="photo-atlas__cover-fallback">{t.coverMissing}</span>
        )}
        <span className="photo-atlas__album-title">{card.title}</span>
        {card.description && <span className="photo-atlas__album-description">{card.description}</span>}
        <span className="photo-atlas__album-cta">{t.cta}</span>
      </a>
    </article>
  );
}
