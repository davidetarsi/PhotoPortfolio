import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { PhotoAtlas } from './PhotoAtlas.jsx';

const roots = [];
const originalUrl = window.location.href;
const site = { name: 'Davide Tarsi', bio: 'Fotografo', heroUrl: '/hero.webp' };
const cards = [
  { slug: 'sport', title: 'Sport', description: 'Foto sportive', coverUrl: '/sport.webp' },
  { slug: 'around-the-world', title: 'Around the world', description: 'Viaggio', coverUrl: '/travel.webp' },
];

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

let originalShowModal;
let originalClose;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  window.history.replaceState({}, '', '/fotografia');
  originalShowModal = HTMLDialogElement.prototype.showModal;
  originalClose = HTMLDialogElement.prototype.close;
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
  window.history.replaceState({}, '', originalUrl);
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

describe('PhotoAtlas', () => {
  it('shows the configured opening image and real album covers on the chart and in the logbook', async () => {
    const el = await render();
    expect(el.querySelector('.photo-atlas.personal-theme')?.dataset.personalTheme).toBe('photography');
    expect(el.querySelector('.photo-atlas__opening-photo img')?.getAttribute('src')).toBe('/hero.webp');
    expect(el.querySelectorAll('.photo-atlas__card img')).toHaveLength(2);
    expect([...el.querySelectorAll('.photo-atlas__card img')].map(img => img.getAttribute('src')))
      .toEqual(['/sport.webp', '/travel.webp']);
    expect(el.querySelector('.photo-atlas__card img')?.getAttribute('alt')).toBe('Copertina della serie Sport: Foto sportive');
    expect(el.querySelector('.photo-atlas__panel img')?.getAttribute('src')).toBe('/sport.webp');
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
    expect(el.querySelector('.photo-atlas__panel img')?.getAttribute('src')).toBe('/sport.webp');
  });

  it('uses an intentional text card and no preview image when a cover is missing', async () => {
    const missingCover = [{ ...cards[0], coverUrl: null }];
    const el = await render({ cards: missingCover });
    expect(el.querySelector('.photo-atlas__card img')).toBeNull();
    expect(el.querySelector('.photo-atlas__card')).not.toBeNull();
    expect(el.querySelector('.photo-atlas__card')?.textContent).toContain('Sport');
    expect(el.querySelector('.photo-atlas__panel img')).toBeNull();
    expect(el.querySelector('.photo-atlas__panel')?.classList.contains('photo-atlas__panel--without-image')).toBe(true);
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

  it('keeps every album reachable when the map has more than three', async () => {
    const four = [...cards, { ...cards[0], slug: 'third', title: 'Third' }, { ...cards[1], slug: 'fourth', title: 'Fourth' }];
    const el = await render({ cards: four });
    expect([...el.querySelectorAll('.photo-atlas__album')].map(a => a.getAttribute('href'))).toEqual(['/sport', '/around-the-world', '/third', '/fourth']);
    expect(el.querySelectorAll('.photo-atlas__more .photo-atlas__card')).toHaveLength(1);
  });

  it('previews another album without hijacking its direct link', async () => {
    const el = await render();
    const buttons = [...el.querySelectorAll('.photo-atlas__select')];
    expect(buttons).toHaveLength(2);
    expect(el.querySelector('#photo-atlas-series-title')?.textContent).toBe('Sport');
    expect(el.querySelector('.photo-atlas__panel-cta')?.getAttribute('href')).toBe('/sport');
    expect(el.querySelector('.photo-atlas__panel.personal-editorial')).not.toBeNull();
    expect(el.querySelectorAll('.personal-selection')).toHaveLength(2);
    const urlBeforeSelection = window.location.href;
    await act(async () => buttons[1].click());
    expect(window.location.href).toBe(urlBeforeSelection);
    expect(el.querySelector('#photo-atlas-series-title')?.textContent).toBe('Around the world');
    expect(el.querySelector('.photo-atlas__panel-cta')?.getAttribute('href')).toBe('/around-the-world');
    expect(el.querySelector('.photo-atlas__panel img')?.getAttribute('src')).toBe('/travel.webp');
    expect(buttons.map(button => button.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    expect([...el.querySelectorAll('.photo-atlas__album')].map(a => a.getAttribute('href')))
      .toEqual(['/sport', '/around-the-world']);
  });

  it('cycles through real albums and never invents a fourth series', async () => {
    const el = await render();
    await act(async () => el.querySelector('.photo-atlas__next').click());
    expect(el.querySelector('#photo-atlas-series-title')?.textContent).toBe('Around the world');
    await act(async () => el.querySelector('.photo-atlas__next').click());
    expect(el.querySelector('#photo-atlas-series-title')?.textContent).toBe('Sport');
    expect([...el.querySelectorAll('.photo-atlas__album')]).toHaveLength(2);
  });

  it('keeps all four direct links and lets the overflow card be selected', async () => {
    const four = [...cards, { ...cards[0], slug: 'third', title: 'Third' }, { ...cards[1], slug: 'fourth', title: 'Fourth' }];
    const el = await render({ cards: four });
    expect([...el.querySelectorAll('.photo-atlas__album')].map(a => a.getAttribute('href')))
      .toEqual(['/sport', '/around-the-world', '/third', '/fourth']);
    await act(async () => el.querySelector('.photo-atlas__more .photo-atlas__select').click());
    expect(el.querySelector('.photo-atlas__panel-cta')?.getAttribute('href')).toBe('/fourth');
  });

  it('falls back to the first current card when the selected slug disappears', async () => {
    const { el, root } = await renderWithRoot();
    await act(async () => el.querySelectorAll('.photo-atlas__select')[1].click());
    await act(async () => root.render(<PhotoAtlas site={site} cards={[cards[0]]} albumsError={null} />));
    expect(el.querySelector('#photo-atlas-series-title')?.textContent).toBe('Sport');
    expect(el.querySelector('.photo-atlas__next')).toBeNull();
  });

  it('shows no editorial card for empty or failed album data', async () => {
    const empty = await render({ cards: [] });
    expect(empty.querySelector('.photo-atlas__panel')).toBeNull();
    expect(empty.textContent).toContain('Le serie fotografiche non sono ancora disponibili.');
    expect(empty.querySelector('.personal-status')).not.toBeNull();
    const failed = await render({ cards: null, albumsError: 'NETWORK' });
    expect(failed.querySelector('.photo-atlas__panel')).toBeNull();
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
    expect(el.querySelectorAll('.personal-selection')).toHaveLength(8);
    expect([...el.querySelectorAll('.photo-atlas__album')].map(link => link.getAttribute('href'))).toContain('/album-7');
    await act(async () => el.querySelectorAll('.personal-selection')[7].click());
    expect(el.querySelector('#photo-atlas-series-title')?.textContent).toContain('Serie 7');
    const one = await render({ cards: [eight[0]] });
    expect(one.querySelectorAll('.personal-selection')).toHaveLength(1);
    expect(one.querySelector('.photo-atlas__next')).toBeNull();
  });

  it('puts the logbook before additional series and cycles through all eight albums', async () => {
    const eight = Array.from({ length: 8 }, (_, index) => ({
      ...cards[0], slug: `series-${index}`, title: `Serie ${index}`,
    }));
    const el = await render({ cards: eight });
    const panel = el.querySelector('#photo-atlas-series-panel');
    const more = el.querySelector('.photo-atlas__more');
    expect(Boolean(panel.compareDocumentPosition(more) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
    await act(async () => el.querySelectorAll('.photo-atlas__select')[7].click());
    expect(el.querySelector('.photo-atlas__panel-cta').getAttribute('href')).toBe('/series-7');
    await act(async () => el.querySelector('.photo-atlas__next').click());
    expect(el.querySelector('.photo-atlas__panel-cta').getAttribute('href')).toBe('/series-0');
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

  it('replaces a failed hero and retries when its URL changes', async () => {
    const { el, root } = await renderWithRoot();
    await act(async () => el.querySelector('.photo-atlas__opening-photo img').dispatchEvent(new Event('error')));
    expect(el.querySelector('.photo-atlas__opening-photo img')).toBeNull();
    expect(el.querySelector('.photo-atlas__opening-photo').textContent).toContain('Fotografia in evidenza non disponibile');
    await act(async () => root.render(<PhotoAtlas site={{ ...site, heroUrl: '/new-hero.webp' }} cards={cards} albumsError={null} />));
    expect(el.querySelector('.photo-atlas__opening-photo img')?.getAttribute('src')).toBe('/new-hero.webp');
    await act(async () => root.render(<PhotoAtlas site={site} cards={cards} albumsError={null} />));
    expect(el.querySelector('.photo-atlas__opening-photo img')?.getAttribute('src')).toBe('/hero.webp');
  });

  it('replaces a failed selected preview and retries when the selected URL changes', async () => {
    const { el, root } = await renderWithRoot({ cards: [cards[0]] });
    await act(async () => el.querySelector('.photo-atlas__panel-image').dispatchEvent(new Event('error')));
    expect(el.querySelector('.photo-atlas__panel-image')).toBeNull();
    expect(el.querySelector('.photo-atlas__panel').textContent).toContain('Copertina non disponibile');
    await act(async () => root.render(<PhotoAtlas site={site} cards={[{ ...cards[0], coverUrl: '/new-preview.webp' }]} albumsError={null} />));
    expect(el.querySelector('.photo-atlas__panel-image')?.getAttribute('src')).toBe('/new-preview.webp');
  });

  it('retries the selected preview after changing albums and returning to the failed album', async () => {
    const { el } = await renderWithRoot();
    await act(async () => el.querySelector('.photo-atlas__panel-image').dispatchEvent(new Event('error')));
    await act(async () => el.querySelectorAll('.photo-atlas__select')[1].click());
    expect(el.querySelector('.photo-atlas__panel-image')?.getAttribute('src')).toBe('/travel.webp');
    await act(async () => el.querySelectorAll('.photo-atlas__select')[0].click());
    expect(el.querySelector('.photo-atlas__panel-image')?.getAttribute('src')).toBe('/sport.webp');
  });

  it('keeps coast, contours, route and compass inside a non-interactive decorative SVG', async () => {
    const el = await render();
    const artwork = el.querySelector('.photo-atlas__cartography');
    expect(artwork?.getAttribute('aria-hidden')).toBe('true');
    expect(artwork?.getAttribute('focusable')).toBe('false');
    expect(artwork?.getAttribute('preserveAspectRatio')).toBe('xMinYMax meet');
    expect(artwork?.querySelector('.photo-atlas__coast')).not.toBeNull();
    expect(artwork?.querySelectorAll('.photo-atlas__contour').length).toBeGreaterThanOrEqual(2);
    expect(artwork?.querySelector('.photo-atlas__route')).not.toBeNull();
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
    expect(el.querySelector('.photo-atlas__next')).toBeNull();
    expect(el.querySelector('.photo-atlas__select')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('connects each selection button to the one editorial panel', async () => {
    const el = await render();
    expect(el.querySelectorAll('#photo-atlas-series-panel')).toHaveLength(1);
    for (const button of el.querySelectorAll('.photo-atlas__select')) {
      expect(button.getAttribute('aria-controls')).toBe('photo-atlas-series-panel');
      expect(button.textContent.trim()).not.toBe('');
    }
    expect(el.querySelector('#photo-atlas-series-panel')?.getAttribute('aria-labelledby'))
      .toBe('photo-atlas-series-title');
  });

  it('keeps the empty state operable without an invented series', async () => {
    const el = await render({ cards: [] });
    expect(el.querySelector('.photo-atlas__select')).toBeNull();
    expect(el.querySelector('.photo-atlas__panel')).toBeNull();
    expect(el.querySelector('.photo-atlas__message a')?.getAttribute('href')).toBe('/');
  });
});
