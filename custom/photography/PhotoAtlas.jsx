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

export function PhotoAtlas({ site, cards, albumsError, loading = false }) {
  const visibleCards = cards?.slice(0, 3) ?? [];
  const remainingCards = cards?.slice(3) ?? [];
  const [overlay, setOverlay] = useState(null);
  const compassRef = useRef(null);
  const selectedCard = overlay?.type === 'album'
    ? cards?.find(card => card.slug === overlay.slug) ?? null
    : null;
  const selectedIndex = selectedCard ? cards.findIndex(card => card.slug === selectedCard.slug) : -1;
  if (overlay?.type === 'album' && !selectedCard) setOverlay(null);

  function openAlbum(card, event) {
    setOverlay({ type: 'album', slug: card.slug, returnFocusTo: event.currentTarget });
  }

  function nextAlbum() {
    const nextIndex = (selectedIndex + 1) % cards.length;
    setOverlay(current => current?.type === 'album'
      ? { ...current, slug: cards[nextIndex].slug }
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
          {visibleCards.map(card => <AlbumPrint key={`${card.slug}:${card.coverUrl ?? ''}`} card={card} selected={selectedCard?.slug === card.slug} onSelect={event => openAlbum(card, event)} />)}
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
        <PersonalDialog id="photo-atlas-album-sheet" title={selectedCard.title} onClose={() => setOverlay(null)}
          returnFocusTo={overlay.returnFocusTo} fallbackFocusRef={compassRef}>
          <AlbumSheet card={selectedCard} index={selectedIndex} count={cards.length} onNext={nextAlbum} />
        </PersonalDialog>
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
          <ul>{remainingCards.map(card => <li key={card.slug}><AlbumPrint key={`${card.slug}:${card.coverUrl ?? ''}`} card={card} selected={selectedCard?.slug === card.slug} onSelect={event => openAlbum(card, event)} /></li>)}</ul>
        </section>
      ) : null}
    </div>
  );
}
