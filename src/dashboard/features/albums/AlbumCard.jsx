import { Link } from 'react-router';
import { texts } from '../../../../config/texts.config.js';
import { formatText } from '../../../shared/formatText.js';
import { photoCount } from '../../lib/album-summary.js';
import { photoSrc } from '../../api/photos.js';
import { MoveButtons } from '../../ui/MoveButtons.jsx';
import { Icon } from '../../ui/Icon.jsx';
import { CategoryMarker } from '../categories/CategoryMarker.jsx';
import { categoriesEnabled } from '../../lib/categories.js';
import '../categories/categories.css';

const t = texts.admin.albums;

/**
 * One album of the gallery: its cover (or first photo) with a star when featured, title,
 * category and number of photos. With a mouse it can always be dragged; the arrows move
 * it with the keyboard, and on touch screens in reorder mode.
 * @param {{album: object, category?: object|null, summary?: {photoCount: number, firstPhoto: string|null}, index: number, total: number, reordering: boolean, onMove: Function}} props
 */
export function AlbumCard({ album, category = null, summary, index, total, reordering, onMove }) {
  const grouped = categoriesEnabled();
  const coverName = album.coverName ?? summary?.firstPhoto;
  return (
    <li className={`dash-album-card${reordering ? ' dash-album-card--reordering' : ''}`} draggable="true">
      <Link to={`/album/${album.slug}`} className="dash-album-card__link" draggable="false">
        <span className="dash-album-card__cover">
          {coverName && <img src={photoSrc(album.slug, coverName)} alt="" loading="lazy" draggable="false" />}
          {grouped && album.featured && (
            <span className="dash-album-card__star" title={t.featuredBadge}>
              <Icon name="star" size={16} />
              <span className="visually-hidden">{t.featuredBadge}</span>
            </span>
          )}
        </span>
        <span className="dash-album-card__title">{album.title}</span>
        <span className="dash-album-card__meta">
          {grouped && category && (
            <span className="dash-album-card__category">
              <CategoryMarker marker={category.marker} />
              {category.title}
            </span>
          )}
          <span className="dash-album-card__count">{summary ? photoCount(summary.photoCount) : ' '}</span>
        </span>
      </Link>
      <span className="dash-album-card__move">
        <MoveButtons
          index={index}
          total={total}
          onMove={onMove}
          earlierLabel={formatText(t.moveEarlier, { album: album.title })}
          laterLabel={formatText(t.moveLater, { album: album.title })}
        />
      </span>
    </li>
  );
}
