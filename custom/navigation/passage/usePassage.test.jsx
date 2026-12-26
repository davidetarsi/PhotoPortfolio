import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useRef, useState } from 'react';
import { SiteMenu } from '../SiteMenu.jsx';
import { usePassage } from './usePassage.jsx';

const mocks = vi.hoisted(() => ({
  preparePassage: vi.fn(),
  prepareUnroll: vi.fn(),
  leaveTo: vi.fn(),
  leaveArrival: vi.fn(),
}));
vi.mock('./prepare.js', () => ({ preparePassage: mocks.preparePassage }));
vi.mock('./unroll/prepare.js', () => ({ preparePassage: mocks.prepareUnroll }));
vi.mock('./leave.js', () => ({ leaveTo: mocks.leaveTo }));

const originalUrl = window.location.href;
const data = { site: { name: 'Davide' } };
let arrive;
function Scene({ onArrive, width, going }) {
  arrive = onArrive;
  return <div data-scene data-width={width} data-going={String(going)} />;
}
const ready = () => ({ Passage: Scene, data, leaveArrival: mocks.leaveArrival });

function Page({ to = '/software' }) {
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const [open, setOpen] = useState(false);
  const passage = usePassage(rootRef, to);
  return (
    <div ref={rootRef} data-page inert={passage.running}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => {
          passage.prepare();
          setOpen(true);
        }}
      >
        Menu
      </button>
      {open && (
        <SiteMenu
          id="menu"
          title="Menu"
          buttonRef={buttonRef}
          closeMs={0}
          onClose={() => setOpen(false)}
          onNavigate={passage.onNavigate}
        />
      )}
      {passage.layer}
    </div>
  );
}

const motion = allowed =>
  vi.stubGlobal('matchMedia', query => ({ matches: query.includes('reduce') && !allowed }));
const scene = () => document.querySelector('[data-scene]');
const settle = () => act(async () => void (await new Promise(resolve => setTimeout(resolve, 5))));
async function openMenu(props) {
  render(<Page {...props} />);
  fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
  await settle();
  // Whatever nobody prevents would leave the page: stop it here, after everybody has seen it.
  window.addEventListener('click', stop, { once: true });
}
let prevented;
const stop = event => {
  prevented = event.defaultPrevented;
  event.preventDefault();
};
const follow = async (href, init) => {
  fireEvent.click(document.querySelector(`#menu a[href="${href}"]`), init);
  await settle();
};

beforeEach(() => {
  prevented = undefined;
  window.history.replaceState({}, '', '/fotografia');
  motion(true);
  mocks.preparePassage.mockReset().mockImplementation(async () => ready());
  mocks.prepareUnroll.mockReset().mockImplementation(async () => ready());
  mocks.leaveTo.mockReset();
  mocks.leaveArrival.mockReset();
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  window.removeEventListener('click', stop);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete HTMLDialogElement.prototype.showModal;
  delete HTMLDialogElement.prototype.close;
  window.history.replaceState({}, '', originalUrl);
});

describe('from photography to software', () => {
  it('prepares nothing before the menu opens', async () => {
    render(<Page />);
    await settle();
    expect(mocks.preparePassage).not.toHaveBeenCalled();
  });

  it('covers the page, closes the menu, then changes page once', async () => {
    await openMenu();
    expect(mocks.preparePassage).toHaveBeenCalledOnce();
    await follow('/software');
    expect(prevented).toBe(true);
    expect(document.querySelector('#menu')).toBeNull();
    expect(scene().closest('[aria-hidden="true"]')).not.toBeNull();
    expect(document.querySelector('[data-page]').hasAttribute('inert')).toBe(true);
    expect(scene().closest('[data-page]')).toBeNull();
    expect(mocks.leaveTo).not.toHaveBeenCalled();
    act(() => {
      arrive();
      arrive();
    });
    expect(mocks.leaveArrival).toHaveBeenCalledExactlyOnceWith(data);
    expect(mocks.leaveTo).toHaveBeenCalledExactlyOnceWith('/software');
    expect(mocks.leaveArrival.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.leaveTo.mock.invocationCallOrder[0],
    );
  });

  it.each([
    ['nothing is ready yet', () => mocks.preparePassage.mockImplementation(() => new Promise(() => {}))],
    ['the projects cannot be read', () => mocks.preparePassage.mockResolvedValue(null)],
    ['the code of the passage does not load', () => mocks.preparePassage.mockRejectedValue(new Error('x'))],
    ['the system asks for less motion', () => motion(false)],
    ['the page is a preview', () => window.history.replaceState({}, '', '/fotografia?preview=1')],
  ])('is a plain link when %s', async (_name, arrange) => {
    arrange();
    await openMenu();
    await follow('/software');
    expect(prevented).toBe(false);
    expect(scene()).toBeNull();
  });

  it('is a plain link in a new tab, and towards the other pages', async () => {
    await openMenu();
    await follow('/software', { ctrlKey: true });
    expect([prevented, scene()]).toEqual([false, null]);
    window.addEventListener('click', stop, { once: true });
    await follow('/contatti');
    expect([prevented, scene()]).toEqual([false, null]);
  });

  it('uncovers the chart when Back brings the page out of the cache', async () => {
    await openMenu();
    await follow('/software');
    act(() => arrive());
    const event = new Event('pageshow');
    event.persisted = true;
    act(() => void window.dispatchEvent(event));
    expect(scene()).toBeNull();
    expect(document.querySelector('[data-page]').hasAttribute('inert')).toBe(false);
  });

  it('uncovers the chart by itself when the other page does not come', async () => {
    await openMenu();
    await follow('/software');
    vi.useFakeTimers();
    act(() => arrive());
    act(() => vi.advanceTimersByTime(2999));
    expect(scene()).not.toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(scene()).toBeNull();
  });
});

describe('from software to photography', () => {
  it('unrolls the chart over the page, then changes page', async () => {
    window.history.replaceState({}, '', '/software');
    await openMenu({ to: '/fotografia' });
    expect(mocks.prepareUnroll).toHaveBeenCalledOnce();
    expect(mocks.preparePassage).not.toHaveBeenCalled();
    await follow('/fotografia');
    expect(prevented).toBe(true);
    act(() => arrive());
    expect(mocks.leaveArrival).toHaveBeenCalledExactlyOnceWith(data);
    expect(mocks.leaveTo).toHaveBeenCalledExactlyOnceWith('/fotografia');
  });

  it('mounts an early scene behind the open menu, and the page still works', async () => {
    window.history.replaceState({}, '', '/software');
    mocks.prepareUnroll.mockImplementation(async () => ({ ...ready(), early: true }));
    render(<Page to="/fotografia" />);
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    await act(async () => void (await vi.advanceTimersByTimeAsync(1000)));
    expect(scene()).toBeNull();
    await act(async () => void (await vi.advanceTimersByTimeAsync(200)));
    expect(scene().dataset.going).toBe('false');
    expect(document.querySelector('[data-page]').hasAttribute('inert')).toBe(false);
    window.addEventListener('click', stop, { once: true });
    fireEvent.click(document.querySelector('#menu a[href="/fotografia"]'));
    expect(scene().dataset.going).toBe('true');
    expect(document.querySelector('[data-page]').hasAttribute('inert')).toBe(true);
  });
});
