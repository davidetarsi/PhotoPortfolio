import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { PhotoAtlas } from './PhotoAtlas.jsx';
import { createAtlasFrame } from './geo/projection.js';

const roots = [];
const originalUrl = window.location.href;
const site = { name: 'Davide Tarsi', bio: 'Fotografo', heroUrl: '/hero.webp' };
const cards = [
  { slug: 'sport', title: 'Sport', description: 'Foto sportive', coverUrl: '/sport.webp' },
  { slug: 'around-the-world', title: 'Around the world', description: 'Viaggio', coverUrl: '/travel.webp' },
];
const geometry = {
  schemaVersion: 1,
  frame: createAtlasFrame([11.5, 42, 16, 45]),
  landPaths: ['M1,1L2,1L2,2Z'], coastPaths: ['M1,1L2,1'], gridPaths: ['M1,0L1,2'],
  gridLabels: [{ text: '12.0°E', x: 10, y: 20 }],
  isobates: [{ depth: 20, paths: ['M1,1L2,2'] }, { depth: 50, paths: ['M1,2L2,3'] }],
  depthBands: [{ minDepth: 20, paths: ['M0,0L4,0L4,4Z'] }], validWaterPaths: ['M0,0L4,0L4,4Z'],
  depthLabels: [{ depth: 20, x: 30, y: 30, text: '20 m' }],
  attribution: { land: 'Natural Earth', bathymetry: 'EMODnet LAT; modello interpolato, non per navigazione.', stride: 8 }, sourceHashes: {},
};

async function renderWithRoot(props = {}) {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  roots.push([root, container]);
  await act(async () => root.render(<PhotoAtlas site={site} cards={cards} albumsError={null} {...props} />));
  return { el: container, root };
}
async function render(props = {}) {
  return (await renderWithRoot(props)).el;
}
async function openAlbum(el, index = 0) {
  await act(async () => el.querySelectorAll('.photo-atlas__select')[index].click());
}

let originalShowModal;
let originalClose;
let originalRect;
let originalFetch;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  window.history.replaceState({}, '', '/fotografia');
  originalShowModal = HTMLDialogElement.prototype.showModal;
  originalClose = HTMLDialogElement.prototype.close;
  originalRect = HTMLElement.prototype.getBoundingClientRect;
  originalFetch = globalThis.fetch;
  HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function close() { this.removeAttribute('open'); };
});
afterEach(async () => {
  for (const [root, container] of roots.splice(0)) {
    await act(async () => root.unmount());
    container.remove();
  }
  HTMLDialogElement.prototype.showModal = originalShowModal;
  HTMLDialogElement.prototype.close = originalClose;
  HTMLElement.prototype.getBoundingClientRect = originalRect;
  if (originalFetch === undefined) delete globalThis.fetch;
  else globalThis.fetch = originalFetch;
  window.history.replaceState({}, '', originalUrl);
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

describe('PhotoAtlas', () => {
  it('mantiene stage e comandi quando la geometria locale risponde HTTP error', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: false, status: 503 });
    const el = await render({ geometry: null });
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(el.querySelector('.photo-atlas__chart-stage')).not.toBeNull();
    expect(el.querySelector('.photo-atlas__brand')?.textContent).toBe(site.name);
    expect(el.querySelector('[data-all-series]')).not.toBeNull();
    expect(el.querySelector('.photo-atlas__attribution')?.textContent).toContain('non è disponibile temporaneamente');
    expect(el.querySelector('.photo-atlas__cartography')).toBeNull();
  });

  it('rifiuta shape JSON malformate senza smontare la UI fotografica', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
    const el = await render({ geometry: null });
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(el.querySelector('.photo-atlas__chart-stage')).not.toBeNull();
    expect(el.querySelector('.photo-atlas__brand')?.textContent).toBe(site.name);
    expect(el.querySelector('[data-compass-menu]')).not.toBeNull();
    expect(el.querySelector('.photo-atlas__attribution')?.textContent).toContain('non è disponibile temporaneamente');
    expect(el.querySelector('.photo-atlas__cartography')).toBeNull();
  });

  it('annulla il fetch al dismount e ignora una risposta arrivata tardi', async () => {
    let resolveResponse;
    let signal;
    globalThis.fetch = vi.fn((_url, options) => {
      signal = options.signal;
      return new Promise(resolve => { resolveResponse = resolve; });
    });
    const { el, root } = await renderWithRoot({ geometry: null });
    expect(globalThis.fetch).toHaveBeenCalledOnce();
    expect(el.querySelector('.photo-atlas__chart-stage')).not.toBeNull();
    await act(async () => root.unmount());
    roots.splice(roots.findIndex(([candidate]) => candidate === root), 1);
    el.remove();
    expect(signal.aborted).toBe(true);
    await act(async () => {
      resolveResponse({ ok: true, json: async () => geometry });
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(el.querySelector('.photo-atlas__cartography')).toBeNull();
  });

  it('keeps the configured hero out of the chart while retaining album covers', async () => {
    const el = await render();
    expect(el.querySelector('.photo-atlas.personal-theme')?.dataset.personalTheme).toBe('photography');
    expect(el.querySelector('.photo-atlas__opening-photo')).toBeNull();
    expect(el.querySelector('h1')?.textContent).toBe('Davide Tarsi');
    expect(el.querySelectorAll('.photo-atlas__routes .photo-atlas__select')).toHaveLength(2);
    expect(el.querySelectorAll('.photo-atlas__card img')).toHaveLength(2);
    expect([...el.querySelectorAll('.photo-atlas__card img')].map(img => img.getAttribute('src')))
      .toEqual(['/sport.webp', '/travel.webp']);
    expect(el.querySelector('.photo-atlas__card img')?.getAttribute('alt')).toBe('Copertina della serie Sport: Foto sportive');
    expect(document.querySelector('.photo-atlas__panel img')).toBeNull();
    await openAlbum(el);
    expect(document.querySelector('.photo-atlas__panel img')?.getAttribute('src')).toBe('/sport.webp');
    expect([...el.querySelectorAll('.photo-atlas__album')].map(a => a.getAttribute('href'))).toEqual(['/sport', '/around-the-world']);
    expect(el.querySelector('svg[aria-hidden="true"][focusable="false"]')).not.toBeNull();
  });

  it('opens the compass menu with real destinations and marks photography current', async () => {
    const el = await render();
    await act(async () => el.querySelector('[data-compass-menu]').click());
    const dialog = document.querySelector('dialog');
    expect(dialog).not.toBeNull();
    expect([...dialog.querySelectorAll('nav a')].map(a => a.getAttribute('href')))
      .toEqual(['/software', '/fotografia', '/about']);
    expect(dialog.querySelector('a[href="/fotografia"]').getAttribute('aria-current')).toBe('page');
    await act(async () => dialog.querySelector('button').click());
    expect(document.querySelector('dialog')).toBeNull();
  });

  it('opens a sheet only on request, closes it, and stays closed after rerender before opening the menu', async () => {
    const { el, root } = await renderWithRoot();
    const opener = el.querySelector('.photo-atlas__select');
    opener.focus();
    expect(document.querySelector('#photo-atlas-series-title')).toBeNull();
    await openAlbum(el);
    expect(document.querySelector('.photo-atlas__panel-cta')?.getAttribute('href')).toBe('/sport');
    await act(async () => document.querySelector('[data-dialog-close]').click());
    expect(document.querySelector('#photo-atlas-series-title')).toBeNull();
    expect(document.activeElement).toBe(opener);
    await act(async () => root.render(<PhotoAtlas site={site} cards={cards} albumsError={null} />));
    expect(document.querySelector('#photo-atlas-series-title')).toBeNull();
    await act(async () => el.querySelector('[data-compass-menu]').click());
    expect(document.querySelector('#photo-atlas-overlay')).not.toBeNull();
    expect(document.querySelectorAll('dialog')).toHaveLength(1);
  });

  it('keeps the dialog and focus in place while Next wraps to the first album', async () => {
    const el = await render();
    await openAlbum(el, 1);
    const dialog = document.querySelector('#photo-atlas-overlay');
    const close = dialog.querySelector('[data-dialog-close]');
    close.focus();
    await act(async () => document.querySelector('.photo-atlas__next').click());
    expect(document.querySelector('#photo-atlas-overlay')).toBe(dialog);
    expect(document.activeElement).toBe(close);
    expect(document.querySelector('.photo-atlas__panel-cta')?.getAttribute('href')).toBe('/sport');
  });

  it('links the unchanged cartiglio name to the brand home', async () => {
    const el = await render();
    const brand = el.querySelector('.photo-atlas__brand');
    expect(brand?.textContent).toBe(site.name);
    expect(brand?.getAttribute('href')).toBe('/');
  });

  it('does not attribute an album cover to the opening image when the configured hero is missing', async () => {
    const el = await render({ site: { ...site, heroUrl: null } });
    expect(el.querySelector('.photo-atlas__opening-photo')).toBeNull();
    expect(el.querySelector('.photo-atlas__card img')?.getAttribute('src')).toBe('/sport.webp');
    expect(document.querySelector('.photo-atlas__panel img')).toBeNull();
    await openAlbum(el);
    expect(document.querySelector('.photo-atlas__panel img')?.getAttribute('src')).toBe('/sport.webp');
  });

  it('uses an intentional text card and no preview image when a cover is missing', async () => {
    const missingCover = [{ ...cards[0], coverUrl: null }];
    const el = await render({ cards: missingCover });
    expect(el.querySelector('.photo-atlas__card img')).toBeNull();
    expect(el.querySelector('.photo-atlas__card')).not.toBeNull();
    expect(el.querySelector('.photo-atlas__card')?.textContent).toContain('Sport');
    expect(document.querySelector('.photo-atlas__panel')).toBeNull();
    await openAlbum(el);
    expect(document.querySelector('.photo-atlas__panel img')).toBeNull();
    expect(document.querySelector('.photo-atlas__panel')?.classList.contains('photo-atlas__panel--without-image')).toBe(true);
  });

  it('retries a failed cover in the full list when its URL changes', async () => {
    const { el, root } = await renderWithRoot({ cards: [cards[0]] });
    await act(async () => el.querySelector('[data-all-series]').click());
    const cover = document.querySelector('[data-series-list] img');
    await act(async () => cover.dispatchEvent(new Event('error')));
    expect(document.querySelector('[data-series-list] img')).toBeNull();
    expect(document.querySelector('[data-series-list]').textContent).toContain('Copertina non disponibile');
    await act(async () => root.render(<PhotoAtlas site={site} cards={[{ ...cards[0], coverUrl: '/fresh.webp' }]} albumsError={null} />));
    expect(document.querySelector('[data-series-list] img')?.getAttribute('src')).toBe('/fresh.webp');
  });

  it('never renders a broken image or invented album', async () => {
    const el = await render({ site: { ...site, heroUrl: null }, cards: [] });
    expect(el.querySelector('img')).toBeNull();
    expect(el.textContent).toContain('Le serie fotografiche non sono ancora disponibili.');
  });

  it('shows a loading failure without hiding identity', async () => {
    const el = await render({ cards: null, albumsError: 'NETWORK' });
    expect(el.textContent).toContain('Davide Tarsi');
    expect(el.textContent).toContain('Impossibile caricare le serie fotografiche.');
  });

  it('keeps loading and error states explicit inside the series list', async () => {
    const { el, root } = await renderWithRoot({ cards: null, albumsError: null, loading: true });
    await act(async () => el.querySelector('[data-all-series]').click());
    expect(document.querySelector('[data-series-list] [role="status"]')?.textContent)
      .toContain('Sto caricando il portfolio fotografico.');
    await act(async () => root.render(<PhotoAtlas site={site} cards={null} albumsError="NETWORK" />));
    expect(document.querySelector('[data-series-list]')?.textContent)
      .toContain('Impossibile caricare le serie fotografiche. Controlla la connessione e riprova.');
    expect(document.querySelector('[data-series-list] a[href="/fotografia"]')?.textContent).toBe('Riprova');
  });

  it('does not show stale series when an error arrives with a previous card snapshot', async () => {
    const { el, root } = await renderWithRoot({ cards: [cards[0]] });
    await act(async () => el.querySelector('[data-all-series]').click());
    await act(async () => root.render(<PhotoAtlas site={site} cards={[cards[0]]} albumsError="NETWORK" />));
    expect(document.querySelector('[data-series-list]')?.textContent).toContain('Impossibile caricare le serie fotografiche.');
    expect(document.querySelector('[data-series-list] .photo-atlas__select')).toBeNull();
  });

  it('keeps every album reachable when the map has more than three', async () => {
    const four = [...cards, { ...cards[0], slug: 'third', title: 'Third' }, { ...cards[1], slug: 'fourth', title: 'Fourth' }];
    const el = await render({ cards: four });
    expect(el.querySelectorAll('.photo-atlas__routes .photo-atlas__select')).toHaveLength(3);
    await act(async () => el.querySelector('[data-all-series]').click());
    expect([...document.querySelectorAll('[data-series-list] .photo-atlas__album')].map(a => a.getAttribute('href')))
      .toEqual(['/sport', '/around-the-world', '/third', '/fourth']);
  });

  it('shows only three prints on the chart and opens all eight series from the all-series action', async () => {
    const eight = Array.from({ length: 8 }, (_, i) => ({
      slug: `series-${i + 1}`, title: `Serie ${i + 1}`, description: '', coverUrl: null,
    }));
    const el = await render({ cards: eight });
    expect(el.querySelectorAll('.photo-atlas__routes .photo-atlas__select')).toHaveLength(3);
    await act(async () => el.querySelector('[data-all-series]').click());
    expect(document.querySelectorAll('[data-series-list] .photo-atlas__select')).toHaveLength(8);
    await act(async () => document.querySelectorAll('[data-series-list] .photo-atlas__select')[7].click());
    expect(document.querySelectorAll('dialog')).toHaveLength(1);
    expect(document.querySelector('.photo-atlas__panel-cta').getAttribute('href')).toBe('/series-8');
  });

  it('previews another album without hijacking its direct link', async () => {
    const el = await render();
    const buttons = [...el.querySelectorAll('.photo-atlas__select')];
    expect(buttons).toHaveLength(2);
    expect(document.querySelector('#photo-atlas-series-title')).toBeNull();
    await openAlbum(el);
    expect(document.querySelector('#photo-atlas-series-title')?.textContent).toBe('Sport');
    expect(document.querySelector('.photo-atlas__panel-cta')?.getAttribute('href')).toBe('/sport');
    expect(document.querySelector('.photo-atlas__panel.personal-editorial')).not.toBeNull();
    expect(el.querySelectorAll('.personal-selection')).toHaveLength(2);
    const urlBeforeSelection = window.location.href;
    await act(async () => buttons[1].click());
    expect(window.location.href).toBe(urlBeforeSelection);
    expect(document.querySelector('#photo-atlas-series-title')?.textContent).toBe('Around the world');
    expect(document.querySelector('.photo-atlas__panel-cta')?.getAttribute('href')).toBe('/around-the-world');
    expect(document.querySelector('.photo-atlas__panel img')?.getAttribute('src')).toBe('/travel.webp');
    expect(buttons.map(button => button.getAttribute('aria-expanded'))).toEqual(['false', 'true']);
    expect([...el.querySelectorAll('.photo-atlas__album')].map(a => a.getAttribute('href')))
      .toEqual(['/sport', '/around-the-world']);
  });

  it('cycles through real albums and never invents a fourth series', async () => {
    const el = await render();
    await openAlbum(el);
    await act(async () => document.querySelector('.photo-atlas__next').click());
    expect(document.querySelector('#photo-atlas-series-title')?.textContent).toBe('Around the world');
    await act(async () => document.querySelector('.photo-atlas__next').click());
    expect(document.querySelector('#photo-atlas-series-title')?.textContent).toBe('Sport');
    expect([...el.querySelectorAll('.photo-atlas__album')]).toHaveLength(2);
  });

  it('keeps all four direct links and lets the overflow card be selected', async () => {
    const four = [...cards, { ...cards[0], slug: 'third', title: 'Third' }, { ...cards[1], slug: 'fourth', title: 'Fourth' }];
    const el = await render({ cards: four });
    expect([...el.querySelectorAll('.photo-atlas__routes .photo-atlas__album')].map(a => a.getAttribute('href')))
      .toEqual(['/sport', '/around-the-world', '/third']);
    await act(async () => el.querySelector('[data-all-series]').click());
    expect([...document.querySelectorAll('[data-series-list] .photo-atlas__album')].map(a => a.getAttribute('href')))
      .toEqual(['/sport', '/around-the-world', '/third', '/fourth']);
    await act(async () => document.querySelectorAll('[data-series-list] .photo-atlas__select')[3].click());
    expect(document.querySelector('.photo-atlas__panel-cta')?.getAttribute('href')).toBe('/fourth');
  });

  it('opens the full series list from the compass menu and falls back to the compass after selection', async () => {
    const el = await render({ cards: [...cards, { ...cards[0], slug: 'third', title: 'Third' }] });
    await act(async () => el.querySelector('[data-compass-menu]').click());
    const menu = document.querySelector('dialog');
    await act(async () => menu.querySelector('[data-all-series]').click());
    expect(document.querySelectorAll('dialog')).toHaveLength(1);
    expect(document.activeElement).toBe(document.querySelector('[data-dialog-close]'));
    expect(document.querySelector('[data-series-list] .photo-atlas__select')).not.toBeNull();
    await act(async () => document.querySelector('[data-series-list] .photo-atlas__select').click());
    expect(document.querySelectorAll('dialog')).toHaveLength(1);
    await act(async () => document.querySelector('[data-dialog-close]').click());
    expect(document.activeElement).toBe(el.querySelector('[data-compass-menu]'));
  });

  it('closes when the open album disappears instead of selecting a different album', async () => {
    const { el, root } = await renderWithRoot();
    await openAlbum(el, 1);
    el.querySelectorAll('.photo-atlas__select')[1].remove();
    await act(async () => root.render(<PhotoAtlas site={site} cards={[cards[0]]} albumsError={null} />));
    expect(document.querySelector('#photo-atlas-series-title')).toBeNull();
    expect(document.querySelector('dialog')).toBeNull();
    expect(document.activeElement).toBe(el.querySelector('[data-compass-menu]'));
  });

  it('shows no editorial card for empty or failed album data', async () => {
    const empty = await render({ cards: [] });
    expect(document.querySelector('.photo-atlas__panel')).toBeNull();
    expect(empty.textContent).toContain('Le serie fotografiche non sono ancora disponibili.');
    expect(empty.querySelector('.personal-status')).not.toBeNull();
    const failed = await render({ cards: null, albumsError: 'NETWORK' });
    expect(document.querySelector('.photo-atlas__panel')).toBeNull();
    expect(failed.textContent).toContain('Impossibile caricare le serie fotografiche.');
    expect(failed.querySelector('.personal-status[role="status"]')).not.toBeNull();
  });

  it('keeps eight long album titles selectable and preserves direct links and one-item behavior', async () => {
    const eight = Array.from({ length: 8 }, (_, index) => ({
      slug: `album-${index}`,
      title: `Serie ${index} con titolo molto lungo per verificare il ritorno a capo senza perdere il collegamento`,
      description: 'Una descrizione breve.',
      coverUrl: null,
    }));
    const el = await render({ cards: eight });
    expect(el.querySelectorAll('.photo-atlas__routes .personal-selection')).toHaveLength(3);
    await act(async () => el.querySelector('[data-all-series]').click());
    expect(document.querySelectorAll('[data-series-list] .personal-selection')).toHaveLength(8);
    expect([...document.querySelectorAll('[data-series-list] .photo-atlas__album')].map(link => link.getAttribute('href'))).toContain('/album-7');
    await act(async () => document.querySelectorAll('[data-series-list] .personal-selection')[7].click());
    expect(document.querySelector('#photo-atlas-series-title')?.textContent).toContain('Serie 7');
    await act(async () => document.querySelector('[data-dialog-close]').click());
    const one = await render({ cards: [eight[0]] });
    expect(one.querySelectorAll('.personal-selection')).toHaveLength(1);
    expect(document.querySelector('.photo-atlas__next')).toBeNull();
  });

  it('renders the album sheet in the dialog portal and cycles through all eight albums', async () => {
    const eight = Array.from({ length: 8 }, (_, index) => ({
      ...cards[0], slug: `series-${index}`, title: `Serie ${index}`,
    }));
    const el = await render({ cards: eight });
    await openAlbum(el);
    const panel = document.querySelector('#photo-atlas-series-panel');
    expect(document.querySelector('dialog')?.contains(panel)).toBe(true);
    expect(el.contains(panel)).toBe(false);
    await act(async () => document.querySelector('[data-all-series]').click());
    await act(async () => document.querySelectorAll('[data-series-list] .photo-atlas__select')[7].click());
    expect(document.querySelector('.photo-atlas__panel-cta').getAttribute('href')).toBe('/series-7');
    await act(async () => document.querySelector('.photo-atlas__next').click());
    expect(document.querySelector('.photo-atlas__panel-cta').getAttribute('href')).toBe('/series-0');
  });

  it('replaces a failed cover then retries a changed URL', async () => {
    const { el, root } = await renderWithRoot({ cards: [cards[0]] });
    await act(async () => el.querySelector('.photo-atlas__card img').dispatchEvent(new Event('error')));
    expect(el.querySelector('.photo-atlas__card img')).toBeNull();
    expect(el.querySelector('.photo-atlas__card').textContent).toContain('Copertina non disponibile');
    await act(async () => root.render(<PhotoAtlas site={site} cards={[{ ...cards[0], coverUrl: '/new.webp' }]} albumsError={null} />));
    expect(el.querySelector('.photo-atlas__card img')?.getAttribute('src')).toBe('/new.webp');
    await act(async () => root.render(<PhotoAtlas site={site} cards={[cards[0]]} albumsError={null} />));
    expect(el.querySelector('.photo-atlas__card img')?.getAttribute('src')).toBe('/sport.webp');
  });

  it('never renders the configured hero, including after its URL changes', async () => {
    const { el, root } = await renderWithRoot();
    expect(el.querySelector('.photo-atlas__opening-photo')).toBeNull();
    await act(async () => root.render(<PhotoAtlas site={{ ...site, heroUrl: '/new-hero.webp' }} cards={cards} albumsError={null} />));
    expect(el.querySelector('.photo-atlas__opening-photo')).toBeNull();
    expect(el.querySelectorAll('.photo-atlas__routes .photo-atlas__select')).toHaveLength(2);
  });

  it('replaces a failed selected preview and retries when the selected URL changes', async () => {
    const { el, root } = await renderWithRoot({ cards: [cards[0]] });
    await openAlbum(el);
    await act(async () => document.querySelector('.photo-atlas__panel-image').dispatchEvent(new Event('error')));
    expect(document.querySelector('.photo-atlas__panel-image')).toBeNull();
    expect(document.querySelector('.photo-atlas__panel').textContent).toContain('Copertina non disponibile');
    await act(async () => root.render(<PhotoAtlas site={site} cards={[{ ...cards[0], coverUrl: '/new-preview.webp' }]} albumsError={null} />));
    expect(document.querySelector('.photo-atlas__panel-image')?.getAttribute('src')).toBe('/new-preview.webp');
  });

  it('retries the selected preview after changing albums and returning to the failed album', async () => {
    const { el } = await renderWithRoot();
    await openAlbum(el);
    await act(async () => document.querySelector('.photo-atlas__panel-image').dispatchEvent(new Event('error')));
    await openAlbum(el, 1);
    expect(document.querySelector('.photo-atlas__panel-image')?.getAttribute('src')).toBe('/travel.webp');
    await openAlbum(el, 0);
    expect(document.querySelector('.photo-atlas__panel-image')?.getAttribute('src')).toBe('/sport.webp');
  });

  it('keeps real geographic layers and compass in a non-interactive SVG without invented routes or pins', async () => {
    HTMLElement.prototype.getBoundingClientRect = function getBoundingClientRect() {
      return { left: 0, top: 0, right: 390, bottom: 844, width: 390, height: 844 };
    };
    const el = await render({ geometry });
    const artwork = el.querySelector('.photo-atlas__cartography');
    expect(artwork?.getAttribute('aria-hidden')).toBe('true');
    expect(artwork?.getAttribute('focusable')).toBe('false');
    expect(artwork?.getAttribute('viewBox')).toBeTruthy();
    expect(artwork?.querySelector('.photo-atlas__coast')).not.toBeNull();
    expect(artwork?.querySelectorAll('.photo-atlas__contour').length).toBe(2);
    expect(artwork?.querySelector('.photo-atlas__grid')).not.toBeNull();
    expect(artwork?.querySelector('.photo-atlas__route')).toBeNull();
    expect(artwork?.querySelector('.photo-atlas__pin')).toBeNull();
    expect(artwork?.querySelector('a, button, input, select, textarea, [tabindex]')).toBeNull();
    const compass = el.querySelector('.photo-atlas__compass-artwork');
    expect(compass?.getAttribute('aria-hidden')).toBe('true');
    expect(compass?.getAttribute('focusable')).toBe('false');
    expect(compass?.querySelector('.photo-atlas__compass-rose')).not.toBeNull();
    expect(compass?.closest('[data-compass-menu]')).not.toBeNull();
    expect(artwork?.contains(compass)).toBe(false);
    expect(compass?.querySelector('a, button, input, select, textarea, [tabindex]')).toBeNull();
  });

  it('has one album link and no next action for one real card', async () => {
    const el = await render({ cards: [cards[0]] });
    expect([...el.querySelectorAll('.photo-atlas__album')].map(a => a.getAttribute('href')))
      .toEqual(['/sport']);
    expect(document.querySelector('.photo-atlas__next')).toBeNull();
    expect(el.querySelector('.photo-atlas__select')?.getAttribute('aria-expanded')).toBe('false');
    await openAlbum(el);
    expect(document.querySelector('.photo-atlas__next')).toBeNull();
    expect(el.querySelector('.photo-atlas__select')?.getAttribute('aria-expanded')).toBe('true');
  });

  it('connects each selection button to the one editorial panel', async () => {
    const el = await render();
    expect(document.querySelectorAll('#photo-atlas-series-panel')).toHaveLength(0);
    for (const button of el.querySelectorAll('.photo-atlas__select')) {
      expect(button.getAttribute('aria-controls')).toBeNull();
      expect(button.getAttribute('aria-haspopup')).toBe('dialog');
      expect(button.getAttribute('aria-expanded')).toBe('false');
      expect(button.textContent.trim()).not.toBe('');
    }
    await openAlbum(el);
    expect(document.querySelectorAll('#photo-atlas-series-panel')).toHaveLength(1);
    expect(el.querySelector('.photo-atlas__select')?.getAttribute('aria-controls')).toBe('photo-atlas-series-panel');
    expect(document.querySelector('#photo-atlas-series-panel')?.getAttribute('aria-labelledby'))
      .toBe('photo-atlas-series-title');
  });

  it('keeps the empty state operable without an invented series', async () => {
    const el = await render({ cards: [] });
    expect(el.querySelector('.photo-atlas__select')).toBeNull();
    expect(document.querySelector('.photo-atlas__panel')).toBeNull();
    expect(el.querySelector('.photo-atlas__message a')?.getAttribute('href')).toBe('/');
    await act(async () => el.querySelector('[data-all-series]').click());
    expect(document.querySelector('[data-series-list] .personal-status')?.textContent)
      .toContain('Le serie fotografiche non sono ancora disponibili.');
  });
});
