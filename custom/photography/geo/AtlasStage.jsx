import { useMemo, useRef } from 'react';
import { atlasMapConfig, atlasMapViewConfig } from '../../data/atlas-map.config.js';
import { createAtlasFrame } from './projection.js';
import { AtlasArtwork } from '../AtlasArtwork.jsx';
import { useAtlasViewport } from './useAtlasViewport.js';

const fallbackFrame = createAtlasFrame(atlasMapConfig.bounds, atlasMapConfig.width);
const EMPTY_EXCLUSIONS = Object.freeze([]);

export function AtlasStage({
  geometry,
  renderSeries,
  renderFooter,
  labelExclusions = EMPTY_EXCLUSIONS,
  stageElementRef,
}) {
  const stageRef = useRef(null);
  const viewport = useAtlasViewport(stageRef, geometry?.frame ?? fallbackFrame, atlasMapViewConfig);
  const size = viewport ? { width: viewport.width, height: viewport.height } : { width: 0, height: 0 };
  // Areas the depths keep out of: a list, or a function of the stage size for areas that move
  // with it (the free islands).
  const exclusions = useMemo(
    () =>
      typeof labelExclusions === 'function'
        ? labelExclusions({ width: size.width, height: size.height })
        : labelExclusions,
    [labelExclusions, size.width, size.height],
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
      <AtlasArtwork geometry={geometry} viewport={viewport} labelExclusions={exclusions} />
      {renderSeries?.(size, viewport)}
      {renderFooter?.()}
    </div>
  );
}
