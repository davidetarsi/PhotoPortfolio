import './photo-atlas.css';
import { useRef, useState } from 'react';
import { ActionLink } from '../ui/ActionLink.jsx';
import { StatusMessage } from '../ui/StatusMessage.jsx';
import { AlbumSheet } from './AlbumSheet.jsx';
import { AlbumPrint } from './AlbumPrint.jsx';
import { AtlasArtwork } from './AtlasArtwork.jsx';
import { CompassMenu } from './CompassMenu.jsx';
import { PersonalDialog } from '../ui/PersonalDialog.jsx';
import { personalLinks, normalizedPath } from '../navigation/personal-links.js';
import { SeriesList } from './SeriesList.jsx';

export function PhotoAtlas({ site, cards, albumsError, loading = false }) {
  const availableCards = loading || cards === null || albumsError ? [] : cards ?? [];
  const visibleCards = availableCards.slice(0, 3);
  const [overlay, setOverlay] = useState(null);
  const compassRef = useRef(null);
  const selectedCard = overlay?.type === 'album'
    ? availableCards.find(card => card.slug === overlay.slug) ?? null
    : null;
  const selectedIndex = selectedCard ? cards.findIndex(card => card.slug === selectedCard.slug) : -1;
  if (overlay?.type === 'album' && !selectedCard) setOverlay(null);

  function openAlbum(card, event) {
    setOverlay({ type: 'album', slug: card.slug, returnFocusTo: event.currentTarget });
  }

  function openSeries(event) {
    if (overlay?.type === 'menu') document.querySelector('[data-dialog-close]')?.focus();
    setOverlay({ type: 'series-list', returnFocusTo: event.currentTarget });
  }

  function selectSeries(card) {
    return event => {
      if (overlay?.type === 'series-list') {
        document.querySelector('[data-dialog-close]')?.focus();
      }
      openAlbum(card, event);
    };
  }

  function nextAlbum() {
    const nextIndex = (selectedIndex + 1) % availableCards.length;
    setOverlay(current => current?.type === 'album'
      ? { ...current, slug: availableCards[nextIndex].slug }
      : current);
  }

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

        </div>

        <nav aria-label="Serie fotografiche sulla carta" className="photo-atlas__routes">
          {visibleCards.map(card => <AlbumPrint key={`${card.slug}:${card.coverUrl ?? ''}`} card={card} selected={selectedCard?.slug === card.slug} onSelect={selectSeries(card)} />)}
        </nav>
        <div className="photo-atlas__chart-decoration-space photo-atlas__compass-controls">
          <button className="photo-atlas__all-series personal-action personal-action--secondary"
            type="button" data-all-series aria-haspopup="dialog" onClick={openSeries}>Tutte le serie</button>
          <CompassMenu buttonRef={compassRef} expanded={overlay?.type === 'menu'}
            onOpen={event => setOverlay({ type: 'menu', returnFocusTo: event.currentTarget })} />
        </div>
      </section>

      {overlay && (
        <PersonalDialog id="photo-atlas-overlay" title={overlay.type === 'menu' ? 'Menu' : overlay.type === 'series-list' ? 'Tutte le serie' : selectedCard?.title ?? 'Serie'}
          onClose={() => setOverlay(null)} returnFocusTo={overlay.returnFocusTo} fallbackFocusRef={compassRef}>
          {overlay.type === 'menu' ? (
            <>
              <nav aria-label="Navigazione principale" className="photo-atlas__menu-links">
                {personalLinks.map(link => (
                  <a key={link.href} href={link.href} aria-current={link.matches(normalizedPath(window.location.pathname)) ? 'page' : undefined}>
                    {link.label}
                  </a>
                ))}
              </nav>
              <button className="photo-atlas__all-series personal-action personal-action--secondary"
                type="button" data-all-series aria-haspopup="dialog" onClick={openSeries}>Tutte le serie</button>
            </>
          ) : overlay.type === 'series-list' ? (
            <SeriesList cards={cards} loading={loading} albumsError={albumsError} onSelect={selectSeries} />
          ) : selectedCard ? (
            <AlbumSheet card={selectedCard} index={selectedIndex} count={availableCards.length} onNext={nextAlbum} />
          ) : null}
        </PersonalDialog>
      )}

      {loading ? (
        <StatusMessage className="photo-atlas__message" role="status" title="Caricamento delle serie fotografiche">
          <p>Sto caricando il portfolio fotografico.</p>
        </StatusMessage>
      ) : cards === null || albumsError ? (
        <StatusMessage className="photo-atlas__message" title="Serie temporaneamente non disponibili">
          <p>Impossibile caricare le serie fotografiche. {albumsError === 'NETWORK' ? 'Controlla la connessione e riprova.' : 'Riprova tra qualche minuto.'}</p>
          <ActionLink className="photo-atlas__message-action" variant="text" href="/fotografia">Riprova</ActionLink>
        </StatusMessage>
      ) : cards.length === 0 ? (
        <StatusMessage className="photo-atlas__message" role={null} title="Nessuna serie disponibile">
          <p>Le serie fotografiche non sono ancora disponibili.</p>
          <ActionLink className="photo-atlas__message-action" variant="text" href="/">Torna alla home</ActionLink>
        </StatusMessage>
      ) : null}
    </div>
  );
}
