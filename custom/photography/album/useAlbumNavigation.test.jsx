import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useAlbumNavigation } from './useAlbumNavigation.js';

const cards = [{ slug: 'qa-a' }, { slug: 'qa-b' }, { slug: 'qa-c' }];
let host;
let root;
let result;

function Probe({ onCloseMenu = vi.fn(), initialAlbumSlug = null, focusFallback = vi.fn(), loading = false }) {
  result = useAlbumNavigation({ cards, onCloseMenu, initialAlbumSlug, focusFallback, loading });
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
  vi.restoreAllMocks();
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

describe('useAlbumNavigation', () => {
  it('intercetta solo il click primario, chiude menu e conserva il trigger', async () => {
    const onCloseMenu = vi.fn();
    const push = vi.spyOn(window.history, 'pushState');
    await act(async () => root.render(<Probe onCloseMenu={onCloseMenu} />));
    const trigger = document.createElement('a');
    const event = {
      button: 0,
      defaultPrevented: false,
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      currentTarget: trigger,
      preventDefault: vi.fn(),
    };
    await act(async () => result.openFromEvent('qa-a', event));
    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(onCloseMenu).toHaveBeenCalledOnce();
    expect(host.textContent).toBe('qa-a');
    expect(window.location.pathname).toBe('/qa-a');
    expect(window.history.state.outside).toBe(true);
    expect(result.returnFocusTo.current).toBe(trigger);

    expect(push).toHaveBeenCalledOnce();
    expect(result.returnFocusTo.current).toBe(trigger);
  });

  it('lascia nativi click modificati e slug sconosciuti', async () => {
    await act(async () => root.render(<Probe />));
    const trigger = document.createElement('a');
    const event = {
      button: 0,
      defaultPrevented: false,
      metaKey: true,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      currentTarget: trigger,
      preventDefault: vi.fn(),
    };
    await act(async () => result.openFromEvent('qa-a', event));
    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe('/fotografia');
    await act(async () => result.openFromEvent('missing', { ...event, metaKey: false }));
    expect(window.location.pathname).toBe('/fotografia');
  });

  it('adotta slug cold senza consultare il catalogo e chiude con replace sulla mappa', async () => {
    const push = vi.spyOn(window.history, 'pushState');
    window.history.replaceState({ outside: true }, '', '/not-in-catalog');
    await act(async () => root.render(<Probe initialAlbumSlug="not-in-catalog" />));
    await vi.waitFor(() => expect(host.textContent).toBe('not-in-catalog'));
    expect(push).not.toHaveBeenCalled();
    expect(window.history.state.photographyAlbum.slug).toBe('not-in-catalog');

    await act(async () => result.close());
    expect(window.location.pathname).toBe('/fotografia');
    expect(host.textContent).toBe('none');
  });

  it('ripristina scroll e focus del catalogo dopo X da reload anche se il dialogo ha già focalizzato il fallback', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const focusFallback = vi.fn();
    window.history.replaceState(
      {
        photographyAlbum: {
          sessionId: 'previous-document',
          slug: 'qa-a',
          originUrl: `${location.origin}/fotografia#photo-albums`,
          originScroll: { x: 0, y: 321 },
          hadPreviousNamespace: false,
        },
      },
      '',
      '/qa-a',
    );
    await act(async () => root.render(<Probe initialAlbumSlug="qa-a" focusFallback={focusFallback} />));
    const alreadyFocusedFallback = document.createElement('button');
    document.body.append(alreadyFocusedFallback);
    alreadyFocusedFallback.focus();
    await act(async () => result.close());
    await vi.waitFor(() => expect(focusFallback).toHaveBeenCalled());
    expect(scrollTo).toHaveBeenCalledWith({ left: 0, top: 321, behavior: 'instant' });
    expect(focusFallback).toHaveBeenCalledWith({ coldEntry: true });
    expect(window.location.href).toBe(`${location.origin}/fotografia#photo-albums`);
    alreadyFocusedFallback.remove();
  });

  it('ripristina lo scroll sotto l’overlay solo quando il catalogo cold ha terminato il caricamento', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    window.history.replaceState(
      {
        photographyAlbum: {
          sessionId: 'previous-document',
          slug: 'qa-a',
          originUrl: `${location.origin}/fotografia#photo-albums`,
          originScroll: { x: 0, y: 321 },
          hadPreviousNamespace: false,
        },
      },
      '',
      '/qa-a',
    );
    await act(async () => root.render(<Probe initialAlbumSlug="qa-a" loading />));
    await vi.waitFor(() => expect(host.textContent).toBe('qa-a'));
    expect(scrollTo).not.toHaveBeenCalled();

    await act(async () => root.render(<Probe initialAlbumSlug="qa-a" loading={false} />));
    await vi.waitFor(() => expect(scrollTo).toHaveBeenCalledWith({ left: 0, top: 321, behavior: 'instant' }));
    expect(host.textContent).toBe('qa-a');
  });
});
