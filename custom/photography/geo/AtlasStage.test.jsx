import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { createAtlasFrame } from './projection.js';
import { AtlasStage } from './AtlasStage.jsx';

const frame = createAtlasFrame([11.5, 42, 16, 45]);
const geometry = {
  schemaVersion: 1,
  frame,
  landPaths: ['M1,1L2,1L2,2Z'],
  coastPaths: ['M1,1L2,1'],
  gridPaths: ['M1,0L1,2'],
  gridLabels: [],
  isobates: [{ depth: 20, paths: ['M1,1L2,2'] }],
  depthBands: [{ minDepth: 20, paths: ['M0,0L4,0L4,4Z'] }],
  validWaterPaths: ['M0,0L4,0L4,4Z'],
  depthLabels: [{ depth: 20, x: 30, y: 30, text: '20 m' }],
  attribution: {
    land: 'Natural Earth',
    bathymetry: 'EMODnet LAT; modello interpolato, non per navigazione.',
    stride: 8,
  },
  sourceHashes: {},
};
const roots = [];
let observers = [];
let originalResizeObserver;

class MockResizeObserver {
  constructor(callback) {
    this.callback = callback;
    observers.push(this);
  }
  observe(target) {
    this.target = target;
  }
  disconnect() {}
  trigger(width, height) {
    this.callback([
      {
        target: this.target,
        contentRect: { width, height },
        borderBoxSize: [{ inlineSize: width, blockSize: height }],
      },
    ]);
  }
}

async function mount(element) {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  roots.push([root, container]);
  await act(async () => root.render(element));
  return { container, root };
}

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  originalResizeObserver = globalThis.ResizeObserver;
  globalThis.ResizeObserver = MockResizeObserver;
  observers = [];
});

afterEach(async () => {
  for (const [root, container] of roots.splice(0)) {
    await act(async () => root.unmount());
    container.remove();
  }
  globalThis.ResizeObserver = originalResizeObserver;
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

it('espone lo stage e passa misure CSS reali al renderer senza inventare marker o route', async () => {
  const renderSeries = vi.fn(({ width, height }) => <nav data-series-size={`${width}x${height}`} />);
  const { container } = await mount(<AtlasStage geometry={geometry} renderSeries={renderSeries} />);
  expect(container.querySelector('[data-atlas-stage].photo-atlas__chart-stage')).not.toBeNull();
  await act(async () => observers.at(-1).trigger(390, 600));
  expect(container.querySelector('[data-series-size="390x600"]')).not.toBeNull();
  expect(container.querySelector('.photo-atlas__route')).toBeNull();
  expect(container.querySelector('.photo-atlas__pin')).toBeNull();
  expect(container.querySelectorAll('[data-depth-label]')).toHaveLength(1);
});

it('renderizza la costa Marche centrata a zoom uniforme doppio', async () => {
  const { container } = await mount(<AtlasStage geometry={geometry} renderSeries={() => null} />);
  await act(async () => observers.at(-1).trigger(390, 600));
  const transform = container.querySelector('[data-geographic-layer]').getAttribute('transform');
  const values = transform
    .match(/translate\(([-\d.]+) ([-\d.]+)\) scale\(([-\d.]+)\)/)
    .slice(1)
    .map(Number);
  const [west, south, east, north] = frame.bounds;
  const radians = Math.PI / 180;
  const mercator = latitude => Math.log(Math.tan(Math.PI / 4 + (latitude * radians) / 2));
  const frameScale = 1200 / ((east - west) * radians);
  const focus = {
    x: (13.9 - west) * radians * frameScale,
    y: (mercator(north) - mercator(43.82)) * frameScale,
  };
  const frameHeight = (mercator(north) - mercator(south)) * frameScale;
  const fit = Math.min(390 / 1200, 600 / frameHeight);
  expect(values[2]).toBeCloseTo(fit * 2, 10);
  expect(focus.x * values[2] + values[0]).toBeCloseTo(195, 8);
  expect(focus.y * values[2] + values[1]).toBeCloseTo(300, 8);
});

it('usa un gruppo geografico unico e ID clip distinti in due preview', async () => {
  const first = await mount(<AtlasStage geometry={geometry} renderSeries={() => null} />);
  const second = await mount(<AtlasStage geometry={geometry} renderSeries={() => null} />);
  await act(async () => {
    for (const observer of observers) observer.trigger(390, 600);
  });
  const svgs = [...document.querySelectorAll('[data-atlas-stage] svg')];
  expect(svgs).toHaveLength(2);
  expect(new Set(svgs.map(svg => svg.querySelector('clipPath')?.id)).size).toBe(2);
  expect(new Set(svgs.map(svg => svg.querySelector('mask')?.id)).size).toBe(2);
  expect(svgs[0].querySelectorAll('[data-geographic-layer]')).toHaveLength(1);
  expect(svgs[0].querySelector('[mask]')?.getAttribute('mask')).toContain(svgs[0].querySelector('mask')?.id);
  expect(svgs[0].querySelector('mask rect')?.getAttribute('width')).toBe(String(frame.width));
  expect(svgs[0].querySelector('mask path')?.getAttribute('d')).toBe(geometry.landPaths.join(''));
  expect(
    svgs[0].querySelector('[data-geographic-layer]').contains(svgs[0].querySelector('.photo-atlas__land')),
  ).toBe(true);
  expect(first.container).not.toBe(second.container);
});

it('omette le label che collidono con rettangoli CSS esclusi e non le riposiziona', async () => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function getBoundingClientRect() {
    if (this.matches?.('[data-atlas-stage]'))
      return { left: 0, top: 0, right: 390, bottom: 600, width: 390, height: 600 };
    if (this.matches?.('[data-depth-label]'))
      return { left: 10, top: 10, right: 60, bottom: 30, width: 50, height: 20 };
    return { left: 0, top: 0, right: 390, bottom: 600, width: 390, height: 600 };
  });
  const { container } = await mount(
    <AtlasStage
      geometry={geometry}
      renderSeries={() => null}
      labelExclusions={[{ left: 0, top: 0, width: 100, height: 100 }]}
    />,
  );
  await act(async () => observers.at(-1).trigger(390, 600));
  const label = container.querySelector('[data-depth-label]');
  expect(label.getAttribute('visibility')).toBe('hidden');
  expect(label.getAttribute('x')).toBe('30');
  vi.restoreAllMocks();
});

it('asks a function for the areas to keep labels out of, with the stage size (the islands move with it)', async () => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function getBoundingClientRect() {
    if (this.matches?.('[data-depth-label]'))
      return { left: 10, top: 10, right: 60, bottom: 30, width: 50, height: 20 };
    return { left: 0, top: 0, right: 390, bottom: 600, width: 390, height: 600 };
  });
  const exclusions = vi.fn(size => (size.width > 0 ? [{ left: 0, top: 0, width: 100, height: 100 }] : []));
  const { container } = await mount(
    <AtlasStage geometry={geometry} renderSeries={() => null} labelExclusions={exclusions} />,
  );
  await act(async () => observers.at(-1).trigger(390, 600));
  expect(exclusions).toHaveBeenLastCalledWith({ width: 390, height: 600 });
  expect(container.querySelector('[data-depth-label]').getAttribute('visibility')).toBe('hidden');
  vi.restoreAllMocks();
});

it('on phones lays the fixed sheet on the stage: its unit and its left edge for the CSS, its frame for the chart', async () => {
  const renderSeries = vi.fn(() => null);
  const { container } = await mount(<AtlasStage geometry={geometry} sheet renderSeries={renderSeries} />);
  await act(async () => observers.at(-1).trigger(412, 717));
  const stage = container.querySelector('[data-atlas-stage]');
  const unit = 717 / 772;
  expect(stage.hasAttribute('data-sheet')).toBe(true);
  expect(Number.parseFloat(stage.style.getPropertyValue('--sheet-u'))).toBeCloseTo(unit, 4);
  expect(Number.parseFloat(stage.style.getPropertyValue('--sheet-left'))).toBeCloseTo(
    (412 - 412 * unit) / 2,
    2,
  );
  const frame = renderSeries.mock.calls.at(-1)[2];
  expect(frame.unit).toBeCloseTo(unit, 6);
  expect(frame.height).toBeCloseTo(717, 6);
});

it('keeps the whole stage as the chart, with no sheet, off phones', async () => {
  const renderSeries = vi.fn(() => null);
  const { container } = await mount(<AtlasStage geometry={geometry} renderSeries={renderSeries} />);
  await act(async () => observers.at(-1).trigger(1280, 800));
  const stage = container.querySelector('[data-atlas-stage]');
  expect(stage.hasAttribute('data-sheet')).toBe(false);
  expect(stage.style.getPropertyValue('--sheet-u')).toBe('');
  expect(renderSeries.mock.calls.at(-1)[2]).toEqual({ left: 0, top: 0, width: 1280, height: 800, unit: 1 });
});
