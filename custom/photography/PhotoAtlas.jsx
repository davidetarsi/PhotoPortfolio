import './photo-atlas.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AtlasStage } from './geo/AtlasStage.jsx';
import { CompassMenu } from './CompassMenu.jsx';
import { PersonalDialog } from '../ui/PersonalDialog.jsx';
import { navigationItems } from '../navigation/personal-links.js';
import { SeriesList } from './SeriesList.jsx';
import { AlbumComposition } from './composition/AlbumComposition.jsx';
import { AlbumOverlay } from './album/AlbumOverlay.jsx';
import { useAlbumNavigation } from './album/useAlbumNavigation.js';
import { sameRects } from './geo/rects.js';
import { useAtlasGeometry } from './geo/useAtlasGeometry.js';
import { useReservedRects } from './geo/useReservedRects.js';
import { personalTexts } from '../texts.it.js';

const atlasTexts = personalTexts.photography.atlas;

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

// The compass menu: the site's sections and the way down to the catalogue.
function AtlasMenu({ onClose, compassRef, onNavigateCatalogue }) {
  return (
    <PersonalDialog
      id="photo-atlas-menu"
      title={atlasTexts.menu}
      onClose={onClose}
      returnFocusTo={compassRef.current}
      fallbackFocusRef={compassRef}
    >
      <nav aria-label={personalTexts.common.mainNavigation} className="photo-atlas__menu-links">
        {navigationItems(window.location.pathname).map(item => (
          <a key={item.href} href={item.href} aria-current={item.current ? 'page' : undefined}>
            {item.label}
          </a>
        ))}
      </nav>
      <AllSeriesLink onNavigate={onNavigateCatalogue} />
    </PersonalDialog>
  );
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
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [placedRects, setPlacedRects] = useState([]);
  const stageElementRef = useRef(null);
  const reservedRects = useReservedRects(stageElementRef, geometry, geometryError);
  const compassRef = useRef(null);
  const closeMenu = useCallback(() => setOverlayOpen(false), []);
  const focusCatalogueHeading = useCallback(() => {
    const heading = document.getElementById('photo-albums-title');
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView?.({ block: 'start', behavior: 'auto' });
  }, []);
  const focusAfterAlbumClose = useCallback(({ coldEntry: cold = false } = {}) => {
    if (window.location.hash === '#photo-albums') {
      const heading = document.getElementById('photo-albums-title');
      heading?.focus({ preventScroll: true });
      if (!cold) heading?.scrollIntoView?.({ block: 'start', behavior: 'auto' });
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

  const labelExclusions = useMemo(() => [...reservedRects, ...placedRects], [reservedRects, placedRects]);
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
    if (event.currentTarget.closest('dialog')) setOverlayOpen(false);
    window.setTimeout(focusCatalogueHeading, 0);
  }

  return (
    <div className="photo-atlas personal-theme" data-personal-theme="photography">
      <section className="photo-atlas__chart" aria-labelledby="photo-atlas-title">
        <AtlasStage
          geometry={geometry}
          geometryError={geometryError}
          stageElementRef={stageElementRef}
          labelExclusions={labelExclusions}
          renderFooter={({ attribution }) => (
            <div className="photo-atlas__chart-footer" data-atlas-footer>
              <AllSeriesLink onNavigate={navigateToCatalogue} reserved />
              {attribution}
            </div>
          )}
          renderSeries={size => (
            <>
              <div className="photo-atlas__intro">
                <div className="photo-atlas__chart-heading" data-atlas-reserved="intro">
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
                reservedRects={reservedRects}
                onPlacementChange={handlePlacementChange}
                selectedSlug={selectedSlug}
                onSelect={openFromEvent}
                dialogId="photo-atlas-album"
              />
              <div className="photo-atlas__chart-decoration-space photo-atlas__compass-controls">
                <CompassMenu buttonRef={compassRef} expanded={overlayOpen} onOpen={openMenu} />
              </div>
            </>
          )}
        />
      </section>

      {overlayOpen && (
        <AtlasMenu onClose={closeMenu} compassRef={compassRef} onNavigateCatalogue={navigateToCatalogue} />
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
    </div>
  );
}
