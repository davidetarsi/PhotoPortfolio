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
      '0', '1', '3', '8', 'normal', 'long', 'missing', 'broken', 'ready', 'network',
    ]);
    expect(document.querySelector('.r3-preview').textContent).toContain('R3A local atlas fixture');
  });

  it('changes the real atlas count, missing and broken covers, and data error state', async () => {
    await act(async () => { await import('./preview.jsx'); });
    const selects = [...document.querySelectorAll('.r3-preview__controls select')];
    await act(async () => { selects[0].value = '8'; selects[0].dispatchEvent(new Event('change', { bubbles: true })); });
    expect(document.querySelectorAll('.photo-atlas__routes .photo-atlas__select')).toHaveLength(3);
    await act(async () => document.querySelector('[data-all-series]').click());
    expect(document.querySelectorAll('[data-series-list] .photo-atlas__select')).toHaveLength(8);
    await act(async () => document.querySelector('[data-dialog-close]').click());
    await act(async () => { selects[1].value = 'missing'; selects[1].dispatchEvent(new Event('change', { bubbles: true })); });
    expect(document.querySelectorAll('.photo-atlas__cover')).toHaveLength(0);
    await act(async () => { selects[1].value = 'broken'; selects[1].dispatchEvent(new Event('change', { bubbles: true })); });
    expect(document.querySelector('.photo-atlas__cover')?.getAttribute('src')).toBe('data:image/png;base64,broken');
    await act(async () => { selects[2].value = 'network'; selects[2].dispatchEvent(new Event('change', { bubbles: true })); });
    expect(document.querySelector('.photo-atlas__message')).not.toBeNull();
    expect(document.querySelectorAll('.photo-atlas')).toHaveLength(1);
  });

  it('opens the album sheet only after choosing a print and cycles without closing it', async () => {
    await act(async () => { await import('./preview.jsx'); });
    expect(document.querySelector('#photo-atlas-series-title')).toBeNull();
    await act(async () => document.querySelectorAll('.photo-atlas__select')[1].click());
    expect(document.querySelector('.photo-atlas__panel-cta')?.getAttribute('href')).toBe('/demo-album-2');
    const dialog = document.querySelector('#photo-atlas-overlay');
    await act(async () => document.querySelector('.photo-atlas__next').click());
    expect(document.querySelector('#photo-atlas-overlay')).toBe(dialog);
    expect(document.querySelector('.photo-atlas__panel-cta')?.getAttribute('href')).toBe('/demo-album-3');
    await act(async () => document.querySelector('[data-dialog-close]').click());
    expect(document.querySelector('#photo-atlas-series-title')).toBeNull();
  });

  it('exposes unbroken identity text and omits the configured opening hero', async () => {
    await act(async () => { await import('./preview.jsx'); });
    const selects = [...document.querySelectorAll('.r3-preview__controls select')];
    await act(async () => { selects[1].value = 'long'; selects[1].dispatchEvent(new Event('change', { bubbles: true })); });
    expect(document.querySelector('#photo-atlas-title').textContent).toContain('SenzaSpazi');
    expect(document.querySelector('.photo-atlas__bio').textContent).toContain('BioInteraSenzaSpazi');
    expect(document.querySelector('.photo-atlas__opening-photo')).toBeNull();
    expect(document.querySelectorAll('.photo-atlas__routes .photo-atlas__select')).toHaveLength(3);
    await act(async () => document.querySelector('.photo-atlas__select').click());
    expect(document.querySelector('#photo-atlas-overlay .personal-dialog__header h2').textContent).toContain('TitoloSenzaSpazi');
    expect(document.querySelector('#photo-atlas-overlay [data-dialog-close]')?.textContent).toBe('Chiudi');
    expect(document.querySelector('.photo-atlas__panel-cta')?.getAttribute('href')).toBe('/demo-album-1');
  });
});
