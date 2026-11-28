import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { SoftwareIndex } from './SoftwareIndex.jsx';

const roots = [];
const projects = [
  {
    slug: 'packlog',
    title: 'PackLog',
    summary: 'Organizza liste bagagli condivise.',
    cover: '/projects/packlog/cover.webp',
    technologies: ['Flutter', 'Supabase'],
    repositoryUrl: 'https://github.com/davide/packlog',
  },
  {
    slug: 'playgirone',
    title: 'PlayGirone',
    summary: 'Gestione di un torneo tra amici.',
    cover: '/projects/playgirone/cover.webp',
    technologies: ['Next.js'],
  },
];

async function render(props = {}) {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  roots.push([root, container]);
  await act(async () => root.render(<SoftwareIndex projects={projects} status="ready" {...props} />));
  return container;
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

describe('SoftwareIndex', () => {
  it('introduces the section and renders project cards in input order with internal detail links', async () => {
    const el = await render();
    expect(el.querySelector('.software-page.software-index.personal-theme')?.dataset.personalTheme).toBe(
      'software',
    );
    expect(el.querySelector('h1')?.textContent).toMatch(/progetti software/i);
    expect(el.querySelector('h1')?.nextElementSibling?.textContent.trim()).not.toBe('');
    expect(el.querySelectorAll('[data-project-card]')).toHaveLength(2);
    expect([...el.querySelectorAll('[data-project-card] h2')].map(heading => heading.textContent)).toEqual([
      'PackLog',
      'PlayGirone',
    ]);
    expect(el.querySelector('a[href="/software/packlog"]')).not.toBeNull();
    expect(el.querySelector('a[href="/software/playgirone"]')).not.toBeNull();
    expect(el.querySelectorAll('[data-project-card]')[0].textContent).toContain('Flutter');
    expect(el.querySelectorAll('[data-project-card]')[0].textContent).toContain('Supabase');
    expect(el.querySelector('[data-project-card] img')?.getAttribute('alt')).toBe('');
    expect(el.querySelector('[data-project-card]')?.textContent).not.toContain('Repository non disponibile');
    expect(el.querySelector('[data-project-card] a')?.getAttribute('href')).toBe('/software/packlog');
    expect(el.querySelector('[data-project-card] a.personal-action')).toBeNull();
  });

  it('shows a clear empty status without inventing project cards', async () => {
    const el = await render({ projects: [], status: 'empty' });
    expect(el.querySelector('[role="status"]')?.textContent).toMatch(/nessun progetto pubblicato/i);
    expect(el.querySelector('.personal-status')).not.toBeNull();
    expect(el.querySelectorAll('[data-project-card]')).toHaveLength(0);
    expect(el.querySelector('a[href="/about"]')?.textContent).toMatch(/about e contatti/i);
    expect(el.querySelector('a[href="/fotografia"]')?.textContent).toMatch(/fotografia/i);
  });

  it('shows a clear loading error', async () => {
    const el = await render({ projects: [], status: 'error' });
    expect(el.querySelector('[role="alert"]')?.textContent).toMatch(/caricare|temporaneamente/i);
    expect(el.querySelector('.personal-status[role="alert"]')).not.toBeNull();
    expect(el.querySelectorAll('[data-project-card]')).toHaveLength(0);
    expect(el.querySelector('a[href="/about"]')?.textContent).toMatch(/about e contatti/i);
    expect(el.querySelector('a[href="/fotografia"]')?.textContent).toMatch(/fotografia/i);
  });

  it('shows navigable loading without stale cards or external actions', async () => {
    const el = await render({ projects, status: 'loading' });

    expect(el.querySelector('[role="status"]')?.textContent).toMatch(/caricamento dei progetti/i);
    expect(el.querySelectorAll('[data-project-card]')).toHaveLength(0);
    expect(el.querySelector('a[href^="https:"]')).toBeNull();
    expect(el.querySelector('a[href="/about"]')?.textContent).toMatch(/about e contatti/i);
    expect(el.querySelector('a[href="/fotografia"]')?.textContent).toMatch(/fotografia/i);
  });

  it('keeps the card readable when a cover cannot load', async () => {
    const el = await render({ projects: [projects[0]] });
    const image = el.querySelector('[data-project-card] img');
    await act(async () => image.dispatchEvent(new Event('error')));
    expect(el.querySelector('[data-project-card] img')).toBeNull();
    expect(el.querySelector('[data-cover-fallback]')?.textContent).toBe('P');
    expect(el.querySelector('[data-project-card] h2')?.textContent).toBe('PackLog');
  });
});
