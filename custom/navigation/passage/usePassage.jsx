import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { isPreview } from '/src/api/index.js';
import { menuMotion } from '../motion.js';
import { leaveTo } from './leave.js';

const SOFTWARE = '/software';
/** How long the chart may stay covered if the other page does not come, in ms. */
const GIVE_UP_MS = 3000;

/**
 * The passage from the photography page to the software page: the board covers the chart, then
 * the page changes. Nothing of it is loaded before the menu opens; until it is ready, and
 * wherever it does not apply, the entry of the menu is a plain link.
 * @param {{current: HTMLElement | null}} rootRef - The page that gets covered.
 * @returns {{
 *   prepare: () => void,
 *   onNavigate: (item: object, event: object, close: () => void) => void,
 *   running: boolean,
 *   layer: import('react').ReactNode,
 * }} `prepare` when the menu opens, `onNavigate` for the menu (SiteMenu.jsx).
 */
export function usePassage(rootRef) {
  const ready = useRef(null);
  const left = useRef(false);
  const giveUp = useRef(null);
  const [scene, setScene] = useState(null);

  const prepare = useCallback(async () => {
    if (ready.current || !menuMotion() || isPreview()) return;
    try {
      const { preparePassage } = await import('./prepare.js');
      ready.current = await preparePassage();
    } catch {
      ready.current = null;
    }
  }, []);

  const onNavigate = useCallback(
    (item, event, close) => {
      if (item.href !== SOFTWARE || !ready.current || !menuMotion()) return;
      event.preventDefault();
      left.current = false;
      // The width of the page now: closing the menu brings the scrollbar back.
      setScene({ ...ready.current, width: rootRef.current?.getBoundingClientRect().width });
      close();
    },
    [rootRef],
  );

  const uncover = useCallback(() => {
    clearTimeout(giveUp.current);
    // The projects may have changed since: the next menu reads them again.
    ready.current = null;
    setScene(null);
  }, []);

  const arrive = useCallback(() => {
    if (left.current || !ready.current) return;
    left.current = true;
    ready.current.leaveArrival(ready.current.data);
    leaveTo(SOFTWARE);
    giveUp.current = setTimeout(uncover, GIVE_UP_MS);
  }, [uncover]);

  useEffect(() => {
    // Back, from the browser's cache: the page comes as it was left, covered.
    const onPageShow = event => {
      if (event.persisted) uncover();
    };
    window.addEventListener('pageshow', onPageShow);
    return () => {
      window.removeEventListener('pageshow', onPageShow);
      clearTimeout(giveUp.current);
    };
  }, [uncover]);

  return {
    prepare,
    onNavigate,
    running: scene !== null,
    layer:
      scene &&
      createPortal(
        <div aria-hidden="true">
          <scene.Passage data={scene.data} drawing={scene.drawing} width={scene.width} onArrive={arrive} />
        </div>,
        document.body,
      ),
  };
}
