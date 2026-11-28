import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { SoftwareProject } from './SoftwareProject.jsx';

const roots = [];
const project = {
  slug: 'packlog',
  title: 'PackLog',
  summary: 'Liste bagagli condivise, sempre a portata di mano.',
  cover: '/projects/packlog/cover.webp',
  role: 'Ideazione e sviluppo mobile',
  startedAt: '2024-01-15',
  completedAt: '2024-06-30',
  technologies: ['Flutter', 'Supabase'],
  productUrl: 'https://packlog.example',
  repositoryUrl: 'https://github.com/davide/packlog',
  bodyHtml: '<h2>Il problema</h2><p>Liste condivise senza confusione.</p>',
};

async function render(props = {}) {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  roots.push([root, container]);
  await act(async () => root.render(<SoftwareProject project={project} status="ready" {...props} />));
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

describe('SoftwareProject', () => {
  it('constrains the project cover to its available width on narrow screens', () => {
    const styles = readFileSync(resolve(process.cwd(), 'custom/software/software-pages.css'), 'utf8');
    const coverRule = styles.match(/\.software-project__cover\s*\{([^}]+)\}/)?.[1] ?? '';
    expect(coverRule).toMatch(/\bwidth:\s*100%/);
    expect(coverRule).toMatch(/\bmax-width:\s*100%/);
  });

  it('renders project facts, sanitized case study HTML and primary and secondary actions', async () => {
    const el = await render();
    expect(el.querySelector('article.software-project.personal-theme')?.dataset.personalTheme).toBe(
      'software',
    );
    expect(el.querySelector('h1')?.textContent).toBe('PackLog');
    expect(el.textContent).toContain('Liste bagagli condivise, sempre a portata di mano.');
    expect(el.textContent).toContain('Ideazione e sviluppo mobile');
    expect(el.textContent).toContain('2024');
    expect(el.textContent).toContain('Flutter');
    expect(el.textContent).toContain('Supabase');
    expect(el.querySelector('.software-project__case-study h2')?.textContent).toBe('Il problema');
    expect(el.querySelector('a[href="https://packlog.example"]')?.textContent).toContain('Apri il progetto');
    expect(el.querySelector('a[href="https://packlog.example"]')?.getAttribute('rel')).toBe('noreferrer');
    expect(el.querySelector('a[href="https://packlog.example"].personal-action--primary')).not.toBeNull();
    expect(el.querySelector('a[href="https://github.com/davide/packlog"]')?.textContent).toBe(
      'Vedi il repository pubblico',
    );
    expect(el.querySelector('a[href="https://github.com/davide/packlog"]')?.getAttribute('rel')).toBe(
      'noreferrer',
    );
    expect(el.querySelector('a[href="/software"]')?.textContent).toContain('Tutti i progetti');
  });

  it('omits repository and primary action when neither is available', async () => {
    const { repositoryUrl, productUrl, storeUrl, caseStudyUrl, ...closedSource } = project;
    const el = await render({ project: closedSource });
    expect(el.querySelector('a[href^="https://"]')).toBeNull();
    expect(el.textContent).not.toContain('Repository non disponibile');
    expect(el.textContent).not.toContain('undefined');
  });

  it('keeps project identity when its cover fails', async () => {
    const el = await render();
    await act(async () => el.querySelector('.software-project__cover img').dispatchEvent(new Event('error')));
    expect(el.querySelector('.software-project__cover img')).toBeNull();
    expect(el.querySelector('[data-cover-fallback]')?.textContent).toBe('P');
    expect(el.querySelector('h1')?.textContent).toBe('PackLog');
  });

  it('shows a not-found state without rendering a missing body', async () => {
    const el = await render({ project: null, status: 'not-found' });
    expect(el.querySelector('[role="status"]')?.textContent).toMatch(/progetto.*trovato/i);
    expect(
      el.querySelector('[data-personal-theme="software"].personal-theme.personal-status'),
    ).not.toBeNull();
    expect(el.textContent).not.toContain('undefined');
    expect(el.querySelector('.software-project__case-study')).toBeNull();
  });

  it('shows navigable loading instead of stale project details or actions', async () => {
    const el = await render({ status: 'loading' });
    expect(el.querySelector('[role="status"] h1')?.textContent).toBe('Caricamento del progetto');
    expect(el.querySelector('.software-project__case-study')).toBeNull();
    expect(el.querySelector('a[href^="https://"]')).toBeNull();
    expect(el.querySelector('a[href="/software"]')?.textContent).toContain('Tutti i progetti');
  });

  it('shows the unavailable error when the project is null', async () => {
    const el = await render({ project: null, status: 'error' });
    expect(el.querySelector('[role="alert"]')?.textContent).toMatch(/temporaneamente non disponibile/i);
    expect(
      el.querySelector('[data-personal-theme="software"].personal-theme.personal-status'),
    ).not.toBeNull();
    expect(el.querySelector('[role="status"]')).toBeNull();
    expect(el.querySelector('.software-project__case-study')).toBeNull();
  });
});
