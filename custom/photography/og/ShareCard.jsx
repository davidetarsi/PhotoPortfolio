import { AtlasArtwork, CompassArtwork } from '../AtlasArtwork.jsx';
import { fitAtlasViewport } from '../geo/projection.js';
import { atlasMapViewConfig } from '../../data/atlas-map.config.js';
import './share-card.css';
import { CARTOUCHE_SEED, tornOutline } from '../paper/torn.js';
import { Islands } from '../chart/Islands.jsx';
import islandsData from '../geo/generated/islands.json';

/** The share image, in px (og:image). */
export const SHARE_SIZE = Object.freeze({ width: 1200, height: 630 });
/** The red pencil route, one soft curve from the coast to above the north (approved 06/12/2026). */
export const SHARE_ROUTE = 'M565,455 C745,440 605,50 895,34';
// Two free islands where the route starts and ends, as on the chart: the first island and the
// fifth, long and low, under the rose's halo.
const SHARE_ISLANDS = [
  { number: 1, shape: islandsData.islands[0], at: [565, 455], width: 150 },
  { number: 5, shape: islandsData.islands[4], at: [895, 34], width: 150 },
].map(({ number, shape, at: [x, y], width }) => ({
  number,
  shape,
  free: true,
  scale: 1,
  rect: { left: x - width / 2, top: y - width * 0.25, width, height: width * 1.4 },
}));
// The rose: ring of radius 227 centred at (960, 353); CompassArtwork draws it at radius 45
// in a 100 × 108 box, centred at (50, 58).
const ROSE_SCALE = 227 / 45;
const ROSE = { left: 960 - 50 * ROSE_SCALE, top: 353 - 58 * ROSE_SCALE, width: 100 * ROSE_SCALE };

/**
 * The picture shown when a link to the site is shared: the chart of the site, as a wide
 * screen frames it, with the title block on the left, a big compass rose on the right and
 * the pencil route between two free islands. No album, link, menu or depth. Rendered once by scripts/og/share-image.js.
 * @param {{geometry: object|null, site: {name: string}, eyebrow: string, fontsReady?: boolean}} props
 */
export function ShareCard({ geometry, site, eyebrow, fontsReady = false }) {
  const viewport = geometry ? fitAtlasViewport(SHARE_SIZE, geometry.frame, atlasMapViewConfig) : null;
  return (
    <div
      className="photo-atlas personal-theme share-card"
      data-personal-theme="photography"
      // A still picture: shown at once, never hidden like the page while it loads.
      data-revealed=""
      data-share-card
      data-no-depths
      data-share-ready={geometry && fontsReady ? '' : undefined}
      style={{ width: `${SHARE_SIZE.width}px`, height: `${SHARE_SIZE.height}px` }}
    >
      <div className="share-card__chart" data-atlas-stage>
        <AtlasArtwork geometry={geometry} viewport={viewport} />
      </div>
      <svg className="share-card__islands" viewBox="0 0 1200 630" aria-hidden="true" focusable="false">
        <Islands placements={SHARE_ISLANDS} />
      </svg>
      <div className="share-card__halo" style={{ left: '695px', top: '88px' }} aria-hidden="true" />
      <div
        className="share-card__rose"
        style={{ left: `${ROSE.left}px`, top: `${ROSE.top}px`, width: `${ROSE.width}px` }}
      >
        <CompassArtwork />
      </div>
      <svg className="share-card__route" viewBox="0 0 1200 630" aria-hidden="true" focusable="false">
        <path data-share-route d={SHARE_ROUTE} />
      </svg>
      <div className="share-card__cartouche" data-share-cartouche>
        <span
          className="photo-atlas__paper"
          aria-hidden="true"
          style={{ clipPath: tornOutline(CARTOUCHE_SEED, 0.4) }}
        />
        <p className="share-card__eyebrow">{eyebrow}</p>
        <p className="share-card__name">{site.name}</p>
      </div>
    </div>
  );
}
