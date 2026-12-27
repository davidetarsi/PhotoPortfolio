import './unroll.css';
import { useEffect, useRef, useState } from 'react';
import { PhotoChart } from '../../../photography/PhotoChart.jsx';
import { useFontsReady } from '../../../photography/useFontsReady.js';

/** How long the chart takes to come down, with its delay (unroll.css), in ms. */
export const UNROLL_MS = 1750;
/** Longest wait for the chart's fonts before it starts anyway, in ms. */
const FONTS_CAP_MS = 500;
/** Animations stop in a tab left behind: the page changes anyway, this long after the end. */
const LATE_MS = 1500;

/**
 * The layer that covers the software page: the nautical chart comes down from the top, rolled
 * around its tube. It is the real chart without its prints, so when it is all down it is the
 * first thing the photography page shows; the title block and the prints are laid there.
 * @param {object} props
 * @param {object} props.data - `{site, geometry}` and the rest of what the page is left with.
 * @param {number} [props.width] - Of the page, without the scrollbar.
 * @param {boolean} props.going - False while the menu is open: the chart waits out of sight.
 * @param {() => void} props.onArrive
 */
export function Unroll({ data, width, going, onArrive }) {
  const fontsReady = useFontsReady(true);
  const [rolling, setRolling] = useState(false);
  const sheetRef = useRef(null);
  const arriveRef = useRef(onArrive);

  useEffect(() => {
    if (!going) return undefined;
    if (!fontsReady) {
      const fonts = setTimeout(() => setRolling(true), FONTS_CAP_MS);
      return () => clearTimeout(fonts);
    }
    // Two frames: a chart just mounted is painted first, or the roll would start with a jump.
    let frame = requestAnimationFrame(() => (frame = requestAnimationFrame(() => setRolling(true))));
    return () => cancelAnimationFrame(frame);
  }, [going, fontsReady]);

  useEffect(() => {
    if (!going) return undefined;
    const sheet = sheetRef.current;
    const onEnd = event => {
      if (event.target === sheet) arriveRef.current();
    };
    sheet.addEventListener('animationend', onEnd);
    const late = setTimeout(() => arriveRef.current(), FONTS_CAP_MS + UNROLL_MS + LATE_MS);
    return () => {
      sheet.removeEventListener('animationend', onEnd);
      clearTimeout(late);
    };
  }, [going]);

  return (
    <div
      className="unroll personal-theme"
      data-personal-theme="photography"
      data-going={going ? '' : undefined}
      data-rolling={rolling ? '' : undefined}
      inert
      style={{ width: width ? `${width}px` : undefined }}
    >
      <div className="unroll__sheet" ref={sheetRef}>
        <div className="unroll__window">
          <div className="unroll__still">
            <div className="photo-atlas personal-theme" data-personal-theme="photography" data-revealed="">
              <PhotoChart site={data.site} geometry={data.geometry} />
            </div>
          </div>
        </div>
        <div className="unroll__tube" />
      </div>
    </div>
  );
}
