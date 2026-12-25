import { useId } from 'react';
import { rhumbLines, routePath, routePoints } from './route.js';
import { scaleBar, scaleBarBox, withScaleBar } from './scale.js';
import { personalTexts } from '../../texts.it.js';
import { Islands } from './Islands.jsx';
import { islandPlacements, islandSpots } from './islands.js';

// The centre of the rose in the menu button: the rose (viewBox 100 × 108, ring centred at
// 50, 58) sits on the button's left and sets its height (AtlasArtwork.jsx, CompassArtwork).
function roseCenter(button) {
  if (!(button?.height > 0)) return null;
  return { x: button.left + (button.height * 100) / 108 / 2, y: button.top + (button.height * 58) / 108 };
}

/**
 * Marks drawn on the chart, under the prints and the title block: the rhumb lines leaving the
 * compass rose, the islands (always the same; the albums are taped over them) and the red
 * pencil route from island to island, up to the last album's. The stops carry no number: the
 * route links the albums, it does not tell an order.
 * @param {{
 *   stageSize: {width: number, height: number},
 *   placedRects: Array<{slug: string, left: number, top: number, width: number, height: number}>,
 *     only their number counts: the route runs to the island of the last one.
 *   reservedRects: Array<{id?: string, left: number, top: number, width: number, height: number}>,
 *   perMile?: number,
 *   compact?: boolean,
 *   frame?: {left: number, top: number, width: number, height: number, unit: number},
 * }} props - `perMile`: screen pixels for one nautical mile, for the scale under the title;
 *   `compact`: phones and small screens, with their own island spots and the islet; `frame`:
 *   on phones the fixed sheet the spots are shares of (geo/sheet.js), else the stage.
 */
export function ChartMarks({ stageSize, placedRects, reservedRects, perMile = 0, compact = false, frame }) {
  const penId = `route-pen-${useId().replace(/:/g, '')}`;
  const { width, height } = stageSize ?? {};
  if (!(width > 0 && height > 0)) return null;
  const center = roseCenter(reservedRects.find(rect => rect.id === 'compass'));
  const rhumbs = center ? rhumbLines(center, stageSize) : [];
  // The chart is the same whatever the albums: the islands stand on their spots and the route
  // runs along them up to the last album's island (Davide, 15/12/2026).
  const placements = islandPlacements(stageSize, {
    compact,
    reservedRects: withScaleBar(reservedRects),
    frame,
  });
  const area = frame ?? { left: 0, top: 0, width, height };
  const points = routePoints(islandSpots(placedRects.length, { compact }), stageSize, area);
  const route = routePath(points, stageSize, area);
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
      </g>
    </svg>
  );
}
