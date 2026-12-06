import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

const mocks = vi.hoisted(() => ({ fetchManifest: vi.fn() }));
vi.mock('/src/api/index.js', async importOriginal => ({
  ...(await importOriginal()),
  fetchManifest: mocks.fetchManifest,
}));

import { useAlbumContent } from './useAlbumContent.js';

const albumSource = {
  ok: true,
  data: [
    { slug: 'qa-a', title: 'Album A', description: 'Descrizione', coverName: null },
    { slug: 'qa-b', title: 'Album B', description: 'Descrizione', coverName: null },
  ],
};
const photo = { name: 'one.webp', width: 4, height: 3 };
let root;
let host;

function Probe({
  slug,
  source = albumSource,
  r2PublicUrl = 'https://images.example.test',
  loading = false,
  loadManifest,
}) {
  const state = useAlbumContent({ slug, albumSource: source, r2PublicUrl, loading, loadManifest });
  return <output data-testid="state">{JSON.stringify({ ...state, retry: undefined })}</output>;
}

function readState() {
  return JSON.parse(host.querySelector('[data-testid="state"]').textContent);
}

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('useAlbumContent', () => {
  it('knows the album from the catalogue while its photos are on the way', async () => {
    const manifest = deferred();
    await act(async () => root.render(<Probe slug="qa-b" loadManifest={() => manifest.promise} />));
    expect(readState()).toMatchObject({ status: 'loading', album: { slug: 'qa-b', title: 'Album B' } });
    await act(async () => manifest.resolve({ ok: true, data: [photo] }));
    expect(readState()).toMatchObject({ status: 'ready', album: { title: 'Album B' } });
  });

  it('attende la risoluzione degli album prima di convertire un manifest rapido in not-found', async () => {
    const loadManifest = vi.fn().mockResolvedValue({ ok: true, data: [photo] });
    await act(async () =>
      root.render(<Probe slug="qa-a" source={undefined} loading loadManifest={loadManifest} />),
    );
    await act(async () => {
      await Promise.resolve();
    });
    expect(readState().status).toBe('loading');
    expect(loadManifest).not.toHaveBeenCalled();

    await act(async () =>
      root.render(<Probe slug="qa-a" source={albumSource} loadManifest={loadManifest} />),
    );
    await vi.waitFor(() => expect(readState().status).toBe('ready'));
    expect(loadManifest).toHaveBeenCalledOnce();
  });

  it('ignora la risposta tardiva dell’album precedente', async () => {
    const a = deferred();
    const b = deferred();
    const loadManifest = vi.fn(slug => (slug === 'qa-a' ? a.promise : b.promise));
    await act(async () => root.render(<Probe slug="qa-a" loadManifest={loadManifest} />));
    await act(async () => root.render(<Probe slug="qa-b" loadManifest={loadManifest} />));

    await act(async () => b.resolve({ ok: true, data: [photo] }));
    expect(readState()).toMatchObject({ status: 'ready', album: { slug: 'qa-b', title: 'Album B' } });
    await act(async () => a.resolve({ ok: true, data: [photo] }));
    expect(readState()).toMatchObject({ status: 'ready', album: { slug: 'qa-b', title: 'Album B' } });
  });

  it.each([
    ['empty', { ok: true, data: [] }, albumSource, 'https://images.example.test'],
    ['not_found', { ok: false, error: 'NOT_FOUND' }, { ok: true, data: [] }, 'https://images.example.test'],
    ['error', { ok: false, error: 'NETWORK' }, albumSource, 'https://images.example.test'],
    ['error', { ok: false, error: 'MALFORMED' }, albumSource, 'https://images.example.test'],
    ['no_image_url', { ok: true, data: [photo] }, albumSource, null],
    ['ready', { ok: true, data: [photo] }, albumSource, 'https://images.example.test'],
  ])('risolve lo stato %s dal resolver e dal manifest', async (status, result, source, url) => {
    await act(async () =>
      root.render(<Probe slug="qa-a" source={source} r2PublicUrl={url} loadManifest={async () => result} />),
    );
    await vi.waitFor(() => expect(readState().status).toBe(status));
    if (status === 'ready')
      expect(readState().photos[0].fullUrl).toBe('https://images.example.test/qa-a/one.webp');
  });

  it('non aggiorna React dopo l’unmount prima della risposta', async () => {
    const response = deferred();
    await act(async () => root.render(<Probe slug="qa-a" loadManifest={() => response.promise} />));
    await act(async () => root.unmount());
    await act(async () => response.resolve({ ok: true, data: [photo] }));
    expect(host.querySelector('[data-testid="state"]')).toBeNull();
  });
});
