import { afterEach, expect, test, vi } from 'vitest';
import { DEMO_PHOTOS, DEMO_PROJECTS, PALETTE_PAIRS } from './fixtures.js';
import { mountReviewBoard } from './preview.js';
import { readFileSync } from 'node:fs';

let board;
afterEach(() => {
  board?.destroy();
  board = undefined;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

function mount() {
  document.body.innerHTML = '<div data-review-root></div>';
  const root = document.querySelector('[data-review-root]');
  board = mountReviewBoard(root);
  return root;
}

test('starts with Photography ready and four demo entries', () => {
  const root = mount();
  expect(root.querySelector('[data-section-control][aria-pressed="true"]').dataset.sectionControl).toBe('photography');
  expect(root.querySelector('[data-state-control][aria-pressed="true"]').dataset.stateControl).toBe('ready');
  expect(root.querySelectorAll('[data-select-item]')).toHaveLength(4);
  expect(root.textContent).toContain('Proposta R1 — dati demo');
  expect(DEMO_PHOTOS).toHaveLength(8);
  expect(DEMO_PROJECTS).toHaveLength(8);
});

test('selection and next share panel state and wrap around', () => {
  const root = mount();
  const buttons = root.querySelectorAll('[data-select-item]');
  buttons[1].click();
  expect(root.querySelector('[data-panel-title]').textContent).toBe(buttons[1].dataset.title);
  expect(root.querySelectorAll('[data-select-item][aria-pressed="true"]')).toHaveLength(1);
  root.querySelector('[data-next-item]').click();
  expect(root.querySelectorAll('[data-select-item][aria-pressed="true"]')).toHaveLength(1);
  expect(root.querySelector('[data-panel-title]').textContent).toBe(buttons[2].dataset.title);
  root.querySelectorAll('[data-select-item]')[3].click();
  root.querySelector('[data-next-item]').click();
  expect(root.querySelector('[data-panel-title]').textContent).toBe(root.querySelector('[data-select-item="0"]').dataset.title);
});

test('section and count changes reset selection and expose labelled controls', () => {
  const fetch = vi.spyOn(window, 'fetch');
  const root = mount();
  root.querySelectorAll('[data-select-item]')[2].click();
  root.querySelector('[data-section-control="software"]').click();
  expect(root.querySelector('[data-panel-title]').textContent).toBe(DEMO_PROJECTS[0].title);
  root.querySelectorAll('[data-select-item]')[2].click();
  root.querySelector('[data-count-control="8"]').click();
  expect(root.querySelectorAll('[data-select-item]')).toHaveLength(8);
  expect(root.querySelector('[data-panel-title]').textContent).toBe(DEMO_PROJECTS[0].title);
  for (const control of root.querySelectorAll('button')) expect(control.textContent.trim() || control.getAttribute('aria-label')).toBeTruthy();
  expect(fetch).not.toHaveBeenCalled();
});

test('one entry has no enabled next action', () => {
  const root = mount();
  root.querySelector('[data-count-control="1"]').click();
  expect(root.querySelectorAll('[data-select-item]')).toHaveLength(1);
  expect(root.querySelector('[data-next-item]').disabled).toBe(true);
});

test.each(['empty', 'loading', 'error'])('%s state has a readable message without project CTA', state => {
  const root = mount();
  root.querySelector(`[data-state-control="${state}"]`).click();
  expect(root.querySelector('[data-panel-title]').textContent.trim()).not.toBe('');
  expect(root.querySelector('[data-panel-message]').textContent.trim()).not.toBe('');
  expect(root.querySelector('[data-demo-action]')).toBeNull();
  expect(root.querySelector('[data-select-item]')).toBeNull();
});

test('empty and error states recover locally with focus on ready content', () => {
  const fetch = vi.spyOn(window, 'fetch');
  const root = mount();
  root.querySelector('[data-state-control="empty"]').click();
  root.querySelector('[data-return-ready]').click();
  expect(root.querySelectorAll('[data-select-item]')).toHaveLength(4);
  expect(document.activeElement).toBe(root.querySelector('[data-select-item="0"]'));
  root.querySelector('[data-state-control="error"]').click();
  root.querySelector('[data-retry]').click();
  expect(root.querySelectorAll('[data-select-item]')).toHaveLength(4);
  expect(document.activeElement).toBe(root.querySelector('[data-select-item="0"]'));
  expect(fetch).not.toHaveBeenCalled();
});

test('missing cover has explicit fallback and long title remains untruncated', () => {
  const root = mount();
  root.querySelector('[data-state-control="missing-cover"]').click();
  expect(root.querySelector('[data-cover-fallback]').textContent).toMatch(/illustrazione demo|copertina non disponibile/i);
  root.querySelector('[data-state-control="long-title"]').click();
  expect(root.querySelector('[data-panel-title]').textContent).toBe(DEMO_PHOTOS[0].longTitle);
  root.querySelector('[data-section-control="software"]').click();
  root.querySelector('[data-state-control="missing-cover"]').click();
  expect(root.querySelector('[data-cover-fallback]').textContent).toMatch(/screenshot.*non disponibile/i);
  root.querySelector('[data-state-control="long-title"]').click();
  expect(root.querySelector('[data-panel-title]').textContent).toBe(DEMO_PROJECTS[0].longTitle);
});

test('Software dark and light comparisons carry the same editorial sample hierarchy', () => {
  const root = mount();
  root.querySelector('[data-section-control="software"]').click();
  const samples = root.querySelectorAll('[data-editorial-sample]');
  expect(samples).toHaveLength(2);
  for (const sample of samples) {
    expect(sample.querySelector('h3').textContent).toBe('Archivio tascabile');
    expect(sample.querySelector('p').textContent.length).toBeGreaterThan(20);
    expect(sample.querySelector('[data-sample-link]').textContent).not.toBe('');
    expect(sample.querySelector('code').textContent).toContain('<a');
  }
});

test('demo actions explain locally and do not navigate, submit or fetch', () => {
  const fetch = vi.spyOn(window, 'fetch');
  const root = mount();
  expect(root.querySelectorAll('[data-demo-action]')).toHaveLength(2);
  const action = root.querySelectorAll('[data-demo-action]')[1];
  action.focus();
  action.click();
  expect(root.querySelector('[data-demo-notice]').textContent.trim()).not.toBe('');
  expect(document.activeElement).toBe(root.querySelectorAll('[data-demo-action]')[1]);
  expect(fetch).not.toHaveBeenCalled();
  expect(root.querySelector('form')).toBeNull();
  expect([...root.querySelectorAll('[data-demo-action]')].every(button => button.type === 'button')).toBe(true);
});

test('decorative SVG is hidden and selection panel politely announces title changes', () => {
  const root = mount();
  expect(root.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
  expect(root.querySelector('[data-panel-title]').closest('[aria-live="polite"]')).not.toBeNull();
});

test('destroy removes event handling', () => {
  const root = mount();
  const button = root.querySelector('[data-select-item="1"]');
  const oldTitle = root.querySelector('[data-panel-title]').textContent;
  board.destroy();
  board = undefined;
  button.click();
  expect(root.querySelector('[data-panel-title]').textContent).toBe(oldTitle);
  expect(root.querySelector('[data-select-item="0"]').getAttribute('aria-pressed')).toBe('true');
});

function luminance(hex) {
  const rgb = hex.match(/[\da-f]{2}/gi).map(value => parseInt(value, 16) / 255).map(value =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

test('declared palette pairs meet contrast and are the CSS palette', () => {
  const css = readFileSync('docs/design/r1/preview.css', 'utf8').toLowerCase();
  for (const pair of PALETTE_PAIRS) {
    const ratio = (Math.max(luminance(pair.foreground), luminance(pair.background)) + 0.05) /
      (Math.min(luminance(pair.foreground), luminance(pair.background)) + 0.05);
    expect(ratio, pair.name).toBeGreaterThanOrEqual(pair.minimum);
    expect(css).toMatch(new RegExp(`${pair.foregroundToken}\\s*:\\s*${pair.foreground.toLowerCase()}`));
    expect(css).toMatch(new RegExp(`${pair.backgroundToken}\\s*:\\s*${pair.background.toLowerCase()}`));
  }
});
