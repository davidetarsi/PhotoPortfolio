import { texts } from '../../../../config/texts.config.js';
import { siteConfig } from '../../../../config/site.config.js';
import { formatText } from '../../../shared/formatText.js';
import { useHearts } from '../../api/hearts.js';
import { photoSrc } from '../../api/photos.js';
import './hearts.css';

const t = texts.admin.hearts;
const language = siteConfig.language ?? 'it-IT';

/** Day and time of a heart, in the reader's time zone: "15/12/2026 14:07". */
function heartMoment(ms) {
  const at = new Date(ms);
  return `${at.toLocaleDateString(language)} ${at.toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' })}`;
}

/** The published photos visitors gave a heart, most loved first, as the Worker sorts them. */
export function HeartsScreen() {
  const query = useHearts();

  if (query.isPending || query.isError) {
    return (
      <>
        <h1 className="dash-screen-title">{t.sectionTitle}</h1>
        {query.isPending ? (
          <p className="dash-empty" role="status">
            {t.loading}
          </p>
        ) : (
          <p className="dash-error" role="alert">
            {t.loadError}
          </p>
        )}
      </>
    );
  }

  return (
    <section className="dash-hearts" aria-labelledby="dash-hearts-title">
      <h1 id="dash-hearts-title" className="dash-screen-title">
        {t.sectionTitle}
      </h1>
      {query.data.length === 0 ? (
        <p className="dash-empty">{t.empty}</p>
      ) : (
        <ol className="dash-hearts__list">
          {query.data.map(entry => (
            <li className="dash-heart" key={`${entry.album}/${entry.photo}`}>
              <img
                className="dash-heart__photo"
                src={photoSrc(entry.album, entry.photo)}
                alt=""
                loading="lazy"
              />
              <div className="dash-heart__text">
                <p className="dash-heart__album">{entry.albumTitle}</p>
                <p className="dash-heart__count">
                  {entry.count === 1 ? t.countOne : formatText(t.count, { n: entry.count })}
                </p>
                {entry.lastLikedAt !== null && (
                  <time className="dash-heart__date" dateTime={new Date(entry.lastLikedAt).toISOString()}>
                    {formatText(t.lastLiked, { data: heartMoment(entry.lastLikedAt) })}
                  </time>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
