import './photo-atlas.css';
import { useRef, useState } from 'react';
import { ActionLink } from '../ui/ActionLink.jsx';
import { EditorialPanel } from '../ui/EditorialPanel.jsx';
import { StatusMessage } from '../ui/StatusMessage.jsx';
import { AlbumPrint } from './AlbumPrint.jsx';
import { AtlasArtwork } from './AtlasArtwork.jsx';
import { CompassMenu } from './CompassMenu.jsx';
import { PersonalDialog } from '../ui/PersonalDialog.jsx';
import { personalLinks, normalizedPath } from '../navigation/personal-links.js';

function OpeningPhoto({ site }) {
  const [failedUrl, setFailedUrl] = useState(null);
  const visibleUrl = site.heroUrl && site.heroUrl !== failedUrl ? site.heroUrl : null;

  return (
    <figure className="photo-atlas__opening-photo">
      {visibleUrl ? (
        <img src={visibleUrl} alt={`Fotografia in evidenza dal portfolio di ${site.name}`} fetchPriority="high" onError={() => setFailedUrl(site.heroUrl)} />
      ) : (
        <span className="photo-atlas__hero-fallback">Fotografia in evidenza non disponibile</span>
      )}
    </figure>
  );
}

export function PhotoAtlas({ site, cards, albumsError, loading = false }) {
  const visibleCards = cards?.slice(0, 3) ?? [];
  const remainingCards = cards?.slice(3) ?? [];
  const [selectedSlug, setSelectedSlug] = useState(cards?.[0]?.slug ?? null);
  const [failedPreview, setFailedPreview] = useState(null);
  const [overlay, setOverlay] = useState(null);
  const compassRef = useRef(null);
  const selectedCard = cards?.find(card => card.slug === selectedSlug) ?? cards?.[0] ?? null;
  const selectedIndex = selectedCard ? cards.findIndex(card => card.slug === selectedCard.slug) : -1;
  const previewKey = selectedCard ? `${selectedCard.slug}:${selectedCard.coverUrl ?? ''}` : null;
  if (failedPreview !== null && failedPreview !== previewKey) {
    // Discard failure state from the previous asset before committing this render.
    setFailedPreview(null);
  }
  const previewFailed = failedPreview === previewKey;
  const previewUrl = selectedCard?.coverUrl && !previewFailed ? selectedCard.coverUrl : null;

  return (
    <div className="photo-atlas personal-theme" data-personal-theme="photography">
      <section className="photo-atlas__chart" aria-labelledby="photo-atlas-title">
        <AtlasArtwork />

        <div className="photo-atlas__intro">
          <div className="photo-atlas__chart-heading">
            <p className="photo-atlas__eyebrow">Atlante fotografico · Carta n. 01</p>
            <h1 id="photo-atlas-title"><a className="photo-atlas__brand" href="/">{site.name}</a></h1>
            <p className="photo-atlas__bio">{site.bio}</p>
          </div>

          {site.heroUrl && <OpeningPhoto key={site.heroUrl} site={site} />}
        </div>

        <nav aria-label="Serie fotografiche sulla carta" className="photo-atlas__routes">
          {visibleCards.map(card => <AlbumPrint key={`${card.slug}:${card.coverUrl ?? ''}`} card={card} selected={selectedCard?.slug === card.slug} onSelect={() => setSelectedSlug(card.slug)} />)}
        </nav>
        <div className="photo-atlas__chart-decoration-space photo-atlas__compass-controls">
          <CompassMenu buttonRef={compassRef} expanded={overlay?.type === 'menu'}
            onOpen={event => setOverlay({ type: 'menu', returnFocusTo: event.currentTarget })} />
        </div>
      </section>

      {overlay?.type === 'menu' && (
        <PersonalDialog id="photo-atlas-menu" title="Menu" onClose={() => setOverlay(null)}
          returnFocusTo={overlay.returnFocusTo} fallbackFocusRef={compassRef}>
          <nav aria-label="Navigazione principale" className="photo-atlas__menu-links">
            {personalLinks.map(link => (
              <a key={link.href} href={link.href} aria-current={link.matches(normalizedPath(window.location.pathname)) ? 'page' : undefined}>
                {link.label}
              </a>
            ))}
          </nav>
        </PersonalDialog>
      )}

      {selectedCard && (
        <EditorialPanel
          className={`photo-atlas__panel${previewUrl ? '' : ' photo-atlas__panel--without-image'}`}
          id="photo-atlas-series-panel"
          labelledBy="photo-atlas-series-title"
        >
          {previewUrl && (
            <img className="photo-atlas__panel-image" src={previewUrl} alt={`Anteprima della serie ${selectedCard.title}`} onError={() => setFailedPreview(previewKey)} />
          )}
          <div className="photo-atlas__panel-copy">
            <p className="photo-atlas__panel-eyebrow">Giornale di bordo · Serie {String(selectedIndex + 1).padStart(2, '0')}</p>
            <h2 id="photo-atlas-series-title">{selectedCard.title}</h2>
            <p className="photo-atlas__panel-description">
              {selectedCard.description || "Apri l'album per vedere le fotografie della serie."}
            </p>
            {!previewUrl && <p className="photo-atlas__preview-fallback">Copertina non disponibile</p>}
            <div className="photo-atlas__panel-actions">
              <ActionLink className="photo-atlas__panel-cta" variant="primary" href={`/${selectedCard.slug}`}>Apri l'album</ActionLink>
              {cards.length > 1 && (
                <button className="photo-atlas__next personal-action personal-action--secondary" type="button"
                  onClick={() => setSelectedSlug(cards[(selectedIndex + 1) % cards.length].slug)}>
                  Prossima serie →
                </button>
              )}
            </div>
          </div>
          <span className="photo-atlas__logbook-stamp" aria-hidden="true">{String(selectedIndex + 1).padStart(2, '0')}</span>
        </EditorialPanel>
      )}

      {loading ? (
        <StatusMessage className="photo-atlas__message" role="status" title="Caricamento delle serie fotografiche">
          <p>Sto caricando il portfolio fotografico.</p>
        </StatusMessage>
      ) : cards === null ? (
        <StatusMessage className="photo-atlas__message" title="Serie temporaneamente non disponibili">
          <p>Impossibile caricare le serie fotografiche. {albumsError === 'NETWORK' ? 'Controlla la connessione e riprova.' : 'Riprova tra qualche minuto.'}</p>
          <ActionLink className="photo-atlas__message-action" variant="text" href="/fotografia">Riprova</ActionLink>
        </StatusMessage>
      ) : cards.length === 0 ? (
        <StatusMessage className="photo-atlas__message" role={null} title="Nessuna serie disponibile">
          <p>Le serie fotografiche non sono ancora disponibili.</p>
          <ActionLink className="photo-atlas__message-action" variant="text" href="/">Torna alla home</ActionLink>
        </StatusMessage>
      ) : remainingCards.length > 0 ? (
        <section className="photo-atlas__more" aria-label="Altre serie fotografiche">
          <h2>Altre serie</h2>
          <ul>{remainingCards.map(card => <li key={card.slug}><AlbumPrint key={`${card.slug}:${card.coverUrl ?? ''}`} card={card} selected={selectedCard?.slug === card.slug} onSelect={() => setSelectedSlug(card.slug)} /></li>)}</ul>
        </section>
      ) : null}
    </div>
  );
}
