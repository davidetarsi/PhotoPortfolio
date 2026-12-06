import { rhumbLines, routePath, routePoints } from './route.js';

/** Radius of the hand-drawn circle around each route point, in px. */
const CIRCLE = 15;

// A circle drawn in one stroke that does not quite close.
function handCircle({ x, y }) {
  return `M${x - CIRCLE} ${y + 2}a${CIRCLE} ${CIRCLE * 0.9} 0 1 1 ${CIRCLE * 0.35} ${CIRCLE * 0.72}`;
}

// The centre of the rose in the menu button: the rose (viewBox 100 × 108, ring centred at
// 50, 58) sits on the button's left and sets its height (AtlasArtwork.jsx, CompassArtwork).
function roseCenter(button) {
  if (!(button?.height > 0)) return null;
  return { x: button.left + (button.height * 100) / 108 / 2, y: button.top + (button.height * 58) / 108 };
}

/**
 * Marks drawn by hand on the chart, under the prints and the title block: the rhumb lines
 * leaving the compass rose, and the red pencil route through the featured albums, each
 * album's point circled and numbered in the order the prints are laid out.
 * @param {{
 *   stageSize: {width: number, height: number},
 *   placedRects: Array<{slug: string, left: number, top: number, width: number, height: number}>,
 *   reservedRects: Array<{id?: string, left: number, top: number, width: number, height: number}>,
 * }} props
 */
export function ChartMarks({ stageSize, placedRects, reservedRects }) {
  const { width, height } = stageSize ?? {};
  if (!(width > 0 && height > 0)) return null;
  const center = roseCenter(reservedRects.find(rect => rect.id === 'compass'));
  const rhumbs = center ? rhumbLines(center, stageSize) : [];
  const points = routePoints(placedRects, stageSize);
  const route = routePath(points, stageSize);
  return (
    <svg
      className="photo-atlas__marks"
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      focusable="false"
    >
      <g className="photo-atlas__rhumbs">
        {rhumbs.map((line, index) => (
          <line
            key={index}
            data-rhumb
            data-major={line.major ? '' : undefined}
            x1={line.x1}
            y1={line.y1}
            x2={line.x2}
            y2={line.y2}
          />
        ))}
      </g>
      <g className="photo-atlas__route">
        {route && <path data-route d={route} />}
        {points.map((point, index) => (
          <g key={index}>
            <path data-route-circle d={handCircle(point)} />
            <circle className="photo-atlas__route-dot" cx={point.x} cy={point.y} r="3" />
            <text data-route-number x={point.x + CIRCLE + 6} y={point.y + 7}>
              {index + 1}
            </text>
          </g>
        ))}
      </g>
    </svg>
  );
}
