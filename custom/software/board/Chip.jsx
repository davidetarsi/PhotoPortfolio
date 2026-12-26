import { projectHref } from '../addresses.js';
import { kicker } from '../data/public.js';
import { chipTitleSize } from './layout.js';

const place = ({ left, top, width, height, scale }) => ({ left, top, width, height, '--u': scale });

/** A big chip of the board: a project, and the way to its page. */
export function ProjectChip({ chip, project, categories, selected, onSelect, dialogId, still }) {
  const foot = kicker(project, categories);
  const titleId = `board-${chip.ref}`;
  const body = (
    <span className="board-chip__body">
      <span className="board-chip__ref" aria-hidden="true">
        {chip.ref}
      </span>
      <span
        className="board-chip__title"
        data-size={chipTitleSize(project.title)}
        id={still ? undefined : titleId}
      >
        {project.title}
      </span>
      {project.summary && <span className="board-chip__line">{project.summary}</span>}
      {foot && <span className="board-chip__kicker">{foot}</span>}
    </span>
  );
  const attributes = { className: 'board-chip', 'data-board-chip': chip.ref, style: place(chip) };
  if (still) return <div {...attributes}>{body}</div>;
  return (
    <a
      {...attributes}
      href={projectHref(project.slug)}
      aria-labelledby={titleId}
      aria-haspopup={onSelect ? 'dialog' : undefined}
      aria-controls={onSelect && selected ? dialogId : undefined}
      aria-expanded={onSelect ? selected : undefined}
      onClick={onSelect ? event => onSelect(project.slug, event) : undefined}
    >
      {body}
    </a>
  );
}

/** A place with no project: the same chip, dashed, with nothing to read or press. */
export function EmptyChip({ chip }) {
  return (
    <div
      className="board-chip board-chip--empty"
      data-board-chip={chip.ref}
      style={place(chip)}
      aria-hidden="true"
    >
      <span className="board-chip__body">
        <span className="board-chip__ref">{chip.ref}</span>
      </span>
    </div>
  );
}

const series = (from, step, count) => Array.from({ length: count }, (_, index) => from + index * step);

// The two small chips of the drawing, in its own px.
const SMALL = {
  wide: {
    U4: { width: 120, height: 112, pins: { x: series(12, 12, 9), y: series(12, 12, 8) } },
    U5: { width: 140, height: 104, balls: { x: series(14, 12, 10), y: series(14, 12, 6) } },
  },
  phone: { U4: { width: 48, height: 40, pins: { x: series(12, 9, 3), y: series(12, 9, 2) } } },
};

/** U4 and U5: components of the board, not projects. */
export function SmallChip({ chip, kind }) {
  const { width, height, pins, balls } = SMALL[kind][chip.ref];
  const mark = Math.min(14, height * 0.35);
  return (
    <svg
      className="board-small"
      data-board-chip={chip.ref}
      style={{ left: chip.left, top: chip.top, width: chip.width, height: chip.height }}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
    >
      {pins && (
        <g className="board-small__pins">
          {pins.x.map(x => (
            <path key={x} d={`M${x} -10 h5 v10 h-5 z M${x} ${height} h5 v10 h-5 z`} />
          ))}
          {pins.y.map(y => (
            <path key={y} d={`M-10 ${y} h10 v5 h-10 z M${width} ${y} h10 v5 h-10 z`} />
          ))}
        </g>
      )}
      <rect className="board-small__body" width={width} height={height} rx="5" />
      {balls &&
        balls.y.map(y =>
          balls.x.map(x => <circle key={`${x} ${y}`} className="board-small__ball" cx={x} cy={y} r="2.4" />),
        )}
      {pins && <circle className="board-small__mark" cx={mark} cy={mark} r="5" />}
      <text className="board-small__ref" x="8" y={height - (height > 60 ? 7 : 8)}>
        {chip.ref}
      </text>
    </svg>
  );
}
