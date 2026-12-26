import './software-page.css';
import { useCallback, useMemo, useRef, useState } from 'react';
import { linkKind, siteConfig } from '/src/api/index.js';
import { useSiteFooter } from '../navigation/footer/site-footer.js';
import { isPlainPrimary } from '../navigation/plain-click.js';
import { usePassage } from '../navigation/passage/usePassage.jsx';
import { useEntrance } from '../navigation/useEntrance.js';
import { useFirstReveal } from '../photography/useFirstReveal.js';
import { useFontsReady } from '../photography/useFontsReady.js';
import { useOverlayNavigation } from '../navigation/overlay/useOverlayNavigation.js';
import { projectAddress } from './addresses.js';
import { Board } from './board/Board.jsx';
import { BoardMenu } from './board/BoardMenu.jsx';
import { useBoardLayout } from './board/useBoardLayout.js';
import { software } from './data/collection.js';
import { loadSoftware } from './data/public.js';
import { ProjectList } from './ProjectList.jsx';
import { PROJECT_DIALOG, ProjectOverlay } from './ProjectOverlay.jsx';
import { useSoftware } from './useSoftware.js';

/** How long the chips take to mount (software-page.css), with some margin, in ms. */
const ENTRANCE_MS = 1100;

/**
 * The software page: the board with the projects on show, then all of them.
 * @param {object} props
 * @param {object | null} [props.initial] - The data of a page that arrives from the passage: the
 *   board is there at once, already mounted.
 * @param {string | null} [props.initialSlug] - The project of a direct link.
 * @param {() => Promise<object>} [props.load]
 */
export function SoftwarePage({ initial = null, initialSlug = null, load = loadSoftware }) {
  const { data, loading, retry } = useSoftware(load, initial);
  const stageRef = useRef(null);
  const menuRef = useRef(null);
  const layout = useBoardLayout(stageRef);
  const [menuOpen, setMenuOpen] = useState(false);
  const rootRef = useRef(null);
  const passage = usePassage(rootRef, '/fotografia');
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const arrived = initial !== null;
  const fontsReady = useFontsReady(data !== null && layout !== null);
  const revealed = useFirstReveal(arrived || (data !== null && fontsReady));
  const entrance = useEntrance(revealed && !arrived, ENTRANCE_MS);

  const site = data?.site ?? siteConfig;
  useSiteFooter(data?.site ?? null);
  const doc = data?.projects.ok ? data.projects.doc : software.empty;
  // An address in the background keeps its rows; only the first reading and a retry say "loading".
  const status = data?.projects.ok ? 'ready' : loading ? 'loading' : 'error';
  const githubUrl = site.links?.find(({ url }) => linkKind(url) === 'github')?.url ?? null;

  const slugs = useMemo(() => doc.projects.map(({ slug }) => slug), [doc]);
  const focusMenu = useCallback(() => menuRef.current?.focus({ preventScroll: true }), []);
  const { selectedSlug, openFromEvent, close, returnFocusTo } = useOverlayNavigation({
    slugs,
    initialSlug,
    loading: status === 'loading',
    onOpen: closeMenu,
    focusFallback: focusMenu,
    ...projectAddress,
  });
  const shown = { selectedSlug, onSelect: openFromEvent, dialogId: PROJECT_DIALOG };

  const openMenu = () => {
    passage.prepare();
    setMenuOpen(true);
  };

  const goToList = useCallback(event => {
    if (!isPlainPrimary(event)) return;
    window.setTimeout(() => {
      const heading = document.getElementById('progetti-title');
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView?.({ block: 'start', behavior: 'auto' });
    }, 0);
  }, []);

  return (
    <div
      ref={rootRef}
      className="software personal-theme"
      inert={passage.running}
      data-personal-theme="software"
      data-revealed={revealed ? '' : undefined}
      data-entrance={entrance ? '' : undefined}
    >
      <Board
        doc={doc}
        site={site}
        layout={layout}
        stageRef={stageRef}
        {...shown}
        menuButton={{ buttonRef: menuRef, expanded: menuOpen, onOpen: openMenu }}
        onAllProjects={goToList}
      />
      {menuOpen && <BoardMenu onClose={closeMenu} buttonRef={menuRef} onNavigate={passage.onNavigate} />}
      <ProjectList
        projects={doc.projects}
        categories={doc.categories}
        status={status}
        onRetry={retry}
        githubUrl={githubUrl}
        {...shown}
      />
      {selectedSlug && (
        <ProjectOverlay
          slug={selectedSlug}
          doc={doc}
          status={status}
          r2PublicUrl={data?.r2PublicUrl}
          siteName={site.name}
          onClose={close}
          onRetry={retry}
          returnFocusTo={returnFocusTo.current}
          fallbackFocusRef={menuRef}
        />
      )}
      {passage.layer}
    </div>
  );
}
