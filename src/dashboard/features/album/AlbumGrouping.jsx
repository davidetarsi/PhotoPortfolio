import { useId, useState } from 'react';
import { texts } from '../../../../config/texts.config.js';
import { formatText } from '../../../shared/formatText.js';
import { MAX_FEATURED_ALBUMS } from '../../../shared/content-rules.js';
import { featuredOnPhones } from '../../lib/categories.js';

const t = texts.admin.album;

/**
 * The album's category (or none) and whether it is featured. A sixth featured album is
 * refused with a message: the dashboard never picks one to turn off by itself.
 * A featured album says its place among the featured ones, which is the order the site
 * shows them in; any other album says how many are featured out of the maximum.
 * @param {{album: object, categories: Array, featuredTotal: number,
 *   featuredPosition?: number|null,
 *   onChange: (fields: {category?: string|null, featured?: boolean}) => void}} props
 */
export function AlbumGrouping({ album, categories, featuredTotal, featuredPosition = null, onChange }) {
  const [refused, setRefused] = useState(false);
  const selectId = useId();
  const hintId = useId();
  const errorId = useId();
  const phonesId = useId();
  const featured = album.featured === true;
  const onPhones = featuredOnPhones();
  const describedBy = [refused ? errorId : hintId, onPhones && phonesId].filter(Boolean).join(' ');

  return (
    <div className="dash-album-grouping">
      <label htmlFor={selectId} className="dash-label">
        {t.categoryLabel}
      </label>
      <select
        id={selectId}
        className="dash-input"
        value={album.category ?? ''}
        onChange={event => onChange({ category: event.target.value || null })}
      >
        <option value="">{t.categoryNone}</option>
        {categories.map(category => (
          <option key={category.slug} value={category.slug}>
            {category.title}
          </option>
        ))}
      </select>
      <div className="dash-check-row">
        <label className="dash-check">
          <input
            type="checkbox"
            checked={featured}
            aria-describedby={describedBy}
            onChange={event => {
              if (event.target.checked && featuredTotal >= MAX_FEATURED_ALBUMS) {
                setRefused(true);
                return;
              }
              setRefused(false);
              onChange({ featured: event.target.checked });
            }}
          />
          <span>{t.featuredLabel}</span>
        </label>
        <span id={hintId} className="dash-check__count">
          {featured && featuredPosition
            ? formatText(t.featuredPosition, {
                pos: featuredPosition,
                n: featuredTotal,
                max: MAX_FEATURED_ALBUMS,
              })
            : formatText(t.featuredCount, { n: featuredTotal, max: MAX_FEATURED_ALBUMS })}
        </span>
      </div>
      {onPhones && (
        <p id={phonesId} className="dash-album-grouping__phones">
          {formatText(t.featuredOnPhones, { n: onPhones })}
        </p>
      )}
      {refused && (
        <p id={errorId} className="dash-form__error" role="alert">
          {formatText(t.featuredFull, { n: MAX_FEATURED_ALBUMS })}
        </p>
      )}
    </div>
  );
}
