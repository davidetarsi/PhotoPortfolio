import '@fontsource/caveat/500.css';
import '@fontsource/caveat/700.css';
import './photo-atlas.css';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AtlasStage } from './geo/AtlasStage.jsx';
import { CompassMenu } from './CompassMenu.jsx';
import { AtlasSources } from './geo/AtlasSources.jsx';
import { PersonalDialog } from '../ui/PersonalDialog.jsx';
import { navigationItems } from '../navigation/personal-links.js';
import { SeriesList } from './SeriesList.jsx';
import { AlbumComposition } from './composition/AlbumComposition.jsx';
import { ChartMarks } from './chart/ChartMarks.jsx';
import { islandBounds } from './chart/islands.js';
import { useCompactScreen } from './composition/AlbumComposition.jsx';
import { useFirstReveal } from './useFirstReveal.js';
import { useFontsReady } from './useFontsReady.js';
import { chartCards } from './composition/album-layout.js';
import { albumComposition } from '../data/photography-layout.config.js';
import { pixelsPerNauticalMile, withScaleBar } from './chart/scale.js';
import { atlasMapViewConfig } from '../data/atlas-map.config.js';
import { AlbumOverlay } from './album/AlbumOverlay.jsx';
import { useAlbumNavigation } from './album/useAlbumNavigation.js';
import { sameRects } from './geo/rects.js';
import { sheetFrame } from './geo/sheet.js';
import { useAtlasGeometry } from './geo/useAtlasGeometry.js';
import { useReservedRects } from './geo/useReservedRects.js';
import { MENU_CLOSE_MS, MENU_EDGE, foldAt, menuMotion, middleCrease } from './menu/paper-fold.js';
import { personalTexts } from '../texts.it.js';
import { CARTOUCHE_SEED, tornOutline } from './paper/torn.js';

const atlasTexts = personalTexts.photography.atlas;

const CARTOUCHE_EDGE = tornOutline(CARTOUCHE_SEED, 0.4);

// The link down to the catalogue, on the chart and in the menu. `reserved` keeps the
// print layout off it on the chart.
function AllSeriesLink({ onNavigate, reserved = false }) {
  return (
    <a
      className="photo-atlas__all-series"
      href="#photo-albums"
      aria-label={atlasTexts.allSeriesLabel}
      data-all-series
      data-atlas-reserved={reserved ? 'all-series' : undefined}
      onClick={onNavigate}
    >
      {atlasTexts.allSeries}
    </a>
  );
}

// The compass menu: the site's sections and the way down to the catalogue, on a sheet of
// chart paper. The title and the first two links fold over the rest; the sheet unfolds as it
// rises, and folds back before it closes (paper-fold.js, photo-atlas.css).
/** How long the entrance of the chart lasts (photo-atlas.css), with some margin, in ms. */
const ENTRANCE_MS = 2400;

/**
 * The entrance of the chart, "the chart being marked": true from the moment the chart first
 * shows until its sequence is over, once per page load and only where the system allows motion.
 * @param {boolean} revealed
 * @returns {boolean}
 */
function useEntrance(revealed) {
  const [phase, setPhase] = useState('waiting');
  if (revealed && phase === 'waiting') setPhase(menuMotion() ? 'playing' : 'done');
  useEffect(() => {
    if (phase !== 'playing') return undefined;
    const timer = setTimeout(() => setPhase('done'), ENTRANCE_MS);
    return () => clearTimeout(timer);
  }, [phase]);
  return phase === 'playing';
}

function AtlasMenu({ onClose, compassRef }) {
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef(null);

  useLayoutEffect(() => {
    const dialog = document.getElementById('photo-atlas-menu');
    if (!dialog) return undefined;
    const header = dialog.querySelector('.personal-dialog__header');
    header.style.clipPath = MENU_EDGE;
    const links = [...dialog.querySelectorAll('.photo-atlas__menu-links > *')];
    const pieces = [header, ...links];
    const fold = () => foldAt(pieces, middleCrease(pieces));
    fold();
    // Fonts and widths change the heights: the crease moves with them.
    let active = true;
    document.fonts?.ready?.then(() => active && fold());
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(fold) : null;
    observer?.observe(dialog);
    return () => {
      active = false;
      observer?.disconnect();
    };
  }, []);

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  const requestClose = useCallback(() => {
    if (!menuMotion()) {
      onClose();
      return;
    }
    setClosing(true);
    document.getElementById('photo-atlas-menu')?.setAttribute('data-closing', '');
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(onClose, MENU_CLOSE_MS);
  }, [onClose]);

  return (
    <PersonalDialog
      id="photo-atlas-menu"
      title={atlasTexts.menu}
      onClose={closing ? undefined : requestClose}
      returnFocusTo={compassRef.current}
      fallbackFocusRef={compassRef}
    >
      <nav aria-label={personalTexts.common.mainNavigation} className="photo-atlas__menu-links">
        {navigationItems(window.location.pathname).map(item =>
          item.disabled ? (
            <span key={item.href} aria-disabled="true">
              {item.label}
            </span>
          ) : (
            <a key={item.href} href={item.href} aria-current={item.current ? 'page' : undefined}>
              {item.label}
            </a>
          ),
        )}
      </nav>
    </PersonalDialog>
  );
}

/** Focus goes to the heading, the page to the top of the catalogue, as the link itself does. */
function focusCatalogue({ scroll = true } = {}) {
  document.getElementById('photo-albums-title')?.focus({ preventScroll: true });
  if (scroll) document.getElementById('photo-albums')?.scrollIntoView?.({ block: 'start', behavior: 'auto' });
}

export function PhotoAtlas({
  site,
  cards,
  categories = [],
  albumsError,
  loading = false,
  geometry: suppliedGeometry = null,
  albumSource,
  r2PublicUrl,
  initialAlbumSlug = null,
}) {
  const { geometry, geometryError } = useAtlasGeometry(suppliedGeometry);
  const availableCards = loading || cards === null || albumsError ? [] : (cards ?? []);
  const chartDrawn = !loading && Boolean(geometry || geometryError);
  const fontsReady = useFontsReady(chartDrawn);
  // The first time of the loading (useFirstReveal): the chart shows in one go once the map,
  // the saved words, the fonts and the shape of every print on it are known.
  const printSizesKnown = chartCards(availableCards, albumComposition).every(
    card => !card.coverUrl || (card.coverWidth > 0 && card.coverHeight > 0),
  );
  const revealed = useFirstReveal(chartDrawn && fontsReady && printSizesKnown);
  const entrance = useEntrance(revealed);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [placedRects, setPlacedRects] = useState([]);
  const stageElementRef = useRef(null);
  const reservedRects = useReservedRects(stageElementRef, geometry, geometryError);
  const compassRef = useRef(null);
  const closeMenu = useCallback(() => setOverlayOpen(false), []);
  const focusCatalogueHeading = useCallback(() => {
    focusCatalogue();
  }, []);
  const focusAfterAlbumClose = useCallback(({ coldEntry: cold = false } = {}) => {
    if (window.location.hash === '#photo-albums') {
      focusCatalogue({ scroll: !cold });
    } else compassRef.current?.focus({ preventScroll: true });
  }, []);
  const navigation = useAlbumNavigation({
    cards: availableCards,
    onCloseMenu: closeMenu,
    focusFallback: focusAfterAlbumClose,
    initialAlbumSlug,
    loading,
  });
  const { selectedSlug, openFromEvent, close: closeAlbum, returnFocusTo } = navigation;
  useEffect(() => {
    if (selectedSlug) setOverlayOpen(false);
  }, [selectedSlug]);

  // The scale bar under the title block: prints and depths keep away from it too.
  const occupiedRects = useMemo(() => withScaleBar(reservedRects), [reservedRects]);
  const compact = useCompactScreen(albumComposition.compactQuery);
  const sheet = useCompactScreen(albumComposition.sheetQuery);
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

  function openMenu() {
    if (selectedSlug) return;
    setOverlayOpen(true);
  }

  function navigateToCatalogue(event) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    window.setTimeout(focusCatalogueHeading, 0);
  }

  return (
    <div
      className="photo-atlas personal-theme"
      data-personal-theme="photography"
      data-revealed={revealed ? '' : undefined}
      data-entrance={entrance ? '' : undefined}
    >
      <section className="photo-atlas__chart" aria-labelledby="photo-atlas-title">
        <AtlasStage
          geometry={geometry}
          stageElementRef={stageElementRef}
          labelExclusions={labelExclusions}
          sheet={sheet}
          renderFooter={() => (
            <div className="photo-atlas__chart-footer" data-atlas-footer>
              <AllSeriesLink onNavigate={navigateToCatalogue} reserved />
              <CompassMenu buttonRef={compassRef} expanded={overlayOpen} onOpen={openMenu} />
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
                cards={availableCards}
                categories={categories}
                stageSize={size}
                frame={frame}
                reservedRects={occupiedRects}
                onPlacementChange={handlePlacementChange}
                selectedSlug={selectedSlug}
                onSelect={openFromEvent}
                dialogId="photo-atlas-album"
              />
            </>
          )}
        />
      </section>

      {overlayOpen && <AtlasMenu onClose={closeMenu} compassRef={compassRef} />}

      {selectedSlug && (
        <AlbumOverlay
          slug={selectedSlug}
          albumSource={albumSource}
          r2PublicUrl={r2PublicUrl}
          loading={loading}
          siteName={site.name}
          onClose={closeAlbum}
          returnFocusTo={returnFocusTo.current}
          fallbackFocusRef={compassRef}
        />
      )}

      <SeriesList
        cards={cards}
        categories={categories}
        loading={loading}
        albumsError={albumsError}
        selectedSlug={selectedSlug}
        onSelect={openFromEvent}
        dialogId="photo-atlas-album"
      />
      <AtlasSources geometry={geometry} geometryError={geometryError} />
    </div>
  );
}
