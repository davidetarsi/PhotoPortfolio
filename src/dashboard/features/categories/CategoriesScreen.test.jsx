import { beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { texts } from '../../../../config/texts.config.js';
import { formatText } from '../../../shared/formatText.js';
import { routes } from '../../App.jsx';
import { useSaveQueue } from '../../api/drafts.jsx';
import { fakeWorker, installDialogPolyfill, makeQueryClient, Providers } from '../../test-utils.jsx';

vi.mock('../../../../config/admin.config.js', () => ({
  adminConfig: { backgroundImageUrl: '', categories: true },
}));

const t = texts.admin.categories;
beforeAll(installDialogPolyfill);

const album = (slug, extra = {}) => ({ slug, title: slug, description: '', coverName: null, ...extra });
const SPORT = { slug: 'sport', title: 'Sport', marker: 1 };
const VIAGGI = { slug: 'viaggi', title: 'Viaggi', marker: 3 };
const draft = (
  categories,
  albums = [
    album('calcio', { category: 'sport', featured: true }),
    album('basket', { category: 'sport' }),
    album('asia', { category: 'viaggi' }),
  ],
) => ({
  site: { name: 'D', bio: '', hero: null },
  albums,
  categories,
  albumSummaries: {},
  hasDraft: false,
});
const STATUS = { hasDraft: false, publishing: false, changes: [] };
let queue;
function QueueSpy() {
  queue = useSaveQueue();
  return null;
}
function renderAt(path = '/categories') {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <Providers client={makeQueryClient()}>
      <QueueSpy />
      <RouterProvider router={router} />
    </Providers>,
  );
  return router;
}
function worker(categories) {
  return fakeWorker({
    'GET /api/admin/draft': draft(categories),
    'GET /api/admin/draft/status': STATUS,
    'PUT /api/admin/draft/albums': { ok: true },
  });
}
const puts = fetchMock =>
  fetchMock.mock.calls
    .filter(([p, init]) => p === '/api/admin/draft/albums' && init?.method === 'PUT')
    .map(([, init]) => JSON.parse(init.body));
// "New category" is enabled once the categories have loaded.
async function createButton() {
  const button = await screen.findByRole('button', { name: t.create });
  await waitFor(() => expect(button.disabled).toBe(false));
  return button;
}
const rows = () => within(screen.getByRole('list', { name: t.sectionTitle })).getAllByRole('listitem');

describe('categories screen', () => {
  it('lists categories in order with marker and album count', async () => {
    worker([SPORT, VIAGGI]);
    renderAt();
    await waitFor(() => expect(rows()).toHaveLength(2));
    expect(rows()[0].textContent).toContain('Sport');
    expect(rows()[0].textContent).toContain(formatText(t.albumCountMany, { n: 2 }));
    expect(rows()[1].textContent).toContain(t.albumCountOne);
    expect(rows()[0].querySelector('[data-marker="1"]')).not.toBeNull();
  });

  it('creates a category with a free marker', async () => {
    const fetchMock = worker([SPORT, VIAGGI]);
    renderAt();
    fireEvent.click(await createButton());
    const sheet = await screen.findByRole('dialog', { name: t.newTitle });
    const markers = within(sheet).getAllByRole('radio');
    expect(markers.map(m => m.value)).toEqual(['2', '4', '5', '6', '7', '8']);
    fireEvent.change(within(sheet).getByLabelText(t.titleLabel), { target: { value: 'Eventi' } });
    fireEvent.click(within(sheet).getByRole('radio', { name: formatText(t.markerOption, { n: 4 }) }));
    fireEvent.click(within(sheet).getByRole('button', { name: t.save }));
    await waitFor(() => expect(rows()).toHaveLength(3));
    await queue.flush();
    expect(puts(fetchMock).at(-1).categories).toEqual([
      SPORT,
      VIAGGI,
      { slug: 'eventi', title: 'Eventi', marker: 4 },
    ]);
  });

  it('refuses a name already taken, saying why', async () => {
    worker([SPORT]);
    renderAt();
    fireEvent.click(await createButton());
    const sheet = await screen.findByRole('dialog', { name: t.newTitle });
    fireEvent.change(within(sheet).getByLabelText(t.titleLabel), { target: { value: 'Sport' } });
    fireEvent.click(within(sheet).getByRole('button', { name: t.save }));
    expect(within(sheet).getByRole('alert').textContent).toBe(formatText(t.exists, { slug: 'sport' }));
  });

  it('renames a category without changing its slug', async () => {
    const fetchMock = worker([SPORT]);
    renderAt();
    await waitFor(() => expect(rows()).toHaveLength(1));
    fireEvent.click(within(rows()[0]).getByRole('button', { name: /^Sport/ }));
    const sheet = await screen.findByRole('dialog', { name: t.editTitle });
    fireEvent.change(within(sheet).getByLabelText(t.titleLabel), { target: { value: 'Sport e mare' } });
    fireEvent.click(within(sheet).getByRole('button', { name: t.save }));
    await waitFor(() => expect(rows()[0].textContent).toContain('Sport e mare'));
    await queue.flush();
    expect(puts(fetchMock).at(-1).categories).toEqual([{ slug: 'sport', title: 'Sport e mare', marker: 1 }]);
  });

  const openSheet = async index => {
    await waitFor(() => expect(rows().length).toBeGreaterThan(index));
    fireEvent.click(within(rows()[index]).getAllByRole('button')[0]);
    return screen.findByRole('dialog', { name: t.editTitle });
  };
  const markerRadio = (sheet, n) =>
    within(sheet).getByRole('radio', { name: formatText(t.markerOption, { n }) });

  it('when editing, offers all eight markers with the current one chosen', async () => {
    worker([SPORT, VIAGGI]);
    renderAt();
    const sheet = await openSheet(0);
    const markers = within(sheet).getAllByRole('radio');
    expect(markers.map(m => m.value)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
    expect(markerRadio(sheet, 1).checked).toBe(true);
    expect(within(sheet).queryByText(/↔|swap|scambi/i)).toBeNull();
  });

  it('moves a category to a free marker', async () => {
    const fetchMock = worker([SPORT, VIAGGI]);
    renderAt();
    const sheet = await openSheet(0);
    fireEvent.click(markerRadio(sheet, 2));
    fireEvent.click(within(sheet).getByRole('button', { name: t.save }));
    await waitFor(() => expect(rows()[0].querySelector('[data-marker="2"]')).not.toBeNull());
    await queue.flush();
    expect(puts(fetchMock).at(-1).categories).toEqual([{ ...SPORT, marker: 2 }, VIAGGI]);
  });

  it("takes another category's marker: the sheet says the two swap, and saving swaps them", async () => {
    const fetchMock = worker([SPORT, VIAGGI]);
    renderAt();
    const sheet = await openSheet(0);
    fireEvent.click(markerRadio(sheet, 3));
    expect(
      within(sheet).getByText(formatText(t.markerSwap, { category: 'Sport', other: 'Viaggi', n: 3, m: 1 })),
    ).not.toBeNull();
    fireEvent.click(within(sheet).getByRole('button', { name: t.save }));
    await waitFor(() => expect(rows()[1].querySelector('[data-marker="1"]')).not.toBeNull());
    expect(rows()[0].querySelector('[data-marker="3"]')).not.toBeNull();
    await queue.flush();
    expect(puts(fetchMock).at(-1).categories).toEqual([
      { ...SPORT, marker: 3 },
      { ...VIAGGI, marker: 1 },
    ]);
  });

  it('with all eight markers in use, a marker can still change by swapping', async () => {
    const full = Array.from({ length: 8 }, (_, i) => ({
      slug: `c${i + 1}`,
      title: `C${i + 1}`,
      marker: i + 1,
    }));
    const fetchMock = worker(full);
    renderAt();
    const sheet = await openSheet(0);
    fireEvent.click(markerRadio(sheet, 8));
    fireEvent.click(within(sheet).getByRole('button', { name: t.save }));
    await waitFor(() => expect(rows()[0].querySelector('[data-marker="8"]')).not.toBeNull());
    await queue.flush();
    expect(
      puts(fetchMock)
        .at(-1)
        .categories.map(c => c.marker),
    ).toEqual([8, 2, 3, 4, 5, 6, 7, 1]);
  });

  it('reorders with the arrows', async () => {
    const fetchMock = worker([SPORT, VIAGGI]);
    renderAt();
    await waitFor(() => expect(rows()).toHaveLength(2));
    fireEvent.click(screen.getByRole('button', { name: formatText(t.moveEarlier, { category: 'Viaggi' }) }));
    await waitFor(() => expect(rows()[0].textContent).toContain('Viaggi'));
    await queue.flush();
    expect(
      puts(fetchMock)
        .at(-1)
        .categories.map(c => c.slug),
    ).toEqual(['viaggi', 'sport']);
  });

  it('reorders by dragging a row onto another', async () => {
    const fetchMock = worker([SPORT, VIAGGI]);
    renderAt();
    await waitFor(() => expect(rows()).toHaveLength(2));
    const [sport, viaggi] = rows();
    fireEvent.dragStart(viaggi);
    fireEvent.drop(sport.querySelector('.dash-category-row__open'));
    await waitFor(() => expect(rows()[0].textContent).toContain('Viaggi'));
    await queue.flush();
    expect(
      puts(fetchMock)
        .at(-1)
        .categories.map(c => c.slug),
    ).toEqual(['viaggi', 'sport']);
  });

  it('deletes after a confirmation that says how many albums are freed', async () => {
    const fetchMock = worker([SPORT, VIAGGI]);
    renderAt();
    await waitFor(() => expect(rows()).toHaveLength(2));
    fireEvent.click(within(rows()[0]).getByRole('button', { name: /^Sport/ }));
    const sheet = await screen.findByRole('dialog', { name: t.editTitle });
    fireEvent.click(within(sheet).getByRole('button', { name: t.delete }));
    const confirm = await screen.findByRole('alertdialog', {
      name: formatText(t.deleteTitle, { category: 'Sport' }),
    });
    expect(document.getElementById(confirm.getAttribute('aria-describedby')).textContent).toBe(
      formatText(t.deleteBody, { n: 2 }),
    );
    fireEvent.click(within(confirm).getByRole('button', { name: t.deleteConfirm }));
    await waitFor(() => expect(rows()).toHaveLength(1));
    await queue.flush();
    const saved = puts(fetchMock).at(-1);
    expect(saved.categories).toEqual([VIAGGI]);
    expect(saved.albums.find(a => a.slug === 'calcio')).toMatchObject({ category: null, featured: true });
    // The row the focus came from is gone: it goes to the screen's main action.
    expect(document.activeElement).toBe(screen.getByRole('button', { name: t.create }));
  });

  it('with 8 categories the create button is disabled and says why', async () => {
    const eight = Array.from({ length: 8 }, (_, i) => ({ slug: `c${i}`, title: `C${i}`, marker: i + 1 }));
    worker(eight);
    renderAt();
    await waitFor(() => expect(rows()).toHaveLength(8));
    const create = screen.getByRole('button', { name: t.create });
    expect(create.disabled).toBe(true);
    expect(document.getElementById(create.getAttribute('aria-describedby')).textContent).toBe(
      formatText(t.full, { n: 8 }),
    );
  });

  it('shows the Categories section in the navigation', async () => {
    worker([]);
    renderAt('/');
    expect(await screen.findByRole('link', { name: texts.admin.common.navCategories })).toBeTruthy();
  });
});
