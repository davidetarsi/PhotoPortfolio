import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

beforeEach(() => {
  vi.resetModules();
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  document.body.innerHTML = '<header id="r3b-preview-nav"></header><div id="r3b-preview-root"></div>';
});

afterEach(async () => {
  await act(async () => window.dispatchEvent(new Event('pagehide')));
  document.body.replaceChildren();
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

describe('R3B local software preview', () => {
  it('mounts one real SoftwareHome with labelled fixture controls and no remote dependencies', async () => {
    await act(async () => { await import('./preview.jsx'); });
    expect(document.querySelectorAll('.software-home')).toHaveLength(1);
    expect(document.querySelector('.r3b-preview__notice')?.textContent).toContain('R3B local software fixture');
    expect([...document.querySelectorAll('.r3b-preview__controls select')].map(select => select.name)).toEqual([
      'project-count', 'content-length', 'project-action', 'data-status', 'hero-state',
    ]);
    expect([...document.querySelector('select[name="project-count"]').options].map(option => option.value)).toEqual(['0', '1', '3', '8']);
    expect([...document.querySelector('select[name="project-action"]').options].map(option => option.value)).toEqual(['product', 'store', 'case-study', 'none']);
    expect(document.querySelectorAll('a[href^="https://example.com/"]').length).toBeGreaterThan(0);
    const previewSource = readFileSync(resolve(process.cwd(), 'docs/design/r3b/preview.jsx'), 'utf8');
    const importedPaths = [...previewSource.matchAll(/^\s*import\s+(?:[^;\n]+?\s+from\s+)?['"]([^'"]+)['"]/gm)].map(([, path]) => path);
    expect(importedPaths.every(path => path === 'react' || path.startsWith('.') || path.startsWith('/'))).toBe(true);
    const previewHtml = readFileSync(resolve(process.cwd(), 'docs/design/r3b/preview.html'), 'utf8');
    expect(previewHtml).toContain('src="./preview.jsx"');
    expect(previewHtml).not.toMatch(/<(?:script|link)\b[^>]*\b(?:src|href)="https?:\/\//i);
  });

  it('changes project count, content, action, status and hero fixtures in the real component', async () => {
    await act(async () => { await import('./preview.jsx'); });
    const select = name => document.querySelector(`select[name="${name}"]`);
    expect(document.querySelectorAll('[data-project-select]')).toHaveLength(3);
    await act(async () => { select('project-count').value = '0'; select('project-count').dispatchEvent(new Event('change', { bubbles: true })); });
    expect(document.querySelectorAll('[data-project-select]')).toHaveLength(0);
    expect(document.querySelector('#home-project-panel')).toBeNull();
    await act(async () => { select('project-count').value = '1'; select('project-count').dispatchEvent(new Event('change', { bubbles: true })); });
    expect(document.querySelectorAll('[data-project-select]')).toHaveLength(1);
    expect(document.querySelector('[data-project-next]')).toBeNull();
    await act(async () => { select('project-count').value = '8'; select('project-count').dispatchEvent(new Event('change', { bubbles: true })); });
    expect(document.querySelectorAll('[data-project-select]')).toHaveLength(8);
    expect(document.querySelectorAll('.software-home__project-list [data-project-select]')).toHaveLength(3);
    expect(document.querySelectorAll('.software-home__more-projects [data-project-select]')).toHaveLength(5);
    await act(async () => { select('content-length').value = 'long'; select('content-length').dispatchEvent(new Event('change', { bubbles: true })); });
    expect(document.querySelector('.software-home__chip-title').textContent).toContain('SenzaSpazi');
    expect(document.querySelector('#home-project-panel .software-home__summary').textContent).toContain('SenzaSpazi');
    await act(async () => { select('project-action').value = 'store'; select('project-action').dispatchEvent(new Event('change', { bubbles: true })); });
    expect(document.querySelector('#home-project-panel a[href^="https://example.com/store/"]')).not.toBeNull();
    await act(async () => { select('project-action').value = 'case-study'; select('project-action').dispatchEvent(new Event('change', { bubbles: true })); });
    expect(document.querySelector('#home-project-panel a[href^="https://example.com/case-study/"]')).not.toBeNull();
    await act(async () => { select('project-action').value = 'none'; select('project-action').dispatchEvent(new Event('change', { bubbles: true })); });
    expect(document.querySelector('#home-project-panel a[href^="https://example.com/"]')).toBeNull();
    expect(document.querySelector('#home-project-panel a[href^="/software/"]')).not.toBeNull();
    await act(async () => { select('data-status').value = 'loading'; select('data-status').dispatchEvent(new Event('change', { bubbles: true })); });
    expect(document.querySelectorAll('[data-project-select]')).toHaveLength(0);
    expect(document.querySelector('#home-project-panel')).toBeNull();
    await act(async () => { select('data-status').value = 'error'; select('data-status').dispatchEvent(new Event('change', { bubbles: true })); });
    expect(document.querySelectorAll('[data-project-select]')).toHaveLength(0);
    expect(document.querySelector('#home-project-panel')).toBeNull();
    expect(document.querySelector('a[href="/fotografia"]')).not.toBeNull();
    await act(async () => { select('data-status').value = 'ready'; select('data-status').dispatchEvent(new Event('change', { bubbles: true })); });
    await act(async () => { select('hero-state').value = 'missing'; select('hero-state').dispatchEvent(new Event('change', { bubbles: true })); });
    expect(document.querySelector('.software-home__photo-placeholder')?.textContent).toBe('Fotografia non disponibile');
    await act(async () => { select('hero-state').value = 'broken'; select('hero-state').dispatchEvent(new Event('change', { bubbles: true })); });
    const image = document.querySelector('.software-home__photography img');
    expect(image?.getAttribute('src')).toMatch(/^data:image\/png;base64,/);
    await act(async () => image.dispatchEvent(new Event('error')));
    expect(document.querySelector('.software-home__photo-placeholder')).not.toBeNull();
    expect(document.querySelectorAll('.software-home')).toHaveLength(1);
  });

  it('cleans up the mounted navigation and home on pagehide', async () => {
    await act(async () => { await import('./preview.jsx'); });
    expect(document.querySelector('#r3b-preview-root .software-home')).not.toBeNull();
    await act(async () => window.dispatchEvent(new Event('pagehide')));
    expect(document.querySelector('#r3b-preview-root').childElementCount).toBe(0);
  });
});
