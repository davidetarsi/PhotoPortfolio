import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SoftwarePage } from '../SoftwarePage.jsx';
import { software } from '../data/collection.js';
import { BOARD_MENU_CLOSE_MS } from './BoardMenu.jsx';

const originalUrl = window.location.href;
const load = async () => ({
  site: { name: 'Davide Tarsi', links: [] },
  r2PublicUrl: '',
  projects: { ok: true, doc: software.empty },
});
const dialog = () => document.querySelector('dialog#board-menu');

beforeEach(() => {
  window.history.replaceState({}, '', '/software');
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete HTMLDialogElement.prototype.showModal;
  delete HTMLDialogElement.prototype.close;
  window.history.replaceState({}, '', originalUrl);
});

async function open() {
  render(<SoftwarePage load={load} />);
  await act(async () => {});
  const button = screen.getByRole('button', { name: 'Menu' });
  fireEvent.click(button);
  return button;
}

describe('the menu of the board', () => {
  it('opens from its chip with the entries of the site, this page marked', async () => {
    const button = await open();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(dialog().dataset.personalTheme).toBe('software');
    expect([...dialog().querySelectorAll('nav > *')].map(entry => entry.textContent)).toEqual([
      'Software',
      'Fotografia',
      'Contatti',
    ]);
  });

  it('has only its title, "Chiudi" and the entries to read', async () => {
    await open();
    const words = [...dialog().querySelectorAll('h2, button, nav > *')].map(node => node.textContent);
    const read = dialog().cloneNode(true);
    read.querySelectorAll('[aria-hidden="true"]').forEach(node => node.remove());
    expect(read.textContent).toBe(words.join(''));
  });

  it('takes itself apart before it closes, then gives the focus back to the chip', async () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    }));
    const button = await open();
    vi.useFakeTimers();
    fireEvent(dialog(), new Event('cancel', { cancelable: true }));
    expect(dialog().hasAttribute('data-closing')).toBe(true);
    act(() => vi.advanceTimersByTime(BOARD_MENU_CLOSE_MS));
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('moves only where the system allows it', () => {
    const css = readFileSync(path.join(import.meta.dirname, 'board-menu.css'), 'utf8');
    const still = css.slice(0, css.indexOf('@media (prefers-reduced-motion: no-preference)'));
    expect(still.length).toBeGreaterThan(500);
    expect(still).not.toMatch(/animation|transition|@keyframes/);
    expect(BOARD_MENU_CLOSE_MS).toBe(500);
  });
});
