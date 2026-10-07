import { ActionLink } from '../ui/ActionLink.jsx';
import { StatusMessage } from '../ui/StatusMessage.jsx';
import { AlbumPrint } from './AlbumPrint.jsx';

export function SeriesList({ cards, loading, albumsError, selectedSlug, onSelect, dialogId }) {
  return (
    <section className="photo-atlas__catalog" id="photo-albums" aria-labelledby="photo-albums-title">
      <header className="photo-atlas__catalog-heading">
        <p className="photo-atlas__eyebrow">Archivio fotografico</p>
        <h2 id="photo-albums-title" tabIndex={-1}>Tutte le serie</h2>
      </header>
      {loading ? (
        <StatusMessage role="status" title="Caricamento delle serie fotografiche">
          <p>Sto caricando il portfolio fotografico.</p>
        </StatusMessage>
      ) : cards === null || albumsError ? (
        <StatusMessage title="Serie temporaneamente non disponibili">
          <p>Impossibile caricare le serie fotografiche. {albumsError === 'NETWORK' ? 'Controlla la connessione e riprova.' : 'Riprova tra qualche minuto.'}</p>
          <ActionLink className="photo-atlas__message-action" variant="text" href="/fotografia">Riprova</ActionLink>
        </StatusMessage>
      ) : cards.length === 0 ? (
        <StatusMessage role={null} title="Nessuna serie disponibile">
          <p>Le serie fotografiche non sono ancora disponibili.</p>
          <ActionLink className="photo-atlas__message-action" variant="text" href="/">Torna alla home</ActionLink>
        </StatusMessage>
      ) : (
        <ul className="photo-atlas__catalog-list">
          {cards.map((card) => (
            <li key={`${card.slug}:${card.coverUrl ?? ''}`}>
              <AlbumPrint card={card} selected={selectedSlug === card.slug} onSelect={onSelect} dialogId={dialogId} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
