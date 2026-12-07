import { useId } from 'react';
import { rhumbLines, routePath, routePoints } from './route.js';
import { scaleBar, scaleBarBox, withScaleBar } from './scale.js';
import { personalTexts } from '../../texts.it.js';
import { Islands } from './Islands.jsx';
import { islandPlacements } from './islands.js';

/** The number of each stop is written left of the tape, this far from the print's middle, in px. */
const NUMBER_OFFSET = 40;
/** Entrance (photo-atlas.css): the pencil starts at 1.45 s and takes 1.1 s; each stop's number
 *  appears a little before the pencil reaches its island. */
const FIRST_CIRCLE_AT = 1.35;
const ROUTE_DRAW = 1.1;
const round2 = value => Math.round(value * 100) / 100;
const drawAt = (index, count) =>
  `${round2(FIRST_CIRCLE_AT + (count > 1 ? (index / (count - 1)) * ROUTE_DRAW : 0))}s`;

// The centre of the rose in the menu button: the rose (viewBox 100 × 108, ring centred at
// 50, 58) sits on the button's left and sets its height (AtlasArtwork.jsx, CompassArtwork).
function roseCenter(button) {
  if (!(button?.height > 0)) return null;
  return { x: button.left + (button.height * 100) / 108 / 2, y: button.top + (button.height * 58) / 108 };
}

/**
 * Marks drawn on the chart, under the prints and the title block: the rhumb lines leaving the
 * compass rose, the islands the albums are taped on (and the free ones), and the red pencil
 * route from island to island, each stop numbered by its tape in the order of the prints.
 * @param {{
 *   stageSize: {width: number, height: number},
 *   placedRects: Array<{slug: string, left: number, top: number, width: number, height: number}>,
 *   reservedRects: Array<{id?: string, left: number, top: number, width: number, height: number}>,
 *   perMile?: number,
 *   compact?: boolean,
 * }} props - `perMile`: screen pixels for one nautical mile, for the scale under the title;
 *   `compact`: phones and small screens, with their own island spots and the free islet.
 */
export function ChartMarks({ stageSize, placedRects, reservedRects, perMile = 0, compact = false }) {
  const penId = `route-pen-${useId().replace(/:/g, '')}`;
  const { width, height } = stageSize ?? {};
  if (!(width > 0 && height > 0)) return null;
  const center = roseCenter(reservedRects.find(rect => rect.id === 'compass'));
  const rhumbs = center ? rhumbLines(center, stageSize) : [];
  const placements = islandPlacements(placedRects, stageSize, {
    compact,
    reservedRects: withScaleBar(reservedRects),
  });
  const points = routePoints(placedRects);
  const route = routePath(points, stageSize);
  const intro = reservedRects.find(rect => rect.id === 'intro');
  const scale = intro ? scaleBar(perMile) : null;
  const box = intro ? scaleBarBox(intro) : null;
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
      <Islands placements={placements} />
      {scale && (
        <g
          className="photo-atlas__scale"
          data-scale-bar
          transform={`translate(${box.left + 4} ${box.top + 8})`}
        >
          {[0, 1, 2, 3, 4].map(step => (
            <rect
              key={step}
              data-filled={step % 2 ? undefined : ''}
              x={(scale.width / 5) * step}
              y="0"
              width={scale.width / 5}
              height="5"
            />
          ))}
          <text x="0" y="18">
            0
          </text>
          <text x={scale.width} y="18" textAnchor="end">
            {personalTexts.photography.atlas.scaleMiles(scale.miles)}
          </text>
        </g>
      )}
      <g className="photo-atlas__route">
        {route && (
          <>
            {/* The pencil the route is drawn with on the entrance: a mask along the route, with a
                normalised length so the drawing keeps its timing if the route moves. */}
            <mask id={penId} maskUnits="userSpaceOnUse">
              <path data-route-pen d={route} pathLength="1" />
            </mask>
            <path data-route d={route} mask={`url(#${penId})`} />
          </>
        )}
        {points.map((point, index) => (
          <g key={index} data-route-mark style={{ '--draw-at': drawAt(index, points.length) }}>
            <text
              data-route-number
              x={point.x - NUMBER_OFFSET}
              y={placedRects[index].top - 8}
              textAnchor="end"
            >
              {index + 1}
            </text>
          </g>
        ))}
      </g>
    </svg>
  );
}
