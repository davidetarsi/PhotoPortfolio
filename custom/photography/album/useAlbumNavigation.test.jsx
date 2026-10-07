import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useAlbumNavigation } from './useAlbumNavigation.js';

const cards = [{ slug: 'qa-a' }, { slug: 'qa-b' }, { slug: 'qa-c' }];
let host;
let root;
let result;

function Probe({ onCloseMenu = vi.fn() }) {
  result = useAlbumNavigation({ cards, onCloseMenu });
  return <output>{result.selectedSlug ?? 'none'}</output>;
}

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  window.history.replaceState({ outside: true }, '', '/fotografia#photo-albums');
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  window.history.replaceState({}, '', '/fotografia');
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

describe('useAlbumNavigation', () => {
  it('intercetta solo il click primario, chiude menu, avanza via replace e conserva il trigger', async () => {
    const onCloseMenu = vi.fn();
    const push = vi.spyOn(window.history, 'pushState');
    const replace = vi.spyOn(window.history, 'replaceState');
    await act(async () => root.render(<Probe onCloseMenu={onCloseMenu} />));
    const trigger = document.createElement('a');
    const event = { button: 0, defaultPrevented: false, metaKey: false, ctrlKey: false, shiftKey: false,
      altKey: false, currentTarget: trigger, preventDefault: vi.fn() };
    await act(async () => result.openFromEvent('qa-a', event));
    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(onCloseMenu).toHaveBeenCalledOnce();
    expect(host.textContent).toBe('qa-a');
    expect(window.location.pathname).toBe('/qa-a');
    expect(window.history.state.outside).toBe(true);
    expect(result.returnFocusTo.current).toBe(trigger);

    await act(async () => result.next());
    expect(host.textContent).toBe('qa-b');
    expect(window.location.pathname).toBe('/qa-b');
    expect(push).toHaveBeenCalledOnce();
    expect(replace).toHaveBeenCalledOnce();
    expect(result.returnFocusTo.current).toBe(trigger);
  });

  it('lascia nativi click modificati e slug sconosciuti', async () => {
    await act(async () => root.render(<Probe />));
    const trigger = document.createElement('a');
    const event = { button: 0, defaultPrevented: false, metaKey: true, ctrlKey: false, shiftKey: false,
      altKey: false, currentTarget: trigger, preventDefault: vi.fn() };
    await act(async () => result.openFromEvent('qa-a', event));
    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe('/fotografia');
    await act(async () => result.openFromEvent('missing', { ...event, metaKey: false }));
    expect(window.location.pathname).toBe('/fotografia');
  });
});
