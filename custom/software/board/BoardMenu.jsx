import './board-menu.css';
import { useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { SiteMenu } from '../../navigation/SiteMenu.jsx';
import { personalTexts } from '../../texts.it.js';
import { groundTiles, menuTraces } from './board-build.js';

/** How long the menu takes to come apart, in ms (board-menu.css). */
export const BOARD_MENU_CLOSE_MS = 500;

// Layout positions, not boxes on screen: the entries are still moving when this is read.
const layoutBox = ({ offsetLeft, offsetTop, offsetWidth, offsetHeight }) => ({
  left: offsetLeft,
  top: offsetTop,
  width: offsetWidth,
  height: offsetHeight,
});

function measure(layer, button) {
  const surface = layer.closest('.personal-dialog__surface');
  const tiles = [...surface.querySelectorAll('nav > *')].map(layoutBox);
  const { offsetWidth: width, offsetHeight: height } = surface;
  if (!width || !height || tiles.length === 0) return null;
  const sheet = surface.getBoundingClientRect();
  const chip = (button?.querySelector('svg') ?? button)?.getBoundingClientRect() ?? sheet;
  const inside = (value, most) => Math.min(most, Math.max(0, value));
  return {
    width,
    height,
    tiles,
    origin: {
      x: inside(chip.left + chip.width / 2 - sheet.left, width),
      y: inside(chip.top + chip.height / 2 - sheet.top, height),
    },
  };
}

/** Ground and traces of the sheet, drawn for its real size. Nothing here is to be read. */
function Build({ buttonRef }) {
  const layerRef = useRef(null);
  const [sheet, setSheet] = useState(null);

  useLayoutEffect(() => {
    if (typeof ResizeObserver !== 'function') return undefined;
    // The sheet has a size only once the dialog is open: the observer tells, before the paint.
    const observer = new ResizeObserver(() => {
      const next = measure(layerRef.current, buttonRef.current);
      flushSync(() => setSheet(next));
    });
    observer.observe(layerRef.current);
    return () => observer.disconnect();
  }, [buttonRef]);

  const ground = sheet && groundTiles(sheet);
  return (
    <div className="board-sheet__build" ref={layerRef}>
      {sheet && (
        <>
          <div
            className="board-sheet__ground"
            style={{
              gridTemplateColumns: `repeat(${ground.cols}, 1fr)`,
              gridTemplateRows: `repeat(${ground.rows}, 1fr)`,
            }}
          >
            {ground.cells.map((far, index) => (
              <i key={index} style={{ '--d': far }} />
            ))}
          </div>
          <svg className="board-sheet__traces" viewBox={`0 0 ${sheet.width} ${sheet.height}`}>
            {menuTraces(sheet).map(({ points, main, end, start, span }, index) => {
              const d = `M${points.map(point => point.join(' ')).join(' L')}`;
              const [x, y] = points.at(-1);
              return (
                <g key={index} data-main={main ? '' : undefined} style={{ '--a': start, '--b': span }}>
                  <path pathLength="1" d={d} />
                  <path className="board-sheet__spark" pathLength="1" d={d} />
                  {end && <circle cx={x} cy={y} r="3" />}
                </g>
              );
            })}
          </svg>
        </>
      )}
    </div>
  );
}

/** The menu of the software page: it builds itself out of the chip that opens it. */
export function BoardMenu({ onClose, buttonRef, onNavigate }) {
  return (
    <SiteMenu
      id="board-menu"
      title={personalTexts.software.board.menu}
      theme="software"
      onClose={onClose}
      buttonRef={buttonRef}
      closeMs={BOARD_MENU_CLOSE_MS}
      onNavigate={onNavigate}
      linksClassName="board-sheet__links"
      decoration={<Build buttonRef={buttonRef} />}
    />
  );
}
