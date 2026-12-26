import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createRef } from 'react';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { SiteMenu } from './SiteMenu.jsx';
import { personalLinks } from './personal-links.js';

const originalUrl = window.location.href;
const dialogOf = () => document.querySelector('dialog#test-menu');

function start(props = {}) {
  const buttonRef = createRef();
  const onClose = vi.fn();
  function Page() {
    return (
      <>
        <button ref={buttonRef} type="button">
          Menu
        </button>
        <SiteMenu
          id="test-menu"
          title="Menu"
          theme="software"
          buttonRef={buttonRef}
          closeMs={200}
          linksClassName="links"
          onClose={onClose}
          {...props}
        />
      </>
    );
  }
  return { buttonRef, onClose, ...render(<Page />) };
}

function motion(allowed) {
  vi.stubGlobal('matchMedia', query => ({ matches: query.includes('reduce') ? !allowed : false }));
}

beforeEach(() => {
  window.history.replaceState({}, '', '/software');
  motion(true);
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  window.history.replaceState({}, '', originalUrl);
  delete HTMLDialogElement.prototype.showModal;
  delete HTMLDialogElement.prototype.close;
});

describe('SiteMenu', () => {
  it('lists the sections of the site and marks the current page', () => {
    window.history.replaceState({}, '', '/fotografia');
    start();
    const entries = [...dialogOf().querySelectorAll('nav.links > *')];
    expect(entries.map(entry => entry.textContent)).toEqual(personalLinks.map(link => link.label));
    expect(
      entries.filter(entry => entry.getAttribute('aria-current') === 'page').map(entry => entry.textContent),
    ).toEqual(['Fotografia']);
    expect(dialogOf().dataset.personalTheme).toBe('software');
  });

  it('shows a disabled entry as text', () => {
    const link = personalLinks[0];
    const before = link.disabled;
    link.disabled = true;
    try {
      start();
      const entry = dialogOf().querySelector('nav > *');
      expect(entry.tagName).toBe('SPAN');
      expect(entry.getAttribute('aria-disabled')).toBe('true');
    } finally {
      link.disabled = before;
    }
  });

  it.each([
    ['Esc', dialog => fireEvent(dialog, new Event('cancel', { cancelable: true }))],
    ['the close button', dialog => fireEvent.click(dialog.querySelector('[data-dialog-close]'))],
    [
      'the backdrop',
      dialog => {
        dialog.getBoundingClientRect = () => ({ left: 0, right: 10, top: 50, bottom: 90 });
        fireEvent.click(dialog, { clientX: 5, clientY: 5 });
      },
    ],
  ])('closes with %s after its own animation', (_name, close) => {
    vi.useFakeTimers();
    const { onClose } = start();
    close(dialogOf());
    expect(dialogOf().hasAttribute('data-closing')).toBe(true);
    act(() => vi.advanceTimersByTime(199));
    expect(onClose).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('closes at once without motion', () => {
    motion(false);
    const { onClose } = start();
    fireEvent.click(dialogOf().querySelector('[data-dialog-close]'));
    expect(onClose).toHaveBeenCalledOnce();
    expect(dialogOf().hasAttribute('data-closing')).toBe(false);
  });

  it('gives the focus back to its button and cleans up when it goes away', () => {
    const tidy = vi.fn();
    const onOpened = vi.fn(() => tidy);
    const { buttonRef, rerender } = start({ onOpened });
    expect(onOpened).toHaveBeenCalledExactlyOnceWith(dialogOf());
    expect(tidy).not.toHaveBeenCalled();
    rerender(
      <button ref={buttonRef} type="button">
        Menu
      </button>,
    );
    expect(tidy).toHaveBeenCalledOnce();
  });

  it('returns the focus to the button', () => {
    const buttonRef = createRef();
    const page = open => (
      <>
        <button ref={buttonRef} type="button">
          Menu
        </button>
        {open && (
          <SiteMenu id="test-menu" title="Menu" buttonRef={buttonRef} closeMs={0} onClose={() => {}} />
        )}
      </>
    );
    const { rerender } = render(page(true));
    rerender(page(false));
    expect(document.activeElement).toBe(buttonRef.current);
  });

  it('draws its decoration out of reach of screen readers', () => {
    start({ decoration: <i data-trace /> });
    expect(dialogOf().querySelector('[data-trace]').closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('tells about a plain click on an entry, and leaves the others to the browser', () => {
    const onNavigate = vi.fn((_item, event) => event.preventDefault());
    start({ onNavigate });
    const link = dialogOf().querySelector('a[href="/fotografia"]');
    fireEvent.click(link, { ctrlKey: true });
    fireEvent.click(link, { metaKey: true });
    fireEvent.click(link, { button: 1 });
    expect(onNavigate).not.toHaveBeenCalled();
    fireEvent.click(link);
    expect(onNavigate).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ href: '/fotografia' }),
      expect.anything(),
      expect.any(Function),
    );
  });
});
