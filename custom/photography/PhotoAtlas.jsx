import './photo-atlas.css';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AtlasStage } from './geo/AtlasStage.jsx';
import atlasGeometryUrl from './geo/generated/atlas-geometry.json?url';
import { CompassMenu } from './CompassMenu.jsx';
import { PersonalDialog } from '../ui/PersonalDialog.jsx';
import { personalLinks, normalizedPath } from '../navigation/personal-links.js';
import { SeriesList } from './SeriesList.jsx';
import { AlbumComposition } from './composition/AlbumComposition.jsx';
import { isValidAtlasFrame } from './geo/projection.js';
import { AlbumOverlay } from './album/AlbumOverlay.jsx';
import { useAlbumNavigation } from './album/useAlbumNavigation.js';
import { personalTexts } from '../texts.it.js';

const atlasTexts = personalTexts.photography.atlas;

function isPathList(value) {
  return Array.isArray(value) && value.every(path => typeof path === 'string');
}

function isLabelList(value) {
  return Array.isArray(value) && value.every(label => label && Number.isFinite(label.x) && Number.isFinite(label.y)
    && Number.isFinite(label.depth) && label.depth > 0 && typeof label.text === 'string');
}

function isAtlasGeometry(value) {
  if (!value || value.schemaVersion !== 1 || typeof value !== 'object') return false;
  if (!isValidAtlasFrame(value.frame)) return false;
  const layersValid = ['landPaths', 'coastPaths', 'gridPaths', 'validWaterPaths'].every(key => isPathList(value[key]))
    && Array.isArray(value.isobates) && value.isobates.every(layer => layer && Number.isFinite(layer.depth)
      && layer.depth > 0 && isPathList(layer.paths))
    && Array.isArray(value.depthBands) && value.depthBands.every(layer => layer && Number.isFinite(layer.minDepth)
      && layer.minDepth > 0 && isPathList(layer.paths));
  const labelsValid = Array.isArray(value.gridLabels) && value.gridLabels.every(label => label
    && Number.isFinite(label.x) && Number.isFinite(label.y) && typeof label.text === 'string')
    && isLabelList(value.depthLabels);
  const attributionValid = value.attribution && typeof value.attribution.land === 'string'
    && typeof value.attribution.bathymetry === 'string' && Number.isFinite(value.attribution.stride);
  return layersValid && labelsValid && attributionValid;
}

export function PhotoAtlas({ site, cards, albumsError, loading = false, geometry: suppliedGeometry = null,
  albumSource, r2PublicUrl, initialAlbumSlug = null }) {
  const [geometry, setGeometry] = useState(suppliedGeometry);
  const [geometryError, setGeometryError] = useState(false);
  useEffect(() => {
    if (suppliedGeometry) {
      if (isAtlasGeometry(suppliedGeometry)) {
        setGeometry(suppliedGeometry);
        setGeometryError(false);
      } else {
        setGeometry(null);
        setGeometryError(true);
      }
      return undefined;
    }
    if (typeof fetch !== 'function') return undefined;
    let active = true;
    const controller = new AbortController();
    fetch(atlasGeometryUrl, { signal: controller.signal }).then(response => {
      if (!response.ok) throw new Error(`atlas geometry request failed (${response.status})`);
      return response.json();
    }).then(value => {
      if (!isAtlasGeometry(value)) throw new TypeError('atlas geometry has an invalid schema');
      if (active) {
        setGeometry(value);
        setGeometryError(false);
      }
    }).catch(error => {
      if (active && error?.name !== 'AbortError') setGeometryError(true);
    });
    return () => { active = false; controller.abort(); };
  }, [suppliedGeometry]);
  const availableCards = loading || cards === null || albumsError ? [] : cards ?? [];
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [reservedRects, setReservedRects] = useState([]);
  const [placedRects, setPlacedRects] = useState([]);
  const stageElementRef = useRef(null);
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
    }
    else compassRef.current?.focus({ preventScroll: true });
  }, []);
  const navigation = useAlbumNavigation({ cards: availableCards, onCloseMenu: closeMenu,
    focusFallback: focusAfterAlbumClose, initialAlbumSlug, loading });
  const { selectedSlug, openFromEvent, close: closeAlbum, returnFocusTo } = navigation;
  useEffect(() => {
    if (selectedSlug) setOverlayOpen(false);
  }, [selectedSlug]);

  const labelExclusions = useMemo(() => [...reservedRects, ...placedRects], [reservedRects, placedRects]);
  const handlePlacementChange = useCallback((rects) => setPlacedRects((previous) => {
    const unchanged = previous.length === rects.length && previous.every((rect, index) => {
      const next = rects[index];
      return rect.slug === next.slug && ['left', 'top', 'width', 'height']
        .every((key) => Math.abs(rect[key] - next[key]) < 0.05);
    });
    return unchanged ? previous : rects;
  }), []);
  useLayoutEffect(() => {
    const stage = stageElementRef.current;
    if (!stage) return undefined;
    let active = true;
    const measure = () => {
      if (!active) return;
      const stageBounds = stage.getBoundingClientRect();
      const next = [...stage.querySelectorAll('[data-atlas-reserved]')].map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          left: rect.left - stageBounds.left,
          top: rect.top - stageBounds.top,
          width: rect.width,
          height: rect.height,
        };
      });
      setReservedRects((previous) => previous.length === next.length && previous.every((rect, index) =>
        ['left', 'top', 'width', 'height'].every((key) => Math.abs(rect[key] - next[index][key]) < 0.05))
        ? previous : next);
    };
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    observer?.observe(stage);
    stage.querySelectorAll('[data-atlas-reserved]').forEach((element) => observer?.observe(element));
    if (!observer) window.addEventListener('resize', measure);
    const fonts = document.fonts;
    fonts?.addEventListener?.('loadingdone', measure);
    fonts?.ready?.then(measure);
    measure();
    return () => {
      active = false;
      observer?.disconnect();
      if (!observer) window.removeEventListener('resize', measure);
      fonts?.removeEventListener?.('loadingdone', measure);
    };
  }, [geometry, geometryError]);

  function openMenu() {
    if (selectedSlug) return;
    setOverlayOpen(true);
  }

  function navigateToCatalogue(event) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (event.currentTarget.closest('dialog')) setOverlayOpen(false);
    window.setTimeout(focusCatalogueHeading, 0);
  }

  return (
    <div className="photo-atlas personal-theme" data-personal-theme="photography">
      <section className="photo-atlas__chart" aria-labelledby="photo-atlas-title">
        <AtlasStage geometry={geometry} geometryError={geometryError} stageElementRef={stageElementRef}
          labelExclusions={labelExclusions} renderFooter={({ attribution }) => (
            <div className="photo-atlas__chart-footer" data-atlas-footer>
              <a className="photo-atlas__all-series" href="#photo-albums" aria-label={atlasTexts.allSeriesLabel}
                data-all-series data-atlas-reserved="all-series" onClick={navigateToCatalogue}>{atlasTexts.allSeries}</a>
              {attribution}
            </div>
          )} renderSeries={(size) => (
          <>
            <div className="photo-atlas__intro">
              <div className="photo-atlas__chart-heading" data-atlas-reserved="intro">
                <p className="photo-atlas__eyebrow">{atlasTexts.eyebrow}</p>
                <h1 id="photo-atlas-title"><a className="photo-atlas__brand" href="/">{site.name}</a></h1>
                <p className="photo-atlas__bio">{site.bio}</p>
              </div>
            </div>
            <AlbumComposition cards={availableCards} stageSize={size} reservedRects={reservedRects}
              onPlacementChange={handlePlacementChange} selectedSlug={selectedSlug}
              onSelect={openFromEvent} dialogId="photo-atlas-album" />
            <div className="photo-atlas__chart-decoration-space photo-atlas__compass-controls">
              <CompassMenu buttonRef={compassRef} expanded={overlayOpen} onOpen={openMenu} />
            </div>
          </>
        )} />
      </section>

      {overlayOpen && (
        <PersonalDialog id="photo-atlas-menu" title={atlasTexts.menu} onClose={closeMenu}
          returnFocusTo={compassRef.current} fallbackFocusRef={compassRef}>
          <nav aria-label={personalTexts.common.mainNavigation} className="photo-atlas__menu-links">
            {personalLinks.map(link => (
              <a key={link.href} href={link.href} aria-current={link.matches(normalizedPath(window.location.pathname)) ? 'page' : undefined}>
                {link.label}
              </a>
            ))}
          </nav>
          <a className="photo-atlas__all-series"
            href="#photo-albums" aria-label={atlasTexts.allSeriesLabel} data-all-series onClick={navigateToCatalogue}>{atlasTexts.allSeries}</a>
        </PersonalDialog>
      )}

      {selectedSlug && (
        <AlbumOverlay slug={selectedSlug} albumSource={albumSource} r2PublicUrl={r2PublicUrl} loading={loading}
          siteName={site.name}
          onClose={closeAlbum}
          returnFocusTo={returnFocusTo.current} fallbackFocusRef={compassRef} />
      )}

      <SeriesList cards={cards} loading={loading} albumsError={albumsError} selectedSlug={selectedSlug}
        onSelect={openFromEvent} dialogId="photo-atlas-album" />
    </div>
  );
}
