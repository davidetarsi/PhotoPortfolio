import './passage.css';
import { useEffect, useRef } from 'react';
import { Board } from '../../software/board/Board.jsx';
import { useBoardLayout } from '../../software/board/useBoardLayout.js';
import { runPassage } from './draw.js';

/**
 * The layer that covers the chart: a still board with the real projects, uncovered piece by
 * piece. When it is whole it is the first thing the software page shows, so the change of page
 * is not seen. React only mounts it: the frames are drawn by draw.js.
 * @param {object} props
 * @param {object} props.data - From loadSoftware, with the projects read.
 * @param {HTMLImageElement} props.drawing
 * @param {number} [props.width] - Of the page, without the scrollbar.
 * @param {() => void} props.onArrive
 */
export function Passage({ data, drawing, width, onArrive }) {
  const rootRef = useRef(null);
  const stageRef = useRef(null);
  const layout = useBoardLayout(stageRef);
  const played = useRef(null);
  const arriveRef = useRef(onArrive);

  useEffect(() => {
    if (!layout) return undefined;
    // The screen turned or changed size half way: straight to the page.
    if (played.current && played.current !== layout) {
      arriveRef.current();
      return undefined;
    }
    played.current = layout;
    return runPassage({
      root: rootRef.current,
      layout,
      image: drawing,
      onDone: () => arriveRef.current(),
    });
  }, [layout, drawing]);

  return (
    <div
      className="passage personal-theme"
      data-personal-theme="software"
      ref={rootRef}
      style={{ width: width ? `${width}px` : undefined }}
    >
      <Board doc={data.projects.doc} site={data.site} layout={layout} stageRef={stageRef} still />
    </div>
  );
}
