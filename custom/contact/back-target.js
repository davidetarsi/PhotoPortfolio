import { isAdminPath } from '/src/core/preview-mode.js';

/** The page the contact page belongs to: today the photography chart. */
export const MAIN_PAGE = '/fotografia';

const CONTACT_PATH = '/contatti';

/**
 * Where "Torna" leads. Back in history when the visitor came from a page of this site, so
 * the browser restores the very spot; otherwise a plain link to the main page. The
 * dashboard and the contact page itself never count as "where they were", and neither does
 * the site in a new tab (cmd+click on the menu): that tab has nothing to go back to.
 * @param {{referrer: string, origin: string, historyLength: number}} where
 * @returns {{kind: 'history'} | {kind: 'link', href: string}}
 */
export function backTarget({ referrer, origin, historyLength }) {
  let from;
  try {
    from = new URL(referrer);
  } catch {
    return { kind: 'link', href: MAIN_PAGE };
  }
  const path = from.pathname.replace(/\/+$/, '') || '/';
  if (historyLength < 2 || from.origin !== origin || path === CONTACT_PATH || isAdminPath(path)) {
    return { kind: 'link', href: MAIN_PAGE };
  }
  return { kind: 'history' };
}
