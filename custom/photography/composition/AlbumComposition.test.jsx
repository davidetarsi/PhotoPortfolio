import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { AlbumComposition } from './AlbumComposition.jsx';

const cards = Array.from({ length: 8 }, (_, index) => ({
  slug: `album-${index + 1}`,
  title: `Album ${index + 1}`,
  description: '',
  coverUrl: null,
}));
const stageSize = { width: 1200, height: 900 };
const roots = [];
let originalRect;

function rect(width, height) {
  return { left: 0, top: 0, right: width, bottom: height, width, height };
}

async function render(props = {}) {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  roots.push([root, container]);
  await act(async () =>
    root.render(<AlbumComposition cards={cards} stageSize={stageSize} reservedRects={[]} {...props} />),
  );
  return { root, container };
}

afterEach(async () => {
  for (const [root, container] of roots.splice(0)) {
    await act(async () => root.unmount());
    container.remove();
  }
  HTMLElement.prototype.getBoundingClientRect = originalRect;
  vi.unstubAllGlobals();
});

function stubScreen(compact) {
  const listeners = new Set();
  const query = {
    matches: compact,
    addEventListener: (_, fn) => listeners.add(fn),
    removeEventListener: (_, fn) => listeners.delete(fn),
  };
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => query),
  );
  return async next => {
    query.matches = next;
    await act(async () => listeners.forEach(fn => fn({ matches: next })));
  };
}

describe('AlbumComposition', () => {
  it('measures only the first three cards and keeps probes inert and hidden from assistive technology', async () => {
    originalRect = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = function getBoundingClientRect() {
      return this.matches('[data-layout-probe]') ? rect(160, 180) : rect(0, 0);
    };
    const onPlacementChange = vi.fn();
    const { container, root } = await render({ onPlacementChange });

    expect(container.querySelectorAll('.photo-atlas__routes a[href^="/album-"]')).toHaveLength(3);
    expect(container.querySelectorAll('[data-layout-probe]')).toHaveLength(3);
    expect(container.querySelector('[data-layout-probes]')?.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelector('[data-layout-probes]')?.hasAttribute('inert')).toBe(true);
    expect(container.querySelector('[data-layout-probes] [id]')).toBeNull();
    expect(onPlacementChange).toHaveBeenCalledTimes(1);

    await act(async () =>
      root.render(
        <AlbumComposition
          cards={cards}
          stageSize={stageSize}
          reservedRects={[]}
          onPlacementChange={onPlacementChange}
        />,
      ),
    );
    expect(onPlacementChange).toHaveBeenCalledTimes(1);
  });

  it('places no print when the stage is too small', async () => {
    originalRect = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = function getBoundingClientRect() {
      return this.matches('[data-layout-probe]') ? rect(160, 180) : rect(0, 0);
    };
    const { container } = await render({ stageSize: { width: 100, height: 80 } });

    expect(container.querySelectorAll('.photo-atlas__routes a')).toHaveLength(0);
    expect(container.querySelectorAll('[data-layout-probe]')).toHaveLength(3);
  });

  it('puts on the chart only the featured albums, each post-it with its category', async () => {
    originalRect = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = function getBoundingClientRect() {
      return this.matches('[data-layout-probe]') ? rect(160, 180) : rect(0, 0);
    };
    const featured = cards.map((card, index) => ({
      ...card,
      featured: index === 1 || index === 4,
      category: index === 1 ? 'sport' : null,
    }));
    const categories = [{ slug: 'sport', title: 'Sport', marker: 1 }];
    const { container } = await render({ cards: featured, categories });

    const prints = [...container.querySelectorAll('.photo-atlas__routes [data-atlas-print]')];
    expect(prints.map(print => print.dataset.atlasPrint)).toEqual(['album-2', 'album-5']);
    expect(container.querySelectorAll('[data-layout-probe]')).toHaveLength(2);
    const mark = prints[0].querySelector('.photo-category-mark');
    expect(mark?.dataset.marker).toBe('1');
    expect(mark?.textContent).toBe('Sport');
    expect(prints[1].querySelector('.photo-category-mark')).toBeNull();
  });

  it('on a compact screen puts only the first three featured albums on the chart, and follows the screen as it changes', async () => {
    originalRect = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = function getBoundingClientRect() {
      return this.matches('[data-layout-probe]') ? rect(160, 180) : rect(0, 0);
    };
    const setCompact = stubScreen(true);
    const featured = cards.map((card, index) => ({ ...card, featured: index < 5 }));
    const { container } = await render({ cards: featured });
    const printed = () =>
      [...container.querySelectorAll('.photo-atlas__routes [data-atlas-print]')].map(
        print => print.dataset.atlasPrint,
      );

    expect(printed()).toEqual(['album-1', 'album-2', 'album-3']);
    expect(window.matchMedia).toHaveBeenCalledWith(
      '(max-width: 600px), (max-height: 560px), (max-width: 1023px) and (max-height: 760px)',
    );

    await setCompact(false);
    expect(printed()).toEqual(['album-1', 'album-2', 'album-3', 'album-4', 'album-5']);
  });
});
