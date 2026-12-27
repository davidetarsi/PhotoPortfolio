import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { makeSoftwareFixture } from '../../scripts/qa/software-fixtures.js';
import { SoftwarePage } from './SoftwarePage.jsx';
import { software } from './data/collection.js';

const passage = vi.hoisted(() => ({ prepare: vi.fn(async () => null) }));
vi.mock('../navigation/passage/unroll/prepare.js', () => ({ preparePassage: passage.prepare }));

const site = {
  name: 'Davide Tarsi',
  bio: 'Fotografo sportivo.',
  links: [{ url: 'https://instagram.com/x' }, { url: 'https://github.com/davidetarsi' }],
};
const answer = (doc, fields = {}) => ({
  site,
  r2PublicUrl: 'https://photos.test',
  projects: { ok: true, doc },
  ...fields,
});
const fixture = options => makeSoftwareFixture(options).doc;
const originalUrl = window.location.href;

async function start(data, props = {}) {
  const load = vi.fn().mockResolvedValue(data);
  const view = render(<SoftwarePage load={load} {...props} />);
  await act(async () => {});
  return { ...view, load, board: view.container.querySelector('[data-board]') };
}
const chips = board => [...board.querySelectorAll('[data-board-chip]')];
const chipLinks = board => [...board.querySelectorAll('a[data-board-chip]')];

beforeEach(() => window.history.replaceState({}, '', '/software'));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState({}, '', originalUrl);
});

describe('the footer of the site', () => {
  it('comes with the data, with the links of the site', async () => {
    const place = document.createElement('div');
    place.id = 'site-footer';
    document.body.append(place);
    try {
      await start(answer(fixture()));
      await vi.waitFor(() => expect(place.querySelector('.site-footer')).not.toBeNull());
      expect([...place.querySelectorAll('a')].map(link => link.href)).toEqual(
        site.links.map(({ url }) => url),
      );
    } finally {
      cleanup();
      place.remove();
    }
  });
});

describe('the passage to photography', () => {
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = function () {
      this.setAttribute('open', '');
    };
    HTMLDialogElement.prototype.close = function () {
      this.removeAttribute('open');
    };
  });
  afterEach(() => {
    cleanup();
    delete HTMLDialogElement.prototype.showModal;
    delete HTMLDialogElement.prototype.close;
  });

  it('is prepared when the menu opens, not before', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
    passage.prepare.mockClear();
    const { board } = await start(answer(fixture()));
    expect(passage.prepare).not.toHaveBeenCalled();
    fireEvent.click(within(board).getByRole('button', { name: 'Menu' }));
    await vi.waitFor(() => expect(passage.prepare).toHaveBeenCalledOnce());
  });
});

describe('the board', () => {
  it('shows the site, its line and the three featured projects, each a link named by its title', async () => {
    const { board } = await start(answer(fixture()));
    expect(board.querySelector('h1').textContent).toBe('Davide Tarsi');
    expect(board.textContent).toContain('Scheda · Carta n. 03');
    expect(board.textContent).toContain('Sviluppatore · app e strumenti web.');
    const links = within(board).getAllByRole('link', { name: /^(Valigia|Onda corta|Il modello)$/ });
    expect(links.map(link => link.getAttribute('href'))).toEqual([
      '/software/valigia',
      '/software/onda',
      '/software/modello',
    ]);
    expect(links[0].textContent).toContain('App · Open source');
    expect(links[1].textContent).not.toContain('Open source');
  });

  it('fills the free places with chips nobody reads', async () => {
    const { board } = await start(answer(fixture({ count: 4, featured: 1 })));
    expect(chipLinks(board)).toHaveLength(1);
    const empty = chips(board).filter(chip => chip.tagName !== 'A');
    expect(empty.map(chip => chip.dataset.boardChip)).toEqual(['U2', 'U3', 'U4', 'U5']);
    for (const chip of empty) expect(chip.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('hides its line when there is none, without borrowing the bio of the photographer', async () => {
    const { board } = await start(answer({ ...fixture(), tagline: '' }));
    expect(board.textContent).not.toContain('Fotografo');
    expect(board.querySelector('.board__title p + h1 + p')).toBeNull();
  });

  it('has the menu button and the way down to the list', async () => {
    const { board } = await start(answer(fixture()));
    const menu = within(board).getByRole('button', { name: 'Menu' });
    expect(menu.getAttribute('aria-expanded')).toBe('false');
    expect(board.querySelector('a[href="#progetti"]')).not.toBeNull();
    expect(document.getElementById('progetti')).not.toBeNull();
  });

  it('goes down to the start of the list, room above the heading included', async () => {
    const { board } = await start(answer(fixture()));
    const list = document.getElementById('progetti');
    const heading = document.getElementById('progetti-title');
    list.scrollIntoView = vi.fn();
    heading.scrollIntoView = vi.fn();
    fireEvent.click(board.querySelector('a[href="#progetti"]'));
    await waitFor(() => expect(document.activeElement).toBe(heading));
    expect(list.scrollIntoView).toHaveBeenCalledOnce();
    expect(heading.scrollIntoView).not.toHaveBeenCalled();
  });

  it('shows in one go once the projects are in', async () => {
    // Early in the page's life: past the cap of useFirstReveal it would show anyway.
    vi.spyOn(performance, 'now').mockReturnValue(100);
    let done;
    const load = () => new Promise(resolve => (done = resolve));
    const { container } = render(<SoftwarePage load={load} />);
    const page = container.querySelector('.software');
    expect(page.hasAttribute('data-revealed')).toBe(false);
    await act(async () => done(answer(fixture())));
    expect(page.hasAttribute('data-revealed')).toBe(true);
  });

  it('is there at once, without entrance, when it arrives from the passage; then reads again', async () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    }));
    let done;
    const load = vi.fn(() => new Promise(resolve => (done = resolve)));
    const { container } = render(<SoftwarePage initial={answer(fixture({ count: 1 }))} load={load} />);
    const page = container.querySelector('.software');
    expect(page.hasAttribute('data-revealed')).toBe(true);
    expect(page.hasAttribute('data-entrance')).toBe(false);
    expect(chipLinks(container)).toHaveLength(1);
    expect(load).toHaveBeenCalledOnce();
    await act(async () => done(answer(fixture({ count: 3 }))));
    expect(chipLinks(container)).toHaveLength(3);
    expect(page.hasAttribute('data-entrance')).toBe(false);
  });

  it('keeps what it arrived with when the second reading fails', async () => {
    const { container } = await start(
      { site, r2PublicUrl: '', projects: { ok: false, error: 'NETWORK' } },
      { initial: answer(fixture({ count: 2 })) },
    );
    expect(chipLinks(container)).toHaveLength(2);
  });
});

describe('the list', () => {
  const rows = () => within(document.getElementById('progetti')).getAllByRole('listitem');
  const projectLinks = () => [...document.querySelectorAll('#progetti [data-project]')];

  it('has every project in order, the whole row one link', async () => {
    await start(answer(fixture()));
    expect(projectLinks().map(link => link.getAttribute('href'))).toEqual(
      fixture().projects.map(({ slug }) => `/software/${slug}`),
    );
    const [first, second, , fourth] = projectLinks();
    expect(first.textContent).toContain('Le tue cose tra case e viaggi');
    expect(first.textContent).toContain('Dart');
    expect(second.textContent).toContain('in arrivo');
    expect(fourth.textContent).toContain('uso personale');
    expect(first.querySelector('a, button')).toBeNull();
    expect(first.getAttribute('aria-label')).toBeNull();
  });

  it("gives a known language GitHub's colour and an unknown one a plain dot", async () => {
    await start(answer(fixture()));
    const dot = slug => document.querySelector(`[data-project="${slug}"] .software-list__dot`);
    expect(dot('valigia').style.backgroundColor).toBe('rgb(0, 180, 171)');
    expect(dot('semi').style.backgroundColor).toBe('');
    expect(dot('fari')).toBeNull();
  });

  it('filters by category, in the address', async () => {
    await start(answer(fixture()));
    const filters = screen.getByRole('navigation', { name: 'Filtra i progetti per categoria' });
    expect(
      within(filters)
        .getAllByRole('link')
        .map(link => link.textContent),
    ).toEqual(['Tutti', 'App', 'Web', 'Bot']);
    fireEvent.click(within(filters).getByRole('link', { name: 'Bot' }));
    expect(window.location.pathname + window.location.search).toBe('/software?categoria=bot');
    expect(projectLinks().map(link => link.dataset.project)).toEqual(['quaderno', 'promemoria']);
    expect(screen.getByRole('status').textContent).toBe('Bot: 2 progetti');
  });

  it('has no filters with fewer than two categories in use', async () => {
    await start(answer(fixture({ count: 2 })));
    expect(rows()).toHaveLength(2);
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it('says so when there are no projects, and keeps the board', async () => {
    const { board } = await start(answer(software.empty));
    expect(document.getElementById('progetti').textContent).toContain('Nessun progetto per ora.');
    expect(chipLinks(board)).toHaveLength(0);
    expect(chips(board)).toHaveLength(5);
  });

  it('says so when the projects cannot be read, and tries again without loading the page', async () => {
    const failed = { site, r2PublicUrl: '', projects: { ok: false, error: 'NETWORK' } };
    const load = vi.fn().mockResolvedValueOnce(failed).mockResolvedValue(answer(fixture()));
    const { container } = render(<SoftwarePage load={load} />);
    await act(async () => {});
    expect(document.getElementById('progetti').textContent).toContain('I progetti non sono disponibili ora.');
    expect(within(container).getByRole('button', { name: 'Menu' })).not.toBeNull();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Riprova' })));
    expect(load).toHaveBeenCalledTimes(2);
    expect(projectLinks()).toHaveLength(8);
  });

  it('leaves GitHub to the footer, with the links of this section', async () => {
    const place = document.body.appendChild(document.createElement('div'));
    place.id = 'site-footer';
    const links = [
      { url: 'https://instagram.com/x', area: 'main' },
      { url: 'https://github.com/davidetarsi', area: 'software' },
    ];
    await start({ ...answer(fixture()), site: { ...site, links } });
    await waitFor(() => expect(place.querySelectorAll('a')).toHaveLength(1));
    expect(screen.getAllByRole('link', { name: /^GitHub/ })).toEqual([place.querySelector('a')]);
    cleanup();
    place.remove();
  });

  it('shows texts as they are written, never as HTML', async () => {
    const doc = fixture({ count: 1 });
    doc.projects[0].title = 'Il <b>grassetto</b>';
    const { container } = await start(answer(doc));
    expect(container.querySelector('b')).toBeNull();
    expect(chipLinks(container)[0].textContent).toContain('Il <b>grassetto</b>');
    expect(projectLinks()[0].textContent).toContain('Il <b>grassetto</b>');
  });
});
