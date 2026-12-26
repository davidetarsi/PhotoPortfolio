import './board.css';
import desktopDrawing from './generated/board-desktop.svg?raw';
import phoneDrawing from './generated/board-phone.svg?raw';
import traces from './generated/traces.json';
import { featuredProjects } from '../data/public.js';
import { personalTexts } from '../../texts.it.js';
import { EmptyChip, ProjectChip, SmallChip } from './Chip.jsx';
import { DRAWINGS } from './layout.js';
import { MenuChip } from './MenuChip.jsx';

const t = personalTexts.software.board;
// Fixed files of this repository: the only markup set as HTML on the page.
const MARKUP = { desktop: { __html: desktopDrawing }, phone: { __html: phoneDrawing } };

const pathOf = points => `M${points.map(point => point.join(' ')).join(' L')}`;

/** The still drawing of the board, behind everything. */
export function Background({ background: { drawing, left, top, scale } }) {
  const { width, height } = DRAWINGS[drawing];
  return (
    <div
      className="board__drawing"
      aria-hidden="true"
      style={{ left, top, width: width * scale, height: height * scale }}
      dangerouslySetInnerHTML={MARKUP[drawing]}
    />
  );
}

/** The traces that leave the chips: they follow their chip on any screen. */
export function Fans({ chips, drawing }) {
  const { fans } = traces[drawing];
  return (
    <svg className="board__fans" aria-hidden="true">
      {chips.map(({ ref, left, top, scale }) => (
        <g key={ref} transform={`translate(${left} ${top}) scale(${scale})`}>
          {fans[ref].map(({ points }, index) => {
            const [x, y] = points.at(-1);
            return (
              <g key={index}>
                <path d={pathOf(points)} />
                <circle cx={x} cy={y} r="3.2" />
              </g>
            );
          })}
        </g>
      ))}
    </svg>
  );
}

/**
 * The board: the software projects as the chips of a circuit. The same component draws the page
 * and, `still`, the end of the passage from the photography page: no links, nothing to press.
 * @param {object} props
 * @param {object} props.doc - The projects (data/collection.js).
 * @param {{name: string}} props.site
 * @param {ReturnType<import('./layout.js').boardLayout> | null} props.layout
 * @param {{current: HTMLElement | null}} [props.stageRef]
 * @param {string | null} [props.selectedSlug]
 * @param {(slug: string, event: object) => void} [props.onSelect]
 * @param {string} [props.dialogId]
 * @param {{buttonRef: object, expanded: boolean, onOpen: () => void}} [props.menuButton]
 * @param {(event: object) => void} [props.onAllProjects]
 * @param {boolean} [props.still]
 */
export function Board({
  doc,
  site,
  layout,
  stageRef,
  selectedSlug = null,
  onSelect,
  dialogId,
  menuButton,
  onAllProjects,
  still = false,
}) {
  return (
    <div className="board" ref={stageRef} data-board={layout?.kind ?? ''}>
      {layout && (
        <Drawn
          {...{ doc, site, layout, selectedSlug, onSelect, dialogId, menuButton, onAllProjects, still }}
        />
      )}
    </div>
  );
}

function Drawn({ doc, site, layout, selectedSlug, onSelect, dialogId, menuButton, onAllProjects, still }) {
  const { kind, background, chips, title, menu } = layout;
  const projects = featuredProjects(doc);
  const menuBox = {
    left: menu.left,
    top: menu.top,
    width: menu.width,
    height: menu.height,
    '--u': menu.scale,
  };
  // On the passage nothing is a heading or a link: the page that follows has them.
  const [Title, All] = still ? ['p', 'span'] : ['h1', 'a'];
  return (
    <>
      <Background background={background} />
      <Fans chips={chips} drawing={background.drawing} />
      <header
        className="board__title"
        style={{ left: title.left, top: title.top, width: title.width, '--u': title.scale }}
      >
        <p className="board__eyebrow">{t.eyebrow}</p>
        <Title className="board__name" id={still ? undefined : 'board-title'}>
          {site.name}
        </Title>
        {doc.tagline && <p className="board__tagline">{doc.tagline}</p>}
        {kind !== 'low' && (
          <span className="board__ruler" aria-hidden="true">
            <i />
            <span>0</span>
            <span>{t.scale}</span>
          </span>
        )}
      </header>
      {chips.map((chip, index) => {
        if (chip.decorative) return <SmallChip key={chip.ref} chip={chip} kind={kind} />;
        const project = projects[index];
        if (!project) return <EmptyChip key={chip.ref} chip={chip} />;
        return (
          <ProjectChip
            key={chip.ref}
            chip={chip}
            project={project}
            categories={doc.categories}
            selected={selectedSlug === project.slug}
            onSelect={onSelect}
            dialogId={dialogId}
            still={still}
          />
        );
      })}
      <All
        className="board__all"
        href={still ? undefined : '#progetti'}
        aria-label={still ? undefined : t.allProjectsLabel}
        style={{ left: title.left, top: menu.top + menu.height / 2, '--u': title.scale }}
        onClick={onAllProjects}
      >
        {t.allProjects}
      </All>
      {still ? (
        <div className="board-menu" style={menuBox}>
          <MenuChip />
          <span>{t.menu}</span>
        </div>
      ) : (
        <button
          ref={menuButton?.buttonRef}
          className="board-menu"
          type="button"
          data-board-menu
          aria-expanded={menuButton?.expanded ?? false}
          style={menuBox}
          onClick={menuButton?.onOpen}
        >
          <MenuChip />
          <span>{t.menu}</span>
        </button>
      )}
    </>
  );
}
