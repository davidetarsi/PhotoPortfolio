import { useLayoutEffect, useMemo, useState } from 'react';
import { albumComposition } from '../../data/photography-layout.config.js';
import { useMediaQuery } from '../../ui/useMediaQuery.js';
import { boardLayout } from './layout.js';

/**
 * Where everything stands on a board of the size of an element, followed while it changes. It
 * is known before the first paint, so the board never shows half drawn.
 * @param {{current: HTMLElement | null}} stageRef
 * @returns {ReturnType<typeof boardLayout> | null} null until the element is there.
 */
export function useBoardLayout(stageRef) {
  const compact = useMediaQuery(albumComposition.compactQuery);
  const sheet = useMediaQuery(albumComposition.sheetQuery);
  const [size, setSize] = useState(null);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;
    const measure = () => {
      const { width, height } = stage.getBoundingClientRect();
      // Without a layout, as in tests: the window.
      const next = { width: width || window.innerWidth, height: height || window.innerHeight };
      setSize(size => (size?.width === next.width && size.height === next.height ? size : next));
    };
    measure();
    if (typeof ResizeObserver !== 'function') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [stageRef]);

  return useMemo(() => size && boardLayout(size, { sheet, compact }), [size, sheet, compact]);
}
