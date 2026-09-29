import './photo-atlas.css';

export function PhotoAtlas({ site, cards, albumsError }) {
  const visibleCards = cards?.slice(0, 3) ?? [];
  const remainingCards = cards?.slice(3) ?? [];
  const heroUrl = site.heroUrl || cards?.find(card => card.coverUrl)?.coverUrl || null;

  const albumLink = card => (
    <a className="photo-atlas__album" href={`/${card.slug}`} key={card.slug}>
      <span className="photo-atlas__album-title">{card.title}</span>
      {card.description && <span className="photo-atlas__album-description">{card.description}</span>}
    </a>
  );

  return (
    <div className="photo-atlas">
      <section className="photo-atlas__intro" aria-labelledby="photo-atlas-title">
        <p className="photo-atlas__eyebrow">Carta n. 01 · Fotografia</p>
        <h1 id="photo-atlas-title">{site.name}</h1>
        <p>{site.bio}</p>
      </section>
      <figure className="photo-atlas__photo">
        {heroUrl ? <img src={heroUrl} alt="Fotografia in evidenza dal portfolio di Davide Tarsi" fetchPriority="high" /> : <p>Una fotografia sarà visibile quando è configurata un'immagine del portfolio.</p>}
      </figure>
      <section className="photo-atlas__chart" aria-label="Mappa delle serie">
        <svg viewBox="0 0 1000 700" aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid slice">
          <path d="M0 590 C150 520 250 570 350 470 S590 360 690 420 S900 300 1000 260" />
          <path d="M0 660 C160 600 270 640 400 530 S650 450 760 520 S900 440 1000 400" />
          <path d="M90 90 L300 210 L480 210 L650 350 L910 350" />
        </svg>
        <nav aria-label="Serie fotografiche" className="photo-atlas__routes">
          {visibleCards.map(albumLink)}
        </nav>
      </section>
      {cards === null ? (
        <section className="photo-atlas__message" role="status">
          <h2>Serie temporaneamente non disponibili</h2>
          <p>Impossibile caricare le serie fotografiche. {albumsError === 'NETWORK' ? 'Controlla la connessione e riprova.' : 'Riprova tra qualche minuto.'}</p>
          <a href="/fotografia">Riprova</a>
        </section>
      ) : cards.length === 0 ? (
        <section className="photo-atlas__message">
          <h2>Nessuna serie disponibile</h2>
          <p>Le serie fotografiche non sono ancora disponibili.</p>
          <a href="/">Torna alla home</a>
        </section>
      ) : remainingCards.length > 0 ? (
        <section className="photo-atlas__more" aria-label="Altre serie fotografiche">
          <h2>Altre serie</h2>
          <ul>{remainingCards.map(card => <li key={card.slug}>{albumLink(card)}</li>)}</ul>
        </section>
      ) : null}
    </div>
  );
}
