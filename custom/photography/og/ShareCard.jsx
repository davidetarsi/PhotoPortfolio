import { AtlasArtwork, CompassArtwork } from '../AtlasArtwork.jsx';
import { fitAtlasViewport } from '../geo/projection.js';
import { atlasMapViewConfig } from '../../data/atlas-map.config.js';
import './share-card.css';
import { CARTOUCHE_SEED, tornOutline } from '../paper/torn.js';

/** The share image, in px (og:image). */
export const SHARE_SIZE = Object.freeze({ width: 1200, height: 630 });
/** The red pencil route, one soft curve from the coast to above the north (approved 06/12/2026). */
export const SHARE_ROUTE = 'M565,455 C745,440 605,50 895,34';
const ROUTE_ENDS = [
  [565, 455],
  [895, 34],
];
// The rose: ring of radius 227 centred at (960, 353); CompassArtwork draws it at radius 45
// in a 100 × 108 box, centred at (50, 58).
const ROSE_SCALE = 227 / 45;
const ROSE = { left: 960 - 50 * ROSE_SCALE, top: 353 - 58 * ROSE_SCALE, width: 100 * ROSE_SCALE };

/**
 * The picture shown when a link to the site is shared: the chart of the site, as a wide
 * screen frames it, with the title block on the left, a big compass rose on the right and
 * the pencil route. No album, link, menu or depth. Rendered once by scripts/og/share-image.js.
 * @param {{geometry: object|null, site: {name: string, bio: string}, eyebrow: string, fontsReady?: boolean}} props
 */
export function ShareCard({ geometry, site, eyebrow, fontsReady = false }) {
  const viewport = geometry ? fitAtlasViewport(SHARE_SIZE, geometry.frame, atlasMapViewConfig) : null;
  return (
    <div
      className="photo-atlas personal-theme share-card"
      data-personal-theme="photography"
      data-share-card
      data-no-depths
      data-share-ready={geometry && fontsReady ? '' : undefined}
      style={{ width: `${SHARE_SIZE.width}px`, height: `${SHARE_SIZE.height}px` }}
    >
      <div className="share-card__chart" data-atlas-stage>
        <AtlasArtwork geometry={geometry} viewport={viewport} />
      </div>
      <div className="share-card__halo" style={{ left: '695px', top: '88px' }} aria-hidden="true" />
      <div
        className="share-card__rose"
        style={{ left: `${ROSE.left}px`, top: `${ROSE.top}px`, width: `${ROSE.width}px` }}
      >
        <CompassArtwork />
      </div>
      <svg className="share-card__route" viewBox="0 0 1200 630" aria-hidden="true" focusable="false">
        <path data-share-route d={SHARE_ROUTE} />
        {ROUTE_ENDS.map(([x, y]) => (
          <circle key={`${x},${y}`} data-share-route-end cx={x} cy={y} r="4.5" />
        ))}
      </svg>
      <div className="share-card__cartouche" data-share-cartouche>
        <span
          className="photo-atlas__paper"
          aria-hidden="true"
          style={{ clipPath: tornOutline(CARTOUCHE_SEED, 0.4) }}
        />
        <p className="share-card__eyebrow">{eyebrow}</p>
        <p className="share-card__name">{site.name}</p>
        <p className="share-card__bio">{site.bio}</p>
        <p className="share-card__url">davidetarsi.com</p>
      </div>
    </div>
  );
}
