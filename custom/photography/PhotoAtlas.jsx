import './photo-atlas.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import { PhotoChart } from './PhotoChart.jsx';
import { AtlasSources } from './geo/AtlasSources.jsx';
import { SiteMenu } from '../navigation/SiteMenu.jsx';
import { isPlainPrimary } from '../navigation/plain-click.js';
import { SeriesList } from './SeriesList.jsx';
import { useEntrance } from '../navigation/useEntrance.js';
import { usePassage } from '../navigation/passage/usePassage.jsx';
import { useFirstReveal } from './useFirstReveal.js';
import { useFontsReady } from './useFontsReady.js';
import { chartCards } from './composition/album-layout.js';
import { albumComposition } from '../data/photography-layout.config.js';
import { AlbumOverlay } from './album/AlbumOverlay.jsx';
import { useAlbumNavigation } from './album/useAlbumNavigation.js';
import { useAtlasGeometry } from './geo/useAtlasGeometry.js';
import { MENU_CLOSE_MS, MENU_EDGE, foldAt, middleCrease } from './menu/paper-fold.js';
import { personalTexts } from '../texts.it.js';

const atlasTexts = personalTexts.photography.atlas;

/** How long the entrance of the chart lasts (photo-atlas.css), with some margin, in ms. */
const ENTRANCE_MS = 2400;

// The compass menu: the site's sections on a sheet of chart paper. The title and the first
// links fold over the rest; the sheet unfolds as it rises, and folds back before it closes
// (paper-fold.js, photo-atlas.css).

/** Folds the sheet before it shows, and again when fonts or widths change its heights. */
function foldMenu(dialog) {
  const header = dialog.querySelector('.personal-dialog__header');
  header.style.clipPath = MENU_EDGE;
  const pieces = [header, ...dialog.querySelectorAll('.photo-atlas__menu-links > *')];
  const fold = () => foldAt(pieces, middleCrease(pieces));
  fold();
  let active = true;
  document.fonts?.ready?.then(() => active && fold());
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(fold) : null;
  observer?.observe(dialog);
  return () => {
    active = false;
    observer?.disconnect();
  };
}

function AtlasMenu({ onClose, compassRef, onNavigate }) {
  return (
    <SiteMenu
      id="photo-atlas-menu"
      title={atlasTexts.menu}
      onClose={onClose}
      buttonRef={compassRef}
      closeMs={MENU_CLOSE_MS}
      linksClassName="photo-atlas__menu-links"
      onOpened={foldMenu}
      onNavigate={onNavigate}
    />
  );
}

/** Focus goes to the heading, the page to the top of the catalogue, as the link itself does. */
function focusCatalogue({ scroll = true } = {}) {
  document.getElementById('photo-albums-title')?.focus({ preventScroll: true });
  if (scroll) document.getElementById('photo-albums')?.scrollIntoView?.({ block: 'start', behavior: 'auto' });
}

/**
 * The photography page: the chart, the menu, all the series and the album on top.
 * `arrived`: the page comes from the passage of the software page (navigation/passage/unroll/),
 * which left the bare chart on the screen: it is there at once, then its entrance plays.
 */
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
  arrived = false,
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
  // Arriving from the passage the bare chart is there at once; what is laid on it waits the same,
  // and until the chart has been measured: the title block turns while it is laid, and islands
  // and scale would make room for a turned one.
  const [measured, setMeasured] = useState(!arrived);
  useEffect(() => {
    if (measured || !fontsReady) return undefined;
    let frame = requestAnimationFrame(() => (frame = requestAnimationFrame(() => setMeasured(true))));
    return () => cancelAnimationFrame(frame);
  }, [measured, fontsReady]);
  const settled = useFirstReveal(chartDrawn && fontsReady && printSizesKnown && measured);
  const entrance = useEntrance(settled, ENTRANCE_MS);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const compassRef = useRef(null);
  const rootRef = useRef(null);
  const passage = usePassage(rootRef, '/software');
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

  function openMenu() {
    if (selectedSlug) return;
    passage.prepare();
    setOverlayOpen(true);
  }

  function navigateToCatalogue(event) {
    if (!isPlainPrimary(event)) return;
    window.setTimeout(focusCatalogueHeading, 0);
  }

  return (
    <div
      ref={rootRef}
      className="photo-atlas personal-theme"
      inert={passage.running}
      data-personal-theme="photography"
      data-revealed={arrived || settled ? '' : undefined}
      data-entrance={entrance ? '' : undefined}
      data-arrived={arrived ? (settled ? 'settled' : 'bare') : undefined}
    >
      <PhotoChart
        site={site}
        geometry={geometry}
        geometryError={geometryError}
        cards={availableCards}
        categories={categories}
        selectedSlug={selectedSlug}
        onSelect={openFromEvent}
        onAllSeries={navigateToCatalogue}
        menuButton={{ buttonRef: compassRef, expanded: overlayOpen, onOpen: openMenu }}
      />

      {overlayOpen && (
        <AtlasMenu onClose={closeMenu} compassRef={compassRef} onNavigate={passage.onNavigate} />
      )}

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
      {passage.layer}
    </div>
  );
}
