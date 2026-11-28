import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { SoftwareHome } from './SoftwareHome.jsx';

const roots = [];
const site = { name: 'Davide Tarsi', heroUrl: '/images/real-hero.webp' };
const projects = [
  {
    slug: 'packlog',
    title: 'PackLog',
    summary: 'Organizza liste bagagli condivise.',
    technologies: ['Flutter', 'Supabase'],
    productUrl: 'https://packlog.example',
    repositoryUrl: 'https://github.com/davide/packlog',
  },
  {
    slug: 'playgirone',
    title: 'PlayGirone',
    summary: 'Gestisce tornei tra amici.',
    technologies: ['Next.js'],
    storeUrl: 'https://store.example/playgirone',
  },
  {
    slug: 'tgram',
    title: 'Tgram',
    summary: 'Un progetto senza azione esterna.',
    technologies: ['TypeScript'],
    caseStudyUrl: 'https://davide.example/tgram',
  },
  { slug: 'private-tool', title: 'Private tool', summary: 'Strumento privato.', technologies: ['Python'] },
];
const longProjects = Array.from({ length: 8 }, (_, index) => ({
  slug: `project-${index}`,
  title: `Progetto ${index} con titolo lungo ma leggibile`,
  summary: `Sintesi progetto ${index}`,
  technologies: ['TypeScript'],
}));

async function render(props = {}) {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  roots.push([root, container]);
  await act(async () =>
    root.render(<SoftwareHome site={site} projects={projects} status="ready" {...props} />),
  );
  return container;
}

async function rerender(container, props = {}) {
  const root = roots.find(([, current]) => current === container)?.[0];
  await act(async () =>
    root.render(<SoftwareHome site={site} projects={projects} status="ready" {...props} />),
  );
}

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(async () => {
  for (const [root, container] of roots.splice(0)) {
    await act(async () => root.unmount());
    container.remove();
  }
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

describe('SoftwareHome', () => {
  it('introduces the person and software work and renders real project chips with the first selected', async () => {
    const el = await render();
    expect(el.querySelector('main.software-home.personal-theme')?.dataset.personalTheme).toBe('software');
    expect(el.querySelector('main h1')?.textContent).toContain('Davide Tarsi');
    expect(el.querySelector('main')?.textContent).toMatch(/sviluppatore software e fotografo/i);
    expect(
      [...el.querySelectorAll('[data-project-select]')].map(button => [
        button.querySelector('.software-home__chip-title')?.textContent,
        button.querySelector('.software-home__chip-tech')?.textContent,
      ]),
    ).toEqual([
      ['PackLog', 'Flutter · Supabase'],
      ['PlayGirone', 'Next.js'],
      ['Tgram', 'TypeScript'],
      ['Private tool', 'Python'],
    ]);
    expect(el.querySelectorAll('[data-project-select]')[0].getAttribute('aria-pressed')).toBe('true');
    expect(el.querySelectorAll('.personal-selection')).toHaveLength(4);
    expect(el.querySelector('#home-project-panel h2')?.textContent).toBe('PackLog');
    expect(el.querySelector('#home-project-panel.personal-editorial')).not.toBeNull();
    expect(el.querySelector('svg[aria-hidden="true"][focusable="false"]')).not.toBeNull();
  });

  it('selects by slug and updates the project panel from each real button', async () => {
    const el = await render();
    const buttons = [...el.querySelectorAll('[data-project-select]')];
    await act(async () => buttons[1].click());
    expect(el.querySelector('#home-project-panel h2')?.textContent).toBe('PlayGirone');
    expect(el.querySelector('#home-project-panel')?.textContent).toContain('Gestisce tornei tra amici.');
    expect(buttons.map(button => button.getAttribute('aria-pressed'))).toEqual([
      'false',
      'true',
      'false',
      'false',
    ]);
    await act(async () => buttons[0].click());
    expect(el.querySelector('#home-project-panel h2')?.textContent).toBe('PackLog');
  });

  it('shows the primary product action, distinct detail link, and never promotes GitHub', async () => {
    const el = await render();
    expect(el.querySelector('#home-project-panel a[href="https://packlog.example"]')?.textContent).toMatch(
      /progetto/i,
    );
    expect(el.querySelector('#home-project-panel a[href="/software/packlog"]')).not.toBeNull();
    expect(el.querySelector('#home-project-panel a[href="https://github.com/davide/packlog"]')).toBeNull();
    expect(el.querySelector('a[href="/software"]')?.textContent).toMatch(/tutti i progetti/i);
  });

  it.each([
    ['storeUrl', 1, 'https://store.example/playgirone', /store/i],
    ['caseStudyUrl', 2, 'https://davide.example/tgram', /case study/i],
  ])('uses %s when it is the best available primary action', async (_name, index, href, label) => {
    const el = await render();
    await act(async () => el.querySelectorAll('[data-project-select]')[index].click());
    expect(el.querySelector(`#home-project-panel a[href="${href}"]`)?.textContent).toMatch(label);
  });

  it('uses only the internal detail link when no primary URL exists', async () => {
    const el = await render();
    await act(async () => el.querySelectorAll('[data-project-select]')[3].click());
    expect(el.querySelector('#home-project-panel a[href="/software/private-tool"]')).not.toBeNull();
    expect(el.querySelector('#home-project-panel a[href^="https://"]')).toBeNull();
  });

  it.each([
    ['loading', /caricamento/i, '[role="status"]'],
    ['empty', /nessun progetto/i, '[role="status"]'],
    ['error', /non è stato possibile caricare/i, '[role="alert"]'],
  ])(
    'keeps Fotografia reachable in %s state without fictional projects',
    async (status, message, stateSelector) => {
      const el = await render({ status, projects: [] });
      expect(el.querySelector(stateSelector)?.textContent).toMatch(message);
      expect(el.querySelector(`${stateSelector}.personal-status`)).not.toBeNull();
      expect(el.querySelectorAll('[data-project-select]')).toHaveLength(0);
      expect(el.querySelector('#home-project-panel')).toBeNull();
      expect(el.querySelector('a[href="/fotografia"]')).not.toBeNull();
      expect(el.querySelector('a[href="/about"]')).not.toBeNull();
    },
  );

  it.each([
    ['loading', 'Caricamento dei progetti'],
    ['error', 'Progetti software non disponibili'],
    ['empty', 'Nessun progetto in evidenza'],
  ])('gives %s state a readable heading and message', async (status, title) => {
    const el = await render({ status, projects: status === 'empty' ? [] : longProjects });
    expect(el.querySelector('.software-home__state h2')?.textContent).toBe(title);
    expect(el.querySelector('.software-home__state')?.textContent).not.toBe(title);
  });

  it('places the selected panel before overflow and cycles all projects', async () => {
    const el = await render({ projects: longProjects });
    expect(el.querySelectorAll('.software-home__project-list [data-project-select]')).toHaveLength(3);
    expect(el.querySelectorAll('.software-home__more-projects [data-project-select]')).toHaveLength(5);
    const panel = el.querySelector('#home-project-panel');
    const more = el.querySelector('.software-home__more-projects');
    expect(panel.compareDocumentPosition(more) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const buttons = [...el.querySelectorAll('[data-project-select]')];
    await act(async () => buttons[7].click());
    expect(panel.querySelector('h2').textContent).toBe(longProjects[7].title);
    const announcement = el.querySelector('.software-home__selection-announcement');
    expect(announcement.getAttribute('aria-live')).toBe('polite');
    expect(announcement.getAttribute('aria-atomic')).toBe('true');
    expect(announcement.textContent).toBe(longProjects[7].title);
    expect(panel.hasAttribute('aria-live')).toBe(false);
    await act(async () => el.querySelector('[data-project-next]').click());
    expect(panel.querySelector('h2').textContent).toBe(longProjects[0].title);
    expect([...el.querySelectorAll('[aria-pressed="true"]')]).toHaveLength(1);
    await act(async () => buttons[7].click());
    await rerender(el, { projects: longProjects.slice(0, 1) });
    expect(el.querySelector('#home-project-panel h2').textContent).toBe(longProjects[0].title);
    expect(el.querySelectorAll('[aria-pressed="true"]')).toHaveLength(1);
    expect(el.querySelector('[data-project-next]')).toBeNull();
  });

  it('omits Next for a single project and uses a native button when cycling is available', async () => {
    const oneProject = [projects[0]];
    const single = await render({ projects: oneProject });
    expect(single.querySelector('[data-project-next]')).toBeNull();
    await rerender(single, { projects });
    const next = single.querySelector('[data-project-next]');
    expect(next?.tagName).toBe('BUTTON');
    expect(next?.type).toBe('button');
    expect(next?.classList.contains('personal-action--secondary')).toBe(true);
    expect(next?.hasAttribute('aria-pressed')).toBe(false);
  });

  it.each(['loading', 'error'])('hides stale projects while status is %s', async status => {
    const el = await render({ status, projects: longProjects });
    expect(el.querySelectorAll('[data-project-select]')).toHaveLength(0);
    expect(el.querySelector('#home-project-panel')).toBeNull();
  });

  it('connects selected chips to the project panel and hides decorative SVGs', async () => {
    const el = await render();
    const chip = el.querySelector('[data-project-select]');
    expect(chip.getAttribute('aria-controls')).toBe('home-project-panel');
    expect(el.querySelector('#home-project-panel').hasAttribute('aria-live')).toBe(false);
    expect(el.querySelector('.software-home__selection-announcement')?.getAttribute('aria-live')).toBe(
      'polite',
    );
    expect(el.querySelector('svg[aria-hidden="true"][focusable="false"]')).not.toBeNull();
  });

  it('falls back after a photograph error and retries when its URL changes back', async () => {
    const el = await render();
    const firstImage = el.querySelector('.software-home__photography img');
    await act(async () => firstImage.dispatchEvent(new Event('error')));
    expect(el.querySelector('.software-home__photo-placeholder')?.textContent).toBe(
      'Fotografia non disponibile',
    );
    await rerender(el, { site: { ...site, heroUrl: '/images/alternate.webp' } });
    expect(el.querySelector('.software-home__photography img')?.getAttribute('src')).toBe(
      '/images/alternate.webp',
    );
    await act(async () =>
      el.querySelector('.software-home__photography img').dispatchEvent(new Event('error')),
    );
    await rerender(el, { site });
    expect(el.querySelector('.software-home__photography img')?.getAttribute('src')).toBe(
      '/images/real-hero.webp',
    );
  });

  it('shows the supplied real photograph with meaningful alternative text', async () => {
    const el = await render();
    expect(el.querySelector('a[href="/fotografia"] img')?.getAttribute('src')).toBe('/images/real-hero.webp');
    expect(el.querySelector('a[href="/fotografia"] img')?.getAttribute('alt')).toMatch(/fotografia/i);
  });
});
