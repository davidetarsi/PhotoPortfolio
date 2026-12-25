import { islandOutline } from './islands.js';

/**
 * The islands of the chart, under the route and the prints: each with its shallow water, its
 * coast and its rocks in the sea, whole; prints are taped over them.
 * @param {{placements: Array<{number: number, shape: object, rect: object, scale: number, mirror: boolean}>}} props
 */
export function Islands({ placements }) {
  return (
    <g className="photo-atlas__islands">
      {placements.map(({ number, shape, rect, scale, mirror, cap }) => {
        const { path, rocks } = islandOutline(shape, rect, { scale, mirror, cap });
        return (
          <g key={number} data-island={number}>
            <path className="photo-atlas__island-shallow-far" d={path} />
            <path className="photo-atlas__island-shallow" d={path} />
            {rocks
              .filter(rock => !rock.cross)
              .map((rock, i) => (
                <circle
                  key={`s${i}`}
                  className="photo-atlas__island-rock-shallow"
                  cx={rock.x}
                  cy={rock.y}
                  r={rock.r + 5}
                />
              ))}
            <path className="photo-atlas__island-land" d={path} />
            {rocks.map((rock, i) =>
              rock.cross ? (
                <path
                  key={i}
                  className="photo-atlas__island-rock-awash"
                  d={`M${rock.x - 4},${rock.y}H${rock.x + 4}M${rock.x},${rock.y - 4}V${rock.y + 4}`}
                />
              ) : (
                <circle key={i} className="photo-atlas__island-rock" cx={rock.x} cy={rock.y} r={rock.r} />
              ),
            )}
          </g>
        );
      })}
    </g>
  );
}
