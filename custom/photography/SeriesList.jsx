import { ActionLink } from '../ui/ActionLink.jsx';
import { StatusMessage } from '../ui/StatusMessage.jsx';
import { AlbumPrint } from './AlbumPrint.jsx';
import { personalTexts } from '../texts.it.js';

const t = personalTexts.photography.catalog;

export function SeriesList({ cards, loading, albumsError, selectedSlug, onSelect, dialogId }) {
  return (
    <section className="photo-atlas__catalog" id="photo-albums" aria-labelledby="photo-albums-title">
      <header className="photo-atlas__catalog-heading">
        <p className="photo-atlas__eyebrow">{t.eyebrow}</p>
        <h2 id="photo-albums-title" tabIndex={-1}>
          {t.title}
        </h2>
      </header>
      {loading ? (
        <StatusMessage role="status" title={t.loadingTitle}>
          <p>{t.loadingBody}</p>
        </StatusMessage>
      ) : cards === null || albumsError ? (
        <StatusMessage title={t.errorTitle}>
          <p>
            {t.errorBody} {albumsError === 'NETWORK' ? t.errorNetwork : t.errorLater}
          </p>
          <ActionLink className="photo-atlas__message-action" variant="text" href="/fotografia">
            {personalTexts.common.retry}
          </ActionLink>
        </StatusMessage>
      ) : cards.length === 0 ? (
        <StatusMessage role={null} title={t.emptyTitle}>
          <p>{t.emptyBody}</p>
          <ActionLink className="photo-atlas__message-action" variant="text" href="/">
            {personalTexts.common.backHome}
          </ActionLink>
        </StatusMessage>
      ) : (
        <ul className="photo-atlas__catalog-list">
          {cards.map(card => (
            <li key={`${card.slug}:${card.coverUrl ?? ''}`}>
              <AlbumPrint
                card={card}
                selected={selectedSlug === card.slug}
                onSelect={onSelect}
                dialogId={dialogId}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
