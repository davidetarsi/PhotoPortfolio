import { useRef } from 'react';
import { atlasMapConfig, atlasMapViewConfig } from '../../data/atlas-map.config.js';
import { createAtlasFrame } from './projection.js';
import { AtlasArtwork } from '../AtlasArtwork.jsx';
import { useAtlasViewport } from './useAtlasViewport.js';
import { personalTexts } from '../../texts.it.js';

const t = personalTexts.photography.attribution;
const fallbackFrame = createAtlasFrame(atlasMapConfig.bounds, atlasMapConfig.width);
const EMPTY_EXCLUSIONS = Object.freeze([]);

export function AtlasStage({
  geometry,
  renderSeries,
  renderFooter,
  labelExclusions = EMPTY_EXCLUSIONS,
  geometryError = false,
  stageElementRef,
}) {
  const stageRef = useRef(null);
  const viewport = useAtlasViewport(stageRef, geometry?.frame ?? fallbackFrame, atlasMapViewConfig);
  const size = viewport ? { width: viewport.width, height: viewport.height } : { width: 0, height: 0 };
  const attribution = (
    <details className="photo-atlas__attribution" data-atlas-reserved="attribution">
      <summary>{t.summary}</summary>
      {geometry ? (
        <>
          <p>
            {geometry.attribution.land} {geometry.attribution.bathymetry}{' '}
            {t.stride(geometry.attribution.stride)}
          </p>
          <p>{t.note}</p>
        </>
      ) : geometryError ? (
        <p>{t.unavailable}</p>
      ) : (
        <p>{t.loading}</p>
      )}
    </details>
  );

  return (
    <div
      ref={element => {
        stageRef.current = element;
        if (stageElementRef) stageElementRef.current = element;
      }}
      className="photo-atlas__chart-stage"
      data-atlas-stage
    >
      <AtlasArtwork geometry={geometry} viewport={viewport} labelExclusions={labelExclusions} />
      {renderSeries?.(size)}
      {renderFooter ? (
        renderFooter({ attribution })
      ) : (
        <div className="photo-atlas__chart-footer">{attribution}</div>
      )}
    </div>
  );
}
