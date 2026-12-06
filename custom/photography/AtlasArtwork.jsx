import { useId, useLayoutEffect, useRef, useState } from 'react';
import { overlaps } from './geo/rects.js';

const EMPTY_EXCLUSIONS = Object.freeze([]);

export function AtlasArtwork({ geometry, viewport, labelExclusions = EMPTY_EXCLUSIONS }) {
  const uniqueId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const clipId = `atlas-water-${uniqueId}`;
  const oceanMaskId = `atlas-ocean-${uniqueId}`;
  const svgRef = useRef(null);
  const [hiddenLabels, setHiddenLabels] = useState([]);

  useLayoutEffect(() => {
    let active = true;
    const updateLabels = () => {
      if (!active) return;
      const stage = svgRef.current?.closest('[data-atlas-stage]');
      const stageRect = stage?.getBoundingClientRect();
      if (!stageRect) return;
      const labels = [...stage.querySelectorAll('[data-depth-label]')];
      const next = labels.map(label => {
        const rect = label.getBoundingClientRect();
        const local = {
          left: rect.left - stageRect.left,
          top: rect.top - stageRect.top,
          right: rect.right - stageRect.left,
          bottom: rect.bottom - stageRect.top,
        };
        return labelExclusions.some(excluded => overlaps(local, excluded));
      });
      setHiddenLabels(previous =>
        previous.length === next.length && previous.every((value, index) => value === next[index])
          ? previous
          : next,
      );
    };
    updateLabels();
    const fonts = typeof document !== 'undefined' ? document.fonts : null;
    fonts?.ready?.then(updateLabels);
    fonts?.addEventListener?.('loadingdone', updateLabels);
    return () => {
      active = false;
      fonts?.removeEventListener?.('loadingdone', updateLabels);
    };
  }, [
    geometry,
    labelExclusions,
    viewport?.width,
    viewport?.height,
    viewport?.scale,
    viewport?.offsetX,
    viewport?.offsetY,
  ]);

  if (!geometry || !viewport) return null;
  const { width, height, scale, offsetX, offsetY } = viewport;
  const transform = `translate(${offsetX} ${offsetY}) scale(${scale})`;

  return (
    <svg
      ref={svgRef}
      className="photo-atlas__cartography"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <clipPath id={clipId} clipPathUnits="userSpaceOnUse">
          <path d={geometry.validWaterPaths.join('')} clipRule="evenodd" />
        </clipPath>
        <mask
          id={oceanMaskId}
          maskUnits="userSpaceOnUse"
          x="0"
          y="0"
          width={geometry.frame.width}
          height={geometry.frame.height}
        >
          <rect x="0" y="0" width={geometry.frame.width} height={geometry.frame.height} fill="white" />
          <path d={geometry.landPaths.join('')} fill="black" fillRule="evenodd" />
        </mask>
      </defs>
      <g data-geographic-layer transform={transform}>
        <g clipPath={`url(#${clipId})`} mask={`url(#${oceanMaskId})`}>
          {geometry.depthBands.map(band => (
            <path
              className={`photo-atlas__depth-band photo-atlas__depth-band--${band.minDepth}`}
              key={`band-${band.minDepth}`}
              d={band.paths.join('')}
            />
          ))}
          {geometry.isobates.map(line => (
            <path className="photo-atlas__contour" key={`depth-${line.depth}`} d={line.paths.join('')} />
          ))}
        </g>
        <path className="photo-atlas__grid" d={geometry.gridPaths.join('')} />
        <g className="photo-atlas__land" fillRule="evenodd">
          {geometry.landPaths.map((path, index) => (
            <path key={`land-${index}`} d={path} />
          ))}
        </g>
        <path className="photo-atlas__coast" d={geometry.coastPaths.join('')} />
        <g className="photo-atlas__grid-labels">
          {geometry.gridLabels.map((label, index) => (
            <text key={`grid-label-${index}`} x={label.x} y={label.y}>
              {label.text}
            </text>
          ))}
        </g>
        <g className="photo-atlas__depth-labels">
          {geometry.depthLabels.map((label, index) => (
            <text
              data-depth-label
              x={label.x}
              y={label.y}
              visibility={hiddenLabels[index] ? 'hidden' : undefined}
              key={`depth-label-${label.depth}-${index}`}
            >
              {label.text}
            </text>
          ))}
        </g>
      </g>
    </svg>
  );
}

export function CompassArtwork() {
  return (
    <svg className="photo-atlas__compass-artwork" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <g className="photo-atlas__compass-rose" transform="translate(50 50)">
        <circle className="photo-atlas__compass-ring" r="46" />
        <circle className="photo-atlas__compass-inner" r="34" />
        <path className="photo-atlas__compass-cardinal" d="M0-30 7 0 0 30-7 0z" />
        <path className="photo-atlas__compass-cross" d="M-28 0h56M0-28v56" />
        <circle className="photo-atlas__compass-center" r="4" />
      </g>
    </svg>
  );
}
