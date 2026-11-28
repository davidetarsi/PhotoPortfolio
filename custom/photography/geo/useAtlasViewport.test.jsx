import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { useAtlasViewport } from './useAtlasViewport.js';
import { createAtlasFrame } from './projection.js';

const frame = createAtlasFrame([11.5, 42, 16, 45]);
const roots = [];
let observers = [];
let originalResizeObserver;
let originalFontsDescriptor;
let fontListeners;

class MockResizeObserver {
  constructor(callback) {
    this.callback = callback;
    this.disconnected = false;
    observers.push(this);
  }
  observe(target, options) {
    this.target = target;
    this.options = options;
  }
  disconnect() {
    this.disconnected = true;
  }
  trigger(width, height) {
    this.callback([
      {
        target: this.target,
        contentRect: { width: width - 64, height: height - 64 },
        borderBoxSize: [{ inlineSize: width, blockSize: height }],
      },
    ]);
  }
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
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: {
      ready: Promise.resolve(),
      addEventListener: (_name, listener) => fontListeners.add(listener),
      removeEventListener: (_name, listener) => fontListeners.delete(listener),
    },
  });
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
  vi.unstubAllGlobals();
});

it('fits the map to the stage border box so artwork and print coordinates share origin zero', async () => {
  let observerCallback;
  const observeCalls = vi.fn();
  const stage = document.createElement('div');
  stage.id = 'stage';
  stage.getBoundingClientRect = () => ({ width: 1440, height: 900 });
  document.body.append(stage);
  const ref = { current: stage };
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback) {
        observerCallback = callback;
      }
      observe(...args) {
        observeCalls(...args);
      }
      disconnect() {}
    },
  );
  function BorderBoxProbe() {
    const viewport = useAtlasViewport(ref, frame);
    return <output data-width={viewport?.width} data-height={viewport?.height} />;
  }
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  roots.push([root, host]);
  await act(async () => root.render(<BorderBoxProbe />));
  await act(async () =>
    observerCallback([
      {
        target: stage,
        contentRect: { width: 1376, height: 836 },
        borderBoxSize: [{ inlineSize: 1440, blockSize: 900 }],
      },
    ]),
  );
  expect(observeCalls).toHaveBeenCalledWith(stage, { box: 'border-box' });
  expect(host.querySelector('output')?.dataset).toMatchObject({ width: '1440', height: '900' });
  stage.remove();
  roots.splice(
    roots.findIndex(([candidate]) => candidate === root),
    1,
  );
});

it('falls back to the measured border box when ResizeObserver omits borderBoxSize', async () => {
  let observerCallback;
  const stage = document.createElement('div');
  stage.getBoundingClientRect = () => ({ width: 390, height: 600 });
  const ref = { current: stage };
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback) {
        observerCallback = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
  function LegacyProbe() {
    const viewport = useAtlasViewport(ref, frame);
    return <output data-width={viewport?.width} data-height={viewport?.height} />;
  }
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  roots.push([root, host]);
  await act(async () => root.render(<LegacyProbe />));
  await act(async () => observerCallback([{ target: stage, contentRect: { width: 326, height: 536 } }]));
  expect(host.querySelector('output')?.dataset).toMatchObject({ width: '390', height: '600' });
  await act(async () => root.unmount());
  host.remove();
  roots.splice(
    roots.findIndex(([candidate]) => candidate === root),
    1,
  );
});

it('rifà il fit su resize, annulla il viewport zero-size e scollega observer/listener', async () => {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  roots.push([root, container]);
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
  expect(observers.at(-1).options).toEqual({ box: 'border-box' });
  await act(async () => root.unmount());
  expect(observers.at(-1).disconnected).toBe(true);
  container.remove();
  roots.splice(
    roots.findIndex(([candidate]) => candidate === root),
    1,
  );
  expect(fontListeners.size).toBe(0);
});
