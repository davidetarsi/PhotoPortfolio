import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { PhotoAtlas } from './PhotoAtlas.jsx';
import { CARTOUCHE_SEED, tornOutline } from './paper/torn.js';
import { createAtlasFrame } from './geo/projection.js';

const api = vi.hoisted(() => ({ fetchManifest: vi.fn() }));
vi.mock('/src/api/index.js', async importOriginal => ({
  ...(await importOriginal()),
  fetchManifest: api.fetchManifest,
}));

const roots = [];
const originalUrl = window.location.href;
const site = { name: 'Davide Tarsi', bio: 'Fotografo', heroUrl: '/hero.webp' };
const cards = Array.from({ length: 8 }, (_, index) => ({
  slug: `qa-${index + 1}`,
  title: `Album ${index + 1}`,
  description: '',
  coverUrl: null,
}));
const albumSource = {
  ok: true,
  data: cards.map(({ slug, title, description }) => ({ slug, title, description, coverName: null })),
};
const geometry = {
  schemaVersion: 1,
  frame: createAtlasFrame([11.5, 42, 16, 45]),
  landPaths: ['M1,1L2,1L2,2Z'],
  coastPaths: ['M1,1L2,1'],
  gridPaths: ['M1,0L1,2'],
  gridLabels: [],
  isobates: [],
  depthBands: [],
  validWaterPaths: [],
  depthLabels: [],
  attribution: {
    land: 'Natural Earth',
    bathymetry: 'EMODnet LAT; modello interpolato, non per navigazione.',
    stride: 8,
  },
};

function rect(left, top, width, height) {
  return {
    x: left,
    y: top,
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
    toJSON() {},
  };
}

async function render(props = {}) {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  roots.push([root, container]);
  await act(async () =>
    root.render(
      <PhotoAtlas
        site={site}
        cards={cards}
        albumsError={null}
        geometry={geometry}
        albumSource={albumSource}
        r2PublicUrl="https://images.example.test"
        {...props}
      />,
    ),
  );
  return { el: container, root };
}

let originalShowModal;
let originalClose;
let originalRect;
let originalScrollTo;
let originalFetch;
let stageSize;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  window.history.replaceState({}, '', '/fotografia');
  originalShowModal = HTMLDialogElement.prototype.showModal;
  originalClose = HTMLDialogElement.prototype.close;
  originalRect = HTMLElement.prototype.getBoundingClientRect;
  originalScrollTo = window.scrollTo;
  originalFetch = globalThis.fetch;
  stageSize = { width: 1200, height: 900 };
  api.fetchManifest.mockResolvedValue({ ok: true, data: [{ name: 'one.webp', width: 4, height: 3 }] });
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute('open');
  };
  window.scrollTo = () => {};
  HTMLElement.prototype.getBoundingClientRect = function getBoundingClientRect() {
    if (this.matches('[data-atlas-stage]')) return rect(0, 0, stageSize.width, stageSize.height);
    if (this.matches('[data-layout-probe]')) return rect(0, 0, 160, 180);
    if (this.matches('[data-atlas-reserved="intro"]')) return rect(16, 16, 400, 130);
    if (this.matches('[data-atlas-reserved="all-series"]'))
      return rect(stageSize.width - 210, stageSize.height - 80, 130, 48);
    if (this.matches('[data-atlas-reserved="compass"]'))
      return rect(stageSize.width - 70, stageSize.height - 80, 54, 48);
    if (this.matches('[data-atlas-reserved="attribution"]'))
      return rect(stageSize.width - 260, stageSize.height - 160, 240, 64);
    return rect(0, 0, 0, 0);
  };
});

afterEach(async () => {
  for (const [root, container] of roots.splice(0)) {
    await act(async () => root.unmount());
    container.remove();
  }
  HTMLDialogElement.prototype.showModal = originalShowModal;
  HTMLDialogElement.prototype.close = originalClose;
  HTMLElement.prototype.getBoundingClientRect = originalRect;
  window.scrollTo = originalScrollTo;
  if (originalFetch === undefined) delete globalThis.fetch;
  else globalThis.fetch = originalFetch;
  window.history.replaceState({}, '', originalUrl);
  vi.restoreAllMocks();
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

describe('PhotoAtlas', () => {
  it('apre una route cold sulla stessa overlay e attende i dati prima di risolvere lo slug ignoto', async () => {
    window.history.replaceState({}, '', '/missing-album');
    const { el, root } = await render({
      initialAlbumSlug: 'missing-album',
      cards: [],
      albumsError: null,
      loading: true,
    });
    await vi.waitFor(() => expect(document.querySelector('#photo-atlas-album[open]')).not.toBeNull());
    expect(document.querySelector('#photo-atlas-album [role="status"]')?.textContent).toContain(
      'Caricamento',
    );
    expect(document.querySelector('#photo-atlas-album [data-dialog-close]')?.getAttribute('aria-label')).toBe(
      'Chiudi album',
    );

    await act(async () =>
      root.render(
        <PhotoAtlas
          site={site}
          cards={[]}
          albumsError={null}
          geometry={geometry}
          albumSource={{ ok: true, data: [] }}
          r2PublicUrl="https://images.example.test"
          initialAlbumSlug="missing-album"
        />,
      ),
    );
    await vi.waitFor(() =>
      expect(document.querySelector('#photo-atlas-album [role="group"]')?.textContent).toContain(
        'Album non trovato',
      ),
    );
    await act(async () => document.querySelector('#photo-atlas-album [data-dialog-close]').click());
    await vi.waitFor(() => expect(document.querySelector('#photo-atlas-album')).toBeNull());
    expect(window.location.pathname).toBe('/fotografia');
    await vi.waitFor(() => expect(document.activeElement).toBe(el.querySelector('[data-compass-menu]')));
  });

  it('accetta frame JSON con lievi differenze di arrotondamento tra motori', async () => {
    const serializedGeometry = {
      ...geometry,
      frame: {
        ...geometry.frame,
        height: geometry.frame.height + Number.EPSILON * geometry.frame.height * 8,
        northMercator: geometry.frame.northMercator + Number.EPSILON / 2,
      },
    };
    const { el } = await render({ geometry: serializedGeometry });

    expect(el.querySelector('.photo-atlas__cartography')).not.toBeNull();
    expect(el.querySelector('.photo-atlas__attribution')?.textContent).not.toContain(
      'non è disponibile temporaneamente',
    );
  });

  it('credits an invented chart: no raster stride, no real places', async () => {
    const invented = {
      ...geometry,
      attribution: { land: 'Isole inventate.', bathymetry: 'Profondità inventate.', stride: 0 },
    };
    const { el } = await render({ geometry: invented });
    const credits = el.querySelector('.photo-atlas__attribution').textContent;
    expect(credits).toContain('Isole inventate.');
    expect(credits).not.toContain('Stride');
    expect(credits).toContain('non sono luoghi reali');
  });

  it('colloca il link al catalogo e il Menu nella stessa riga inferiore della carta', async () => {
    const { el } = await render();
    const footer = el.querySelector('[data-atlas-footer]');
    expect(footer).not.toBeNull();
    expect(
      [...footer.children].map(child => child.matches('[data-all-series], [data-compass-menu]')),
    ).toEqual([true, true]);
    expect(footer.firstElementChild.hasAttribute('data-all-series')).toBe(true);
    expect(el.querySelector('.photo-atlas__chart .photo-atlas__attribution')).toBeNull();
  });

  it("mette le Fonti nel footer del sito, quando c'è", async () => {
    const siteFooter = document.createElement('div');
    siteFooter.id = 'site-footer';
    siteFooter.innerHTML = '<footer class="site-footer"><span>© 2026</span></footer>';
    document.body.append(siteFooter);
    try {
      const { el } = await render();
      expect(el.querySelector('.photo-atlas__attribution')).toBeNull();
      const sources = siteFooter.querySelector('.site-footer > .photo-atlas__attribution');
      expect(sources.querySelector('summary').textContent).toBe('Fonti');
      expect(sources.textContent).toContain('Non per navigazione');
    } finally {
      siteFooter.remove();
    }
  });
  it('presents Menu and catalogue as unboxed accessible controls', async () => {
    const { el } = await render();
    const menu = el.querySelector('[data-compass-menu]');
    const catalogue = el.querySelector('.photo-atlas__chart [data-all-series]');
    expect(menu.tagName).toBe('BUTTON');
    expect(menu.getAttribute('aria-expanded')).toBe('false');
    expect(menu.classList.contains('personal-action')).toBe(false);
    expect(catalogue.getAttribute('href')).toBe('#photo-albums');
    expect(catalogue.getAttribute('aria-label')).toBe('Tutte le serie, vai al catalogo');
    expect(catalogue.textContent).toContain('↓');
    expect(catalogue.classList.contains('personal-action')).toBe(false);
  });

  it('keeps the chart, identity, controls, and attribution when geometry fetch returns HTTP 503', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: false, status: 503 });
    const { el } = await render({ geometry: null });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(el.querySelector('.photo-atlas__chart-stage')).not.toBeNull();
    expect(el.querySelector('.photo-atlas__brand')?.textContent).toBe(site.name);
    expect(el.querySelector('[data-all-series]')).not.toBeNull();
    expect(el.querySelector('.photo-atlas__attribution')?.textContent).toContain(
      'non è disponibile temporaneamente',
    );
    expect(el.querySelector('.photo-atlas__cartography')).toBeNull();
  });

  it('rejects malformed geometry JSON while keeping photography navigation available', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
    const { el } = await render({ geometry: null });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(el.querySelector('.photo-atlas__chart-stage')).not.toBeNull();
    expect(el.querySelector('[data-compass-menu]')).not.toBeNull();
    expect(el.querySelector('.photo-atlas__attribution')?.textContent).toContain(
      'non è disponibile temporaneamente',
    );
    expect(el.querySelector('.photo-atlas__cartography')).toBeNull();
  });

  it('aborts geometry fetch on unmount and ignores a late response', async () => {
    let resolveResponse;
    let signal;
    globalThis.fetch = vi.fn((_url, options) => {
      signal = options.signal;
      return new Promise(resolve => {
        resolveResponse = resolve;
      });
    });
    const { el, root } = await render({ geometry: null });
    expect(globalThis.fetch).toHaveBeenCalledOnce();
    await act(async () => root.unmount());
    roots.splice(
      roots.findIndex(([candidate]) => candidate === root),
      1,
    );
    el.remove();
    expect(signal.aborted).toBe(true);
    await act(async () => {
      resolveResponse({ ok: true, json: async () => geometry });
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(el.querySelector('.photo-atlas__cartography')).toBeNull();
  });

  it('keeps the configured hero out of the chart while preserving canonical album links and covers', async () => {
    const fixtureCards = [{ ...cards[0], coverUrl: '/sport.webp' }];
    const { el } = await render({ cards: fixtureCards });
    expect(el.querySelector('.photo-atlas__opening-photo')).toBeNull();
    expect(el.querySelector('.photo-atlas__brand')?.textContent).toBe(site.name);
    expect(el.querySelector('.photo-atlas__routes a[href="/qa-1"]')).not.toBeNull();
    expect(el.querySelector('.photo-atlas__routes img')?.getAttribute('src')).toBe('/sport.webp');
  });

  it('closes the compass menu on Escape and restores focus to its opener', async () => {
    const { el } = await render();
    const compass = el.querySelector('[data-compass-menu]');
    await act(async () => compass.click());
    const dialog = document.querySelector('dialog[open]');
    expect(dialog).not.toBeNull();

    await act(async () => dialog.dispatchEvent(new Event('cancel', { cancelable: true })));

    expect(document.querySelector('dialog[open]')).toBeNull();
    expect(document.activeElement).toBe(compass);
  });

  it('draws the menu as a folded sheet: torn top edge, folded near its middle, without the catalogue link', async () => {
    const { el } = await render();
    await act(async () => el.querySelector('[data-compass-menu]').click());
    const dialog = document.querySelector('dialog#photo-atlas-menu[open]');
    const header = dialog.querySelector('.personal-dialog__header');
    const links = [...dialog.querySelectorAll('nav > *')];
    expect(header.style.clipPath).toMatch(/^polygon\(/);
    // jsdom has no layout: every piece measures 0, so the crease falls after the title.
    expect([header, ...links].map(piece => piece.dataset.fold)).toEqual(['flap', 'crease', 'base', 'base']);
    expect(dialog.querySelector('[data-all-series]')).toBeNull();
    expect(header.style.getPropertyValue('--fold-origin')).toMatch(/px$/);
  });

  it('shows Software in the menu as plain text, with no link to follow', async () => {
    const { el } = await render();
    await act(async () => el.querySelector('[data-compass-menu]').click());
    const items = [...document.querySelectorAll('dialog#photo-atlas-menu[open] nav > *')];
    expect(items.map(item => [item.tagName, item.textContent, item.getAttribute('href')])).toEqual([
      ['SPAN', 'Software', null],
      ['A', 'Fotografia', '/fotografia'],
      ['A', 'Contatti', '/contatti'],
    ]);
    expect(items[0].getAttribute('aria-disabled')).toBe('true');
  });

  it('folds the menu back before closing it, where the system allows motion', async () => {
    const matchMedia = window.matchMedia;
    window.matchMedia = query => ({
      matches: false,
      media: query,
      addEventListener() {},
      removeEventListener() {},
    });
    try {
      const { el } = await render();
      const compass = el.querySelector('[data-compass-menu]');
      await act(async () => compass.click());
      const dialog = document.querySelector('dialog#photo-atlas-menu[open]');
      await act(async () => dialog.dispatchEvent(new Event('cancel', { cancelable: true })));
      expect(document.querySelector('dialog#photo-atlas-menu[open]')).not.toBeNull();
      expect(dialog.hasAttribute('data-closing')).toBe(true);
      // React removes the dialog first and gives focus back in its cleanup a moment later:
      // wait for both, not for the first one alone.
      await vi.waitFor(
        () => {
          expect(document.querySelector('dialog#photo-atlas-menu')).toBeNull();
          expect(document.activeElement).toBe(compass);
        },
        { timeout: 5000 },
      );
    } finally {
      window.matchMedia = matchMedia;
    }
  }, 20_000);

  it.each(['map', 'catalogue'])(
    'apre l’album diretto da %s con URL canonico e torna al trigger',
    async source => {
      const push = vi.spyOn(window.history, 'pushState');
      const link =
        source === 'map'
          ? (await render()).el.querySelector('.photo-atlas__routes a[href="/qa-1"]')
          : (await render()).el.querySelector('#photo-albums a[href="/qa-1"]');
      const click = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
      await act(async () => link.dispatchEvent(click));
      await vi.waitFor(() => expect(document.querySelector('#photo-atlas-album[open]')).not.toBeNull());

      expect(click.defaultPrevented).toBe(true);
      expect(window.location.pathname).toBe('/qa-1');
      expect(window.history.state.photographyAlbum.slug).toBe('qa-1');
      expect(link.getAttribute('aria-haspopup')).toBe('dialog');
      expect(link.getAttribute('aria-controls')).toBe('photo-atlas-album');
      expect(document.querySelectorAll('dialog[open]')).toHaveLength(1);
      expect(push).toHaveBeenCalledOnce();

      await act(async () => document.querySelector('#photo-atlas-album [data-dialog-close]').click());
      await vi.waitFor(() => expect(document.querySelector('#photo-atlas-album')).toBeNull());
      await vi.waitFor(() => expect(window.location.pathname).toBe('/fotografia'));
      await vi.waitFor(() => expect(document.activeElement).toBe(link));
    },
  );

  it('usa il titolo del catalogo quando il trigger originale viene rimosso', async () => {
    const { el } = await render();
    const link = el.querySelector('#photo-albums a[href="/qa-1"]');
    await act(async () => link.click());
    await vi.waitFor(() => expect(document.querySelector('#photo-atlas-album[open]')).not.toBeNull());
    link.remove();
    await act(async () => {
      document.querySelector('#photo-atlas-album [data-dialog-close]').click();
      await new Promise(resolve => setTimeout(resolve, 40));
    });
    expect(document.activeElement).toBe(el.querySelector('[data-compass-menu]'));
  });

  it('lascia nativi i click modificati e gestisce le due chiusure foto poi album', async () => {
    const { el } = await render();
    const link = el.querySelector('.photo-atlas__routes a[href="/qa-1"]');
    const modified = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, metaKey: true });
    await act(async () => link.dispatchEvent(modified));
    expect(modified.defaultPrevented).toBe(false);
    expect(window.location.pathname).toBe('/fotografia');

    const open = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
    await act(async () => link.dispatchEvent(open));
    // The grid and the lightbox load as separate modules: on a busy machine that alone can pass 1 s.
    await vi.waitFor(
      () => expect(document.querySelector('#photo-atlas-album .photo-grid__item')).not.toBeNull(),
      { timeout: 10_000 },
    );
    const trigger = document.querySelector('#photo-atlas-album .photo-grid__open');
    await act(async () => trigger.click());
    const viewer = document.querySelector('#photo-atlas-album .lightbox--open');
    expect(viewer).not.toBeNull();
    expect(document.querySelectorAll('dialog[open]')).toHaveLength(1);
    await act(async () => document.querySelector('.lightbox__close').click());
    expect(document.querySelector('#photo-atlas-album[open]')).not.toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(document.querySelector('.album-gallery-bridge__grid-shell').hasAttribute('inert')).toBe(false);

    document.querySelector('#photo-atlas-album').dispatchEvent(new Event('cancel', { cancelable: true }));
    await vi.waitFor(() => expect(document.querySelector('#photo-atlas-album')).toBeNull());
    await vi.waitFor(() => expect(window.location.pathname).toBe('/fotografia'));
  }, 20_000);

  it('riapre B dal catalogo dopo aver chiuso A e conserva Back/Forward in-app', async () => {
    const push = vi.spyOn(window.history, 'pushState');
    const replace = vi.spyOn(window.history, 'replaceState');
    const { el } = await render();
    await act(async () => el.querySelector('.photo-atlas__routes a[href="/qa-1"]').click());
    await vi.waitFor(() => expect(document.querySelector('#photo-atlas-album[open]')).not.toBeNull());
    await act(async () => document.querySelector('#photo-atlas-album [data-dialog-close]').click());
    await vi.waitFor(() => expect(document.querySelector('#photo-atlas-album')).toBeNull());
    await vi.waitFor(() => expect(window.location.pathname).toBe('/fotografia'));
    await act(async () => el.querySelector('#photo-albums a[href="/qa-2"]').click());
    await vi.waitFor(() => expect(window.location.pathname).toBe('/qa-2'));
    expect(push).toHaveBeenCalledTimes(2);
    expect(replace).not.toHaveBeenCalled();
    expect(document.querySelector('#photo-atlas-album h2').textContent).toBe('Album 2');

    await act(async () => {
      window.history.back();
      await new Promise(resolve => window.setTimeout(resolve, 0));
    });
    await vi.waitFor(() => expect(document.querySelector('#photo-atlas-album')).toBeNull());
    await vi.waitFor(() => expect(window.location.pathname).toBe('/fotografia'));
    await act(async () => {
      window.history.forward();
      await new Promise(resolve => window.setTimeout(resolve, 0));
    });
    await vi.waitFor(() => expect(document.querySelector('#photo-atlas-album[open]')).not.toBeNull());
    expect(window.location.pathname).toBe('/qa-2');
    expect(push).toHaveBeenCalledTimes(2);
  });

  it('closing an album opened from a filtered catalogue returns to the filtered URL and focuses its print', async () => {
    const categories = [{ slug: 'sport', title: 'Sport', marker: 1 }];
    const sorted = cards.map((card, index) => ({ ...card, category: index % 2 ? 'sport' : null }));
    window.history.replaceState({}, '', '/fotografia?categoria=sport');
    const { el } = await render({ cards: sorted, categories });
    const catalogue = el.querySelector('#photo-albums');
    expect(catalogue.querySelectorAll('[data-atlas-print]')).toHaveLength(4);
    const print = catalogue.querySelector('a[href="/qa-4"]');
    await act(async () => print.click());
    await vi.waitFor(() => expect(document.querySelector('#photo-atlas-album[open]')).not.toBeNull());
    expect(window.location.pathname).toBe('/qa-4');
    expect(catalogue.querySelectorAll('[data-atlas-print]')).toHaveLength(4);

    await act(async () => document.querySelector('#photo-atlas-album [data-dialog-close]').click());
    await vi.waitFor(() => expect(document.querySelector('#photo-atlas-album')).toBeNull());
    await vi.waitFor(() =>
      expect(window.location.pathname + window.location.search).toBe('/fotografia?categoria=sport'),
    );
    await vi.waitFor(() => expect(document.activeElement).toBe(catalogue.querySelector('a[href="/qa-4"]')));
    expect(catalogue.querySelectorAll('[data-atlas-print]')).toHaveLength(4);

    await act(async () => {
      window.history.forward();
      await new Promise(resolve => window.setTimeout(resolve, 0));
    });
    await vi.waitFor(() => expect(document.querySelector('#photo-atlas-album[open]')).not.toBeNull());
    expect(window.location.pathname).toBe('/qa-4');
  });

  it('Back and Forward cross filter and album: Sport, album, close, back to All, forward again', async () => {
    const categories = [{ slug: 'sport', title: 'Sport', marker: 1 }];
    const sorted = cards.map((card, index) => ({ ...card, category: index % 2 ? 'sport' : null }));
    const { el } = await render({ cards: sorted, categories });
    const catalogue = el.querySelector('#photo-albums');
    const where = () => window.location.pathname + window.location.search;
    const step = async move =>
      act(async () => {
        move();
        await new Promise(resolve => window.setTimeout(resolve, 0));
      });
    const shown = () => catalogue.querySelectorAll('[data-atlas-print]').length;
    const current = () => catalogue.querySelector('.photo-atlas__filter[aria-current]').textContent;

    await act(async () => catalogue.querySelector('.photo-atlas__filter[href$="sport"]').click());
    expect([where(), shown(), current()]).toEqual(['/fotografia?categoria=sport', 4, 'Sport']);
    await act(async () => catalogue.querySelector('a[href="/qa-2"]').click());
    await vi.waitFor(() => expect(document.querySelector('#photo-atlas-album[open]')).not.toBeNull());
    await act(async () => document.querySelector('#photo-atlas-album [data-dialog-close]').click());
    await vi.waitFor(() => expect(document.querySelector('#photo-atlas-album')).toBeNull());
    await vi.waitFor(() => expect(where()).toBe('/fotografia?categoria=sport'));

    await step(() => window.history.back());
    await vi.waitFor(() => expect(where()).toBe('/fotografia'));
    expect([shown(), current()]).toEqual([8, 'Tutte']);

    await step(() => window.history.forward());
    await vi.waitFor(() => expect(where()).toBe('/fotografia?categoria=sport'));
    expect([shown(), current()]).toEqual([4, 'Sport']);
    await step(() => window.history.forward());
    await vi.waitFor(() => expect(document.querySelector('#photo-atlas-album[open]')).not.toBeNull());
    expect(where()).toBe('/qa-2');
    expect([shown(), current()]).toEqual([4, 'Sport']);
  });

  it('after a reload on an album opened from a filter, closing it shows that filter', async () => {
    const categories = [{ slug: 'sport', title: 'Sport', marker: 1 }];
    const sorted = cards.map((card, index) => ({ ...card, category: index % 2 ? 'sport' : null }));
    window.history.replaceState(
      {
        photographyAlbum: {
          sessionId: 'previous-page',
          slug: 'qa-4',
          originUrl: `${window.location.origin}/fotografia?categoria=sport`,
          hadPreviousNamespace: false,
        },
      },
      '',
      '/qa-4',
    );
    const { el } = await render({ cards: sorted, categories, initialAlbumSlug: 'qa-4' });
    await vi.waitFor(() => expect(document.querySelector('#photo-atlas-album[open]')).not.toBeNull());
    await act(async () => document.querySelector('#photo-atlas-album [data-dialog-close]').click());
    await vi.waitFor(() => expect(document.querySelector('#photo-atlas-album')).toBeNull());
    expect(window.location.pathname + window.location.search).toBe('/fotografia?categoria=sport');
    const catalogue = el.querySelector('#photo-albums');
    expect(catalogue.querySelectorAll('[data-atlas-print]')).toHaveLength(4);
    expect(catalogue.querySelector('.photo-atlas__filter[aria-current]').textContent).toBe('Sport');
  });

  it('focuses the catalogue heading after a normal map link click and keeps native fragment navigation', async () => {
    const { el } = await render();
    const link = el.querySelector('.photo-atlas__chart [data-all-series]');
    const click = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
    await act(async () => {
      link.dispatchEvent(click);
      await new Promise(resolve => window.setTimeout(resolve, 0));
    });

    expect(click.defaultPrevented).toBe(false);
    expect(link.getAttribute('href')).toBe('#photo-albums');
    expect(document.activeElement).toBe(el.querySelector('#photo-albums-title'));
  });

  it('scrolls to the top of the catalogue, not to its heading, so the line above stays in view', async () => {
    const { el } = await render();
    const scrolled = [];
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function () {
      scrolled.push(this.id);
    };
    try {
      await act(async () => {
        el.querySelector('.photo-atlas__chart [data-all-series]').click();
        await new Promise(resolve => window.setTimeout(resolve, 0));
      });
    } finally {
      if (original) Element.prototype.scrollIntoView = original;
      else delete Element.prototype.scrollIntoView;
    }
    expect(scrolled).toEqual(['photo-albums']);
    expect(document.activeElement.id).toBe('photo-albums-title');
  });

  it('keeps modified map clicks native without focusing or changing the current document', async () => {
    const { el } = await render();
    const link = el.querySelector('.photo-atlas__chart [data-all-series]');
    link.focus();
    const previousFocus = document.activeElement;
    const click = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true, button: 0 });
    // Last in line, after the site's own handlers: note whether they left the click native, then
    // stop jsdom's own jump to #photo-albums, which lands a moment later and only sometimes in time
    // for the hash check below. The check is about our code, not about jsdom.
    let leftNative = null;
    const lastListener = event => {
      leftNative = !event.defaultPrevented;
      event.preventDefault();
    };
    window.addEventListener('click', lastListener);
    try {
      await act(async () => link.dispatchEvent(click));
    } finally {
      window.removeEventListener('click', lastListener);
    }

    expect(leftNative).toBe(true);
    expect(window.location.hash).toBe('');
    expect(document.activeElement).toBe(previousFocus);
  });

  it('starts with a full viewport chart and a complete inline catalogue without an open dialog', async () => {
    const { el } = await render();
    const chart = el.querySelector('.photo-atlas__chart');
    const catalogue = el.querySelector('[id="photo-albums"]');

    expect(document.querySelector('dialog[open]')).toBeNull();
    expect(chart).not.toBeNull();
    expect(catalogue).not.toBeNull();
    expect([...catalogue.querySelectorAll('a[href^="/qa-"]')].map(link => link.getAttribute('href'))).toEqual(
      cards.map(({ slug }) => `/${slug}`),
    );
    expect(el.querySelectorAll('.photo-atlas__routes a[href^="/qa-"]')).toHaveLength(3);
    expect(el.querySelectorAll('.photo-atlas__routes button')).toHaveLength(0);
    expect(el.querySelector('[data-all-series]')?.getAttribute('href')).toBe('#photo-albums');
    expect(el.querySelector('[data-all-series]')?.hasAttribute('aria-haspopup')).toBe(false);
    expect(el.querySelectorAll('[data-layout-probe]')).toHaveLength(3);
    expect(el.textContent).not.toMatch(/latitude|longitude|gps|exif/i);
  });

  describe('first time of the loading', () => {
    // Well before the cap: whatever shows, shows because the page is ready.
    beforeEach(() => vi.spyOn(performance, 'now').mockReturnValue(0));
    const revealed = el => el.querySelector('.photo-atlas').hasAttribute('data-revealed');
    const covered = (extra = {}) =>
      cards.slice(0, 3).map(card => ({ ...card, coverUrl: `/${card.slug}.webp`, ...extra }));

    it('keeps the chart hidden while the albums and the words are on the way', async () => {
      const { el } = await render({ cards: [], loading: true });
      expect(revealed(el)).toBe(false);
    });

    it('shows the chart once map, words and print sizes are in', async () => {
      expect(revealed((await render()).el)).toBe(true);
      expect(revealed((await render({ cards: covered({ coverWidth: 4, coverHeight: 3 }) })).el)).toBe(true);
    });

    it('waits for the cover of a print whose size was never saved', async () => {
      expect(revealed((await render({ cards: covered() })).el)).toBe(false);
    });

    it('shows the chart at once when the albums or the map fail', async () => {
      expect(revealed((await render({ cards: null, albumsError: 'NETWORK' })).el)).toBe(true);
      globalThis.fetch = vi.fn().mockRejectedValue(new Error('offline'));
      const noMap = await render({ geometry: null });
      await vi.waitFor(() => expect(revealed(noMap.el)).toBe(true));
    });

    it('opens an album addressed directly, on a chart already shown', async () => {
      window.history.replaceState({}, '', '/qa-1');
      const { el } = await render({ initialAlbumSlug: 'qa-1' });
      await vi.waitFor(() => expect(document.querySelector('#photo-atlas-album[open]')).not.toBeNull());
      expect(revealed(el)).toBe(true);
    });
  });

  describe('entrance of the chart', () => {
    let matchMedia;
    beforeEach(() => {
      matchMedia = window.matchMedia;
      vi.spyOn(performance, 'now').mockReturnValue(0);
    });
    afterEach(() => {
      window.matchMedia = matchMedia;
      vi.useRealTimers();
    });
    const motion = reduce => {
      window.matchMedia = query => ({
        matches: reduce && query.includes('reduce'),
        media: query,
        addEventListener() {},
        removeEventListener() {},
      });
    };
    const entrance = el => el.querySelector('.photo-atlas').hasAttribute('data-entrance');

    it('plays once when the chart first shows, then leaves the chart as it is', async () => {
      motion(false);
      vi.useFakeTimers();
      const { el } = await render();
      expect(entrance(el)).toBe(true);
      await act(async () => vi.advanceTimersByTime(3000));
      expect(entrance(el)).toBe(false);
    });

    it('does not play with reduced motion', async () => {
      motion(true);
      const { el } = await render();
      expect(entrance(el)).toBe(false);
    });
  });

  it('draws the five islands of the chart, the albums taped on the first ones', async () => {
    const { el } = await render();
    expect(el.querySelectorAll('[data-island]')).toHaveLength(5);
    expect(el.querySelectorAll('.photo-atlas__routes [data-atlas-print]').length).toBeGreaterThan(0);
  });

  it('on a phone draws the three phone islands and the islet', async () => {
    const matchMedia = window.matchMedia;
    window.matchMedia = query => ({
      matches: true,
      media: query,
      addEventListener() {},
      removeEventListener() {},
    });
    try {
      stageSize = { width: 390, height: 844 };
      const { el } = await render();
      const numbers = [...el.querySelectorAll('[data-island]')].map(island => island.dataset.island);
      expect(numbers).toEqual(['1', '2', '3', '4']);
    } finally {
      window.matchMedia = matchMedia;
    }
  });

  it('keeps every album in the catalogue when the stage cannot fit a print', async () => {
    stageSize = { width: 100, height: 80 };
    const { el } = await render();

    expect(el.querySelectorAll('.photo-atlas__routes a[href^="/qa-"]')).toHaveLength(0);
    expect(el.querySelectorAll('[id="photo-albums"] a[href^="/qa-"]')).toHaveLength(8);
  });

  it('keeps loading, error, and empty states in the single catalogue section', async () => {
    const loading = await render({ cards: null, albumsError: null, loading: true });
    expect(loading.el.querySelectorAll('[id="photo-albums"] [role="status"]')).toHaveLength(1);
    expect(loading.el.querySelectorAll('.photo-atlas__message')).toHaveLength(0);
    expect(loading.el.querySelector('[data-compass-menu]')).not.toBeNull();
    await act(async () =>
      loading.root.render(<PhotoAtlas site={site} cards={null} albumsError="NETWORK" geometry={geometry} />),
    );
    expect(loading.el.querySelectorAll('[id="photo-albums"] [role="status"]')).toHaveLength(1);
    expect(loading.el.querySelector('[id="photo-albums"] a[href="/fotografia"]')).not.toBeNull();

    const empty = await render({ cards: [], albumsError: null });
    expect(empty.el.querySelector('[id="photo-albums"]')).not.toBeNull();
    expect(empty.el.querySelector('[id="photo-albums"]').textContent).toContain(
      'Le serie fotografiche non sono ancora disponibili.',
    );
    expect(empty.el.querySelector('.photo-atlas__routes a')).toBeNull();
  });

  it('resets a map print when its cover URL changes, including A→B→A', async () => {
    const { el, root } = await render({ cards: [{ ...cards[0], coverUrl: '/a.webp' }] });
    const mapImage = () => el.querySelector('.photo-atlas__routes img');
    const probeImage = () => el.querySelector('[data-layout-probe="qa-1"] img');

    await act(async () => {
      mapImage().dispatchEvent(new Event('error'));
      probeImage().dispatchEvent(new Event('error'));
    });
    expect(mapImage()).toBeNull();
    expect(probeImage()).toBeNull();
    await act(async () =>
      root.render(
        <PhotoAtlas site={site} cards={[{ ...cards[0], coverUrl: '/b.webp' }]} geometry={geometry} />,
      ),
    );
    expect(mapImage()?.getAttribute('src')).toBe('/b.webp');
    expect(probeImage()?.getAttribute('src')).toBe('/b.webp');
    await act(async () =>
      root.render(
        <PhotoAtlas site={site} cards={[{ ...cards[0], coverUrl: '/a.webp' }]} geometry={geometry} />,
      ),
    );
    expect(mapImage()?.getAttribute('src')).toBe('/a.webp');
    expect(probeImage()?.getAttribute('src')).toBe('/a.webp');
  });

  it('keeps the geographical drawing decorative and the attribution available', async () => {
    const { el } = await render();
    const artwork = el.querySelector('.photo-atlas__cartography');

    expect(artwork?.getAttribute('aria-hidden')).toBe('true');
    expect(artwork?.getAttribute('focusable')).toBe('false');
    expect(el.querySelector('.photo-atlas__attribution summary')?.textContent).toBe('Fonti');
    expect(el.querySelector('.photo-atlas__chart-heading')).not.toBeNull();
    expect(el.querySelector('.photo-atlas__compass-menu')).not.toBeNull();
  });

  it('draws the title block as a lightly torn sheet behind its words, and keeps the menu a button named Menu', async () => {
    const { el } = await render();
    const heading = el.querySelector('.photo-atlas__chart-heading');
    const paper = heading.querySelector(':scope > .photo-atlas__paper');
    expect(paper.getAttribute('aria-hidden')).toBe('true');
    expect(paper.style.clipPath).toBe(tornOutline(CARTOUCHE_SEED, 0.4));
    expect(heading.style.clipPath).toBe('');
    expect(heading.querySelector('h1')).not.toBeNull();
    const menu = el.querySelector('button[data-compass-menu]');
    // The rose's N is drawn in an aria-hidden svg: the button is still named "Menu".
    expect(menu.querySelector('svg').getAttribute('aria-hidden')).toBe('true');
    expect(menu.querySelector(':scope > span').textContent).toBe('Menu');
  });
});
