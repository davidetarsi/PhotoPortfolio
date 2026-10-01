import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';

beforeEach(() => {
  vi.resetModules();
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  document.body.innerHTML = '<header id="r3-preview-nav"></header><main id="r3-preview-root"></main>';
});

afterEach(async () => {
  await act(async () => window.dispatchEvent(new Event('pagehide')));
  document.body.replaceChildren();
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

describe('R3A local preview', () => {
  it('renders one real atlas and its labelled native fixture controls', async () => {
    await act(async () => { await import('./preview.jsx'); });
    expect(document.querySelectorAll('.photo-atlas')).toHaveLength(1);
    expect(document.querySelector('label')?.textContent).toContain('Numero di serie');
    expect([...document.querySelectorAll('.r3-preview__controls option')].map(option => option.value)).toEqual([
      '0', '1', '3', '8', 'normal', 'long', 'missing', 'broken', 'ready', 'network',
      'hero-normal', 'hero-missing', 'hero-broken',
    ]);
    expect(document.querySelector('.r3-preview').textContent).toContain('R3A local atlas fixture');
  });

  it('changes the real atlas count, missing and broken covers, and data error state', async () => {
    await act(async () => { await import('./preview.jsx'); });
    const selects = [...document.querySelectorAll('.r3-preview__controls select')];
    await act(async () => { selects[0].value = '8'; selects[0].dispatchEvent(new Event('change', { bubbles: true })); });
    expect(document.querySelectorAll('.photo-atlas__select')).toHaveLength(8);
    await act(async () => { selects[1].value = 'missing'; selects[1].dispatchEvent(new Event('change', { bubbles: true })); });
    expect(document.querySelectorAll('.photo-atlas__cover')).toHaveLength(0);
    await act(async () => { selects[1].value = 'broken'; selects[1].dispatchEvent(new Event('change', { bubbles: true })); });
    expect(document.querySelector('.photo-atlas__cover')?.getAttribute('src')).toBe('data:image/png;base64,broken');
    await act(async () => { selects[2].value = 'network'; selects[2].dispatchEvent(new Event('change', { bubbles: true })); });
    expect(document.querySelector('.photo-atlas__message')).not.toBeNull();
    expect(document.querySelectorAll('.photo-atlas')).toHaveLength(1);
  });

  it('exposes unbroken identity text and all hero asset states in the local fixture', async () => {
    await act(async () => { await import('./preview.jsx'); });
    const selects = [...document.querySelectorAll('.r3-preview__controls select')];
    await act(async () => { selects[1].value = 'long'; selects[1].dispatchEvent(new Event('change', { bubbles: true })); });
    expect(document.querySelector('#photo-atlas-title').textContent).toContain('SenzaSpazi');
    expect(document.querySelector('.photo-atlas__bio').textContent).toContain('BioInteraSenzaSpazi');
    await act(async () => { selects[3].value = 'hero-missing'; selects[3].dispatchEvent(new Event('change', { bubbles: true })); });
    expect(document.querySelector('.photo-atlas__opening-photo')).toBeNull();
    await act(async () => { selects[3].value = 'hero-broken'; selects[3].dispatchEvent(new Event('change', { bubbles: true })); });
    expect(document.querySelector('.photo-atlas__opening-photo img')?.getAttribute('src')).toBe('data:image/png;base64,broken-hero');
    await act(async () => document.querySelector('.photo-atlas__opening-photo img').dispatchEvent(new Event('error')));
    expect(document.querySelector('.photo-atlas__hero-fallback')).not.toBeNull();
  });
});
