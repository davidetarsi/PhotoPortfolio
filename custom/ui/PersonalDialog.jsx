import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import './personal-dialog.css';
import { personalTexts } from '../texts.it.js';

export function PersonalDialog({
  id,
  title,
  onClose,
  onEscape,
  viewerActive = false,
  returnFocusTo = null,
  fallbackFocusRef,
  closeLabel = personalTexts.common.close,
  closeIcon = null,
  theme = 'photography',
  children,
}) {
  const dialogRef = useRef(null);
  const closeHandlerRef = useRef(onClose);
  const escapeHandlerRef = useRef(onEscape);
  const returnFocusRef = useRef(returnFocusTo);
  const fallbackRef = useRef(fallbackFocusRef);
  closeHandlerRef.current = onClose;
  escapeHandlerRef.current = onEscape;
  returnFocusRef.current = returnFocusTo;
  fallbackRef.current = fallbackFocusRef;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    const body = document.body;
    const oldOverflow = body.style.overflow;
    const oldPaddingRight = body.style.paddingRight;
    const oldScrollPosition = { left: window.scrollX, top: window.scrollY };
    const scrollbarWidth = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
    const computedPadding = Number.parseFloat(window.getComputedStyle(body).paddingRight) || 0;
    body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) body.style.paddingRight = `${computedPadding + scrollbarWidth}px`;

    if (!dialog.open) dialog.showModal();
    const initialFocus =
      dialog.querySelector('[data-dialog-initial-focus]') ?? dialog.querySelector('.personal-dialog__close');
    initialFocus?.focus({ preventScroll: true });

    const handleCancel = event => {
      event.preventDefault();
      (escapeHandlerRef.current ?? closeHandlerRef.current)?.();
    };
    const handleTab = event => {
      if (event.key !== 'Tab') return;
      const controls = [
        ...dialog.querySelectorAll(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ].filter(
        control =>
          !control.closest('[hidden], [inert], [aria-hidden="true"]') &&
          getComputedStyle(control).display !== 'none' &&
          getComputedStyle(control).visibility !== 'hidden',
      );
      if (controls.length === 0) {
        event.preventDefault();
        dialog.focus({ preventScroll: true });
        return;
      }
      const first = controls[0];
      const last = controls.at(-1);
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !dialog.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !dialog.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };
    const handleBackdrop = event => {
      if (event.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      const inside =
        event.clientX >= bounds.left &&
        event.clientX <= bounds.right &&
        event.clientY >= bounds.top &&
        event.clientY <= bounds.bottom;
      if (!inside) (escapeHandlerRef.current ?? closeHandlerRef.current)?.();
    };
    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('keydown', handleTab);
    dialog.addEventListener('click', handleBackdrop);

    return () => {
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('keydown', handleTab);
      dialog.removeEventListener('click', handleBackdrop);
      if (dialog.open) dialog.close();
      body.style.overflow = oldOverflow;
      body.style.paddingRight = oldPaddingRight;
      const opener = returnFocusRef.current;
      const fallback = fallbackRef.current?.current;
      const target = opener?.isConnected ? opener : fallback?.isConnected ? fallback : null;
      target?.focus({ preventScroll: true });
      window.scrollTo({ ...oldScrollPosition, behavior: 'instant' });
    };
  }, [id]);

  return createPortal(
    <dialog
      ref={dialogRef}
      id={id}
      className="personal-dialog personal-theme"
      data-personal-theme={theme}
      data-viewer-active={viewerActive ? 'true' : undefined}
      aria-labelledby={`${id}-title`}
    >
      <div className="personal-dialog__surface">
        <header
          className="personal-dialog__header"
          inert={viewerActive}
          aria-hidden={viewerActive || undefined}
        >
          <h2 id={`${id}-title`}>{title}</h2>
          <button
            className="personal-dialog__close personal-action personal-action--secondary"
            type="button"
            data-dialog-close
            aria-label={closeIcon ? closeLabel : undefined}
            onClick={() => closeHandlerRef.current?.()}
          >
            {closeIcon ? <span aria-hidden="true">{closeIcon}</span> : closeLabel}
          </button>
        </header>
        <div className="personal-dialog__content">{children}</div>
      </div>
    </dialog>,
    document.body,
  );
}
