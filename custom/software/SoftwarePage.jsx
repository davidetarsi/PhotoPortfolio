import './software-page.css';
import { useCallback, useRef, useState } from 'react';
import { linkKind, siteConfig } from '/src/api/index.js';
import { isPlainPrimary } from '../navigation/plain-click.js';
import { useEntrance } from '../navigation/useEntrance.js';
import { useFirstReveal } from '../photography/useFirstReveal.js';
import { useFontsReady } from '../photography/useFontsReady.js';
import { Board } from './board/Board.jsx';
import { BoardMenu } from './board/BoardMenu.jsx';
import { useBoardLayout } from './board/useBoardLayout.js';
import { software } from './data/collection.js';
import { loadSoftware } from './data/public.js';
import { ProjectList } from './ProjectList.jsx';
import { useSoftware } from './useSoftware.js';

/** How long the chips take to mount (software-page.css), with some margin, in ms. */
const ENTRANCE_MS = 1100;

/**
 * The software page: the board with the projects on show, then all of them.
 * @param {object} props
 * @param {object | null} [props.initial] - The data of a page that arrives from the passage: the
 *   board is there at once, already mounted.
 * @param {() => Promise<object>} [props.load]
 */
export function SoftwarePage({ initial = null, load = loadSoftware }) {
  const { data, loading, retry } = useSoftware(load, initial);
  const stageRef = useRef(null);
  const menuRef = useRef(null);
  const layout = useBoardLayout(stageRef);
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const arrived = initial !== null;
  const fontsReady = useFontsReady(data !== null && layout !== null);
  const revealed = useFirstReveal(arrived || (data !== null && fontsReady));
  const entrance = useEntrance(revealed && !arrived, ENTRANCE_MS);

  const site = data?.site ?? siteConfig;
  const doc = data?.projects.ok ? data.projects.doc : software.empty;
  // An address in the background keeps its rows; only the first reading and a retry say "loading".
  const status = data?.projects.ok ? 'ready' : loading ? 'loading' : 'error';
  const githubUrl = site.links?.find(({ url }) => linkKind(url) === 'github')?.url ?? null;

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
      className="software personal-theme"
      data-personal-theme="software"
      data-revealed={revealed ? '' : undefined}
      data-entrance={entrance ? '' : undefined}
    >
      <Board
        doc={doc}
        site={site}
        layout={layout}
        stageRef={stageRef}
        menuButton={{ buttonRef: menuRef, expanded: menuOpen, onOpen: () => setMenuOpen(true) }}
        onAllProjects={goToList}
      />
      {menuOpen && <BoardMenu onClose={closeMenu} buttonRef={menuRef} />}
      <ProjectList
        projects={doc.projects}
        categories={doc.categories}
        status={status}
        onRetry={retry}
        githubUrl={githubUrl}
      />
    </div>
  );
}
