import { describe, expect, it, vi } from 'vitest';
import { createAlbumHistory } from './album-history.js';

function createFakeWindow(initialUrl = 'https://portfolio.test/fotografia#photo-albums', initialState = { hostState: 'keep' }) {
  const entries = [{ url: new URL(initialUrl), state: initialState }];
  let index = 0;
  const listeners = new Map();
  const location = {};
  const syncLocation = () => {
    location.href = entries[index].url.href;
    location.pathname = entries[index].url.pathname;
    location.search = entries[index].url.search;
    location.hash = entries[index].url.hash;
  };
  const window = {
    location,
    addEventListener: vi.fn((type, listener) => listeners.set(type, listener)),
    removeEventListener: vi.fn((type, listener) => {
      if (listeners.get(type) === listener) listeners.delete(type);
    }),
    dispatch(type) { listeners.get(type)?.({ type, state: entries[index].state }); },
  };
  const history = {
    pushState: vi.fn((state, _title, url) => {
      entries.splice(index + 1);
      entries.push({ state, url: new URL(url, location.href) });
      index++;
      syncLocation();
    }),
    replaceState: vi.fn((state, _title, url) => {
      entries[index] = { state, url: new URL(url, location.href) };
      syncLocation();
    }),
    back: vi.fn(),
    goTo(nextIndex) {
      index = nextIndex;
      syncLocation();
      window.dispatch('popstate');
    },
    get state() { return entries[index].state; },
    get length() { return entries.length; },
    get index() { return index; },
    entryAt(position) { return entries[position]; },
  };
  window.history = history;
  syncLocation();
  return window;
}

describe('createAlbumHistory', () => {
  it('apre uno slug noto conservando lo stato esistente e l’origine con hash', () => {
    const window = createFakeWindow();
    const onChange = vi.fn();
    const controller = createAlbumHistory({ window, allowedSlugs: () => ['qa-a'], onChange });

    expect(controller.open('qa-a')).toBe(true);
    expect(window.location.pathname).toBe('/qa-a');
    expect(window.history.pushState).toHaveBeenCalledOnce();
    expect(window.history.state.hostState).toBe('keep');
    expect(window.history.state.photographyAlbum).toMatchObject({ slug: 'qa-a', originUrl: 'https://portfolio.test/fotografia#photo-albums' });
    expect(onChange).toHaveBeenLastCalledWith('qa-a');
  });

  it('rifiuta slug sconosciuti senza mutare URL, stato o stack', () => {
    const window = createFakeWindow();
    const controller = createAlbumHistory({ window, allowedSlugs: () => ['qa-a'], onChange: vi.fn() });
    expect(controller.open('nope')).toBe(false);
    expect(window.location.pathname).toBe('/fotografia');
    expect(window.history.pushState).not.toHaveBeenCalled();
  });

  it('Next sostituisce la stessa entry e Back chiude una sola volta', () => {
    const window = createFakeWindow();
    const onChange = vi.fn();
    const controller = createAlbumHistory({ window, allowedSlugs: () => ['qa-a', 'qa-b'], onChange });
    controller.open('qa-a');
    controller.replace('qa-b');
    expect(window.history.pushState).toHaveBeenCalledOnce();
    expect(window.history.replaceState).toHaveBeenCalledOnce();
    expect(window.location.pathname).toBe('/qa-b');
    controller.close();
    controller.close();
    expect(window.history.back).toHaveBeenCalledOnce();
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it('chiude via popstate e Forward riapre solo il marker valido senza nuove push', () => {
    const window = createFakeWindow();
    const onChange = vi.fn();
    const controller = createAlbumHistory({ window, allowedSlugs: () => ['qa-a'], onChange });
    controller.open('qa-a');
    controller.close();
    window.history.goTo(0);
    expect(onChange).toHaveBeenLastCalledWith(null);
    window.history.goTo(1);
    expect(onChange).toHaveBeenLastCalledWith('qa-a');
    expect(window.history.pushState).toHaveBeenCalledOnce();
  });

  it('non chiama Back su stato estraneo e rimuove il proprio marker se lo slug sparisce', () => {
    const foreignWindow = createFakeWindow();
    const foreignController = createAlbumHistory({ window: foreignWindow, allowedSlugs: () => ['qa-a'], onChange: vi.fn() });
    foreignController.open('qa-a');
    foreignWindow.history.replaceState({ foreignState: 9 }, '', '/qa-a');
    foreignController.close();
    expect(foreignWindow.history.back).not.toHaveBeenCalled();
    expect(foreignWindow.history.state).toEqual({ foreignState: 9 });
    expect(foreignWindow.location.href).toBe('https://portfolio.test/fotografia#photo-albums');

    const externalWindow = createFakeWindow();
    const externalController = createAlbumHistory({ window: externalWindow, allowedSlugs: () => ['qa-a'], onChange: vi.fn() });
    externalController.open('qa-a');
    externalWindow.history.replaceState({ foreignState: 10 }, '', '/about');
    externalController.close();
    expect(externalWindow.history.back).not.toHaveBeenCalled();
    expect(externalWindow.location.href).toBe('https://portfolio.test/about');
    expect(externalWindow.history.state).toEqual({ foreignState: 10 });

    const window = createFakeWindow();
    const allowed = ['qa-a'];
    const controller = createAlbumHistory({ window, allowedSlugs: () => allowed, onChange: vi.fn() });
    controller.open('qa-a');
    allowed.length = 0;
    controller.close();
    expect(window.history.back).not.toHaveBeenCalled();
    expect(window.location.href).toBe('https://portfolio.test/fotografia#photo-albums');
    expect(window.history.state).toMatchObject({ hostState: 'keep' });
    expect(window.history.state).not.toHaveProperty('photographyAlbum');
  });

  it('popstate non fa push e destroy rimuove listener', () => {
    const previousMarker = { owner: 'other' };
    const window = createFakeWindow('https://portfolio.test/fotografia', { photographyAlbum: previousMarker, extra: true });
    const onChange = vi.fn();
    const controller = createAlbumHistory({ window, allowedSlugs: () => ['qa-a'], onChange });
    controller.open('qa-a');
    const ownEntry = window.history.entryAt(1);
    window.history.goTo(0);
    window.history.goTo(1);
    expect(window.history.pushState).toHaveBeenCalledOnce();
    expect(onChange).toHaveBeenLastCalledWith('qa-a');
    window.history.replaceState({ ...ownEntry.state, hostState: 'updated' }, '', '/qa-a');
    const current = window.history.state;
    const marker = current.photographyAlbum;
    marker.sessionId = 'not-this-controller';
    controller.close();
    expect(window.history.back).not.toHaveBeenCalled();
    controller.destroy();
    expect(window.removeEventListener).toHaveBeenCalledWith('popstate', expect.any(Function));
  });

  it('ripristina il valore precedente del namespace se corregge una entry propria', () => {
    const previousMarker = { owner: 'other' };
    const window = createFakeWindow('https://portfolio.test/fotografia', { photographyAlbum: previousMarker, extra: true });
    const allowed = ['qa-a'];
    const controller = createAlbumHistory({ window, allowedSlugs: () => allowed, onChange: vi.fn() });
    controller.open('qa-a');
    allowed.length = 0;
    controller.close();
    expect(window.history.state).toEqual({ photographyAlbum: previousMarker, extra: true });
  });

  it('preserva campi esterni aggiunti a una entry nata da stato primitivo', () => {
    const window = createFakeWindow('https://portfolio.test/fotografia', null);
    const allowed = ['qa-a'];
    const controller = createAlbumHistory({ window, allowedSlugs: () => allowed, onChange: vi.fn() });
    controller.open('qa-a');
    window.history.replaceState({ ...window.history.state, foreignState: 9 }, '', '/qa-a');
    allowed.length = 0;
    controller.close();
    expect(window.location.href).toBe('https://portfolio.test/fotografia');
    expect(window.history.state).toEqual({ foreignState: 9 });
  });
});
