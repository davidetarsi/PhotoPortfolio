import '@fontsource/caveat/500.css';
import '@fontsource/caveat/700.css';
import './photo-atlas.css';
import { useCallback, useMemo, useRef, useState } from 'react';
import { AtlasStage } from './geo/AtlasStage.jsx';
import { CompassMenu } from './CompassMenu.jsx';
import { AlbumComposition } from './composition/AlbumComposition.jsx';
import { ChartMarks } from './chart/ChartMarks.jsx';
import { islandBounds } from './chart/islands.js';
import { pixelsPerNauticalMile, withScaleBar } from './chart/scale.js';
import { sameRects } from './geo/rects.js';
import { sheetFrame } from './geo/sheet.js';
import { useReservedRects } from './geo/useReservedRects.js';
import { CARTOUCHE_SEED, tornOutline } from './paper/torn.js';
import { albumComposition } from '../data/photography-layout.config.js';
import { atlasMapViewConfig } from '../data/atlas-map.config.js';
import { personalTexts } from '../texts.it.js';
import { useMediaQuery } from '../ui/useMediaQuery.js';

const atlasTexts = personalTexts.photography.atlas;

const NO_CARDS = Object.freeze([]);
const CARTOUCHE_EDGE = tornOutline(CARTOUCHE_SEED, 0.4);

// The link down to the catalogue. data-atlas-reserved keeps the print layout off it.
function AllSeriesLink({ onNavigate }) {
  return (
    <a
      className="photo-atlas__all-series"
      href="#photo-albums"
      aria-label={atlasTexts.allSeriesLabel}
      data-all-series
      data-atlas-reserved="all-series"
      onClick={onNavigate}
    >
      {atlasTexts.allSeries}
    </a>
  );
}

/**
 * The nautical chart, the first screen of the photography page: sea, islands, title block, prints
 * and menu button. The software page unrolls the same one, without prints, before it changes page
 * (navigation/passage/unroll/).
 * @param {object} props
 * @param {object} props.site
 * @param {object | null} props.geometry
 * @param {boolean} [props.geometryError]
 * @param {object[]} [props.cards] - The albums; none leaves the chart bare.
 * @param {object[]} [props.categories]
 * @param {string | null} [props.selectedSlug]
 * @param {Function} [props.onSelect]
 * @param {(event: object) => void} [props.onAllSeries]
 * @param {object} [props.menuButton] - Props of CompassMenu.
 */
export function PhotoChart({
  site,
  geometry,
  geometryError = false,
  cards = NO_CARDS,
  categories = NO_CARDS,
  selectedSlug = null,
  onSelect,
  onAllSeries,
  menuButton,
}) {
  const [placedRects, setPlacedRects] = useState([]);
  const stageElementRef = useRef(null);
  const reservedRects = useReservedRects(stageElementRef, geometry, geometryError);

  // The scale bar under the title block: prints and depths keep away from it too.
  const occupiedRects = useMemo(() => withScaleBar(reservedRects), [reservedRects]);
  const compact = useMediaQuery(albumComposition.compactQuery);
  const sheet = useMediaQuery(albumComposition.sheetQuery);
  // The depths keep out of the title block, the scale and every island, which move with the
  // stage, so this is a function of its size. Not of the prints: they are taped over the chart
  // and cover what is under them, so the chart stays the same whatever the albums.
  const labelExclusions = useCallback(
    size => [
      ...occupiedRects,
      ...(size.width > 0
        ? islandBounds(size, {
            compact,
            reservedRects: occupiedRects,
            frame: sheetFrame(size, sheet && size.height > 0),
          })
        : []),
    ],
    [occupiedRects, compact, sheet],
  );
  const handlePlacementChange = useCallback(
    rects =>
      setPlacedRects(previous =>
        sameRects(previous, rects, { sameIdentity: (rect, next) => rect.slug === next.slug })
          ? previous
          : rects,
      ),
    [],
  );

  return (
    <section className="photo-atlas__chart" aria-labelledby="photo-atlas-title">
      <AtlasStage
        geometry={geometry}
        stageElementRef={stageElementRef}
        labelExclusions={labelExclusions}
        sheet={sheet}
        renderFooter={() => (
          <div className="photo-atlas__chart-footer" data-atlas-footer>
            <AllSeriesLink onNavigate={onAllSeries} />
            <CompassMenu {...menuButton} />
          </div>
        )}
        renderSeries={(size, viewport, frame) => (
          <>
            <ChartMarks
              stageSize={size}
              placedRects={placedRects}
              reservedRects={reservedRects}
              compact={compact}
              frame={frame}
              perMile={
                geometry && viewport
                  ? pixelsPerNauticalMile(geometry.frame, viewport, atlasMapViewConfig.focus[1])
                  : 0
              }
            />
            <div className="photo-atlas__intro">
              <div className="photo-atlas__chart-heading" data-atlas-reserved="intro">
                <span
                  className="photo-atlas__paper"
                  aria-hidden="true"
                  style={{ clipPath: CARTOUCHE_EDGE }}
                />
                <p className="photo-atlas__eyebrow">{atlasTexts.eyebrow}</p>
                <h1 id="photo-atlas-title">
                  <a className="photo-atlas__brand" href="/">
                    {site.name}
                  </a>
                </h1>
                <p className="photo-atlas__bio">{site.bio}</p>
              </div>
            </div>
            <AlbumComposition
              cards={cards}
              categories={categories}
              stageSize={size}
              frame={frame}
              reservedRects={occupiedRects}
              onPlacementChange={handlePlacementChange}
              selectedSlug={selectedSlug}
              onSelect={onSelect}
              dialogId="photo-atlas-album"
            />
          </>
        )}
      />
    </section>
  );
}
