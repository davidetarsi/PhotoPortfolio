import { afterEach, beforeEach, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { AtlasArtwork, CompassArtwork } from './AtlasArtwork.jsx';
import { createAtlasFrame, fitAtlasViewport } from './geo/projection.js';

const roots = [];
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(async () => {
  for (const [root, host] of roots.splice(0)) {
    await act(async () => root.unmount());
    host.remove();
  }
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

it('preserves one geographical scale when the content box differs from the full chart viewport', async () => {
  const frame = createAtlasFrame([11.5, 42, 16, 45]);
  const geometry = {
    frame,
    landPaths: [],
    coastPaths: [],
    gridPaths: [],
    gridLabels: [],
    isobates: [],
    depthBands: [],
    validWaterPaths: [],
    depthLabels: [],
  };
  const viewport = fitAtlasViewport({ width: 1376, height: 836 }, frame);
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  roots.push([root, host]);
  await act(async () => root.render(<AtlasArtwork geometry={geometry} viewport={viewport} />));
  const svg = host.querySelector('svg.photo-atlas__cartography');
  expect(svg.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet');
  expect(svg.getAttribute('viewBox')).toBe('0 0 1376 836');
});

it('draws the menu as a full compass rose with eight points, a graduated ring and the north', async () => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  roots.push([root, host]);
  await act(async () => root.render(<CompassArtwork />));
  const svg = host.querySelector('svg.photo-atlas__compass-artwork');
  expect(svg.querySelectorAll('.photo-atlas__compass-point')).toHaveLength(8);
  expect(svg.querySelectorAll('.photo-atlas__compass-tick')).toHaveLength(64);
  expect(svg.querySelector('text').textContent).toBe('N');
  expect(svg.getAttribute('aria-hidden')).toBe('true');
});

async function renderArtwork(geometry, { exclusions } = {}) {
  const frame = geometry.frame;
  const viewport = fitAtlasViewport({ width: 1200, height: 800 }, frame);
  const host = document.createElement('div');
  host.setAttribute('data-atlas-stage', '');
  document.body.append(host);
  const root = createRoot(host);
  roots.push([root, host]);
  await act(async () =>
    root.render(<AtlasArtwork geometry={geometry} viewport={viewport} labelExclusions={exclusions} />),
  );
  return host;
}

const baseGeometry = () => ({
  frame: createAtlasFrame([11.5, 42, 16, 45]),
  landPaths: [],
  coastPaths: [],
  gridPaths: [],
  gridLabels: [],
  isobates: [],
  depthBands: [],
  validWaterPaths: [],
  depthLabels: [],
});

it('writes the depths in the sea, hidden from assistive tech with the rest of the chart', async () => {
  const host = await renderArtwork({
    ...baseGeometry(),
    soundings: [
      { x: 100, y: 100, depth: 43 },
      { x: 300, y: 200, depth: 7 },
    ],
  });
  expect([...host.querySelectorAll('[data-sounding]')].map(text => text.textContent)).toEqual(['43', '7']);
  expect(host.querySelector('svg').getAttribute('aria-hidden')).toBe('true');
});

it('draws the chart marks: lighthouse, anchorage, rocks and wreck', async () => {
  const host = await renderArtwork(baseGeometry());
  const kinds = [...host.querySelectorAll('[data-chart-mark]')].map(mark =>
    mark.getAttribute('data-chart-mark'),
  );
  expect(new Set(kinds)).toEqual(new Set(['lighthouse', 'anchorage', 'rock', 'wreck']));
});

it('hides a depth that falls under a print', async () => {
  const original = SVGElement.prototype.getBoundingClientRect;
  const originalHtml = HTMLElement.prototype.getBoundingClientRect;
  HTMLElement.prototype.getBoundingClientRect = function rect() {
    return this.matches('[data-atlas-stage]')
      ? { left: 0, top: 0, right: 1200, bottom: 800 }
      : originalHtml.call(this);
  };
  SVGElement.prototype.getBoundingClientRect = function rect() {
    const x = Number(this.getAttribute('x') ?? 0);
    return { left: x, top: 10, right: x + 10, bottom: 20 };
  };
  try {
    const host = await renderArtwork(
      {
        ...baseGeometry(),
        soundings: [
          { x: 100, y: 100, depth: 43 },
          { x: 600, y: 100, depth: 9 },
        ],
      },
      { exclusions: [{ left: 0, top: 0, width: 500, height: 40 }] },
    );
    const soundings = [...host.querySelectorAll('[data-sounding]')];
    expect(soundings.map(text => text.getAttribute('visibility'))).toEqual(['hidden', null]);
  } finally {
    SVGElement.prototype.getBoundingClientRect = original;
    HTMLElement.prototype.getBoundingClientRect = originalHtml;
  }
});
