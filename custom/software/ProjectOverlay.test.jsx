import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { makeSoftwareFixture } from '../../scripts/qa/software-fixtures.js';
import { SoftwarePage } from './SoftwarePage.jsx';

const site = { name: 'Davide Tarsi', links: [] };
const answer = doc => ({ site, r2PublicUrl: 'https://photos.test', projects: { ok: true, doc } });
const failed = { site, r2PublicUrl: '', projects: { ok: false, error: 'NETWORK' } };
const originalUrl = window.location.href;
const originalTitle = document.title;
const dialog = () => document.querySelector('dialog#software-project');
const path = () => window.location.pathname + window.location.search;
const settle = () => act(async () => void (await new Promise(resolve => setTimeout(resolve, 30))));

beforeEach(() => {
  document.title = 'Software — Davide Tarsi';
  window.history.replaceState({}, '', '/software');
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  delete HTMLDialogElement.prototype.showModal;
  delete HTMLDialogElement.prototype.close;
  window.history.replaceState({}, '', originalUrl);
  document.title = originalTitle;
});

async function start(data = answer(makeSoftwareFixture().doc), { url = '/software', slug = null } = {}) {
  window.history.replaceState({}, '', url);
  const load = vi.fn().mockResolvedValue(data);
  const view = render(<SoftwarePage load={load} initialSlug={slug} />);
  await act(async () => {});
  return { ...view, load };
}
const chip = name => screen.getByRole('link', { name });

describe('a project over the board', () => {
  it('opens on its address, with everything the dashboard says about it', async () => {
    await start();
    fireEvent.click(chip('Valigia'));
    expect(path()).toBe('/software/valigia');
    expect(document.title).toBe('Valigia — Davide Tarsi');
    const page = within(dialog());
    expect(page.getByRole('heading', { level: 2, name: 'Valigia' })).not.toBeNull();
    expect(dialog().textContent).toContain('App · Open source');
    expect(dialog().textContent).toContain('Le tue cose tra case e viaggi');
    expect(dialog().textContent).toContain('Dart');
    expect(dialog().textContent).toContain('Alfa · Beta · Gamma');
    expect(page.getAllByRole('link').map(link => link.getAttribute('href'))).toEqual([
      'https://store.example/valigia',
      'https://github.com/example/valigia',
    ]);
    for (const link of page.getAllByRole('link')) {
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
      expect(link.getAttribute('target')).toBe('_blank');
    }
  });

  it('shows only what is there', async () => {
    await start();
    fireEvent.click(document.querySelector('[data-project="semi"]'));
    const text = dialog().textContent;
    expect(text).toContain('Generatore di sfondi');
    expect(text).toContain('Elm');
    expect(within(dialog()).queryAllByRole('link')).toHaveLength(0);
    expect(dialog().querySelector('.software-project__block')).toBeNull();
    expect(dialog().querySelector('.software-project__kicker')).toBeNull();
  });

  it('keeps the blocks in the order of the dashboard, with lines and photos as they are', async () => {
    await start();
    fireEvent.click(chip('Valigia'));
    const blocks = [...dialog().querySelectorAll('.software-project__block')];
    expect(blocks.map(block => block.tagName)).toEqual(['FIGURE', 'SECTION', 'FIGURE', 'SECTION']);
    const [first, text, second, untitled] = blocks;
    const [photo, bare] = [first, second].map(block => block.querySelector('img'));
    expect(photo.getAttribute('src')).toBe('https://photos.test/_collections/software/valigia/insieme.webp');
    expect([photo.getAttribute('width'), photo.getAttribute('height')]).toEqual(['1600', '900']);
    expect(photo.getAttribute('loading')).toBe('lazy');
    expect(photo.getAttribute('alt')).toBe('La schermata principale.');
    expect(first.querySelector('figcaption').textContent).toBe('La schermata principale.');
    expect(bare.getAttribute('alt')).toBe('Immagine di Valigia');
    expect(second.querySelector('figcaption')).toBeNull();
    expect(text.querySelector('h3').textContent).toBe('Il problema');
    expect(text.querySelector('p').textContent).toBe(
      'Un testo dimostrativo, su due righe.\nLa seconda riga comincia qui.',
    );
    expect(untitled.querySelector('h3')).toBeNull();
  });

  it('says so in the place of a photo that does not load, and keeps its caption', async () => {
    await start();
    fireEvent.click(chip('Valigia'));
    fireEvent.error(dialog().querySelector('img'));
    const place = dialog().querySelector('.software-project__photo');
    expect(place.querySelector('img')).toBeNull();
    expect(place.textContent).toBe('Immagine non disponibile.La schermata principale.');
  });

  it('shows texts as they are written, never as HTML', async () => {
    const { doc } = makeSoftwareFixture({ count: 1 });
    doc.projects[0].blocks = [{ id: 'a', type: 'text', heading: '<i>x</i>', text: '<img src=x>' }];
    await start(answer(doc));
    fireEvent.click(chip('Valigia'));
    expect(dialog().querySelector('img, i:not([aria-hidden])')).toBeNull();
    expect(dialog().textContent).toContain('<img src=x>');
  });

  it('calls the code by its name when it is not on GitHub', async () => {
    const { doc } = makeSoftwareFixture({ count: 1 });
    doc.projects[0].links = { repository: 'https://codeberg.org/a/b', store: null, product: null };
    await start(answer(doc));
    fireEvent.click(chip('Valigia'));
    expect(within(dialog()).getByRole('link').textContent).toBe('Codice ↗');
    expect(dialog().textContent).not.toContain('Open source');
  });

  it.each([
    ['Esc', () => fireEvent(dialog(), new Event('cancel', { cancelable: true }))],
    ['the ×', () => fireEvent.click(within(dialog()).getByRole('button', { name: 'Chiudi il progetto' }))],
    ['Back', () => window.history.back()],
  ])('closes with %s, back to where it was opened from', async (_name, close) => {
    await start(undefined, { url: '/software?categoria=app' });
    const opener = document.querySelector('[data-project="valigia"]');
    opener.focus();
    fireEvent.click(opener);
    expect(path()).toBe('/software/valigia');
    close();
    await settle();
    expect(dialog()).toBeNull();
    expect(path()).toBe('/software?categoria=app');
    expect(document.title).toBe('Software — Davide Tarsi');
    await vi.waitFor(() => expect(document.activeElement).toBe(opener));
  });

  it('opens from a direct link, and closes on the board', async () => {
    document.title = 'Onda corta — Davide Tarsi'; // as the Worker writes it
    await start(undefined, { url: '/software/onda', slug: 'onda' });
    expect(within(dialog()).getByRole('heading', { name: 'Onda corta' })).not.toBeNull();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Chiudi il progetto' }));
    await settle();
    expect(path()).toBe('/software');
    expect(document.title).toBe('Software — Davide Tarsi');
    await vi.waitFor(() => expect(document.activeElement.hasAttribute('data-board-menu')).toBe(true));
  });

  it('waits for the projects before saying that one does not exist', async () => {
    window.history.replaceState({}, '', '/software/none');
    document.title = 'Titolo del Worker';
    let done;
    render(<SoftwarePage load={() => new Promise(resolve => (done = resolve))} initialSlug="none" />);
    await act(async () => {});
    expect(dialog().textContent).toContain('Sto caricando il progetto.');
    // The Worker has already written the project's title: nothing better to say yet.
    expect(document.title).toBe('Titolo del Worker');
    expect(dialog().textContent).not.toContain('non trovato');
    await act(async () => done(answer(makeSoftwareFixture().doc)));
    expect(within(dialog()).getByRole('heading', { name: 'Progetto non trovato' })).not.toBeNull();
    fireEvent.click(within(dialog()).getByRole('link', { name: 'Vai a tutti i progetti' }));
    await settle();
    expect(dialog()).toBeNull();
    expect(path()).toBe('/software');
  });

  it('tells a failure from a missing project, and tries again', async () => {
    window.history.replaceState({}, '', '/software/onda');
    const load = vi.fn().mockResolvedValueOnce(failed).mockResolvedValue(answer(makeSoftwareFixture().doc));
    render(<SoftwarePage load={load} initialSlug="onda" />);
    await act(async () => {});
    expect(dialog().textContent).toContain('Non riesco a caricare il progetto ora.');
    await act(async () => fireEvent.click(within(dialog()).getByRole('button', { name: 'Riprova' })));
    expect(within(dialog()).getByRole('heading', { name: 'Onda corta' })).not.toBeNull();
  });
});
