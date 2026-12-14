import { beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { texts } from '../../../../config/texts.config.js';
import { formatText } from '../../../shared/formatText.js';
import { routes } from '../../App.jsx';
import { useSaveQueue } from '../../api/drafts.jsx';
import { fakeWorker, installDialogPolyfill, makeQueryClient, Providers } from '../../test-utils.jsx';

const adminConfig = vi.hoisted(() => ({ backgroundImageUrl: '', categories: true }));
vi.mock('../../../../config/admin.config.js', () => ({ adminConfig }));

const t = texts.admin.album;
beforeAll(installDialogPolyfill);

const album = (slug, extra = {}) => ({ slug, title: slug, description: '', coverName: null, ...extra });
const SPORT = { slug: 'sport', title: 'Sport', marker: 1 };
const draft = albums => ({
  site: { name: 'D', bio: '', hero: null },
  albums,
  categories: [SPORT],
  albumSummaries: {},
  hasDraft: false,
});
const STATUS = { hasDraft: false, publishing: false, changes: [] };
let queue;
function QueueSpy() {
  queue = useSaveQueue();
  return null;
}
function renderAt(path, albums) {
  const fetchMock = fakeWorker({
    'GET /api/admin/draft': draft(albums),
    'GET /api/admin/draft/status': STATUS,
    'PUT /api/admin/draft/albums': { ok: true },
    [`GET /api/admin/draft/albums/${albums[0].slug}/manifest`]: [],
  });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <Providers client={makeQueryClient()}>
      <QueueSpy />
      <RouterProvider router={router} />
    </Providers>,
  );
  return fetchMock;
}
const lastSaved = fetchMock =>
  fetchMock.mock.calls
    .filter(([p, init]) => p === '/api/admin/draft/albums' && init?.method === 'PUT')
    .map(([, init]) => JSON.parse(init.body))
    .at(-1);

describe('category and featured on an album', () => {
  it('sets the category or none', async () => {
    const fetchMock = renderAt('/album/calcio', [album('calcio')]);
    const select = await screen.findByLabelText(t.categoryLabel);
    expect([...select.options].map(o => o.textContent)).toEqual([t.categoryNone, 'Sport']);
    fireEvent.change(select, { target: { value: 'sport' } });
    await queue.flush();
    expect(lastSaved(fetchMock).albums[0].category).toBe('sport');
    fireEvent.change(select, { target: { value: '' } });
    await queue.flush();
    expect(lastSaved(fetchMock).albums[0].category).toBeNull();
  });

  it('turns featured on', async () => {
    const fetchMock = renderAt('/album/calcio', [album('calcio')]);
    fireEvent.click(await screen.findByRole('checkbox', { name: t.featuredLabel }));
    await queue.flush();
    expect(lastSaved(fetchMock).albums[0].featured).toBe(true);
  });

  it('turns featured off', async () => {
    const fetchMock = renderAt('/album/calcio', [album('calcio', { featured: true })]);
    const toggle = await screen.findByRole('checkbox', { name: t.featuredLabel });
    expect(toggle.checked).toBe(true);
    fireEvent.click(toggle);
    await queue.flush();
    expect(lastSaved(fetchMock).albums[0].featured).toBe(false);
  });

  it('says how many albums are featured out of the maximum, instead of explaining', async () => {
    renderAt('/album/calcio', [album('calcio'), album('notte', { featured: true })]);
    const toggle = await screen.findByRole('checkbox', { name: t.featuredLabel });
    const count = formatText(t.featuredCount, { n: 1, max: 5 });
    expect(screen.getByText(count)).toBeTruthy();
    expect(screen.queryByText(t.featuredHint ?? '\u0000')).toBeNull();
    fireEvent.click(toggle);
    // Now featured, and first in the album order.
    await waitFor(() =>
      expect(screen.getByText(formatText(t.featuredPosition, { pos: 1, n: 2, max: 5 }))).toBeTruthy(),
    );
  });

  it("says a featured album's place, in the order of the albums, not how many are featured", async () => {
    renderAt('/album/notte', [
      album('calcio', { featured: true }),
      album('mare'),
      album('notte', { featured: true }),
      album('neve', { featured: true }),
    ]);
    await screen.findByRole('checkbox', { name: t.featuredLabel });
    expect(screen.getByText(formatText(t.featuredPosition, { pos: 2, n: 3, max: 5 }))).toBeTruthy();
  });

  it('says how many featured albums phones show, when the site sets it', async () => {
    adminConfig.featuredOnPhones = 3;
    try {
      renderAt('/album/calcio', [album('calcio')]);
      const toggle = await screen.findByRole('checkbox', { name: t.featuredLabel });
      const hint = screen.getByText(formatText(t.featuredOnPhones, { n: 3 }));
      expect(toggle.getAttribute('aria-describedby').split(' ')).toContain(hint.id);
    } finally {
      delete adminConfig.featuredOnPhones;
    }
  });

  it('says nothing about phones by default', async () => {
    renderAt('/album/calcio', [album('calcio')]);
    await screen.findByRole('checkbox', { name: t.featuredLabel });
    expect(screen.queryByText(formatText(t.featuredOnPhones, { n: 3 }))).toBeNull();
  });

  it('refuses a sixth featured album and says why', async () => {
    const five = Array.from({ length: 5 }, (_, i) => album(`f${i}`, { featured: true }));
    const fetchMock = renderAt('/album/calcio', [album('calcio'), ...five]);
    const toggle = await screen.findByRole('checkbox', { name: t.featuredLabel });
    fireEvent.click(toggle);
    expect(toggle.checked).toBe(false);
    expect(screen.getByText(formatText(t.featuredFull, { n: 5 })).getAttribute('role')).toBe('alert');
    await queue.flush();
    expect(lastSaved(fetchMock)).toBeUndefined();
  });

  it('marks category and featured on each album card', async () => {
    renderAt('/', [album('calcio', { category: 'sport', featured: true }), album('notte')]);
    const calcio = await screen.findByRole('link', { name: /calcio/ });
    // Not by colour alone: the marker carries its number and the category is named.
    expect(calcio.querySelector('[data-marker="1"]').textContent).toBe('1');
    expect(within(calcio).getByText('Sport')).toBeTruthy();
    expect(within(calcio).getByText(texts.admin.albums.featuredBadge)).toBeTruthy();
    const notte = screen.getByRole('link', { name: /notte/ });
    expect(notte.querySelector('[data-marker]')).toBeNull();
    expect(within(notte).queryByText(texts.admin.albums.featuredBadge)).toBeNull();
  });
});
