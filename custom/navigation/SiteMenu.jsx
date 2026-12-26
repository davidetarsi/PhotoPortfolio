import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PersonalDialog } from '../ui/PersonalDialog.jsx';
import { personalTexts } from '../texts.it.js';
import { menuMotion } from './motion.js';
import { navigationItems } from './personal-links.js';
import { isPlainPrimary } from './plain-click.js';

/**
 * The menu of the site's sections, the same on every page: entries, keyboard, focus and the
 * delayed closing. Each page brings its look (CSS on `id`) and its animation.
 * @param {object} props
 * @param {string} props.id - Id of the dialog.
 * @param {string} props.title
 * @param {string} [props.theme] - Personal theme of the dialog.
 * @param {() => void} props.onClose - Called once the menu is closed.
 * @param {{current: HTMLElement | null}} props.buttonRef - The button that opens it.
 * @param {number} props.closeMs - How long the closing animation lasts.
 * @param {string} [props.linksClassName]
 * @param {(dialog: HTMLDialogElement) => (void | (() => void))} [props.onOpened] - Runs before
 *   the first paint; what it returns runs when the menu goes away.
 * @param {import('react').ReactNode} [props.decoration] - Drawn behind the entries.
 * @param {(item: object, event: object, close: () => void) => void} [props.onNavigate] - A plain
 *   click on an entry; it may prevent the change of page and close the menu.
 */
export function SiteMenu({
  id,
  title,
  theme,
  onClose,
  buttonRef,
  closeMs,
  linksClassName,
  onOpened,
  decoration = null,
  onNavigate,
}) {
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef(null);
  const onOpenedRef = useRef(onOpened);

  useLayoutEffect(() => {
    const dialog = document.getElementById(id);
    return dialog ? onOpenedRef.current?.(dialog) : undefined;
  }, [id]);

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  const requestClose = useCallback(() => {
    if (!menuMotion()) {
      onClose();
      return;
    }
    setClosing(true);
    document.getElementById(id)?.setAttribute('data-closing', '');
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(onClose, closeMs);
  }, [id, onClose, closeMs]);

  return (
    <PersonalDialog
      id={id}
      title={title}
      theme={theme}
      onClose={closing ? undefined : requestClose}
      returnFocusTo={buttonRef.current}
      fallbackFocusRef={buttonRef}
    >
      {decoration && <div aria-hidden="true">{decoration}</div>}
      <nav aria-label={personalTexts.common.mainNavigation} className={linksClassName}>
        {navigationItems(window.location.pathname).map(item =>
          item.disabled ? (
            <span key={item.href} aria-disabled="true">
              {item.label}
            </span>
          ) : (
            <a
              key={item.href}
              href={item.href}
              aria-current={item.current ? 'page' : undefined}
              onClick={event => {
                if (isPlainPrimary(event)) onNavigate?.(item, event, requestClose);
              }}
            >
              {item.label}
            </a>
          ),
        )}
      </nav>
    </PersonalDialog>
  );
}
