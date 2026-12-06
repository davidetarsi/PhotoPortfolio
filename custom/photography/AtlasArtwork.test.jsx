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
