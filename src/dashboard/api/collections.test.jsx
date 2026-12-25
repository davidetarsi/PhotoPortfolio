import { describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { collectionPhotoSrc, useCollection, useCollectionUpload } from './collections.jsx';
import { useSaveQueue } from './drafts.jsx';
import { keys } from './queries.js';
import { fakeWorker, makeQueryClient, Providers } from '../test-utils.jsx';

const wrapper =
  client =>
  ({ children }) => <Providers client={client}>{children}</Providers>;
const DOC_PATH = '/api/admin/draft/collections/recipes';
const puts = fetchMock => fetchMock.mock.calls.filter(([, init]) => init?.method === 'PUT');
const mount = client =>
  renderHook(() => ({ ...useCollection('recipes'), queue: useSaveQueue() }), { wrapper: wrapper(client) });

describe('useCollection', () => {
  it('shows a change at once and loses none of two quick ones', async () => {
    const fetchMock = fakeWorker({ [`GET ${DOC_PATH}`]: { items: [] }, [`PUT ${DOC_PATH}`]: { ok: true } });
    const { result } = mount(makeQueryClient());
    await waitFor(() => expect(result.current.doc).toEqual({ items: [] }));
    act(() => {
      result.current.setDoc(doc => ({ items: [...doc.items, 'soup'] }));
      result.current.setDoc(doc => ({ items: [...doc.items, 'bread'] }));
    });
    await waitFor(() => expect(result.current.doc.items).toEqual(['soup', 'bread']));
    await act(() => result.current.queue.flush());
    expect(puts(fetchMock)).toHaveLength(1);
    expect(JSON.parse(puts(fetchMock)[0][1].body)).toEqual({ items: ['soup', 'bread'] });
  });

  it('keeps what is not saved yet over an older answer of the server', async () => {
    fakeWorker({ [`GET ${DOC_PATH}`]: { items: ['old'] }, [`PUT ${DOC_PATH}`]: { ok: true } });
    const client = makeQueryClient();
    const { result } = mount(client);
    await waitFor(() => expect(result.current.doc).toBeTruthy());
    act(() => {
      result.current.setDoc({ items: ['new'] });
    });
    await act(() => client.refetchQueries({ queryKey: keys.collection('recipes') }));
    expect(client.getQueryData(keys.collection('recipes'))).toEqual({ items: ['new'] });
    await waitFor(() => expect(result.current.doc).toEqual({ items: ['new'] }));
  });

  it('never saves over a document that could not be read', async () => {
    const fetchMock = fakeWorker({
      [`GET ${DOC_PATH}`]: { status: 500, body: { error: 'STORAGE_ERROR' } },
    });
    const { result } = mount(makeQueryClient());
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.setDoc({ items: [] })).toBe(false);
    await act(() => result.current.queue.flush());
    expect(puts(fetchMock)).toHaveLength(0);
  });
});

describe('useCollectionUpload', () => {
  const file = (name, type = 'image/png') => new File(['x'], name, { type });
  const process = async () => async source => {
    if (source.name === 'broken.png') throw new Error('cannot decode');
    return { blob: new Blob(['webp'], { type: 'image/webp' }), width: 4, height: 3 };
  };
  const mountUpload = () =>
    renderHook(() => useCollectionUpload('recipes', { makeProcessFileImpl: process }), {
      wrapper: wrapper(makeQueryClient()),
    });
  // Any photo of the item: its name ends with random characters.
  const stagingWorker = () => {
    const calls = [];
    vi.stubGlobal('fetch', async (path, init) => {
      calls.push(`${init.method} ${path}`);
      return new Response('{"ok":true}', { status: 200 });
    });
    return calls;
  };

  it('uploads in order under names never used twice, and says which files were left out', async () => {
    const calls = stagingWorker();
    const { result } = mountUpload();
    const photos = [];
    let outcome;
    await act(async () => {
      outcome = await result.current.upload({
        slug: 'soup',
        files: [
          file('Home Page.png'),
          file('IMG.heic', 'image/heic'),
          file('broken.png'),
          file('Home Page.png'),
        ],
        onUploaded: photo => photos.push(photo),
      });
    });
    expect(photos).toHaveLength(2);
    for (const { name } of photos) expect(name).toMatch(/^home-page-[a-z0-9]{6}\.webp$/);
    expect(photos[0].name).not.toBe(photos[1].name);
    expect(photos[0]).toMatchObject({ width: 4, height: 3 });
    expect(calls).toEqual(
      photos.map(({ name }) => `PUT /api/admin/staging/collections/recipes/soup/${name}`),
    );
    expect(outcome.errors).toHaveLength(2);
    expect(outcome.errors.join()).toContain('IMG.heic');
    expect(outcome.errors.join()).toContain('broken.png');
  });

  it('goes on when its screen closes, and removes the photo of an item that is gone', async () => {
    const calls = stagingWorker();
    const { result, unmount } = mountUpload();
    const onUploaded = vi.fn(() => false);
    let job;
    act(() => {
      job = result.current.upload({ slug: 'soup', files: [file('a.png')], onUploaded });
    });
    unmount();
    await job;
    const { name } = onUploaded.mock.calls[0][0];
    expect(calls).toEqual([
      `PUT /api/admin/staging/collections/recipes/soup/${name}`,
      `DELETE /api/admin/staging/collections/recipes/soup/${name}`,
    ]);
  });
});

it('shows a photo from the preview route', () => {
  expect(collectionPhotoSrc('recipes', 'soup', 'a b.webp')).toBe(
    '/api/admin/preview/photo/collections/recipes/soup/a%20b.webp',
  );
});
