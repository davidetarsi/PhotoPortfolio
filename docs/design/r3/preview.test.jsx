import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';

let originalShowModal;
let originalClose;

beforeEach(() => {
  vi.resetModules();
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  originalShowModal = HTMLDialogElement.prototype.showModal;
  originalClose = HTMLDialogElement.prototype.close;
  HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function close() { this.removeAttribute('open'); };
  document.body.innerHTML = '<header id="r3-preview-nav"></header><main id="r3-preview-root"></main>';
});

afterEach(async () => {
  await act(async () => window.dispatchEvent(new Event('pagehide')));
  HTMLDialogElement.prototype.showModal = originalShowModal;
  HTMLDialogElement.prototype.close = originalClose;
  document.body.replaceChildren();
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

describe('R3A local preview', () => {
  it('renders one real atlas and its labelled native fixture controls', async () => {
    await act(async () => { await import('./preview.jsx'); });
    expect(document.querySelectorAll('.photo-atlas')).toHaveLength(1);
    expect(document.querySelector('label')?.textContent).toContain('Numero di serie');
    expect([...document.querySelectorAll('.r3-preview__controls option')].map(option => option.value)).toEqual([
      '0', '1', '3', '8', '30', 'normal', 'long', 'missing', 'broken', 'ready', 'network',
    ]);
    expect(document.querySelector('.r3-preview').textContent).toContain('Preview locale F2.5');
  });

  it('changes the real atlas count, missing and broken covers, and data error state', async () => {
    await act(async () => { await import('./preview.jsx'); });
    const selects = [...document.querySelectorAll('.r3-preview__controls select')];
    await act(async () => { selects[0].value = '8'; selects[0].dispatchEvent(new Event('change', { bubbles: true })); });
    expect(document.querySelectorAll('[data-layout-probe]')).toHaveLength(3);
    expect(document.querySelectorAll('#photo-albums .photo-atlas__print-link')).toHaveLength(8);
    expect([...document.querySelectorAll('#photo-albums .photo-atlas__print-link')].at(-1)?.getAttribute('href')).toBe('/qa-photo-8');
    await act(async () => { selects[1].value = 'missing'; selects[1].dispatchEvent(new Event('change', { bubbles: true })); });
    expect(document.querySelectorAll('.photo-atlas__cover')).toHaveLength(0);
    await act(async () => { selects[1].value = 'broken'; selects[1].dispatchEvent(new Event('change', { bubbles: true })); });
    expect(document.querySelector('.photo-atlas__cover')?.getAttribute('src')).toBe('data:image/png;base64,broken');
    await act(async () => { selects[2].value = 'network'; selects[2].dispatchEvent(new Event('change', { bubbles: true })); });
    expect(document.querySelector('#photo-albums .personal-status')).not.toBeNull();
    expect(document.querySelectorAll('.photo-atlas')).toHaveLength(1);
  });

  it('uses one canonical native link per print and keeps the complete inline catalogue', async () => {
    await act(async () => { await import('./preview.jsx'); });
    expect(document.querySelector('#photo-albums')).not.toBeNull();
    expect(document.querySelectorAll('.photo-atlas__routes .photo-atlas__card a[href^="/demo-album-"]')).toHaveLength(0);
    expect(document.querySelectorAll('#photo-albums .photo-atlas__print-link')).toHaveLength(3);
    expect(document.querySelector('#photo-atlas-menu[open]')).toBeNull();
  });

  it('exposes unbroken identity text and omits the configured opening hero', async () => {
    await act(async () => { await import('./preview.jsx'); });
    const selects = [...document.querySelectorAll('.r3-preview__controls select')];
    await act(async () => { selects[1].value = 'long'; selects[1].dispatchEvent(new Event('change', { bubbles: true })); });
    expect(document.querySelectorAll('.photo-atlas')).toHaveLength(1);
    expect(document.querySelector('#photo-atlas-title').textContent).toContain('SenzaSpazi');
    expect(document.querySelector('.photo-atlas__bio').textContent).toContain('BioInteraSenzaSpazi');
    expect(document.querySelector('.photo-atlas__opening-photo')).toBeNull();
    expect(document.querySelectorAll('[data-layout-probe]')).toHaveLength(3);
    expect(document.querySelector('[data-layout-probe] .photo-atlas__album-title').textContent).toContain('TitoloSenzaSpazi');
    expect(document.querySelector('#photo-atlas-menu[open]')).toBeNull();
  });
});
