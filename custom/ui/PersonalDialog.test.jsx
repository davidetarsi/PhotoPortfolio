import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { PersonalDialog } from './PersonalDialog.jsx';

let container;
let root;
let originalShowModal;
let originalClose;
let scrollPosition;
let originalScrollX;
let originalScrollY;
let originalScrollTo;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  scrollPosition = { x: 0, y: 0 };
  originalScrollX = Object.getOwnPropertyDescriptor(window, 'scrollX');
  originalScrollY = Object.getOwnPropertyDescriptor(window, 'scrollY');
  originalScrollTo = Object.getOwnPropertyDescriptor(window, 'scrollTo');
  window.scrollTo = vi.fn();
  Object.defineProperties(window, {
    scrollX: { configurable: true, get: () => scrollPosition.x },
    scrollY: { configurable: true, get: () => scrollPosition.y },
  });
  originalShowModal = HTMLDialogElement.prototype.showModal;
  originalClose = HTMLDialogElement.prototype.close;
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute('open', '');
    this.dispatchEvent(new Event('toggle'));
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute('open');
  };
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  HTMLDialogElement.prototype.showModal = originalShowModal;
  HTMLDialogElement.prototype.close = originalClose;
  if (originalScrollX) Object.defineProperty(window, 'scrollX', originalScrollX);
  else delete window.scrollX;
  if (originalScrollY) Object.defineProperty(window, 'scrollY', originalScrollY);
  else delete window.scrollY;
  if (originalScrollTo) Object.defineProperty(window, 'scrollTo', originalScrollTo);
  else delete window.scrollTo;
  document.body.style.overflow = '';
  document.body.style.paddingRight = '';
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

const render = props =>
  act(async () =>
    root.render(
      <PersonalDialog id="menu" title="Menu" onClose={vi.fn()} {...props}>
        <p>Destinazioni</p>
      </PersonalDialog>,
    ),
  );

describe('PersonalDialog', () => {
  it('opens a named photography dialog, handles cancel and its close button', async () => {
    await render();
    const dialog = document.querySelector('dialog');
    expect(dialog?.open).toBe(true);
    expect(dialog?.getAttribute('aria-labelledby')).toBe('menu-title');
    expect(dialog?.classList.contains('personal-theme')).toBe(true);
    expect(dialog?.dataset.personalTheme).toBe('photography');
    expect(dialog?.querySelector('[data-dialog-close]')).not.toBeNull();
    const onClose = vi.fn();
    await render({ onClose });
    document.querySelector('dialog').dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(onClose).toHaveBeenCalledTimes(1);
    await act(async () => document.querySelector('.personal-dialog__close').click());
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('usa il pulsante icon-only solo quando richiesto e mantiene Chiudi di default', async () => {
    await render({ closeLabel: 'Chiudi album', closeIcon: '×' });
    const close = document.querySelector('#menu [data-dialog-close]');
    expect(close.getAttribute('aria-label')).toBe('Chiudi album');
    expect(close.querySelector('[aria-hidden="true"]')?.textContent).toBe('×');
    expect(close.textContent).toBe('×');

    await render({});
    const defaultClose = document.querySelector('#menu [data-dialog-close]');
    expect(defaultClose.textContent).toBe('Chiudi');
    expect(defaultClose.hasAttribute('aria-label')).toBe(false);
  });

  it('closes only on a backdrop click and restores body styles and focus', async () => {
    const trigger = document.createElement('button');
    trigger.textContent = 'Open';
    document.body.append(trigger);
    trigger.focus();
    const fallback = document.createElement('button');
    document.body.append(fallback);
    const fallbackFocusRef = { current: fallback };
    const onClose = vi.fn();
    document.body.style.overflow = 'auto';
    document.body.style.paddingRight = '7px';
    await act(async () =>
      root.render(
        <PersonalDialog
          id="menu"
          title="Menu"
          onClose={onClose}
          returnFocusTo={trigger}
          fallbackFocusRef={fallbackFocusRef}
        >
          <p>Destinazioni</p>
        </PersonalDialog>,
      ),
    );
    const dialog = document.querySelector('dialog');
    dialog.getBoundingClientRect = () => ({ left: 10, top: 20, right: 210, bottom: 120 });
    await act(async () =>
      dialog.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 20, clientY: 30 })),
    );
    expect(onClose).not.toHaveBeenCalled();
    await act(async () =>
      dialog.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 5, clientY: 5 })),
    );
    expect(onClose).toHaveBeenCalledTimes(1);
    await act(async () => root.render(null));
    expect(document.body.style.overflow).toBe('auto');
    expect(document.body.style.paddingRight).toBe('7px');
    expect(document.activeElement).toBe(trigger);
    await render();
    await act(async () => root.unmount());
    expect(document.body.style.overflow).toBe('auto');
    expect(document.body.style.paddingRight).toBe('7px');
    trigger.remove();
    fallback.remove();
  });

  it('does not reopen on a rerender and uses the compass fallback if opener was removed', async () => {
    const show = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    const trigger = document.createElement('button');
    const fallback = document.createElement('button');
    document.body.append(trigger, fallback);
    await act(async () =>
      root.render(
        <PersonalDialog
          id="menu"
          title="Menu"
          onClose={vi.fn()}
          returnFocusTo={trigger}
          fallbackFocusRef={{ current: fallback }}
        >
          <p>One</p>
        </PersonalDialog>,
      ),
    );
    await act(async () =>
      root.render(
        <PersonalDialog
          id="menu"
          title="Menu aggiornato"
          onClose={vi.fn()}
          returnFocusTo={trigger}
          fallbackFocusRef={{ current: fallback }}
        >
          <p>Two</p>
        </PersonalDialog>,
      ),
    );
    expect(show).toHaveBeenCalledTimes(1);
    trigger.remove();
    await act(async () => root.unmount());
    expect(document.activeElement).toBe(fallback);
    fallback.remove();
  });

  it('restores the pre-dialog scroll position and focuses the opener without scrolling', async () => {
    const trigger = document.createElement('button');
    const fallback = document.createElement('button');
    document.body.append(trigger, fallback);
    scrollPosition = { x: 12, y: 321 };
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation((x, y) => {
      if (typeof x === 'object') scrollPosition = { x: x.left ?? 0, y: x.top ?? 0 };
      else scrollPosition = { x, y };
    });
    const focus = vi.spyOn(trigger, 'focus');
    await act(async () =>
      root.render(
        <PersonalDialog
          id="menu"
          title="Menu"
          onClose={vi.fn()}
          returnFocusTo={trigger}
          fallbackFocusRef={{ current: fallback }}
        >
          <p>Destinazioni</p>
        </PersonalDialog>,
      ),
    );
    scrollPosition.y = 0;
    await act(async () => root.unmount());
    expect(scrollTo).toHaveBeenCalledWith({ left: 12, top: 321, behavior: 'instant' });
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(scrollPosition).toEqual({ x: 12, y: 321 });
    trigger.remove();
    fallback.remove();
  });

  it('wraps forward and reverse Tab navigation inside the modal', async () => {
    await act(async () =>
      root.render(
        <PersonalDialog id="menu" title="Menu" onClose={vi.fn()}>
          <button type="button" data-first>
            Primo
          </button>
          <button type="button" data-last>
            Ultimo
          </button>
        </PersonalDialog>,
      ),
    );
    const dialog = document.querySelector('dialog');
    const close = dialog.querySelector('[data-dialog-close]');
    const last = dialog.querySelector('[data-last]');
    const closeFocus = vi.spyOn(close, 'focus');
    const lastFocus = vi.spyOn(last, 'focus');
    last.focus();
    const forward = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    dialog.dispatchEvent(forward);
    expect(forward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(close);
    expect(closeFocus).toHaveBeenLastCalledWith();
    const reverse = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    dialog.dispatchEvent(reverse);
    expect(reverse.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(last);
    expect(lastFocus).toHaveBeenLastCalledWith();
  });

  it('makes the header inert in photo mode and routes Escape to the active layer', async () => {
    const onEscape = vi.fn();
    const onClose = vi.fn();
    await act(async () =>
      root.render(
        <PersonalDialog id="album" title="Album" onClose={onClose} onEscape={onEscape} viewerActive>
          <button data-gallery-control>Foto</button>
        </PersonalDialog>,
      ),
    );
    const dialog = document.querySelector('dialog');
    const header = dialog.querySelector('.personal-dialog__header');
    expect(header.hasAttribute('inert')).toBe(true);
    expect(header.getAttribute('aria-hidden')).toBe('true');
    const galleryControl = dialog.querySelector('[data-gallery-control]');
    galleryControl.focus();
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    dialog.dispatchEvent(tab);
    expect(tab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(galleryControl);
    const cancel = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(onEscape).toHaveBeenCalledOnce();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('manda il click fuori dal dialogo al livello attivo', async () => {
    const onEscape = vi.fn();
    await act(async () =>
      root.render(
        <PersonalDialog id="album" title="Album" onClose={vi.fn()} onEscape={onEscape} viewerActive>
          <p>Foto</p>
        </PersonalDialog>,
      ),
    );
    const dialog = document.querySelector('dialog');
    dialog.getBoundingClientRect = () => ({ left: 10, top: 20, right: 210, bottom: 120 });
    dialog.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 5, clientY: 5 }));
    expect(onEscape).toHaveBeenCalledOnce();
  });
});
