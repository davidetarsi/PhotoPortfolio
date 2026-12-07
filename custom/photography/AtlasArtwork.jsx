import { useId, useLayoutEffect, useRef, useState } from 'react';
import { overlaps } from './geo/rects.js';
import { projectPosition } from './geo/projection.js';
import { chartMarks } from '../data/chart-marks.config.js';
import { personalTexts } from '../texts.it.js';

const EMPTY_EXCLUSIONS = Object.freeze([]);

const round = value => Math.round(value * 10) / 10;

// The signs of a printed chart, drawn around their point at screen size.
function ChartSign({ kind }) {
  if (kind === 'lighthouse')
    return (
      <>
        <path className="photo-atlas__sign-flare" d="M0 0q16-15 34-9q-13 11-34 9z" />
        <path
          className="photo-atlas__sign-ink"
          d="M0-7V7M-6.7-2.2 6.7 2.2M-4.1 5.7 4.1-5.7M-6.7 2.2 6.7-2.2M-4.1-5.7 4.1 5.7"
        />
        <circle className="photo-atlas__sign-dot" r="2.2" />
      </>
    );
  if (kind === 'anchorage')
    return (
      <path
        className="photo-atlas__sign-accent"
        d="M0-8a2.2 2.2 0 1 1 0 .1M0-5.8V8M-4-3.5H4M-7 3q2 5 7 5t7-5"
      />
    );
  if (kind === 'wreck') return <path className="photo-atlas__sign-ink" d="M-12 0H12M-6-5V5M0-6V6M6-5V5" />;
  return <path className="photo-atlas__sign-ink" d="M-4.5 0H4.5M0-4.5V4.5" />;
}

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
      // Depth labels, depths in the sea and chart signs give way to prints and reserved areas.
      const labels = [...stage.querySelectorAll('[data-depth-label], [data-sounding], [data-chart-mark]')];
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
  // Written and drawn at screen size, so they read the same on a phone and a wide screen.
  const depthLabelCount = geometry.depthLabels.length;
  const soundings = geometry.soundings ?? [];
  const marks = chartMarks
    .map(mark => ({ kind: mark.kind, ...projectPosition(mark.at, geometry.frame) }))
    .filter(mark => Number.isFinite(mark.x) && Number.isFinite(mark.y));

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
      <g className="photo-atlas__soundings">
        {soundings.map((sounding, index) => (
          <text
            data-sounding
            key={`sounding-${index}`}
            x={round(offsetX + sounding.x * scale)}
            y={round(offsetY + sounding.y * scale)}
            visibility={hiddenLabels[depthLabelCount + index] ? 'hidden' : undefined}
          >
            {sounding.depth}
          </text>
        ))}
      </g>
      <g className="photo-atlas__signs">
        {marks.map((mark, index) => (
          <g
            data-chart-mark={mark.kind}
            key={`mark-${index}`}
            transform={`translate(${round(offsetX + mark.x * scale)} ${round(offsetY + mark.y * scale)})`}
            visibility={hiddenLabels[depthLabelCount + soundings.length + index] ? 'hidden' : undefined}
          >
            <ChartSign kind={mark.kind} />
          </g>
        ))}
      </g>
    </svg>
  );
}

// The compass rose of the chart, which is also the menu button: eight points, each with a
// light and a dark half, a ring graduated in 64 ticks and the north above it.
const ROSE_TICKS = Array.from({ length: 64 }, (_, index) => {
  const angle = (index / 64) * Math.PI * 2;
  const inner = index % 8 === 0 ? 36 : 39;
  const point = radius => [Math.cos(angle) * radius, Math.sin(angle) * radius].map(v => v.toFixed(2));
  return { from: point(inner), to: point(42) };
});
const ROSE_POINTS = Array.from({ length: 8 }, (_, index) => {
  const angle = (index / 8) * Math.PI * 2 - Math.PI / 2;
  const length = index % 2 ? 20 : 34;
  const at = (radius, turn) =>
    [Math.cos(angle + turn) * radius, Math.sin(angle + turn) * radius].map(v => v.toFixed(2));
  const tip = at(length, 0);
  return { tip, left: at(4.5, -Math.PI / 2), right: at(4.5, Math.PI / 2), major: index % 2 === 0 };
});

export function CompassArtwork() {
  return (
    <svg className="photo-atlas__compass-artwork" viewBox="0 0 100 108" aria-hidden="true" focusable="false">
      <text className="photo-atlas__compass-north" x="50" y="10" textAnchor="middle">
        {personalTexts.photography.atlas.north}
      </text>
      <g className="photo-atlas__compass-rose" transform="translate(50 58)">
        <circle className="photo-atlas__compass-ring" r="45" />
        <circle className="photo-atlas__compass-inner" r="42" />
        {ROSE_TICKS.map(({ from, to }, index) => (
          <line
            key={index}
            className="photo-atlas__compass-tick"
            x1={from[0]}
            y1={from[1]}
            x2={to[0]}
            y2={to[1]}
          />
        ))}
        {ROSE_POINTS.map(({ tip, left, right, major }, index) => (
          <g key={index} className="photo-atlas__compass-point" data-major={major ? '' : undefined}>
            <path className="photo-atlas__compass-point-light" d={`M0 0L${left}L${tip}Z`} />
            <path className="photo-atlas__compass-point-dark" d={`M0 0L${right}L${tip}Z`} />
          </g>
        ))}
        <circle className="photo-atlas__compass-center" r="2.5" />
      </g>
    </svg>
  );
}
