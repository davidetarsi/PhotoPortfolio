import { useLayoutEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { sameRects } from './rects.js';

/**
 * The boxes of the stage's elements marked data-atlas-reserved (title, compass, footer…),
 * relative to the stage, kept up to date on resize and font loading. Prints and depth
 * labels are laid out around them.
 * @param {{current: Element|null}} stageRef
 * @param {object|null} geometry - Measured again when the chart changes…
 * @param {boolean} geometryError - …or fails, since the stage content changes with them.
 */
export function useReservedRects(stageRef, geometry, geometryError) {
  const [reservedRects, setReservedRects] = useState([]);
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;
    let active = true;
    const measure = () => {
      if (!active) return;
      const stageBounds = stage.getBoundingClientRect();
      const next = [...stage.querySelectorAll('[data-atlas-reserved]')].map(element => {
        const rect = element.getBoundingClientRect();
        return {
          id: element.getAttribute('data-atlas-reserved'),
          left: rect.left - stageBounds.left,
          top: rect.top - stageBounds.top,
          width: rect.width,
          height: rect.height,
        };
      });
      setReservedRects(previous => (sameRects(previous, next) ? previous : next));
    };
    // At once, before the paint: on phones the sheet takes its size after the first measure, and
    // the chart would show for a frame around the old one.
    const measureNow = () => flushSync(measure);
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measureNow) : null;
    observer?.observe(stage);
    stage.querySelectorAll('[data-atlas-reserved]').forEach(element => observer?.observe(element));
    if (!observer) window.addEventListener('resize', measure);
    const fonts = document.fonts;
    fonts?.addEventListener?.('loadingdone', measure);
    fonts?.ready?.then(measure);
    measure();
    return () => {
      active = false;
      observer?.disconnect();
      if (!observer) window.removeEventListener('resize', measure);
      fonts?.removeEventListener?.('loadingdone', measure);
    };
  }, [stageRef, geometry, geometryError]);
  return reservedRects;
}
