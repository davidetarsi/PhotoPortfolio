import { useRef } from 'react';
import { ActionLink } from '../ui/ActionLink.jsx';
import { StatusMessage } from '../ui/StatusMessage.jsx';
import { AlbumPrint } from './AlbumPrint.jsx';
import { CategoryFilters } from './catalog/CategoryFilters.jsx';
import { useCategoryFilter } from './catalog/useCategoryFilter.js';
import { useMasonryRows } from './catalog/useMasonryRows.js';
import { personalTexts } from '../texts.it.js';

const t = personalTexts.photography.catalog;

export function SeriesList({
  cards,
  categories = [],
  loading,
  albumsError,
  selectedSlug,
  onSelect,
  dialogId,
}) {
  const filter = useCategoryFilter(categories, cards ?? []);
  const categoryOf = card => categories.find(category => category.slug === card.category) ?? null;
  const listRef = useRef(null);
  useMasonryRows(listRef, filter.filteredCards.map(card => `${card.slug}:${card.coverUrl ?? ''}`).join('|'));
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
        <>
          {filter.visibleCategories.length > 0 && (
            <>
              <CategoryFilters
                categories={filter.visibleCategories}
                active={filter.active}
                hrefFor={filter.hrefFor}
                onSelect={filter.select}
              />
              <p className="photo-atlas__filter-status" role="status">
                {t.filterStatus(
                  filter.visibleCategories.find(category => category.slug === filter.active)?.title ??
                    t.allCategories,
                  filter.filteredCards.length,
                )}
              </p>
            </>
          )}
          <ul className="photo-atlas__catalog-list" ref={listRef}>
            {filter.filteredCards.map(card => (
              <li key={`${card.slug}:${card.coverUrl ?? ''}`}>
                <AlbumPrint
                  card={card}
                  category={categoryOf(card)}
                  showCategoryLabel={false}
                  showCta={false}
                  selected={selectedSlug === card.slug}
                  onSelect={onSelect}
                  dialogId={dialogId}
                />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
