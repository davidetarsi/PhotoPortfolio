import './share-card.css';
import { Background, Fans } from '../board/Board.jsx';

/** The share image, in px (og:image). */
export const SHARE_SIZE = Object.freeze({ width: 1200, height: 630 });
// The third chip of the board, grown: its fan of traces runs to every side of it.
const CHIP = { ref: 'U3', left: 780, top: 165, width: 300, height: 300, scale: 300 / 210 };
const DRAWING = { drawing: 'desktop', left: 0, top: -60, scale: 1200 / 1280 };

/**
 * The picture shown when a link to the software pages is shared: the board with the title block
 * on the left, as on the chart's picture, and one big chip on the right. No project: they change
 * from the dashboard, and those with a photo show their own.
 * @param {{name: string, eyebrow: string, chip: string, fontsReady?: boolean}} props
 */
export function ShareCard({ name, eyebrow, chip, fontsReady = false }) {
  const { left, top, width, height, scale } = CHIP;
  return (
    <div
      className="personal-theme board board-share"
      data-personal-theme="software"
      data-share-card
      data-share-ready={fontsReady ? '' : undefined}
      style={{ width: SHARE_SIZE.width, height: SHARE_SIZE.height }}
    >
      <Background background={DRAWING} />
      <Fans chips={[CHIP]} drawing="desktop" />
      <div className="board__title board-share__title">
        <p className="board__eyebrow">{eyebrow}</p>
        <p className="board__name">{name}</p>
      </div>
      <div className="board-chip" style={{ left, top, width, height, '--u': scale }}>
        <span className="board-chip__body">
          <span className="board-chip__title">{chip}</span>
        </span>
      </div>
    </div>
  );
}
