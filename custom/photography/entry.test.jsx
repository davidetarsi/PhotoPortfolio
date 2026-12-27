import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import geometry from './geo/generated/open-sea.json';

const lifecycle = vi.hoisted(() => ({ start: null }));

const api = vi.hoisted(() => ({
  fetchSite: vi.fn(),
  fetchAlbumCollection: vi.fn(),
  fetchConfig: vi.fn(),
  fetchManifest: vi.fn(),
  slot: vi.fn(),
  destroy: vi.fn(),
  atlasProps: null,
}));

vi.mock('/src/api/index.js', () => ({
  // The real page lifecycle, fresh for every test (see beforeEach): these tests check what it cleans up.
  startPage: name => lifecycle.start(name),
  fetchSite: api.fetchSite,
  fetchAlbumCollection: api.fetchAlbumCollection,
  fetchConfig: api.fetchConfig,
  fetchManifest: api.fetchManifest,
  linksFor: links => links ?? [],
  slot: api.slot,
  isPreview: () => false,
  resolveSiteContent: () => ({ name: 'Davide Tarsi', bio: 'Fotografo', heroUrl: '/hero.webp' }),
  resolveAlbums: (result, fallback) =>
    result.ok ? result.data : result.error === 'NOT_FOUND' ? fallback : null,
  albumsToCards: albums =>
    albums.map(a => ({
      slug: a.slug,
      title: a.title,
      description: a.description,
      coverUrl: null,
      category: a.category ?? null,
    })),
  siteConfig: {
    name: 'Davide Tarsi',
    bio: 'Fotografo',
    heroUrl: null,
    r2PublicUrl: 'https://photos.example.test',
  },
  texts: {},
}));
vi.mock('./PhotoAtlas.jsx', async importOriginal => {
  const actual = await importOriginal();
  return {
    ...actual,
    PhotoAtlas: props => {
      api.atlasProps = props;
      return actual.PhotoAtlas(props);
    },
  };
});

const pagehide = persisted => {
  const event = new Event('pagehide');
  Object.defineProperty(event, 'persisted', { value: persisted });
  window.dispatchEvent(event);
};

let originalShowModal;
let originalClose;
let originalScrollTo;

beforeEach(async () => {
  lifecycle.start = (await vi.importActual('/src/core/page.js')).createPageLifecycle();
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.resetModules();
  vi.clearAllMocks();
  api.atlasProps = null;
  originalShowModal = HTMLDialogElement.prototype.showModal;
  originalClose = HTMLDialogElement.prototype.close;
  originalScrollTo = window.scrollTo;
  window.scrollTo = vi.fn();
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute('open');
  };
  document.body.innerHTML =
    '<header id="site-nav"></header><main id="photography-root"></main><footer id="site-footer"></footer>';
  api.fetchSite.mockResolvedValue({ ok: false, error: 'NOT_FOUND' });
  api.fetchAlbumCollection.mockResolvedValue({
    ok: true,
    data: {
      albums: [
        { slug: 'sport', title: 'Sport', description: '' },
        { slug: 'around-the-world', title: 'Around the world', description: 'Viaggio' },
      ],
      categories: [{ slug: 'viaggi', title: 'Viaggi', marker: 3 }],
    },
  });
  api.fetchConfig.mockResolvedValue({ ok: false, error: 'NOT_FOUND' });
  api.fetchManifest.mockResolvedValue({ ok: true, data: [] });
  api.slot.mockResolvedValue({ mount: () => ({ destroy: api.destroy }) });
  window.history.replaceState({}, '', '/fotografia');
});

afterEach(async () => {
  await act(async () => pagehide(false));
  HTMLDialogElement.prototype.showModal = originalShowModal;
  HTMLDialogElement.prototype.close = originalClose;
  window.scrollTo = originalScrollTo;
  document.body.replaceChildren();
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

describe('arriving from the software page', () => {
  const left = {
    site: { name: 'Davide Tarsi', bio: 'Fotografo' },
    r2PublicUrl: 'https://photos.example.test',
    collection: { albums: [{ slug: 'sport', title: 'Sport', description: '' }], categories: [] },
    geometry,
  };
  const page = () => document.querySelector('.photo-atlas');
  const arriveWith = () =>
    sessionStorage.setItem('photography-arrival', JSON.stringify({ at: Date.now(), data: left }));
  afterEach(() => sessionStorage.clear());

  it('has the chart and the albums at once, then the ones just read', async () => {
    arriveWith();
    let resolveSite;
    api.fetchSite.mockReturnValue(new Promise(resolve => (resolveSite = resolve)));
    const boot = import('./entry.jsx');
    await vi.waitFor(() => expect(page()).not.toBeNull(), { timeout: 10_000 });
    expect(page().dataset.arrived).toMatch(/^(bare|settled)$/);
    expect(page().hasAttribute('data-revealed')).toBe(true);
    expect(api.atlasProps.loading).toBe(false);
    expect(api.atlasProps.cards.map(card => card.slug)).toEqual(['sport']);
    await act(async () => {
      resolveSite({ ok: false, error: 'NOT_FOUND' });
      await boot;
    });
    expect(api.atlasProps.cards.map(card => card.slug)).toEqual(['sport', 'around-the-world']);
    expect(api.atlasProps.arrived).toBe(true);
  }, 20_000);

  it.each([
    ['refused', () => api.fetchAlbumCollection.mockResolvedValue({ ok: false, error: 'NETWORK' })],
    ['lost', () => api.fetchAlbumCollection.mockRejectedValue(new Error('offline'))],
  ])('keeps what it arrived with when the new reading is %s', async (_name, arrange) => {
    arriveWith();
    arrange();
    await act(async () => {
      await import('./entry.jsx');
    });
    expect(api.atlasProps.cards.map(card => card.slug)).toEqual(['sport']);
    expect(api.atlasProps.albumsError).toBeNull();
    expect(api.slot).toHaveBeenCalledTimes(1);
  });
});

describe('photography entry', () => {
  it('keeps the menu, identity, and catalogue state available while the APIs are pending', async () => {
    let resolveSite;
    api.fetchSite.mockReturnValue(
      new Promise(resolve => {
        resolveSite = resolve;
      }),
    );
    const boot = import('./entry.jsx');
    let initialText = '';
    try {
      await vi.waitFor(
        () => {
          initialText = document.body.textContent;
          expect(initialText).toMatch(/caricamento/i);
          expect(document.querySelector('[data-compass-menu]')?.textContent).toContain('Menu');
          expect(document.querySelector('.photo-atlas__brand')?.textContent).toBe('Davide Tarsi');
          expect(document.querySelector('#photo-albums [role="status"]')).not.toBeNull();
        },
        // The import of entry.jsx counts in this wait: on a busy machine it alone can pass 1 s.
        // The site request stays pending until the finally below, so waiting longer changes nothing.
        { timeout: 10_000 },
      );
    } finally {
      resolveSite({ ok: false, error: 'NOT_FOUND' });
      await act(async () => {
        await boot;
      });
    }
    expect(initialText).toMatch(/caricamento/i);
  }, 20_000);

  it('mounts the atlas and footer chrome, then cleans up on a real leave', async () => {
    await act(async () => {
      await import('./entry.jsx');
    });
    expect(document.querySelector('#photo-albums')).not.toBeNull();
    expect(document.querySelector('dialog[open]')).toBeNull();
    expect(
      [...document.querySelectorAll('#photo-albums .photo-atlas__print-link')].map(link =>
        link.getAttribute('href'),
      ),
    ).toEqual(['/sport', '/around-the-world']);
    expect(api.slot.mock.calls.map(call => call[0])).toEqual(['footer']);
    expect(api.atlasProps).toEqual(
      expect.objectContaining({
        albumSource: { ok: true, data: expect.arrayContaining([expect.objectContaining({ slug: 'sport' })]) },
        r2PublicUrl: 'https://photos.example.test',
      }),
    );
    pagehide(true);
    expect(api.destroy).not.toHaveBeenCalled();
    await act(async () => pagehide(false));
    expect(document.getElementById('photography-root').childElementCount).toBe(0);
    expect(api.destroy).toHaveBeenCalledTimes(1);
  });

  it('passa lo slug iniziale solo dal marker esplicito di album.html', async () => {
    window.history.replaceState({}, '', '/sport');
    document.getElementById('photography-root').dataset.photographyEntry = 'album';
    await act(async () => {
      await import('./entry.jsx');
    });
    expect(api.atlasProps.initialAlbumSlug).toBe('sport');
    expect(document.querySelector('#photo-atlas-album[open]')).not.toBeNull();
  });

  describe('old section addresses', () => {
    const openAt = async path => {
      window.history.replaceState({ kept: true }, '', path);
      document.getElementById('photography-root').dataset.photographyEntry = 'album';
      await act(async () => {
        await import('./entry.jsx');
      });
    };
    const withSportCategory = albums =>
      api.fetchAlbumCollection.mockResolvedValue({
        ok: true,
        data: { albums, categories: [{ slug: 'sport', title: 'Sport', marker: 1 }] },
      });

    it('/sport opens the album while an album sport still exists', async () => {
      withSportCategory([{ slug: 'sport', title: 'Sport', description: '', category: 'sport' }]);
      await openAt('/sport');
      expect(window.location.pathname).toBe('/sport');
      expect(document.querySelector('#photo-atlas-album[open]')).not.toBeNull();
    });

    it('/sport without the album leads to the sport catalogue, replacing the address', async () => {
      const push = vi.spyOn(window.history, 'pushState');
      const replace = vi.spyOn(window.history, 'replaceState');
      withSportCategory([
        { slug: 'calcio', title: 'Calcio', description: '', category: 'sport' },
        { slug: 'islanda', title: 'Islanda', description: '', category: null },
      ]);
      await openAt('/sport');
      expect(window.location.pathname + window.location.search).toBe('/fotografia?categoria=sport');
      expect(replace).toHaveBeenCalledWith(null, '', '/fotografia?categoria=sport');
      expect(push).not.toHaveBeenCalled();
      expect(document.querySelector('#photo-atlas-album')).toBeNull();
      expect(api.atlasProps.initialAlbumSlug).toBeNull();
      expect(
        [...document.querySelectorAll('#photo-albums [data-atlas-print]')].map(
          print => print.dataset.atlasPrint,
        ),
      ).toEqual(['calcio']);
    });

    it('/sport waits for the albums before opening anything: no album window flashes on a redirect', async () => {
      let resolveAlbums;
      api.fetchAlbumCollection.mockReturnValue(
        new Promise(resolve => {
          resolveAlbums = resolve;
        }),
      );
      window.history.replaceState({}, '', '/sport');
      document.getElementById('photography-root').dataset.photographyEntry = 'album';
      const boot = import('./entry.jsx');
      await vi.waitFor(() =>
        expect(document.querySelector('.photo-atlas__brand')?.textContent).toBe('Davide Tarsi'),
      );
      expect(document.querySelector('#photo-atlas-album')).toBeNull();
      resolveAlbums({
        ok: true,
        data: {
          albums: [{ slug: 'calcio', title: 'Calcio', description: '', category: 'sport' }],
          categories: [{ slug: 'sport', title: 'Sport', marker: 1 }],
        },
      });
      await act(async () => {
        await boot;
      });
      expect(window.location.search).toBe('?categoria=sport');
      expect(document.querySelector('#photo-atlas-album')).toBeNull();
    });

    it('/viaggi still opens its album once the albums arrive', async () => {
      let resolveAlbums;
      api.fetchAlbumCollection.mockReturnValue(
        new Promise(resolve => {
          resolveAlbums = resolve;
        }),
      );
      window.history.replaceState({}, '', '/viaggi');
      document.getElementById('photography-root').dataset.photographyEntry = 'album';
      const boot = import('./entry.jsx');
      await vi.waitFor(() =>
        expect(document.querySelector('.photo-atlas__brand')?.textContent).toBe('Davide Tarsi'),
      );
      resolveAlbums({
        ok: true,
        data: {
          albums: [{ slug: 'viaggi', title: 'Viaggi', description: '', category: 'viaggi' }],
          categories: [{ slug: 'viaggi', title: 'Viaggi', marker: 2 }],
        },
      });
      await act(async () => {
        await boot;
      });
      expect(window.location.pathname).toBe('/viaggi');
      await vi.waitFor(() => expect(document.querySelector('#photo-atlas-album[open]')).not.toBeNull());
    });

    it("/sport without album or category shows today's album not found", async () => {
      api.fetchAlbumCollection.mockResolvedValue({
        ok: true,
        data: { albums: [{ slug: 'calcio', title: 'Calcio', description: '' }], categories: [] },
      });
      await openAt('/sport');
      // Today's path for an unknown address: the album window opens on /sport and says the album
      // is not found (that text is covered in PhotoAtlas.test.jsx, with the real resolver).
      expect(window.location.pathname).toBe('/sport');
      expect(api.atlasProps.initialAlbumSlug).toBe('sport');
      expect(document.querySelector('#photo-atlas-album[open]')).not.toBeNull();
    });
  });

  it('gives the chart and the catalogue the categories of the albums', async () => {
    await act(async () => {
      await import('./entry.jsx');
    });
    expect(api.atlasProps.categories).toEqual([{ slug: 'viaggi', title: 'Viaggi', marker: 3 }]);
    expect(api.atlasProps.cards.map(card => card.slug)).toEqual(['sport', 'around-the-world']);
  });

  it('keeps menu and identity when a photography API rejects', async () => {
    api.fetchAlbumCollection.mockRejectedValue(new Error('offline'));
    await act(async () => {
      await import('./entry.jsx');
    });
    expect(document.querySelector('[data-compass-menu]')?.textContent).toContain('Menu');
    expect(document.querySelector('.photo-atlas__brand')?.textContent).toBe('Davide Tarsi');
    expect(document.querySelector('#photo-albums')?.textContent).toContain(
      'Impossibile caricare le serie fotografiche.',
    );
  });

  it('keeps identity and chrome when album data is unavailable', async () => {
    api.fetchAlbumCollection.mockResolvedValue({ ok: false, error: 'NETWORK' });
    await act(async () => {
      await import('./entry.jsx');
    });
    expect(document.body.textContent).toContain('Davide Tarsi');
    expect(document.querySelector('#photo-albums')?.textContent).toContain(
      'Impossibile caricare le serie fotografiche.',
    );
    expect(api.slot).toHaveBeenCalledTimes(1);
  });
});
