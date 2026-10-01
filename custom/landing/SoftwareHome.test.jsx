import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { SoftwareHome } from './SoftwareHome.jsx';

const roots = [];
const site = { name: 'Davide Tarsi', heroUrl: '/images/real-hero.webp' };
const projects = [
  {
    slug: 'packlog', title: 'PackLog', summary: 'Organizza liste bagagli condivise.',
    technologies: ['Flutter', 'Supabase'], productUrl: 'https://packlog.example',
    repositoryUrl: 'https://github.com/davide/packlog',
  },
  {
    slug: 'playgirone', title: 'PlayGirone', summary: 'Gestisce tornei tra amici.',
    technologies: ['Next.js'], storeUrl: 'https://store.example/playgirone',
  },
  {
    slug: 'tgram', title: 'Tgram', summary: 'Un progetto senza azione esterna.',
    technologies: ['TypeScript'], caseStudyUrl: 'https://davide.example/tgram',
  },
  { slug: 'private-tool', title: 'Private tool', summary: 'Strumento privato.', technologies: ['Python'] },
];

async function render(props = {}) {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  roots.push([root, container]);
  await act(async () => root.render(<SoftwareHome site={site} projects={projects} status="ready" {...props} />));
  return container;
}

beforeEach(() => { globalThis.IS_REACT_ACT_ENVIRONMENT = true; });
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
    expect([...el.querySelectorAll('[data-project-select]')].map(button => [
      button.querySelector('.software-home__chip-title')?.textContent,
      button.querySelector('.software-home__chip-tech')?.textContent,
    ]))
      .toEqual([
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
    expect(buttons.map(button => button.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false', 'false']);
    await act(async () => buttons[0].click());
    expect(el.querySelector('#home-project-panel h2')?.textContent).toBe('PackLog');
  });

  it('shows the primary product action, distinct detail link, and never promotes GitHub', async () => {
    const el = await render();
    expect(el.querySelector('#home-project-panel a[href="https://packlog.example"]')?.textContent).toMatch(/progetto/i);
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
    ['error', /impossibile caricare/i, '[role="alert"]'],
  ])('keeps Fotografia reachable in %s state without fictional projects', async (status, message, stateSelector) => {
    const el = await render({ status, projects: [] });
    expect(el.querySelector(stateSelector)?.textContent).toMatch(message);
    expect(el.querySelector(`${stateSelector}.personal-status`)).not.toBeNull();
    expect(el.querySelectorAll('[data-project-select]')).toHaveLength(0);
    expect(el.querySelector('#home-project-panel')).toBeNull();
    expect(el.querySelector('a[href="/fotografia"]')).not.toBeNull();
    expect(el.querySelector('a[href="/about"]')).not.toBeNull();
  });

  it('keeps eight long project titles selectable and falls back when selection disappears', async () => {
    const longProjects = Array.from({ length: 8 }, (_, index) => ({
      slug: `project-${index}`,
      title: `Progetto ${index} con un titolo deliberatamente molto lungo da mantenere leggibile`,
      summary: 'Sintesi',
      technologies: ['TypeScript'],
    }));
    const el = await render({ projects: longProjects });
    const buttons = [...el.querySelectorAll('.personal-selection')];
    expect(buttons).toHaveLength(8);
    expect(buttons.every(button => button.type === 'button')).toBe(true);
    await act(async () => buttons[7].click());
    expect(el.querySelector('#home-project-panel h2')?.textContent).toContain('Progetto 7');
    const root = roots.at(-1)[0];
    await act(async () => root.render(<SoftwareHome site={site} projects={longProjects.slice(0, 1)} status="ready" />));
    expect(el.querySelector('#home-project-panel h2')?.textContent).toContain('Progetto 0');
    expect(el.querySelectorAll('.personal-selection')).toHaveLength(1);
  });

  it('shows the supplied real photograph with meaningful alternative text', async () => {
    const el = await render();
    expect(el.querySelector('a[href="/fotografia"] img')?.getAttribute('src')).toBe('/images/real-hero.webp');
    expect(el.querySelector('a[href="/fotografia"] img')?.getAttribute('alt')).toMatch(/fotografia/i);
  });
});
