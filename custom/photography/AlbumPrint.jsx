import { useState } from 'react';
import { FallbackImage } from '../ui/FallbackImage.jsx';
import { CategoryMark } from './CategoryMark.jsx';
import { personalTexts } from '../texts.it.js';
import { seedOf, tiltOf, tornOutline } from './paper/torn.js';

const t = personalTexts.photography.print;

/**
 * The cover's size, when the album knows it: the CSS gives the box the photo's shape
 * before the image loads, so the prints on the chart do not move when covers arrive.
 */
function coverSize({ coverWidth, coverHeight }) {
  if (!(coverWidth > 0 && coverHeight > 0)) return {};
  return {
    width: coverWidth,
    height: coverHeight,
    'data-sized': '',
    style: { '--cover-ratio': coverWidth / coverHeight },
  };
}

// On the print too, so the paper narrows to the photo: the same margin on every side.
function printShape(card, style) {
  const { coverWidth, coverHeight } = card;
  if (!(coverWidth > 0 && coverHeight > 0)) return { style };
  return { 'data-cover-sized': '', style: { ...style, '--cover-ratio': coverWidth / coverHeight } };
}

/** The cover's size: the album's, or else the one the image had once it loaded. */
function knownSize(card, loaded) {
  if (card.coverWidth > 0 && card.coverHeight > 0) return card;
  return loaded ?? card;
}

export function AlbumPrint({
  card,
  category = null,
  showCategoryLabel = true,
  // In "Tutte le serie" the whole sheet reads as the link: no "Apri album" line (Davide, 08/12/2026).
  showCta = true,
  probe = false,
  style,
  selected = false,
  onSelect,
  dialogId = 'photo-atlas-album',
}) {
  // Albums saved before the cover size was published: measure the cover when it arrives.
  const [loaded, setLoaded] = useState(null);
  // A torn sheet held by tape: the same tear and tilt for the same album at every visit.
  // The tilt is on the sheet, never on the print the layout measures; the tear only clips
  // the paper behind the link, so the link's focus ring stays whole.
  const seed = seedOf(card.slug);
  const onCoverLoad = event => {
    const { naturalWidth, naturalHeight } = event.currentTarget;
    if (naturalWidth > 0 && naturalHeight > 0)
      setLoaded({ coverWidth: naturalWidth, coverHeight: naturalHeight });
  };
  return (
    <article
      className="photo-atlas__marker photo-atlas__card"
      data-layout-probe={probe ? card.slug : undefined}
      data-atlas-print={probe ? undefined : card.slug}
      {...printShape(knownSize(card, loaded), style)}
    >
      <div className="photo-atlas__sheet" style={{ '--print-tilt': `${tiltOf(seed)}deg` }}>
        <span className="photo-atlas__paper" aria-hidden="true" style={{ clipPath: tornOutline(seed) }} />
        <span className="photo-atlas__tape" aria-hidden="true" />
        <a
          className="photo-atlas__print-link"
          href={`/${card.slug}`}
          aria-label={t.openLabel(card.title, category?.title)}
          aria-haspopup={onSelect ? 'dialog' : undefined}
          aria-controls={onSelect ? dialogId : undefined}
          aria-expanded={onSelect ? selected : undefined}
          onClick={onSelect ? event => onSelect(card.slug, event) : undefined}
        >
          <FallbackImage
            className="photo-atlas__cover"
            src={card.coverUrl}
            // Second time of the loading: the cover fades in whole, never in strips.
            reveal
            {...coverSize(card)}
            onLoad={card.coverWidth > 0 && card.coverHeight > 0 ? undefined : onCoverLoad}
            alt={t.coverAlt(card.title, card.description)}
            // The probe sits off screen, where a lazy image never loads and so is never measured.
            loading={probe ? 'eager' : 'lazy'}
            fallback={<span className="photo-atlas__cover-fallback">{t.coverMissing}</span>}
          />
          {category && (
            <CategoryMark marker={category.marker} label={category.title} showLabel={showCategoryLabel} />
          )}
          <span className="photo-atlas__album-title">{card.title}</span>
          {card.description && <span className="photo-atlas__album-description">{card.description}</span>}
          {showCta && <span className="photo-atlas__album-cta">{t.cta}</span>}
        </a>
      </div>
    </article>
  );
}
