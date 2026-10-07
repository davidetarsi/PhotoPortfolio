import { useRef } from 'react';
import { atlasMapConfig, atlasMapViewConfig } from '../../data/atlas-map.config.js';
import { createAtlasFrame } from './projection.js';
import { AtlasArtwork } from '../AtlasArtwork.jsx';
import { useAtlasViewport } from './useAtlasViewport.js';

const fallbackFrame = createAtlasFrame(atlasMapConfig.bounds, atlasMapConfig.width);
const EMPTY_EXCLUSIONS = Object.freeze([]);

export function AtlasStage({ geometry, renderSeries, renderFooter, labelExclusions = EMPTY_EXCLUSIONS, geometryError = false, stageElementRef }) {
  const stageRef = useRef(null);
  const viewport = useAtlasViewport(stageRef, geometry?.frame ?? fallbackFrame, atlasMapViewConfig);
  const size = viewport ? { width: viewport.width, height: viewport.height } : { width: 0, height: 0 };
  const attribution = (
    <details className="photo-atlas__attribution" data-atlas-reserved="attribution">
      <summary>Fonti e limiti</summary>
      {geometry ? (
        <>
          <p>{geometry.attribution.land} {geometry.attribution.bathymetry} Stride raster: {geometry.attribution.stride} campioni.</p>
          <p>Carta illustrata con geometria geografica. Gli album sono disposti per composizione visiva, non per luogo di scatto. Non per navigazione.</p>
        </>
      ) : geometryError ? <p>La carta non è disponibile temporaneamente.</p> : <p>Caricamento delle fonti geografiche locali.</p>}
    </details>
  );

  return (
    <div ref={(element) => {
      stageRef.current = element;
      if (stageElementRef) stageElementRef.current = element;
    }} className="photo-atlas__chart-stage" data-atlas-stage>
      <AtlasArtwork geometry={geometry} viewport={viewport} labelExclusions={labelExclusions} />
      {renderSeries?.(size)}
      {renderFooter ? renderFooter({ attribution }) : <div className="photo-atlas__chart-footer">{attribution}</div>}
    </div>
  );
}
