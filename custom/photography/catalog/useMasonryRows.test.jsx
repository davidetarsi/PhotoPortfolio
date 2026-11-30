import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { useRef } from 'react';
import { MASONRY_ROW, useMasonryRows } from './useMasonryRows.js';

let observers = [];
let originalResizeObserver;

class MockResizeObserver {
  constructor(callback) {
    this.callback = callback;
    this.targets = [];
    this.disconnected = false;
    observers.push(this);
  }
  observe(target, options) {
    this.targets.push(target);
    this.options = options;
  }
  disconnect() {
    this.disconnected = true;
  }
}

const heights = new Map();

function List({ items }) {
  const ref = useRef(null);
  useMasonryRows(ref, items.join('|'));
  return (
    <ul ref={ref}>
      {items.map(item => (
        <li key={item} data-item={item} />
      ))}
    </ul>
  );
}

function show(items) {
  const view = render(<List items={items} />);
  for (const li of document.querySelectorAll('li'))
    li.getBoundingClientRect = () => ({ height: heights.get(li.dataset.item) ?? 0 });
  return view;
}

const resize = () => act(() => observers.at(-1).callback([]));
const span = item => document.querySelector(`[data-item="${item}"]`).style.gridRowEnd;

beforeEach(() => {
  originalResizeObserver = globalThis.ResizeObserver;
  globalThis.ResizeObserver = MockResizeObserver;
  observers = [];
  heights.clear();
});
afterEach(() => {
  cleanup();
  globalThis.ResizeObserver = originalResizeObserver;
});

describe('useMasonryRows', () => {
  it('gives each album as many rows as its height, rounded up', () => {
    heights.set('a', 10 * MASONRY_ROW).set('b', 10 * MASONRY_ROW + 1);
    show(['a', 'b']);
    resize();
    expect(span('a')).toBe('span 10');
    expect(span('b')).toBe('span 11');
    expect(document.querySelector('ul').hasAttribute('data-masonry')).toBe(true);
  });

  it('watches every album, so a title that wraps or a font that loads moves the others', () => {
    show(['a', 'b']);
    expect(observers.at(-1).targets.map(target => target.dataset.item)).toEqual(['a', 'b']);
    // The gap below each album is padding: the content box alone would miss it.
    expect(observers.at(-1).options).toEqual({ box: 'border-box' });
    heights.set('a', 3 * MASONRY_ROW);
    resize();
    expect(span('a')).toBe('span 3');
  });

  it('starts again when the filter changes the albums', () => {
    const view = show(['a', 'b']);
    view.rerender(<List items={['b']} />);
    expect(observers[0].disconnected).toBe(true);
    expect(observers.at(-1).targets.map(target => target.dataset.item)).toEqual(['b']);
  });

  it('keeps the plain grid when the browser cannot measure', () => {
    globalThis.ResizeObserver = undefined;
    show(['a']);
    expect(document.querySelector('ul').hasAttribute('data-masonry')).toBe(false);
    expect(span('a')).toBe('');
  });
});
