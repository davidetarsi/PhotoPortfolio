import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import './personal-dialog.css';

export function PersonalDialog({ id, title, onClose, returnFocusTo = null, fallbackFocusRef, children }) {
  const dialogRef = useRef(null);
  const closeHandlerRef = useRef(onClose);
  const returnFocusRef = useRef(returnFocusTo);
  const fallbackRef = useRef(fallbackFocusRef);
  closeHandlerRef.current = onClose;
  returnFocusRef.current = returnFocusTo;
  fallbackRef.current = fallbackFocusRef;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    const body = document.body;
    const oldOverflow = body.style.overflow;
    const oldPaddingRight = body.style.paddingRight;
    const scrollbarWidth = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
    const computedPadding = Number.parseFloat(window.getComputedStyle(body).paddingRight) || 0;
    body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) body.style.paddingRight = `${computedPadding + scrollbarWidth}px`;

    if (!dialog.open) dialog.showModal();
    dialog.querySelector('.personal-dialog__close')?.focus();

    const handleCancel = event => {
      event.preventDefault();
      closeHandlerRef.current?.();
    };
    const handleBackdrop = event => {
      if (event.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      const inside = event.clientX >= bounds.left && event.clientX <= bounds.right
        && event.clientY >= bounds.top && event.clientY <= bounds.bottom;
      if (!inside) closeHandlerRef.current?.();
    };
    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('click', handleBackdrop);

    return () => {
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('click', handleBackdrop);
      if (dialog.open) dialog.close();
      body.style.overflow = oldOverflow;
      body.style.paddingRight = oldPaddingRight;
      const opener = returnFocusRef.current;
      const fallback = fallbackRef.current?.current;
      const target = opener?.isConnected ? opener : fallback?.isConnected ? fallback : null;
      target?.focus();
    };
  }, [id]);

  return createPortal(
    <dialog ref={dialogRef} id={id} className="personal-dialog personal-theme"
      data-personal-theme="photography" aria-labelledby={`${id}-title`}>
      <div className="personal-dialog__surface">
        <header className="personal-dialog__header">
          <h2 id={`${id}-title`}>{title}</h2>
          <button className="personal-dialog__close personal-action personal-action--secondary"
            type="button" data-dialog-close onClick={() => closeHandlerRef.current?.()}>Chiudi</button>
        </header>
        <div className="personal-dialog__content">{children}</div>
      </div>
    </dialog>,
    document.body,
  );
}
