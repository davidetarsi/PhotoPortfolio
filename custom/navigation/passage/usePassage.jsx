import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { isPreview } from '/src/api/index.js';
import { menuMotion } from '../motion.js';
import { leaveTo } from './leave.js';

/** The pages a passage leads to, each with its code: loaded when the menu opens. */
const PASSAGES = {
  '/software': () => import('./prepare.js'),
  '/fotografia': () => import('./unroll/prepare.js'),
};
/** An early scene waits for the menu to be built, or the two would slow each other down, in ms. */
const EARLY_MS = 1100;
/** How long the page may stay covered if the other page does not come, in ms. */
const GIVE_UP_MS = 3000;

/**
 * The passage between the photography page and the software page: the other page covers this one
 * (the board grows over the chart, the chart unrolls over the board), then the page changes. Nothing of it is loaded before the menu opens; until it is ready, and
 * wherever it does not apply, the entry of the menu is a plain link.
 * @param {{current: HTMLElement | null}} rootRef - The page that gets covered.
 * @param {'/software' | '/fotografia'} destination
 * @returns {{
 *   prepare: () => void,
 *   onNavigate: (item: object, event: object, close: () => void) => void,
 *   running: boolean,
 *   layer: import('react').ReactNode,
 * }} `prepare` when the menu opens, `onNavigate` for the menu (SiteMenu.jsx).
 */
export function usePassage(rootRef, destination) {
  const ready = useRef(null);
  const left = useRef(false);
  const giveUp = useRef(null);
  const early = useRef(null);
  const [scene, setScene] = useState(null);

  // The width of the page, without the scrollbar.
  const sceneOf = useCallback(
    going => ({ ...ready.current, going, width: rootRef.current?.getBoundingClientRect().width }),
    [rootRef],
  );

  const prepare = useCallback(async () => {
    if (ready.current || !menuMotion() || isPreview()) return;
    try {
      const { preparePassage } = await PASSAGES[destination]();
      ready.current = await preparePassage();
      if (ready.current?.early)
        early.current = setTimeout(() => setScene(scene => scene ?? sceneOf(false)), EARLY_MS);
    } catch {
      ready.current = null;
    }
  }, [destination, sceneOf]);

  const onNavigate = useCallback(
    (item, event, close) => {
      if (item.href !== destination || !ready.current || !menuMotion()) return;
      event.preventDefault();
      left.current = false;
      clearTimeout(early.current);
      setScene(sceneOf(true));
      close();
    },
    [destination, sceneOf],
  );

  const uncover = useCallback(() => {
    clearTimeout(giveUp.current);
    // The content may have changed since: the next menu reads them again.
    ready.current = null;
    setScene(null);
  }, []);

  const arrive = useCallback(() => {
    if (left.current || !ready.current) return;
    left.current = true;
    ready.current.leaveArrival(ready.current.data);
    leaveTo(destination);
    giveUp.current = setTimeout(uncover, GIVE_UP_MS);
  }, [uncover, destination]);

  useEffect(() => {
    // Back, from the browser's cache: the page comes as it was left, covered.
    const onPageShow = event => {
      if (event.persisted) uncover();
    };
    window.addEventListener('pageshow', onPageShow);
    return () => {
      window.removeEventListener('pageshow', onPageShow);
      clearTimeout(giveUp.current);
      clearTimeout(early.current);
    };
  }, [uncover]);

  return {
    prepare,
    onNavigate,
    running: scene?.going === true,
    layer:
      scene &&
      createPortal(
        <div aria-hidden="true">
          <scene.Passage
            data={scene.data}
            drawing={scene.drawing}
            width={scene.width}
            going={scene.going}
            onArrive={arrive}
          />
        </div>,
        document.body,
      ),
  };
}
