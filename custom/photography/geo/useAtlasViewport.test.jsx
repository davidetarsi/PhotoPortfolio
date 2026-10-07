import { afterEach, beforeEach, expect, it } from 'vitest';
import { act, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { createAtlasFrame } from './projection.js';
import { useAtlasViewport } from './useAtlasViewport.js';

const frame = createAtlasFrame([11.5, 42, 16, 45]);
const roots = [];
let observers = [];
let originalResizeObserver;
let originalFontsDescriptor;
let fontListeners;

class MockResizeObserver {
  constructor(callback) { this.callback = callback; this.disconnected = false; observers.push(this); }
  observe(target) { this.target = target; }
  disconnect() { this.disconnected = true; }
  trigger(width, height) { this.callback([{ target: this.target, contentRect: { width, height } }]); }
}

function Probe() {
  const ref = useRef(null);
  const viewport = useAtlasViewport(ref, frame);
  return <output ref={ref}>{JSON.stringify(viewport)}</output>;
}

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  originalResizeObserver = globalThis.ResizeObserver;
  originalFontsDescriptor = Object.getOwnPropertyDescriptor(document, 'fonts');
  fontListeners = new Set();
  Object.defineProperty(document, 'fonts', { configurable: true, value: {
    ready: Promise.resolve(),
    addEventListener: (_name, listener) => fontListeners.add(listener),
    removeEventListener: (_name, listener) => fontListeners.delete(listener),
  } });
  globalThis.ResizeObserver = MockResizeObserver;
  observers = [];
});

afterEach(async () => {
  for (const [root, container] of roots.splice(0)) {
    await act(async () => root.unmount());
    container.remove();
  }
  globalThis.ResizeObserver = originalResizeObserver;
  if (originalFontsDescriptor) Object.defineProperty(document, 'fonts', originalFontsDescriptor);
  else delete document.fonts;
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

it('rifà il fit su resize, annulla il viewport zero-size e scollega observer/listener', async () => {
  const container = document.createElement('div'); document.body.append(container);
  const root = createRoot(container); roots.push([root, container]);
  await act(async () => root.render(<Probe />));
  expect(container.querySelector('output').textContent).toBe('null');
  await act(async () => observers.at(-1).trigger(390, 600));
  const portrait = JSON.parse(container.querySelector('output').textContent);
  expect(portrait.width).toBe(390);
  await act(async () => observers.at(-1).trigger(1440, 600));
  const wide = JSON.parse(container.querySelector('output').textContent);
  expect(wide.width).toBe(1440);
  expect(wide.scale).toBeGreaterThan(portrait.scale);
  await act(async () => observers.at(-1).trigger(0, 0));
  expect(container.querySelector('output').textContent).toBe('null');
  await act(async () => observers.at(-1).trigger(844, 390));
  expect(JSON.parse(container.querySelector('output').textContent).height).toBe(390);
  await act(async () => root.unmount());
  expect(observers.at(-1).disconnected).toBe(true);
  container.remove(); roots.splice(roots.findIndex(([candidate]) => candidate === root), 1);
  expect(fontListeners.size).toBe(0);
});
