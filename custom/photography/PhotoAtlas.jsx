import './photo-atlas.css';
import { useState } from 'react';
import { ActionLink } from '../ui/ActionLink.jsx';
import { EditorialPanel } from '../ui/EditorialPanel.jsx';
import { SelectionButton } from '../ui/SelectionButton.jsx';
import { StatusMessage } from '../ui/StatusMessage.jsx';

export function PhotoAtlas({ site, cards, albumsError }) {
  const visibleCards = cards?.slice(0, 3) ?? [];
  const remainingCards = cards?.slice(3) ?? [];
  const [selectedSlug, setSelectedSlug] = useState(cards?.[0]?.slug ?? null);
  const selectedCard = cards?.find(card => card.slug === selectedSlug) ?? cards?.[0] ?? null;
  const selectedIndex = selectedCard ? cards.findIndex(card => card.slug === selectedCard.slug) : -1;

  const albumCard = card => (
    <article className="photo-atlas__marker photo-atlas__card" key={card.slug}>
      <SelectionButton
        className="photo-atlas__select"
        controls="photo-atlas-series-panel"
        selected={selectedCard?.slug === card.slug}
        onSelect={() => setSelectedSlug(card.slug)}
      >
        {card.coverUrl ? (
          <img
            className="photo-atlas__cover"
            src={card.coverUrl}
            alt={`Copertina della serie ${card.title}${card.description ? `: ${card.description}` : ''}`}
            loading="lazy"
          />
        ) : (
          <span className="photo-atlas__cover-fallback">Copertina non disponibile</span>
        )}
        <span className="photo-atlas__album-title">{card.title}</span>
        {card.description && <span className="photo-atlas__album-description">{card.description}</span>}
      </SelectionButton>
      <ActionLink className="photo-atlas__album" variant="text" href={`/${card.slug}`} aria-label={`Apri album ${card.title}`}>
        Apri album →
      </ActionLink>
    </article>
  );

  return (
    <div className="photo-atlas personal-theme" data-personal-theme="photography">
      <section className="photo-atlas__chart" aria-labelledby="photo-atlas-title">
        <svg className="photo-atlas__cartography" viewBox="0 0 1200 760" aria-hidden="true" focusable="false" preserveAspectRatio="none">
          <path className="photo-atlas__coast" d="M0 515 C116 486 155 427 242 447 C329 467 338 554 429 543 C518 533 554 435 648 445 C744 456 766 534 850 509 C944 481 993 356 1200 377 L1200 760 L0 760 Z" />
          <path className="photo-atlas__contour" d="M0 570 C120 532 177 494 258 515 S390 601 485 578 S611 484 700 488 S816 574 914 544 S1055 414 1200 437" />
          <path className="photo-atlas__contour" d="M0 625 C139 582 202 550 279 570 S411 652 509 630 S638 537 721 542 S849 627 950 592 S1094 468 1200 491" />
          <path className="photo-atlas__route" d="M95 355 C240 270 309 390 449 314 S665 245 758 330 S947 250 1092 191" />
          <circle className="photo-atlas__pin" cx="290" cy="323" r="9" />
          <circle className="photo-atlas__pin" cx="645" cy="278" r="9" />
          <circle className="photo-atlas__pin" cx="944" cy="265" r="9" />
        </svg>

        <div className={`photo-atlas__chart-heading${site.heroUrl ? ' photo-atlas__chart-heading--with-photo' : ''}`}>
          <p className="photo-atlas__eyebrow">Atlante fotografico · Carta n. 01</p>
          <h1 id="photo-atlas-title">{site.name}</h1>
          <p className="photo-atlas__bio">{site.bio}</p>
        </div>

        {site.heroUrl && (
          <figure className="photo-atlas__opening-photo">
            <img src={site.heroUrl} alt={`Fotografia in evidenza dal portfolio di ${site.name}`} fetchPriority="high" />
          </figure>
        )}

        <div className="photo-atlas__compass" aria-hidden="true">
          <span>N</span><span>E</span><span>S</span><span>O</span><i />
        </div>

        <nav aria-label="Serie fotografiche sulla carta" className="photo-atlas__routes">
          {visibleCards.map(albumCard)}
        </nav>
      </section>

      {selectedCard && (
        <EditorialPanel
          className={`photo-atlas__panel${selectedCard.coverUrl ? '' : ' photo-atlas__panel--without-image'}`}
          id="photo-atlas-series-panel"
          labelledBy="photo-atlas-series-title"
        >
          {selectedCard.coverUrl && (
            <img className="photo-atlas__panel-image" src={selectedCard.coverUrl} alt={`Anteprima della serie ${selectedCard.title}`} />
          )}
          <div className="photo-atlas__panel-copy">
            <p className="photo-atlas__panel-eyebrow">Giornale di bordo · Serie {String(selectedIndex + 1).padStart(2, '0')}</p>
            <h2 id="photo-atlas-series-title">{selectedCard.title}</h2>
            <p className="photo-atlas__panel-description">
              {selectedCard.description || "Apri l'album per vedere le fotografie della serie."}
            </p>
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

      {cards === null ? (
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
          <ul>{remainingCards.map(card => <li key={card.slug}>{albumCard(card)}</li>)}</ul>
        </section>
      ) : null}
    </div>
  );
}
