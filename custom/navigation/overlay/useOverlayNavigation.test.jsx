import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { useOverlayNavigation } from './useOverlayNavigation.js';
import { useAddressFilter } from '../useAddressFilter.js';
import { keepPreview, parseProjectSlug, projectHref } from '../../software/addresses.js';

const originalUrl = window.location.href;
const slugs = ['packlog', 'taccuino'];
const items = [
  { slug: 'packlog', category: 'app' },
  { slug: 'taccuino', category: 'bot' },
];
const categories = [
  { slug: 'app', title: 'App' },
  { slug: 'bot', title: 'Bot' },
];
const address = () => window.location.pathname + window.location.search;

function Both({ initialSlug = null, loading = false, focusFallback = () => {} }) {
  const navigation = useOverlayNavigation({
    slugs,
    initialSlug,
    loading,
    focusFallback,
    stateKey: 'softwareProject',
    home: '/software',
    pathFor: projectHref,
    parseSlug: parseProjectSlug,
  });
  const filter = useAddressFilter({
    page: '/software',
    param: 'categoria',
    stateKey: 'softwareProject',
    categories,
    items,
    categoryOf: item => item.category,
    address: keepPreview,
  });
  return { ...navigation, filter };
}
const start = (url, props = {}) => {
  window.history.replaceState({}, '', url);
  return renderHook(Both, { initialProps: props });
};
const click = () => ({
  button: 0,
  defaultPrevented: false,
  preventDefault: vi.fn(),
  currentTarget: document.body,
});
/** Does what goes back in the history, and waits until the page has gone back. */
const goingBack = go =>
  act(async () => {
    const gone = new Promise(resolve => window.addEventListener('popstate', resolve, { once: true }));
    go();
    await gone;
  });
const back = () => goingBack(() => window.history.back());

beforeEach(() => vi.spyOn(window, 'scrollTo').mockImplementation(() => {}));
afterEach(() => {
  cleanup();
  window.history.replaceState({}, '', originalUrl);
  vi.restoreAllMocks();
});

describe('overlays with their own address, on the software page', () => {
  it('opens a project on its address and closes it with Back', async () => {
    const { result } = start('/software#progetti');
    const event = click();
    act(() => expect(result.current.openFromEvent('packlog', event)).toBe(true));
    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(result.current.selectedSlug).toBe('packlog');
    expect(address()).toBe('/software/packlog');
    expect(window.history.state.softwareProject.slug).toBe('packlog');
    await back();
    expect(result.current.selectedSlug).toBeNull();
    expect(address() + window.location.hash).toBe('/software#progetti');
  });

  it('closes a project opened from a direct link on the board, without loading a page', async () => {
    const { result } = start('/software/packlog', { initialSlug: 'packlog' });
    expect(result.current.selectedSlug).toBe('packlog');
    const goBack = vi.spyOn(window.history, 'back');
    await act(async () => result.current.close());
    expect(result.current.selectedSlug).toBeNull();
    expect(address()).toBe('/software');
    expect(goBack).not.toHaveBeenCalled();
  });

  it('keeps the filter behind a project', async () => {
    const { result } = start('/software?categoria=app');
    expect(result.current.filter.filteredItems.map(item => item.slug)).toEqual(['packlog']);
    act(() => void result.current.openFromEvent('packlog', click()));
    expect(address()).toBe('/software/packlog');
    expect(result.current.filter.active).toBe('app');
    await goingBack(() => result.current.close());
    expect(address()).toBe('/software?categoria=app');
    expect(result.current.filter.active).toBe('app');
  });

  it('finds the filter again after a reload on a project', () => {
    window.history.replaceState(
      {
        softwareProject: {
          slug: 'packlog',
          originUrl: `${window.location.origin}/software?categoria=app`,
        },
      },
      '',
      '/software/packlog',
    );
    const { result } = renderHook(Both, { initialProps: {} });
    expect(result.current.filter.active).toBe('app');
  });

  it('never leaves the preview', async () => {
    const { result } = start('/software?preview=1');
    act(() => result.current.filter.select('app', click()));
    expect(address()).toBe('/software?categoria=app&preview=1');
    act(() => void result.current.openFromEvent('packlog', click()));
    expect(address()).toBe('/software/packlog?preview=1');
    await back();
    expect(address()).toBe('/software?categoria=app&preview=1');
  });

  it('closes a direct link of the preview on the board of the preview', async () => {
    const { result } = start('/software/packlog?preview=1', { initialSlug: 'packlog' });
    await act(async () => result.current.close());
    expect(address()).toBe('/software?preview=1');
  });

  it('gives the focus back to what opened it', async () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    const { result } = start('/software');
    act(() => void result.current.openFromEvent('packlog', { ...click(), currentTarget: opener }));
    await back();
    await vi.waitFor(() => expect(document.activeElement).toBe(opener));
    opener.remove();
  });

  it('refuses a project that is not there', () => {
    const { result } = start('/software');
    act(() => expect(result.current.openFromEvent('none', click())).toBe(false));
    expect(address()).toBe('/software');
  });
});
